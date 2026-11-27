/* v0.9.0 自动化验收：练习单批量 / 英语错词间隔重复 / 分科统计页
   前置：开发者工具自动化端口 9420 已开，miniprogram-automator 已装 */
const automator = require("miniprogram-automator");

const WS = "ws://127.0.0.1:9420";
let pass = 0, fail = 0;
function ok(label, cond, extra) {
  if (cond) { pass++; console.log(`  PASS ${label}`, extra || ""); }
  else { fail++; console.log(`  FAIL ${label}`, extra || ""); }
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const mp = await automator.connect({ wsEndpoint: WS });
  console.log("连接开发者工具成功");

  /* ---------- 1. 练习单多选批量 ---------- */
  console.log("\n[1] 练习单多选批量");
  await mp.reLaunch("/pages/index/index");
  await wait(500);
  await mp.reLaunch("/pages/sheet/sheet");
  await wait(600);
  // 默认选 1 个单元；再选第 2 个
  let r = await mp.evaluate(() => {
    const p = getCurrentPages().pop();
    return { count: p.data.selectedCount, units: p.data.units.length };
  });
  ok("默认选中 1 单元", r.count === 1, JSON.stringify(r));

  await mp.evaluate(() => {
    const p = getCurrentPages().pop();
    p.onPickUnit({ currentTarget: { dataset: { unit: 2 } } });
  });
  await wait(200);
  r = await mp.evaluate(() => {
    const p = getCurrentPages().pop();
    return { count: p.data.selectedCount, selected: p.data.units.filter((u) => u.selected).map((u) => u.unit) };
  });
  ok("可多选单元", r.count === 2 && r.selected.includes(1) && r.selected.includes(2), JSON.stringify(r));

  await mp.evaluate(() => getCurrentPages().pop().onGenerate());
  await wait(300);
  r = await mp.evaluate(() => {
    const p = getCurrentPages().pop();
    return {
      phase: p.data.phase,
      sheets: p.data.sheets.length,
      rows: p.data.rows.length,
      titles: p.data.sheets.map((s) => s.unitTitle),
    };
  });
  ok("批量生成 2 张", r.phase === "sheet" && r.sheets === 2, JSON.stringify(r));
  ok("每张有词行", r.rows > 0, JSON.stringify(r));

  // 翻页
  await mp.evaluate(() => getCurrentPages().pop().onPage({ currentTarget: { dataset: { step: 1 } } }));
  await wait(200);
  r = await mp.evaluate(() => {
    const p = getCurrentPages().pop();
    return { idx: p.data.sheetIndex, rows: p.data.rows.length };
  });
  ok("翻页到第 2 张", r.idx === 1 && r.rows > 0, JSON.stringify(r));

  /* ---------- 2. 英语错词间隔重复 ---------- */
  console.log("\n[2] 英语错词间隔重复");
  // 清理测试残留 + 注入 3 个样本（到期/未来/旧数据）
  await mp.evaluate(() => {
    wx.setStorageSync("wrong_book_en", [
      { en: "dueword", zh: "到期", wrongCount: 2, stage: 0, dueAt: new Date(Date.now() - 86400e3).toISOString(), mastered: false },
      { en: "futureword", zh: "未到期", wrongCount: 1, stage: 2, dueAt: new Date(Date.now() + 4 * 86400e3).toISOString(), mastered: false },
      { en: "oldword", zh: "旧数据", wrongCount: 1, okStreak: 2 },
    ]);
  });
  await wait(200);
  r = await mp.evaluate(() => {
    const s = require("utils/store.js");
    return {
      due: s.getEnDueWrongBook().map((x) => x.en),
      pool: s.getEnWrongBook().map((x) => x.en),
    };
  });
  ok("到期筛选含到期词+旧数据", r.due.includes("dueword") && r.due.includes("oldword") && !r.due.includes("futureword"), JSON.stringify(r));

  // 答对推进 stage
  r = await mp.evaluate(() => {
    const s = require("utils/store.js");
    s.updateEnWrongBook({ en: "dueword", zh: "到期" }, true);
    const w = wx.getStorageSync("wrong_book_en").find((x) => x.en === "dueword");
    return { stage: w.stage, dueInDays: Math.round((new Date(w.dueAt) - Date.now()) / 86400e3) };
  });
  ok("答对 stage 0→1 且 due 顺延 2 天", r.stage === 1 && r.dueInDays === 2, JSON.stringify(r));

  // 答错归零
  r = await mp.evaluate(() => {
    const s = require("utils/store.js");
    s.updateEnWrongBook({ en: "dueword", zh: "到期" }, false);
    const w = wx.getStorageSync("wrong_book_en").find((x) => x.en === "dueword");
    return { stage: w.stage, wrongCount: w.wrongCount };
  });
  ok("答错 stage 归零", r.stage === 0 && r.wrongCount === 3, JSON.stringify(r));

  // review 页取词：到期优先
  await mp.reLaunch("/pages/english-dictation/english-dictation?mode=review");
  await wait(500);
  r = await mp.evaluate(() => {
    const p = getCurrentPages().pop();
    return { words: p.data.words.map((w) => w.en), title: p.data.unitTitle };
  });
  ok("错词复习页加载到期词", r.words.includes("dueword") || r.words.includes("oldword"), JSON.stringify(r));

  /* ---------- 3. 分科统计页 ---------- */
  console.log("\n[3] 分科统计页");
  await mp.evaluate(() => {
    wx.setStorageSync("dictation_sessions", [
      { date: new Date().toISOString(), mode: "voice", total: 10, correct: 9 },
      { date: new Date(Date.now() - 86400e3).toISOString(), mode: "english", total: 10, correct: 8 },
    ]);
  });
  await mp.reLaunch("/pages/stats/stats");
  await wait(500);
  r = await mp.evaluate(() => {
    const p = getCurrentPages().pop();
    return {
      streak: p.data.streak,
      cnPct: p.data.subject.chinese.pct,
      enPct: p.data.subject.english.pct,
      cnDays: p.data.cn.days.length,
      enDays: p.data.en.days.length,
      tab: p.data.tab,
    };
  });
  ok("统计页加载+连续天数", r.streak >= 2, JSON.stringify(r));
  ok("分科正确率", r.cnPct === 90 && r.enPct === 80, JSON.stringify(r));
  ok("近7天柱状数据", r.cnDays === 7 && r.enDays === 7, JSON.stringify(r));

  // 切英语 tab
  await mp.evaluate(() => getCurrentPages().pop().onTab({ currentTarget: { dataset: { tab: "en" } } }));
  await wait(150);
  r = await mp.evaluate(() => ({ tab: getCurrentPages().pop().data.tab }));
  ok("切英语 tab", r.tab === "en", JSON.stringify(r));

  /* ---------- 清理测试数据 ---------- */
  await mp.evaluate(() => {
    wx.removeStorageSync("wrong_book_en");
    wx.removeStorageSync("dictation_sessions");
    wx.setStorageSync("profile", { grade: 3, term: 1, version: "人教版" });
  });
  console.log("\n测试数据已清理");

  console.log(`\n=== 结果：${pass} PASS / ${fail} FAIL ===`);
  await mp.disconnect();
  process.exit(fail ? 1 : 0);
})().catch((e) => {
  console.error("验收异常:", e.message);
  process.exit(1);
});
