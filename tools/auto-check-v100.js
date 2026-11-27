/* v0.10.0 自动化验收：英语五六年级词库（8 册可切换 + 报默取词）
   前置：开发者工具自动化端口 9420 已开
   注意：本脚本不写 storage，只读页面与词库，无数据污染风险 */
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

  /* ---------- 1. 词库层：8 册 ---------- */
  console.log("\n[1] 词库层 8 册");
  const lib = await mp.evaluate(() => {
    const e = require("data/vocab/english/index.js");
    return e.listBooks().map((b) => {
      const db = e.getBook(b.grade, b.term).db;
      return {
        key: b.key,
        label: b.label,
        units: db.units.length,
        words: db.units.reduce((a, u) => a + (u.words || []).length, 0),
        firstWord: (db.units[0].words[0] || {}).en,
      };
    });
  });
  ok("8 册可枚举", lib.length === 8, JSON.stringify(lib.map((b) => b.key)));
  const byKey = Object.fromEntries(lib.map((b) => [b.key, b]));
  ok("五上 6 单元 123 词", byKey["5-1"].units === 6 && byKey["5-1"].words === 123, JSON.stringify(byKey["5-1"]));
  ok("五下 6 单元 155 词", byKey["5-2"].units === 6 && byKey["5-2"].words === 155, JSON.stringify(byKey["5-2"]));
  ok("六上 6 单元 151 词", byKey["6-1"].units === 6 && byKey["6-1"].words === 151, JSON.stringify(byKey["6-1"]));
  ok("六下 4 单元 90 词", byKey["6-2"].units === 4 && byKey["6-2"].words === 90, JSON.stringify(byKey["6-2"]));
  ok("五上首词 old", byKey["5-1"].firstWord === "old", byKey["5-1"].firstWord);
  ok("六下首词 younger", byKey["6-2"].firstWord === "younger", byKey["6-2"].firstWord);

  /* ---------- 2. 英语页：册切换可见 8 个按钮 ---------- */
  console.log("\n[2] 英语页册切换");
  await mp.reLaunch("/pages/english/english");
  await wait(600);
  let r = await mp.evaluate(() => {
    const p = getCurrentPages().pop();
    return {
      books: p.data.books.map((b) => b.key),
      defaultBook: p.data.bookKey,
      bookLabel: p.data.bookLabel,
      units: p.data.units.length,
    };
  });
  ok("页面显示 8 册", r.books.length === 8, JSON.stringify(r.books));
  ok("默认三上", r.defaultBook === "3-1" && r.units === 6, JSON.stringify(r));

  // 切到五下
  await mp.evaluate(() => {
    const p = getCurrentPages().pop();
    p.onPickBook({ currentTarget: { dataset: { key: "5-2" } } });
  });
  await wait(200);
  r = await mp.evaluate(() => {
    const p = getCurrentPages().pop();
    return { bookKey: p.data.bookKey, units: p.data.units.length, unitTitle: p.data.unitTitle };
  });
  ok("切五下 6 单元", r.bookKey === "5-2" && r.units === 6, JSON.stringify(r));

  // 切六下（4 单元）
  await mp.evaluate(() => {
    const p = getCurrentPages().pop();
    p.onPickBook({ currentTarget: { dataset: { key: "6-2" } } });
  });
  await wait(200);
  r = await mp.evaluate(() => {
    const p = getCurrentPages().pop();
    return { bookKey: p.data.bookKey, units: p.data.units.length };
  });
  ok("切六下 4 单元", r.bookKey === "6-2" && r.units === 4, JSON.stringify(r));

  /* ---------- 3. 报默页：五六年级取词 ---------- */
  console.log("\n[3] 报默取词");
  await mp.reLaunch("/pages/english-dictation/english-dictation?grade=5&term=2&unit=1");
  await wait(600);
  r = await mp.evaluate(() => {
    const p = getCurrentPages().pop();
    return {
      title: p.data.unitTitle,
      count: p.data.words.length,
      first: p.data.words[0],
    };
  });
  ok("五下 U1 报默 36 词", r.count === 36 && r.first.en === "eat breakfast", JSON.stringify(r));

  await mp.reLaunch("/pages/english-dictation/english-dictation?grade=6&term=2&unit=4");
  await wait(500);
  r = await mp.evaluate(() => {
    const p = getCurrentPages().pop();
    return { title: p.data.unitTitle, count: p.data.words.length, first: p.data.words[0] };
  });
  ok("六下 U4 报默 22 词", r.count === 22 && r.first.en === "dining hall", JSON.stringify(r));

  console.log(`\n=== 结果：${pass} PASS / ${fail} FAIL ===`);
  await mp.disconnect();
  process.exit(fail ? 1 : 0);
})().catch((e) => {
  console.error("验收异常:", e.message);
  process.exit(1);
});
