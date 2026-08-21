import { writeFile } from "node:fs/promises";

const cdpPort = Number(process.env.CDP_PORT || 9333);
const appUrl = process.env.APP_URL || "http://127.0.0.1:4173";
const outputDirectory = process.env.QA_OUTPUT || "/private/tmp";

const targets = await fetch(`http://127.0.0.1:${cdpPort}/json/list`).then((response) => response.json());
const target = targets.find((item) => item.type === "page");
if (!target) throw new Error("没有找到可用的 Chrome 页面");

const socket = new WebSocket(target.webSocketDebuggerUrl);
const pending = new Map();
let commandId = 0;

socket.addEventListener("message", (event) => {
  const message = JSON.parse(event.data);
  if (!message.id || !pending.has(message.id)) return;
  const { resolve, reject } = pending.get(message.id);
  pending.delete(message.id);
  if (message.error) reject(new Error(message.error.message));
  else resolve(message.result);
});

await new Promise((resolve, reject) => {
  socket.addEventListener("open", resolve, { once: true });
  socket.addEventListener("error", reject, { once: true });
});

function send(method, params = {}) {
  const id = ++commandId;
  socket.send(JSON.stringify({ id, method, params }));
  return new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
}

async function evaluate(expression) {
  const response = await send("Runtime.evaluate", {
    expression,
    awaitPromise: true,
    returnByValue: true,
  });
  if (response.exceptionDetails) throw new Error(response.exceptionDetails.text);
  return response.result.value;
}

async function waitFor(expression, timeout = 5000) {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeout) {
    if (await evaluate(expression)) return;
    await new Promise((resolve) => setTimeout(resolve, 80));
  }
  throw new Error(`等待页面状态超时：${expression}`);
}

function pause(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function click(selector) {
  const clicked = await evaluate(`(() => {
    const element = document.querySelector(${JSON.stringify(selector)});
    if (!element) return false;
    element.click();
    return true;
  })()`);
  if (!clicked) throw new Error(`找不到元素：${selector}`);
}

async function screenshot(filename) {
  const { data } = await send("Page.captureScreenshot", {
    format: "png",
    fromSurface: true,
    captureBeyondViewport: false,
  });
  await writeFile(`${outputDirectory}/${filename}`, Buffer.from(data, "base64"));
}

await send("Page.enable");
await send("Runtime.enable");
await send("Emulation.setDeviceMetricsOverride", {
  width: 390,
  height: 844,
  deviceScaleFactor: 2,
  mobile: true,
});
await send("Page.navigate", { url: appUrl });
await waitFor('document.readyState === "complete"');
await evaluate('localStorage.clear(); sessionStorage.clear(); location.hash = "#/"; location.reload()');
await waitFor('document.querySelector("[data-action=create-room]") !== null');
await pause(800);
await screenshot("decision-mvp-home.png");

await click('[data-action="create-room"]');
await waitFor('document.querySelector("#preference") !== null');
await click('[data-action="toggle-demo"]');
await click('[data-action="seed-demo"]');
await waitFor('document.querySelectorAll(".participant-row").length === 4');
await pause(2300);
await screenshot("decision-mvp-room.png");
await evaluate(`(() => {
  const textarea = document.querySelector("#preference");
  textarea.value = "不想走太远，清淡一点。";
  document.querySelector('[data-form="preference"]').requestSubmit();
})()`);
await waitFor('document.querySelector(".waiting-card") !== null');
await waitFor("window.scrollY === 0");

const roomState = await evaluate(`(() => ({
  participants: document.querySelectorAll(".participant-row").length,
  submitted: document.querySelectorAll(".participant-row.is-done").length,
  decideEnabled: !document.querySelector('[data-action="decide"]').disabled,
  scrollY: window.scrollY,
}))()`);
if (roomState.participants !== 4 || roomState.submitted !== 4 || !roomState.decideEnabled) {
  throw new Error(`多人提交状态不正确：${JSON.stringify(roomState)}`);
}
await pause(500);
await waitFor("window.scrollY === 0");
await screenshot("decision-mvp-waiting.png");

await click('[data-action="decide"]');
await waitFor('document.querySelector(".thinking-screen") !== null');
await waitFor('document.querySelector(".result-answer h1") !== null', 4000);
const firstDecision = await evaluate('document.querySelector(".result-answer h1").textContent.trim()');
if (firstDecision !== "日料") throw new Error(`首选答案不符合预期：${firstDecision}`);
await pause(950);
await waitFor("window.scrollY === 0");
await screenshot("decision-mvp-result.png");

await click('[data-action="change-decision"]');
await waitFor('document.querySelector(".thinking-screen") !== null');
await waitFor('document.querySelector(".result-answer h1") !== null', 4000);
const secondDecision = await evaluate('document.querySelector(".result-answer h1").textContent.trim()');
if (secondDecision === firstDecision) throw new Error("换一个后仍然返回相同答案");

await click('[data-action="confirm-decision"]');
await waitFor('document.querySelector(".completed-stamp") !== null');
await pause(700);
await screenshot("decision-mvp-completed.png");

const summary = await evaluate(`(() => ({
  title: document.title,
  finalHeading: document.querySelector(".completed-screen h1").textContent.trim(),
  completionCopy: document.querySelector(".completed-result p").textContent.trim(),
}))()`);

console.log(JSON.stringify({
  ok: true,
  firstDecision,
  secondDecision,
  roomState,
  summary,
  screenshots: [
    `${outputDirectory}/decision-mvp-home.png`,
    `${outputDirectory}/decision-mvp-room.png`,
    `${outputDirectory}/decision-mvp-waiting.png`,
    `${outputDirectory}/decision-mvp-result.png`,
    `${outputDirectory}/decision-mvp-completed.png`,
  ],
}, null, 2));

socket.close();
