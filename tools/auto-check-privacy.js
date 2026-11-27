/* v0.6.0 深度验收：真实触发隐私接口，验证 __usePrivacyCheck__ 开启后兜底生效、不崩溃
   开发者工具模拟器：chooseMedia/saveImageToPhotosAlbum 在无授权时会 fail
   运行：node tools/auto-check-privacy.js */
const automator = require("miniprogram-automator");
let pass = 0, fail = 0;
const ok = (name, cond, extra) => {
  console.log((cond ? "✅" : "❌") + " " + name + (extra ? "  → " + extra : ""));
  cond ? pass++ : fail++;
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const mp = await automator.connect({ wsEndpoint: "ws://127.0.0.1:9420" });
  console.log("已连接");
  const errors = [];
  mp.on("exception", (e) => errors.push((e.message || "").slice(0, 160)));

  // 1) 直接调用 chooseMedia（相机接口）：应被拒绝或需要授权，不应抛未捕获异常
  await mp.reLaunch("/pages/photo-check/photo-check");
  await wait(700);
  const cam = await mp.evaluate(() =>
    new Promise((resolve) => {
      let settled = false;
      const done = (r) => { if (!settled) { settled = true; resolve(r); } };
      try {
        wx.chooseMedia({
          count: 1, mediaType: ["image"], sourceType: ["camera"],
          success: () => done("success"),
          fail: (e) => done("fail:" + String((e && e.errMsg) || "").slice(0, 60)),
        });
        setTimeout(() => done("timeout"), 3000);
      } catch (e) { done("throw:" + String(e.message || e).slice(0, 60)); }
    })
  );
  ok("chooseMedia 不抛未捕获异常", !String(cam).startsWith("throw:"), String(cam));

  // 2) 直接调用 saveImageToPhotosAlbum（相册写接口）：应 fail，不应崩溃
  await mp.reLaunch("/pages/sheet/sheet");
  await wait(700);
  const alb = await mp.evaluate(() =>
    new Promise((resolve) => {
      let settled = false;
      const done = (r) => { if (!settled) { settled = true; resolve(r); } };
      try {
        wx.saveImageToPhotosAlbum({
          filePath: "/nonexistent-test.png",
          success: () => done("success"),
          fail: (e) => done("fail:" + String((e && e.errMsg) || "").slice(0, 60)),
        });
        setTimeout(() => done("timeout"), 3000);
      } catch (e) { done("throw:" + String(e.message || e).slice(0, 60)); }
    })
  );
  ok("saveImageToPhotosAlbum 不抛未捕获异常", !String(alb).startsWith("throw:"), String(alb));

  // 3) 页面内 onTake 点击：触发我的兜底，不应抛异常
  await mp.reLaunch("/pages/photo-check/photo-check");
  await wait(700);
  const onTake = await mp.evaluate(() => {
    const p = getCurrentPages().pop();
    try {
      p.onTake();
      return "called";
    } catch (e) { return "throw:" + String(e.message || e).slice(0, 80); }
  });
  ok("onTake() 调用兜底无异常", !String(onTake).startsWith("throw:"), String(onTake));

  await wait(1000);
  ok("无未捕获运行时异常", errors.length === 0, errors.slice(0, 5).join(" | "));

  console.log("\n隐私接口深度验收: " + pass + " PASS / " + fail + " FAIL");
  await mp.disconnect();
  if (fail) process.exitCode = 1;
})().catch((e) => { console.error("FAIL:", e.message); process.exit(1); });
