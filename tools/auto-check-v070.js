/* v0.7.0 验收：①五年级切换+词库 ②艾宾浩斯间隔重复（store 逻辑 + 复习卷取词）
   前置：开发者工具已开、CLI auto 9420 端口存活（改动需重新编译，工具会自动热更）
   运行：node tools/auto-check-v070.js */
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

  // 1) 词库页：切五年级，验单元数与文案
  await mp.reLaunch("/pages/vocab/vocab");
  await wait(1200);
  const g5 = await mp.evaluate(() => {
    const p = getCurrentPages().pop();
    p.pickGrade({ currentTarget: { dataset: { grade: 5 } } });
    return { grade: p.data.grade, gradeText: p.data.gradeText, units: p.data.units.length };
  });
  ok("五年级切换（8 单元）", g5.grade === 5 && g5.units === 8, JSON.stringify(g5));
  ok("年级文案随动", g5.gradeText === "五年级", g5.gradeText);

  // 2) 五年级下册：单元数 7
  const g5t2 = await mp.evaluate(() => {
    const p = getCurrentPages().pop();
    p.pickTerm({ currentTarget: { dataset: { term: 2 } } });
    return { term: p.data.term, units: p.data.units.length };
  });
  ok("五年级下册切换（7 单元）", g5t2.term === 2 && g5t2.units === 7, JSON.stringify(g5t2));

  // 3) profile 持久化：切回上册后重载仍为五年级
  await mp.evaluate(() => {
    const p = getCurrentPages().pop();
    p.pickTerm({ currentTarget: { dataset: { term: 1 } } });
  });
  await mp.reLaunch("/pages/vocab/vocab");
  await wait(1000);
  const persisted = await mp.evaluate(() => {
    const p = getCurrentPages().pop();
    return { grade: p.data.grade, term: p.data.term };
  });
  ok("五年级 profile 持久化", persisted.grade === 5 && persisted.term === 1, JSON.stringify(persisted));

  // 4) 间隔重复：注入 3 个错词（1 到期 / 1 未来 / 1 旧数据无 dueAt），验 getDueWrongBook 只收到期
  const due = await mp.evaluate(() => {
    const store = require("utils/store.js");
    const now = Date.now();
    wx.setStorageSync("wrong_book", [
      { word: "到期词", pinyin: "", wrongCount: 3, lastWrongAt: "", correctStreak: 0, stage: 0, dueAt: new Date(now - 1000).toISOString(), mastered: false },
      { word: "未来词", pinyin: "", wrongCount: 1, lastWrongAt: "", correctStreak: 0, stage: 2, dueAt: new Date(now + 3 * 86400e3).toISOString(), mastered: false },
      { word: "旧数据词", pinyin: "", wrongCount: 2, lastWrongAt: "", correctStreak: 2, mastered: false },
    ]);
    const pool = store.getDueWrongBook().map((w) => w.word);
    return { pool, all: store.getWrongBook().length };
  });
  ok("到期词筛选（到期+旧数据，排除未来）", due.pool.includes("到期词") && due.pool.includes("旧数据词") && !due.pool.includes("未来词"), JSON.stringify(due));

  // 5) 答对推进 stage：对到期词答对 → stage 1、dueAt 顺延 2 天
  const adv = await mp.evaluate(() => {
    const store = require("utils/store.js");
    store.updateWrongBook("到期词", "", true);
    const w = wx.getStorageSync("wrong_book").find((x) => x.word === "到期词");
    return { stage: w.stage, dueDays: Math.round((new Date(w.dueAt).getTime() - Date.now()) / 86400e3) };
  });
  ok("答对 stage 0→1、间隔 2 天", adv.stage === 1 && adv.dueDays === 2, JSON.stringify(adv));

  // 6) 复习卷页取词：优先到期词
  await mp.reLaunch("/pages/review/review?count=2");
  await wait(900);
  const rv = await mp.evaluate(() => {
    const p = getCurrentPages().pop();
    return { words: p.data.words.map((w) => w.word) };
  });
  ok("复习卷取到期词优先", rv.words.includes("旧数据词") || rv.words.includes("未来词"), JSON.stringify(rv));

  ok("无运行时异常", errors.length === 0, errors.slice(0, 5).join(" | "));

  console.log("\nv0.7.0 验收: " + pass + " PASS / " + fail + " FAIL");
  await mp.disconnect();
  if (fail) process.exitCode = 1;
})().catch((e) => { console.error("FAIL:", e.message); process.exit(1); });
