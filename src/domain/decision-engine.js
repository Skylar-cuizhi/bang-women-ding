export const CUISINES = [
  "火锅",
  "日料",
  "粤菜",
  "烧烤",
  "西餐",
  "韩餐",
  "东南亚菜",
  "川湘菜",
  "面食",
  "其他",
];

export const DECISION_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [
    "decision",
    "reason",
    "hard_constraints",
    "soft_preferences",
    "conflicts",
    "alternative",
  ],
  properties: {
    decision: { type: "string", enum: CUISINES },
    reason: { type: "string", minLength: 1 },
    hard_constraints: { type: "array", items: { type: "string" } },
    soft_preferences: { type: "array", items: { type: "string" } },
    conflicts: { type: "array", items: { type: "string" } },
    alternative: { type: "string", enum: CUISINES },
  },
};

const cuisineEmoji = {
  火锅: "🍲",
  日料: "🍣",
  粤菜: "🥢",
  烧烤: "🍖",
  西餐: "🍝",
  韩餐: "🥘",
  东南亚菜: "🍛",
  川湘菜: "🌶️",
  面食: "🍜",
  其他: "🍽️",
};

const cuisineAliases = [
  ["火锅", /火锅|打边炉/],
  ["日料", /日料|日本菜|寿司|刺身/],
  ["粤菜", /粤菜|广东菜|茶餐厅|点心/],
  ["烧烤", /烧烤|烤肉|撸串/],
  ["西餐", /西餐|牛排|意面|披萨/],
  ["韩餐", /韩餐|韩国菜|部队锅/],
  ["东南亚菜", /东南亚|泰国菜|越南菜|冬阴功/],
  ["川湘菜", /川菜|湘菜|川湘|麻辣/],
  ["面食", /面食|吃面|面条|拉面/],
];

function unique(items) {
  return [...new Set(items.filter(Boolean))];
}

function extractBudget(text) {
  const match = text.match(/(?:人均|每人|预算)\D{0,6}(\d{2,4})/);
  return match ? Number(match[1]) : null;
}

function extractSignals(responses) {
  const hardConstraints = [];
  const softPreferences = [];
  const texts = responses.map((response) => response.content.trim()).filter(Boolean);
  let maxBudget = null;

  for (const text of texts) {
    if (/不吃辣|不能吃辣|别(?:太)?辣|不要辣|不辣/.test(text)) hardConstraints.push("不辣");
    if (/不吃肉|吃素|素食|纯素/.test(text)) hardConstraints.push("不吃肉");
    if (/海鲜过敏|不吃海鲜|不能吃海鲜/.test(text)) hardConstraints.push("不吃海鲜");
    if (/花生过敏|不能吃花生/.test(text)) hardConstraints.push("不含花生");

    const budget = extractBudget(text);
    if (budget) {
      maxBudget = maxBudget === null ? budget : Math.min(maxBudget, budget);
      hardConstraints.push(`人均 ${budget} 元以内`);
    }

    for (const [cuisine, pattern] of cuisineAliases) {
      if (pattern.test(text)) softPreferences.push(cuisine);
    }
    if (/想吃肉|要吃肉|无肉不欢/.test(text)) softPreferences.push("想吃肉");
    if (/清淡|别太油|少油/.test(text)) softPreferences.push("清淡");
    if (/热乎|热一点|暖和/.test(text)) softPreferences.push("热乎");

    const location = text.match(/(南山|福田|罗湖|宝安|龙岗|龙华|附近)(?:最好|优先|都行|方便)?/);
    if (location) softPreferences.push(location[1]);
  }

  const conflicts = [];
  const allText = texts.join("；");
  if (/不吃肉|吃素|素食|纯素/.test(allText) && /想吃肉|要吃肉|无肉不欢/.test(allText)) {
    conflicts.push("有人想吃肉，也有人不吃肉");
  }
  if (/不吃辣|不能吃辣|别(?:太)?辣|不要辣|不辣/.test(allText) && /想吃辣|越辣越好|重辣/.test(allText)) {
    conflicts.push("对辣度的要求不一致");
  }

  return {
    hardConstraints: unique(hardConstraints),
    softPreferences: unique(softPreferences),
    conflicts,
    maxBudget,
    allText,
  };
}

function scoreCuisines(signals, excludedDecisions = []) {
  const scores = Object.fromEntries(CUISINES.map((cuisine, index) => [cuisine, -index * 0.01]));
  const { hardConstraints, softPreferences, maxBudget, allText } = signals;

  for (const cuisine of softPreferences.filter((item) => CUISINES.includes(item))) {
    scores[cuisine] += 12;
  }

  if (hardConstraints.includes("不辣")) {
    scores["粤菜"] += 5;
    scores["日料"] += 4;
    scores["西餐"] += 3;
    scores["面食"] += 2;
    scores["川湘菜"] -= 12;
    scores["东南亚菜"] -= 4;
    scores["火锅"] -= 2;
  }

  if (hardConstraints.includes("不吃肉")) {
    scores["粤菜"] += 2;
    scores["日料"] += 1;
    scores["烧烤"] -= 10;
    scores["韩餐"] -= 5;
  }

  if (hardConstraints.includes("不吃海鲜")) {
    scores["日料"] -= 8;
    scores["粤菜"] -= 2;
    scores["烧烤"] += 2;
  }

  if (softPreferences.includes("想吃肉")) {
    scores["烧烤"] += 6;
    scores["火锅"] += 4;
    scores["西餐"] += 3;
    scores["韩餐"] += 2;
    scores["日料"] += 1;
  }

  if (softPreferences.includes("清淡")) {
    scores["粤菜"] += 5;
    scores["日料"] += 4;
    scores["川湘菜"] -= 7;
    scores["烧烤"] -= 3;
  }

  if (softPreferences.includes("热乎")) {
    scores["火锅"] += 4;
    scores["面食"] += 4;
  }

  if (maxBudget !== null && maxBudget <= 100) {
    scores["面食"] += 5;
    scores["粤菜"] += 2;
    scores["日料"] -= 3;
    scores["西餐"] -= 3;
  } else if (maxBudget !== null && maxBudget <= 150) {
    scores["粤菜"] += 2;
    scores["面食"] += 2;
    scores["日料"] += 1;
  }

  if (/想吃辣|越辣越好|重辣/.test(allText)) {
    scores["川湘菜"] += 8;
    scores["火锅"] += 5;
  }

  for (const excluded of excludedDecisions) {
    if (excluded in scores) scores[excluded] = Number.NEGATIVE_INFINITY;
  }

  return Object.entries(scores)
    .sort((left, right) => right[1] - left[1])
    .map(([cuisine]) => cuisine);
}

function buildReason(decision, signals) {
  const parts = [];
  const { hardConstraints, softPreferences, conflicts } = signals;

  if (hardConstraints.length) {
    parts.push(`先照顾了${hardConstraints.slice(0, 2).join("、")}这些明确要求`);
  }

  const matchedPreferences = softPreferences.filter(
    (item) => item === decision || (item === "想吃肉" && ["烧烤", "火锅", "西餐", "韩餐", "日料"].includes(decision)),
  );
  if (matchedPreferences.length) {
    parts.push(`也回应了${matchedPreferences.slice(0, 2).join("、")}的偏好`);
  } else if (softPreferences.length) {
    parts.push("在大家的偏好之间更容易取得平衡");
  }

  if (conflicts.length) parts.push("同时避开了最明显的冲突");
  if (!parts.length) parts.push("大家没有明显冲突，它最适合直接拍板");

  return `${parts.join("；")}。`;
}

export function createMockDecision(responses, options = {}) {
  const signals = extractSignals(responses);
  const ranked = scoreCuisines(signals, options.excludedDecisions);
  const decision = ranked[0] || "其他";
  const alternative = ranked.find((item) => item !== decision) || "其他";

  return {
    decision,
    reason: buildReason(decision, signals),
    hard_constraints: signals.hardConstraints,
    soft_preferences: signals.softPreferences,
    conflicts: signals.conflicts,
    alternative,
  };
}

export function validateDecision(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const expectedKeys = DECISION_JSON_SCHEMA.required;
  const keys = Object.keys(value);
  if (keys.length !== expectedKeys.length || expectedKeys.some((key) => !keys.includes(key))) return false;
  if (!CUISINES.includes(value.decision) || !CUISINES.includes(value.alternative)) return false;
  if (value.decision === value.alternative || typeof value.reason !== "string" || !value.reason.trim()) return false;
  return ["hard_constraints", "soft_preferences", "conflicts"].every(
    (key) => Array.isArray(value[key]) && value[key].every((item) => typeof item === "string"),
  );
}

export function buildDecisionPrompt(responses) {
  const members = responses
    .map((response, index) => `成员 ${index + 1}：\n${response.content.trim()}`)
    .join("\n\n");

  return `任务：决定今晚吃什么。\n只从以下菜系中选择：${CUISINES.join("、")}。\n综合所有人的硬性要求和偏好，只给一个主要答案。\n\n${members}`;
}

export async function requestDecision(responses, options = {}) {
  const generator = options.generator || (async () => createMockDecision(responses, options));
  let lastError = null;

  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      const raw = await generator(buildDecisionPrompt(responses), { attempt });
      const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
      if (!validateDecision(parsed)) throw new Error("AI 返回内容不符合约定格式");
      return parsed;
    } catch (error) {
      lastError = error;
    }
  }

  throw lastError || new Error("暂时无法生成决定");
}

export function getCuisineEmoji(cuisine) {
  return cuisineEmoji[cuisine] || "🍽️";
}
