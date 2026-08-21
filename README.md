# 帮我们定｜MVP

一个只验证“今晚吃什么？”的高保真 Web Demo：创建房间、分享、多人各说一句、AI 综合、给出一个答案，最后点击“就这个”完成决策。

在线体验：[https://skylar-cuizhi.github.io/bang-women-ding/](https://skylar-cuizhi.github.io/bang-women-ding/)

当前 UI 采用 90 年代日式料理游戏的像素风格：奶油白底、深棕粗描边、红黄绿高饱和色板，以及厨师揭晓答案的主视觉。

## 运行

需要 Node.js 18 或更高版本，无需安装依赖。

```bash
npm run dev
```

打开 [http://127.0.0.1:4173](http://127.0.0.1:4173)。

运行自动测试：

```bash
npm test
```

## 最快演示路径

1. 在首页点击“今晚吃什么？”。
2. 展开页面底部的“演示工具”。
3. 点击“快速填入示例”，系统会模拟 3 位已经提交的朋友。
4. 输入自己的要求并提交。
5. 点击“大家说完了，让 AI 定”。
6. 查看唯一建议，尝试“换一个”，最后点击“就这个”。

也可以点“新增一位朋友”，再切换身份，逐个输入不同要求。复制房间链接后，在同一浏览器配置中打开新标签页，也会进入同一个房间；房间状态通过 `storage` 事件同步。

## 实现边界

- 当前使用 `localStorage` 模拟 CloudBase，数据结构仍按 `rooms`、`participants`、`responses` 分开。
- 当前 AI 位于 `src/domain/decision-engine.js`，使用可复现的 mock 决策器；`requestDecision()` 已保留真实 LLM 的替换入口，并导出 `DECISION_JSON_SCHEMA`。返回结果不符合 Schema 时会自动重试一次。
- Web Demo 不读取微信好友、群成员或聊天记录，也不依赖私聊能力。
- 真实跨设备分享需要把 `src/services/room-store.js` 替换为 CloudBase 实现；页面和领域逻辑无需重写。

## 目录

```text
src/
  app.js                    # 页面状态与用户流程
  domain/decision-engine.js # AI 提示词、mock 推理、Schema 校验
  services/room-store.js    # 房间数据接口（当前为本地实现）
  styles.css                # 响应式视觉与动效
tests/
  decision-engine.test.mjs
assets/
  pixel-chef-reveal.png      # 结果页主插画
  pixel-friends-strip.png    # 4 人成员条
  pixel-chef-mascot.png      # 厨师吉祥物
```
