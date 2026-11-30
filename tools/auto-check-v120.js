/* v0.12.0 自动化验收：视频精听（功能 1 全量）
   覆盖：页面加载 / 倍速档位 / A-B 复读与单句循环 / SRT 导入解析 /
   点句跳转 / 点词释义入错词本 / 字幕持久化 / 无运行时异常。
   视频源用假路径（自动化环境无法选真视频），只验控制逻辑与数据层。 */
const automator = require("miniprogram-automator");

const results = [];
function ok(name, pass, detail) {
  results.push({ name, pass, detail });
  console.log((pass ? "PASS" : "FAIL") + " | " + name + (detail ? " | " + detail : ""));
}

const SRT = `1
00:00:01,000 --> 00:00:03,000
Hello, how are you?

2
00:00:04,000 --> 00:00:06,000
I am fine, thank you.

3
00:00:07,000 --> 00:00:10,000
See you tomorrow!
`;

(async () => {
  const mp = await automator.connect({ wsEndpoint: "ws://127.0.0.1:9421" });
  const errors = [];
  mp.on("console", (m) => {
    if (m.type === "error" || (m.text && /Error|error/.test(m.text))) errors.push(m.text);
  });

  // 0) 清理上轮残留，保证可重复运行
  await mp.evaluate(() => {
    ["listen_srt", "listen_rate", "listen_loop", "wrong_book_en"].forEach((k) => wx.removeStorageSync(k));
  });

  // 1) 页面加载
  await mp.reLaunch("/pages/listen/listen");
  await new Promise((r) => setTimeout(r, 600));
  const p = await mp.evaluate(() => {
    const pg = getCurrentPages().pop();
    return { route: pg.route, rates: pg.data.rates, rate: pg.data.rate, hasVideo: pg.data.hasVideo };
  });
  ok("精听页加载", p.route === "pages/listen/listen", p.route);
  ok("5 档倍速", p.rates.length === 5 && p.rates.indexOf(1) >= 0, JSON.stringify(p.rates));
  ok("默认 1x", p.rate === 1, String(p.rate));

  // 2) 字幕导入与解析
  await mp.evaluate((srt) => {
    const pg = getCurrentPages().pop();
    pg.setData({ showImport: true });
    pg.applySubtitle(srt);
  }, SRT);
  await new Promise((r) => setTimeout(r, 150));
  const sub = await mp.evaluate(() => {
    const pg = getCurrentPages().pop();
    return {
      count: pg.data.lines.length,
      first: pg.data.lines[0] && pg.data.lines[0].text,
      last: pg.data.lines[2] && pg.data.lines[2].text,
      timeFmt: pg.data.lines[0] && pg.data.lines[0].timeFmt,
      tokens: pg.data.lines[0] && pg.data.lines[0].tokens.filter((t) => t.w).length,
      saved: wx.getStorageSync("listen_srt") ? true : false,
    };
  });
  ok("SRT 解析 3 句", sub.count === 3, "实际 " + sub.count);
  ok("首句文本正确", sub.first === "Hello, how are you?", sub.first);
  ok("句时间显示", sub.timeFmt === "00:01", sub.timeFmt);
  ok("可点词切分", sub.tokens === 4, "实际 " + sub.tokens);
  ok("字幕持久化", sub.saved);

  // 3) 当前句高亮（timeupdate 驱动）
  await mp.evaluate(() => {
    const pg = getCurrentPages().pop();
    pg.videoCtx = { seek() {}, play() {}, pause() {}, playbackRate() {} };
    pg.onTimeUpdate({ detail: { currentTime: 5 } });
  });
  await new Promise((r) => setTimeout(r, 150));
  const hi = await mp.evaluate(() => {
    const pg = getCurrentPages().pop();
    return { idx: pg.data.activeIdx, text: pg.data.currentText, fmt: pg.data.currentTimeFmt };
  });
  ok("当前句高亮", hi.idx === 1 && hi.text === "I am fine, thank you.", JSON.stringify(hi));
  ok("播放时间显示", hi.fmt === "00:05", hi.fmt);

  // 4) A-B 复读与单句循环开关
  const ab = await mp.evaluate(() => {
    const pg = getCurrentPages().pop();
    pg.setData({ currentTime: 1 });
    pg.setA();
    pg.setData({ currentTime: 8 });
    pg.setB();
    pg.toggleAB();
    return { a: pg.data.abA, b: pg.data.abB, on: pg.data.abOn, af: pg.data.abAFmt, bf: pg.data.abBFmt };
  });
  ok("A-B 点设置", ab.a === 1 && ab.b === 8, JSON.stringify(ab));
  ok("A-B 循环开启", ab.on === true);
  ok("A-B 时间显示", ab.af === "00:01" && ab.bf === "00:08", ab.af + "/" + ab.bf);

  const loop = await mp.evaluate(() => {
    const pg = getCurrentPages().pop();
    pg.toggleLoop();
    return { loop: pg.data.loopOne, abOn: pg.data.abOn, saved: wx.getStorageSync("listen_loop") };
  });
  ok("单句循环互斥 A-B", loop.loop === true && loop.abOn === false, JSON.stringify(loop));
  ok("单句循环持久化", loop.saved === true);

  // 5) 倍速切换
  const rate = await mp.evaluate(() => {
    const pg = getCurrentPages().pop();
    pg.setRate({ currentTarget: { dataset: { i: 4 } } });
    return { rate: pg.data.rate, saved: wx.getStorageSync("listen_rate") };
  });
  ok("倍速切 2x", rate.rate === 2, String(rate.rate));
  ok("倍速持久化", rate.saved === 2);

  // 6) 点词释义入错词本（mock 云函数，避开 429）
  const wordFlow = await mp.evaluate(() => {
    const pg = getCurrentPages().pop();
    pg.onWordTap({ currentTarget: { dataset: { w: "hello" } } });
    return { busy: pg.data.wordCard.busy, word: pg.data.wordCard.word };
  });
  ok("点词弹卡", wordFlow.busy === true && wordFlow.word === "hello", JSON.stringify(wordFlow));

  // 直接喂数据模拟云函数成功，验入池
  const added = await mp.evaluate(() => {
    const pg = getCurrentPages().pop();
    pg.setData({
      wordCard: { word: "hello", phonetic: "/həˈləʊ/", meanings: ["你好"], example: "Hello!", busy: false, added: false },
    });
    pg.addWord();
    // 从页面模块实例拿 store（evaluate 环境 require 不支持绝对路径）
    const pool = wx.getStorageSync("wrong_book_en") || [];
    return {
      added: pg.data.wordCard.added,
      inPool: pool.some((x) => x.en === "hello"),
    };
  });
  ok("加入错词本", added.inPool === true && added.added === true, JSON.stringify(added));

  // 7) 无运行时异常
  const realErrors = errors.filter((e) => !/NO_KEY|LLM_ERROR|cloud|429/.test(e));
  ok("无运行时异常", realErrors.length === 0, realErrors.slice(0, 2).join(" | "));

  await mp.disconnect();
  const pass = results.filter((r) => r.pass).length;
  console.log("\n=== " + pass + "/" + results.length + " PASS ===");
  process.exit(pass === results.length ? 0 : 1);
})().catch((e) => {
  console.error("验收脚本异常:", e.message);
  process.exit(1);
});
