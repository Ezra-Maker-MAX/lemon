/* 用已验证的签名逻辑调用 ListFunctions，扫描 region 找云开发环境 namespace */
const crypto = require("crypto");
const https = require("https");
const fs = require("fs");

const secret = JSON.parse(fs.readFileSync(__dirname + "/../cloudfunctions/ai/secret.json", "utf8"));
const SECRET_ID = secret.id || secret.secretId;
const SECRET_KEY = secret.key || secret.secretKey;

function call(region, params) {
  return new Promise((resolve) => {
    const payload = JSON.stringify(params);
    const service = "scf";
    const host = "scf.tencentcloudapi.com";
    const timestamp = Math.floor(Date.now() / 1000);
    const date = new Date(timestamp * 1000).toISOString().slice(0, 10);

    const canonicalRequest =
      "POST\n/\n\n" +
      `content-type:application/json\nhost:${host}\nx-tc-action:listfunctions\n` +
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
      "X-TC-Action": "ListFunctions",
      "X-TC-Version": "2018-04-16",
      "X-TC-Timestamp": String(timestamp),
      "X-TC-Region": region,
      Authorization:
        `TC3-HMAC-SHA256 Credential=${SECRET_ID}/${date}/${service}/tc3_request, ` +
        `SignedHeaders=content-type;host;x-tc-action, Signature=${signature}`,
    };
    const req = https.request(`https://${host}/`, { method: "POST", headers }, (res) => {
      let b = "";
      res.on("data", (c) => (b += c));
      res.on("end", () => resolve(b.slice(0, 400)));
    });
    req.on("error", (e) => resolve("ERR " + e.message));
    req.write(payload);
    req.end();
  });
}

(async () => {
  const ENV_ID = "crescent-d4gha883o5b8b6995";
  for (const rg of ["ap-shanghai", "ap-guangzhou", "ap-nanjing", "ap-beijing"]) {
    const r = await call(rg, { Namespace: ENV_ID, Limit: 3 });
    console.log(rg, "→", r.replace(/\s+/g, " ").slice(0, 300));
  }
})();
