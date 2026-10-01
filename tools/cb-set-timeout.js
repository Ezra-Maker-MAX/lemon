/* 用 CloudBase Manager SDK 更新云函数 ai 的超时到 60s
   （微信开发者工具 CLI 更新部署时不应用 config.json 的 timeout，实测） */
const fs = require("fs");
const path = require("path");
const secret = JSON.parse(
  fs.readFileSync(path.join(__dirname, "../cloudfunctions/ai/secret.json"), "utf8")
);
const CloudBase = require("@cloudbase/manager-node");
const ENV_ID = "crescent-d4gha883o5b8b6995";
const { functions } = new CloudBase({ envId: ENV_ID,
  secretId: secret.secretId,
  secretKey: secret.secretKey,
});

(async () => {
  try {
    const detail = await functions.getFunctionDetail(ENV_ID, "ai");
    console.log("更新前 timeout:", detail.Timeout, "| status:", detail.Status);
    await functions.updateFunctionConfig({ envId: ENV_ID,
      name: "ai",
      timeout: 60,
      envVariables: detail.Environment || {},
    });
    console.log("已提交 timeout=60，等待生效…");
    await new Promise((r) => setTimeout(r, 15000));
    const after = await functions.getFunctionDetail(ENV_ID, "ai");
    console.log("更新后 timeout:", after.Timeout, "| status:", after.Status);
  } catch (e) {
    console.error("FAIL:", e.message);
    process.exit(1);
  }
})();
