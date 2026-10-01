/* 经腾讯云 SCF API 更新云函数超时（微信云开发 CLI 不应用 config.json 的 timeout） */
const crypto = require("crypto");
const https = require("https");
const fs = require("fs");

const secret = JSON.parse(fs.readFileSync(__dirname + "/../cloudfunctions/ai/secret.json", "utf8"));
const SECRET_ID = secret.id || secret.secretId;
const SECRET_KEY = secret.key || secret.secretKey;

const ENV_ID = "crescent-d4gha883o5b8b6995";
const payload = JSON.stringify({
  FunctionName: "ai",
  Namespace: ENV_ID,
  Timeout: 60,
  MemorySize: 256,
});

const service = "scf";
const host = "scf.tencentcloudapi.com";
const version = "2018-04-16";
const timestamp = Math.floor(Date.now() / 1000);
const date = new Date(timestamp * 1000).toISOString().slice(0, 10);

const canonicalRequest =
  "POST\n/\n\n" +
  `content-type:application/json\nhost:${host}\nx-tc-action:updatefunctionconfiguration\n` +
  "\n" +
  `content-type;host;x-tc-action\n${crypto.createHash("sha256").update(payload).digest("hex")}`;

const stringToSign =
  "TC3-HMAC-SHA256\n" + timestamp + "\n" + date + "/" + service + "/tc3_request\n" +
  crypto.createHash("sha256").update(canonicalRequest).digest("hex");

const kDate = crypto.createHmac("sha256", "TC3" + SECRET_KEY).update(date).digest();
const kService = crypto.createHmac("sha256", kDate).update(service).digest();
const kSigning = crypto.createHmac("sha256", kService).update("tc3_request").digest();
const signature = crypto.createHmac("sha256", kSigning).update(stringToSign).digest("hex");

const headers = {
  "Content-Type": "application/json",
  Host: host,
  "X-TC-Action": "UpdateFunctionConfiguration",
  "X-TC-Version": version,
  "X-TC-Timestamp": String(timestamp),
  "X-TC-Region": "ap-shanghai",
  Authorization:
    `TC3-HMAC-SHA256 Credential=${SECRET_ID}/${date}/${service}/tc3_request, ` +
    `SignedHeaders=content-type;host;x-tc-action, Signature=${signature}`,
};

const req = https.request(`https://${host}/`, { method: "POST", headers }, (res) => {
  let b = "";
  res.on("data", (c) => (b += c));
  res.on("end", () => console.log(res.statusCode, b.slice(0, 500)));
});
req.on("error", (e) => { console.error("ERR", e.message); process.exit(1); });
req.write(payload);
req.end();
