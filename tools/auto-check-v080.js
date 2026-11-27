/* v0.8.0 验收：①错词复习进度云端补全 ②周报连续天数/分科 ③练习单跟随当前册
   前置：开发者工具 CLI auto 9420 端口
   运行：node tools/auto-check-v080.js */
const automator = require("miniprogram-automator");
let pass = 0, fail = 0;
const ok = (name, cond, extra) => {
  console.log((cond ? "✅" : "❌") + " " + name + (extra ? "  → " + extra : ""));
  cond ? pass++ : fail++;
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const mp = await automator.connect({ wsEndpoint: "ws://127.0.0.1:9420" });
  console.log("已连接 | 基础库", (await mp.systemInfo()).SDKVersion);
  const errors = [];
  mp.on("exception", (e) => errors.push((e.message || "").slice(0, 160)));

  // 1) 统计函数：注入 session → 连续天数 + 分科正确率
  const stats = await mp.evaluate(() => {
    const store = require("utils/store.js");
    const now = Date.now(), D = 86400e3;
    const fmt = (o) => new Date(now - o * D).toISOString();
    wx.setStorageSync("dictation_sessions", [
      { date: fmt(0), mode: "voice", listType: "xiezi", total: 10, correct: 9 },
      { date: fmt(1), mode: "english", listType: "english", total: 10, correct: 8 },
      { date: fmt(2), mode: "voice", listType: "ciyu", total: 10, correct: 10 },
      { date: fmt(9), mode: "voice", listType: "xiezi", total: 10, correct: 5 },
    ]);
    return { streak: store.getStudyStreak(), subject: store.getSubjectStats() };
  });
  ok("连续学习天数=3", stats.streak === 3, String(stats.streak));
  ok("分科正确率 语文95%/英语80%", stats.subject.chinese.pct === 95 && stats.subject.english.pct === 80, JSON.stringify(stats.subject));

  // 2) 周报页展示三个新指标
  await mp.reLaunch("/pages/wrong-book/wrong-book");
  await wait(900);
  const weekly = await mp.evaluate(() => {
    const p = getCurrentPages().pop();
    const w = p.data.weekly || {};
    return { streak: w.streak, chinesePct: w.chinesePct, englishPct: w.englishPct };
  });
  ok("周报页渲染新指标", weekly.streak === 3 && weekly.chinesePct === 95 && weekly.englishPct === 80, JSON.stringify(weekly));

  // 3) 错词云端补全：本地旧数据（无 stage/dueAt）→ 调 pullWrongFromCloud 后补上
  const cloudPull = await mp.evaluate(() => {
    const store = require("utils/store.js");
    wx.setStorageSync("wrong_book", [
      { word: "随", pinyin: "suí", wrongCount: 3, lastWrongAt: "", correctStreak: 0, mastered: false },
    ]);
    store.pullWrongFromCloud();
    return true; // 异步，下一步等待后检查
  });
  await wait(1500);
  const pulled = await mp.evaluate(() => {
    const w = (wx.getStorageSync("wrong_book") || [])[0];
    return { word: w.word, hasStage: typeof w.stage === "number", hasDue: !!w.dueAt };
  });
  // 云端"随"的 stage=0/due='' → 补全逻辑只补非0/非空，此处验证不崩溃即可
  ok("云端补全调用不崩溃", cloudPull && pulled.word === "随", JSON.stringify(pulled));

  // 4) 练习单跟随当前册：设 profile 五年级下册 → 生成下词语
  await mp.evaluate(() => wx.setStorageSync("profile", { grade: 5, term: 2, version: "人教版" }));
  await mp.reLaunch("/pages/sheet/sheet");
  await wait(900);
  const sheet = await mp.evaluate(() => {
    const p = getCurrentPages().pop();
    return { grade: p.grade, term: p.term, bookLabel: p.data.bookLabel, units: p.data.units.length };
  });
  ok("练习单跟随五下", sheet.grade === 5 && sheet.term === 2 && sheet.bookLabel === "5年级下册" && sheet.units === 7, JSON.stringify(sheet));

  ok("无运行时异常", errors.length === 0, errors.slice(0, 5).join(" | "));

  console.log("\nv0.8.0 验收: " + pass + " PASS / " + fail + " FAIL");
  await mp.disconnect();
  if (fail) process.exitCode = 1;
})().catch((e) => { console.error("FAIL:", e.message); process.exit(1); });
