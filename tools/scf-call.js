/* 腾讯云 SCF API 通用调用（TC3 签名已验证）
   用法: node scf-call.js <Action> <Version> <Region> '<json-params>'
   密钥读 cloudfunctions/ai/secret.json */
const crypto = require("crypto");
const https = require("https");
const fs = require("fs");
const path = require("path");

const [, , action, version = "2018-04-16", region = "", paramsJson = "{}"] = process.argv;
const s = JSON.parse(fs.readFileSync(path.join(__dirname, "../cloudfunctions/ai/secret.json"), "utf8"));
const ID = s.secretId, KEY = s.secretKey;
const host = "scf.tencentcloudapi.com";
const payload = JSON.stringify(JSON.parse(paramsJson));
const ts = Math.floor(Date.now() / 1000);
const date = new Date(ts * 1000).toISOString().slice(0, 10);

const canonical =
  "POST\n/\n\n" +
  `content-type:application/json\nhost:${host}\nx-tc-action:${action.toLowerCase()}\n` +
  "\n" +
  `content-type;host;x-tc-action\n${crypto.createHash("sha256").update(payload).digest("hex")}`;
const sts =
  `TC3-HMAC-SHA256\n${ts}\n${date}/scf/tc3_request\n` +
  crypto.createHash("sha256").update(canonical).digest("hex");
const kd = crypto.createHmac("sha256", "TC3" + KEY).update(date).digest();
const ks = crypto.createHmac("sha256", kd).update("scf").digest();
const sig = crypto.createHmac("sha256", ks).update(sts).digest("hex");

const headers = {
  "Content-Type": "application/json",
  Host: host,
  "X-TC-Action": action,
  "X-TC-Version": version,
  "X-TC-Timestamp": String(ts),
  Authorization:
    `TC3-HMAC-SHA256 Credential=${ID}/${date}/scf/tc3_request, ` +
    `SignedHeaders=content-type;host;x-tc-action, Signature=${sig}`,
};
if (region) headers["X-TC-Region"] = region;

const req = https.request(`https://${host}/`, { method: "POST", headers }, (res) => {
  let b = "";
  res.on("data", (c) => (b += c));
  res.on("end", () => console.log(res.statusCode, b));
});
req.on("error", (e) => { console.error("ERR", e.message); process.exit(1); });
req.write(payload);
req.end();
