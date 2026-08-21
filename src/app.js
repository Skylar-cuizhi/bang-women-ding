import { requestDecision } from "./domain/decision-engine.js";
import {
  completeDecision,
  createRoom,
  getRoom,
  joinRoom,
  saveDecision,
  submitResponse,
  subscribeToRooms,
} from "./services/room-store.js";

const app = document.querySelector("#app");
const toastRegion = document.querySelector("#toast-region");
const state = {
  activeParticipantId: null,
  busy: false,
  demoOpen: false,
};

const ASSETS = {
  chef: "./assets/pixel-chef-reveal.png",
  friends: "./assets/pixel-friends-strip.png",
  mascot: "./assets/pixel-chef-mascot.png",
};

function makeClientId() {
  let clientId = sessionStorage.getItem("bang-women-ding:client-id");
  if (!clientId) {
    clientId = globalThis.crypto?.randomUUID?.() || `client_${Math.random().toString(36).slice(2)}`;
    sessionStorage.setItem("bang-women-ding:client-id", clientId);
  }
  return clientId;
}

function getRoute() {
  const match = location.hash.match(/^#\/room\/([^/?]+)/);
  return match ? { name: "room", roomId: match[1] } : { name: "home" };
}

function escapeHTML(value = "") {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function toast(message) {
  toastRegion.innerHTML = `<div class="toast">${escapeHTML(message)}</div>`;
  window.setTimeout(() => {
    toastRegion.innerHTML = "";
  }, 2200);
}

function scrollToTop() {
  document.activeElement?.blur?.();
  document.documentElement.scrollTop = 0;
  document.body.scrollTop = 0;
  window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  window.requestAnimationFrame(() => window.scrollTo(0, 0));
  window.setTimeout(() => window.scrollTo(0, 0), 160);
  window.setTimeout(() => window.scrollTo(0, 0), 500);
}

function brandHeader(action = "") {
  return `
    <header class="pixel-header">
      <button class="pixel-brand" data-action="home" aria-label="返回首页">
        <img src="${ASSETS.mascot}" width="1254" height="1254" alt="" />
        <span>帮我们定</span>
      </button>
      ${action ? `<div class="header-action">${action}</div>` : ""}
    </header>
  `;
}

function questionSign() {
  return `
    <div class="question-sign reveal reveal-one">
      <h1>今晚吃什么？</h1>
    </div>
  `;
}

function shell(content, options = {}) {
  return `
    <main class="app-shell ${options.pageClass || ""}">
      ${brandHeader(options.action || "")}
      ${content}
      <footer class="footer-note">每个人说一句，AI 帮你们定。</footer>
    </main>
  `;
}

function heroScene(label, mode = "result") {
  return `
    <div class="pixel-hero ${mode === "home" ? "is-home" : ""}">
      <img src="${ASSETS.chef}" width="1448" height="1086" alt="像素厨师端出今晚的答案" />
      <div class="hero-decision ${mode === "home" ? "is-home" : ""}">
        ${mode === "home"
          ? `<small>大家说完</small><strong>AI 来定</strong>`
          : `<strong>${escapeHTML(label)}</strong>`}
      </div>
    </div>
  `;
}

function renderHome() {
  document.title = "帮我们定｜今晚吃什么";
  app.innerHTML = shell(`
    <section class="home-screen">
      ${questionSign()}
      <div class="home-tagline reveal reveal-two">
        <span>不投票</span><span>不纠结</span><span>只给一个答案</span>
      </div>
      <div class="reveal reveal-two">${heroScene("", "home")}</div>
      <div class="home-copy-card reveal reveal-three">
        <img src="${ASSETS.mascot}" width="1254" height="1254" alt="像素厨师" />
        <p>每个人说一句要求，<br />我来找出冲突最少的选择。</p>
      </div>
      <button class="primary-button hero-button reveal reveal-four" data-action="create-room">开一桌</button>
      <p class="microcopy">不用注册 · 10 秒说完 · AI 直接拍板</p>
    </section>
  `, { pageClass: "home-page" });
}

function participantList(room) {
  return room.participants.map((participant) => `
    <li class="participant-row ${participant.submitted ? "is-done" : ""}">
      <span class="participant-avatar">${participant.displayName === "我" ? "我" : participant.displayName.replace("朋友 ", "")}</span>
      <span class="participant-name">${escapeHTML(participant.displayName)}</span>
      <span class="participant-status">${participant.submitted ? "说完了" : "还在想"}</span>
    </li>
  `).join("");
}

function participantBanner(room, submittedCount) {
  const allDone = submittedCount === room.participants.length && room.participants.length > 1;
  return `
    <section class="friends-banner reveal reveal-two">
      <img src="${ASSETS.friends}" width="2896" height="724" alt="四位像素风朋友" />
      <div class="friends-count ${allDone ? "is-done" : ""}">
        <span class="status-mark">${allDone ? "✓" : submittedCount}</span>
        <strong>${allDone ? `${room.participants.length} 人都说完了` : `${room.participants.length} 人已参与`}</strong>
      </div>
    </section>
  `;
}

function demoTools(room, activeParticipant) {
  const identities = room.participants.map((participant) => `
    <button
      class="identity-chip ${participant.participantId === activeParticipant.participantId ? "is-active" : ""}"
      data-action="switch-person"
      data-participant-id="${participant.participantId}"
    >${escapeHTML(participant.displayName)}${participant.submitted ? " ✓" : ""}</button>
  `).join("");

  return `
    <aside class="demo-tools ${state.demoOpen ? "is-open" : ""}">
      <button class="demo-tools-toggle" data-action="toggle-demo" aria-expanded="${state.demoOpen}">
        <span>演示工具</span><span>${state.demoOpen ? "收起" : "模拟多人"}</span>
      </button>
      <div class="demo-tools-body">
        <p>切换身份，在同一台设备上模拟群友。</p>
        <div class="identity-list">${identities}</div>
        <div class="demo-actions">
          <button class="text-button" data-action="add-friend">新增一位朋友</button>
          <button class="text-button" data-action="seed-demo">快速填入示例</button>
        </div>
      </div>
    </aside>
  `;
}

function renderCollecting(room, activeParticipant) {
  const submittedCount = room.participants.filter((participant) => participant.submitted).length;
  const allSubmitted = submittedCount === room.participants.length;
  const canDecide = room.participants.length >= 2 && allSubmitted;
  const isSubmitted = activeParticipant.submitted;
  const isCreator = activeParticipant.participantId === room.creatorId;
  const action = `<button class="share-button" data-action="share-room">分享房间</button>`;

  app.innerHTML = shell(`
    <section class="room-screen">
      ${questionSign()}
      ${participantBanner(room, submittedCount)}

      ${!isSubmitted ? `
        <form class="preference-card reveal reveal-three" data-form="preference">
          <div class="pixel-section-label">轮到你了</div>
          <label for="preference">你有什么要求？</label>
          <textarea
            id="preference"
            name="preference"
            maxlength="120"
            required
            autofocus
            placeholder="比如：不吃辣，人均 150 以内，南山最好……"
          ></textarea>
          <label class="private-toggle">
            <input type="checkbox" name="private" />
            <span class="toggle-track"><span></span></span>
            <span><strong>仅告诉 AI</strong><small>其他人不会看到</small></span>
          </label>
          <button class="primary-button submit-button" type="submit">说完了</button>
        </form>
      ` : `
        <div class="waiting-card reveal reveal-three">
          <img src="${ASSETS.mascot}" width="1254" height="1254" alt="正在等待的像素厨师" />
          <div>
            <span class="pixel-section-label">${submittedCount} / ${room.participants.length}</span>
            <h2>${allSubmitted && room.participants.length > 1 ? "大家都说完了" : "再等等朋友"}</h2>
            <p>${allSubmitted && room.participants.length > 1 ? "材料齐了，现在可以让 AI 定。" : "每个人只要说一句，很快。"}</p>
          </div>
        </div>
      `}

      <section class="status-card reveal reveal-four">
        <div class="section-title-row">
          <h2>大家的进度</h2>
          <span>${submittedCount}/${room.participants.length}</span>
        </div>
        <ul class="participant-list">${participantList(room)}</ul>
      </section>

      ${isCreator || state.demoOpen ? `
        <button
          class="decide-button"
          data-action="decide"
          ${canDecide || state.busy ? "" : "disabled"}
        >${state.busy ? "AI 正在想" : "大家说完了，让 AI 定"}</button>
        ${!canDecide && !state.busy ? `<p class="decide-hint">${room.participants.length < 2 ? "至少再邀请一位朋友。" : "还有人没说完。"}</p>` : ""}
      ` : ""}

      ${demoTools(room, activeParticipant)}
    </section>
  `, { pageClass: "room-page", action });
}

function renderThinking() {
  app.innerHTML = shell(`
    <section class="thinking-screen">
      ${questionSign()}
      <div class="thinking-panel reveal reveal-two">
        <img src="${ASSETS.mascot}" width="1254" height="1254" alt="正在思考的像素厨师" />
        <p class="pixel-section-label">AI 正在做决定</p>
        <h2>硬要求优先，<br />偏好尽量照顾。</h2>
        <div class="pixel-loader"><i></i><i></i><i></i><i></i><i></i></div>
        <p>马上端上今晚的答案</p>
      </div>
    </section>
  `, { pageClass: "thinking-page" });
}

function resultTags(result) {
  const tags = [...result.hard_constraints, ...result.soft_preferences].slice(0, 4);
  return tags.map((tag, index) => `<span class="result-tag tag-${index + 1}">${escapeHTML(tag)}</span>`).join("");
}

function renderResult(room) {
  const result = room.result;
  app.innerHTML = shell(`
    <section class="result-screen">
      ${questionSign()}
      ${participantBanner(room, room.participants.length)}
      <article class="result-card reveal reveal-three">
        <div class="result-answer">
          ${heroScene(result.decision)}
          <h1 class="sr-only">${escapeHTML(result.decision)}</h1>
        </div>
        <div class="result-tags">${resultTags(result)}</div>
        <div class="pixel-divider"></div>
        <div class="reason-row">
          <img src="${ASSETS.mascot}" width="1254" height="1254" alt="像素厨师" />
          <p>${escapeHTML(result.reason)}</p>
        </div>
      </article>
      <div class="result-actions reveal reveal-four">
        <button class="primary-button confirm-button" data-action="confirm-decision">就这个</button>
        <button class="secondary-button" data-action="change-decision">换一个</button>
      </div>
    </section>
  `, { pageClass: "result-page" });
}

function renderCompleted(room) {
  const result = room.result;
  app.innerHTML = shell(`
    <section class="completed-screen">
      <div class="completed-stamp reveal reveal-one"><span>定了！</span></div>
      <p class="completed-kicker reveal reveal-two">今晚的答案</p>
      <div class="completed-result reveal reveal-two">
        <h1>${escapeHTML(result.decision)}</h1>
        <p>${room.participants.length} 个人，1 个答案。可以出发了。</p>
      </div>
      <div class="completed-mascot reveal reveal-three">
        <img src="${ASSETS.mascot}" width="1254" height="1254" alt="庆祝决定完成的像素厨师" />
        <p>任务完成，开饭！</p>
      </div>
      <button class="primary-button new-decision-button reveal reveal-four" data-action="new-decision">再开一桌</button>
    </section>
  `, { pageClass: "completed-page" });
}

function renderNotFound() {
  app.innerHTML = shell(`
    <section class="empty-screen">
      <img src="${ASSETS.mascot}" width="1254" height="1254" alt="像素厨师" />
      <h1>这个房间找不到了</h1>
      <p>本地 Demo 的房间保存在创建它的浏览器里。</p>
      <button class="primary-button" data-action="home">重新发起</button>
    </section>
  `);
}

function render() {
  const route = getRoute();
  if (route.name === "home") {
    state.activeParticipantId = null;
    renderHome();
    return;
  }

  let room = getRoom(route.roomId);
  if (!room) {
    renderNotFound();
    return;
  }

  let ownParticipant = room.participants.find((participant) => participant.clientId === makeClientId());
  if (!ownParticipant && room.status === "collecting") {
    ownParticipant = joinRoom(room.id, makeClientId());
    room = getRoom(room.id);
  }
  if (!ownParticipant) ownParticipant = room.participants[0];

  const activeParticipant = room.participants.find(
    (participant) => participant.participantId === state.activeParticipantId,
  ) || ownParticipant;
  state.activeParticipantId = activeParticipant.participantId;

  document.title = `${room.topic}｜帮我们定`;
  if (state.busy) renderThinking();
  else if (room.status === "completed") renderCompleted(room);
  else if (room.status === "decided") renderResult(room);
  else renderCollecting(room, activeParticipant);
}

async function shareRoom() {
  const room = getRoom(getRoute().roomId);
  const shareData = {
    title: "今晚吃什么？",
    text: "每个人说一句，让 AI 帮我们定。",
    url: location.href,
  };

  try {
    if (navigator.share && window.matchMedia("(pointer: coarse)").matches) {
      await navigator.share(shareData);
      return;
    }
    await navigator.clipboard.writeText(`${shareData.text}\n${shareData.url}`);
    toast(`房间链接已复制，发给朋友吧（${room.participants.length} 人已加入）`);
  } catch {
    window.prompt("复制这个房间链接发给朋友：", shareData.url);
  }
}

async function decide(roomId) {
  const room = getRoom(roomId);
  const allSubmitted = room.participants.every((participant) => participant.submitted);
  if (room.participants.length < 2 || !allSubmitted) return;

  state.busy = true;
  render();
  const startedAt = Date.now();

  try {
    const result = await requestDecision(room.responses);
    const remaining = Math.max(0, 1250 - (Date.now() - startedAt));
    window.setTimeout(() => {
      saveDecision(roomId, result);
      state.busy = false;
      render();
      scrollToTop();
    }, remaining);
  } catch {
    state.busy = false;
    render();
    toast("AI 刚刚走神了，请再试一次。");
  }
}

async function changeDecision(roomId) {
  const room = getRoom(roomId);
  state.busy = true;
  render();
  try {
    const result = await requestDecision(room.responses, { excludedDecisions: [room.result.decision] });
    window.setTimeout(() => {
      saveDecision(roomId, result);
      state.busy = false;
      render();
      scrollToTop();
    }, 850);
  } catch {
    state.busy = false;
    render();
    toast("换菜失败，再点一次试试。");
  }
}

function addDemoFriend(roomId) {
  const participant = joinRoom(roomId, `demo_${Date.now()}_${Math.random()}`);
  if (participant) {
    state.activeParticipantId = participant.participantId;
    state.demoOpen = true;
    render();
    window.setTimeout(() => document.querySelector("#preference")?.focus(), 0);
  }
}

function seedDemo(roomId) {
  const samples = [
    "不吃辣，别太贵。",
    "想吃肉，人均 150 以内。",
    "南山最好，想吃日料，不过都可以。",
  ];
  const room = getRoom(roomId);
  const existingDemoCount = room.participants.filter((participant) => participant.clientId.startsWith("seed_")).length;

  samples.slice(existingDemoCount).forEach((content, index) => {
    const participant = joinRoom(roomId, `seed_${existingDemoCount + index}_${roomId}`);
    submitResponse(roomId, participant.participantId, content, index === 1);
  });
  state.activeParticipantId = room.creatorId;
  state.demoOpen = true;
  render();
  toast("3 位朋友已说完，轮到你了。");
}

app.addEventListener("submit", (event) => {
  if (!event.target.matches('[data-form="preference"]')) return;
  event.preventDefault();
  const roomId = getRoute().roomId;
  const formData = new FormData(event.target);
  const content = String(formData.get("preference") || "").trim();
  if (!content) return;
  submitResponse(roomId, state.activeParticipantId, content, formData.get("private") === "on");
  render();
  scrollToTop();
});

app.addEventListener("click", (event) => {
  const control = event.target.closest("[data-action]");
  if (!control) return;
  const action = control.dataset.action;
  const route = getRoute();

  if (action === "home") location.hash = "#/";
  if (action === "create-room") {
    const created = createRoom(makeClientId());
    state.activeParticipantId = created.participantId;
    location.hash = `#/room/${created.roomId}`;
  }
  if (action === "share-room") shareRoom();
  if (action === "toggle-demo") {
    state.demoOpen = !state.demoOpen;
    render();
  }
  if (action === "add-friend") addDemoFriend(route.roomId);
  if (action === "seed-demo") seedDemo(route.roomId);
  if (action === "switch-person") {
    state.activeParticipantId = control.dataset.participantId;
    render();
  }
  if (action === "decide") decide(route.roomId);
  if (action === "change-decision") changeDecision(route.roomId);
  if (action === "confirm-decision") {
    completeDecision(route.roomId);
    render();
    scrollToTop();
  }
  if (action === "new-decision") {
    const created = createRoom(makeClientId());
    state.activeParticipantId = created.participantId;
    location.hash = `#/room/${created.roomId}`;
  }
});

window.addEventListener("hashchange", render);
subscribeToRooms(() => {
  if (!state.busy) render();
});
render();
