import test from "node:test";
import assert from "node:assert/strict";
import {
  buildDecisionPrompt,
  createMockDecision,
  DECISION_JSON_SCHEMA,
  requestDecision,
  validateDecision,
} from "../src/domain/decision-engine.js";

const sampleResponses = [
  { content: "南山最好。" },
  { content: "不吃辣。" },
  { content: "想吃日料，不过都可以。" },
  { content: "想吃肉，人均 150 以内。" },
];

test("示例输入会得到一个明确且合理的共同答案", () => {
  const result = createMockDecision(sampleResponses);
  assert.equal(result.decision, "日料");
  assert.equal(result.alternative, "粤菜");
  assert.deepEqual(result.hard_constraints, ["不辣", "人均 150 元以内"]);
  assert.ok(result.soft_preferences.includes("南山"));
  assert.ok(validateDecision(result));
});

test("输出校验拒绝缺字段和候选列表之外的结果", () => {
  assert.equal(DECISION_JSON_SCHEMA.additionalProperties, false);
  assert.equal(validateDecision({ decision: "随便" }), false);
  assert.equal(validateDecision({ ...createMockDecision(sampleResponses), extra: true }), false);
});

test("解析或校验失败后会自动重试一次", async () => {
  let calls = 0;
  const valid = createMockDecision(sampleResponses);
  const result = await requestDecision(sampleResponses, {
    generator: async () => {
      calls += 1;
      return calls === 1 ? "not-json" : JSON.stringify(valid);
    },
  });

  assert.equal(calls, 2);
  assert.equal(result.decision, "日料");
});

test("发送给模型的内容是一次性汇总，而不是多轮聊天", () => {
  const prompt = buildDecisionPrompt(sampleResponses);
  assert.match(prompt, /任务：决定今晚吃什么/);
  assert.match(prompt, /成员 4：\n想吃肉/);
  assert.match(prompt, /只给一个主要答案/);
});
