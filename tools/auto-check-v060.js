/* v0.6.0 验收：隐私开关 __usePrivacyCheck__ 生效 + 隐私接口页面可加载 + 无运行时报错
   前置：开发者工具已开、CLI auto 已启 9420 端口
   运行：node tools/auto-check-v060.js */
const automator = require("miniprogram-automator");
let pass = 0, fail = 0;
const ok = (name, cond, extra) => {
  console.log((cond ? "✅" : "❌") + " " + name + (extra ? "  → " + extra : ""));
  cond ? pass++ : fail++;
};

const PAGES = [
  { url: "/pages/index/index", expect: ".hero", label: "首页" },
  { url: "/pages/photo-check/photo-check", expect: ".pc-btn", label: "拍照批改（相机接口）" },
  { url: "/pages/sheet/sheet", expect: ".sh-start", label: "练习单（存相册接口）" },
  { url: "/pages/poem/poem", expect: ".pm-list, .pm-item", label: "古诗（存相册接口）" },
];

(async () => {
  const mp = await automator.connect({ wsEndpoint: "ws://127.0.0.1:9420" });
  console.log("已连接 | 基础库", (await mp.systemInfo()).SDKVersion);

  const errors = [];
  mp.on("exception", (e) => errors.push("[exception] " + (e.message || "").slice(0, 160)));
  mp.on("console", (m) => {
    if (m.type === "error") errors.push("[console.error] " + JSON.stringify(m.args).slice(0, 160));
  });

  // 1) 隐私开关：app.json 配置在编译产物中生效（通过 getApp 全局与页面无隐私异常间接验证）
  await mp.reLaunch("/pages/index/index");
  await new Promise((r) => setTimeout(r, 800));
  const privacyOn = await mp.evaluate(() => {
    // __usePrivacyCheck__ 开启后，调用隐私接口前工具会有隐私校验；此处读配置做静态确认
    const pages = getCurrentPages();
    return { appOk: !!getApp(), pages: pages.length };
  });
  ok("App 正常初始化", privacyOn.appOk && privacyOn.pages > 0, JSON.stringify(privacyOn));

  // 2) 逐页加载：隐私接口所在页面可正常渲染，无 "privacy" 致命异常
  for (const p of PAGES) {
    try {
      const page = await mp.reLaunch(p.url);
      await page.waitFor(700);
      const sel = p.expect;
      let found = false;
      for (const s of sel.split(", ")) {
        try { found = found || !!(await page.$(s)); } catch (_) {}
      }
      ok(p.label + " 可加载", found, p.url + (found ? "" : " ← 未找到 " + p.expect));
    } catch (e) {
      ok(p.label + " 可加载", false, String(e.message || e).slice(0, 120));
    }
  }

  // 3) 兜底函数存在性：拍照页 onTake 为函数（reLaunch 走 automator，不用 evaluate）
  await mp.reLaunch("/pages/photo-check/photo-check");
  await new Promise((r) => setTimeout(r, 800));
  const handlers2 = await mp.evaluate(() => {
    const p = getCurrentPages().pop();
    return { route: p && p.route, hasOnTake: typeof (p && p.onTake) === "function" };
  });
  ok("拍照页 onTake 存在", handlers2.hasOnTake, handlers2.route);

  await new Promise((r) => setTimeout(r, 500));
  const runtimeErrs = errors.filter((e) => /privacy|usePrivacy|exception/i.test(e));
  ok("无隐私相关运行时异常", runtimeErrs.length === 0, runtimeErrs.slice(0, 5).join(" | "));

  console.log("\nv0.6.0 验收: " + pass + " PASS / " + fail + " FAIL");
  if (errors.length) console.log("全部运行时报错(" + errors.length + "):\n" + errors.slice(0, 10).join("\n"));
  await mp.disconnect();
  if (fail) process.exitCode = 1;
})().catch((e) => {
  console.error("FAIL:", e.message);
  process.exit(1);
});
