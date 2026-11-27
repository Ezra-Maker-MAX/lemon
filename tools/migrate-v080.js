/* v0.8.0 数据迁移（一次性）
   1) 清理自动化验收注入的测试错词（云端污染）
   2) wrong_book 加 review_stage / due_at 两列，供艾宾浩斯复习进度云同步
   用法: node tools/migrate-v080.js  （可重复执行，幂等） */
const path = require("path");
const config = require(path.join(__dirname, "../miniprogram/config/config"));
const https = require("https");

const URL = `https://${config.turso.host}/v2/pipeline`;
const TEST_WORDS = ["旧数据词", "未来词", "到期词"];

function pipeline(stmts) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify({
      requests: [
        ...stmts.map((sql) => ({ type: "execute", stmt: { sql } })),
        { type: "close" },
      ],
    });
    const req = https.request(
      URL,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${config.turso.token}`,
        },
        timeout: 15000,
      },
      (res) => {
        let buf = "";
        res.on("data", (c) => (buf += c));
        res.on("end", () => {
          try {
            const data = JSON.parse(buf);
            resolve(data.results);
          } catch (e) { reject(e); }
        });
      }
    );
    req.on("error", reject);
    req.on("timeout", () => req.destroy(new Error("timeout")));
    req.write(body);
    req.end();
  });
}

(async () => {
  // 1) 清理测试污染
  const esc = TEST_WORDS.map((w) => "'" + w.replace(/'/g, "''") + "'").join(",");
  const del = await pipeline([`DELETE FROM wrong_book WHERE word IN (${esc})`]);
  console.log("清理测试错词:", del[0].type === "ok" ? "OK" : JSON.stringify(del[0]));

  // 2) 加列（SQLite 不支持 IF NOT EXISTS for ALTER，用 PRAGMA 检查幂等）
  const cols = await pipeline(["PRAGMA table_info(wrong_book)"]);
  if (cols[0].type !== "ok") throw new Error("PRAGMA failed: " + JSON.stringify(cols[0]));
  const result = cols[0].response.result;
  const names = result.rows.map((row) => row[1].value || row[1]);
  console.log("现有列:", names.join(", "));

  const alters = [];
  if (!names.includes("review_stage")) alters.push("ALTER TABLE wrong_book ADD COLUMN review_stage INTEGER DEFAULT 0");
  if (!names.includes("due_at")) alters.push("ALTER TABLE wrong_book ADD COLUMN due_at TEXT DEFAULT ''");
  if (alters.length) {
    const r = await pipeline(alters);
    r.forEach((x, i) => console.log("加列", alters[i].match(/ADD COLUMN (\w+)/)[1], ":", x.type === "ok" ? "OK" : JSON.stringify(x)));
  } else {
    console.log("两列已存在，跳过");
  }

  const verify = await pipeline(["SELECT COUNT(*) AS n FROM wrong_book", "PRAGMA table_info(wrong_book)"]);
  console.log("迁移后 wrong_book 行数:", verify[0].response.result.rows[0][0].value);
  const r2 = verify[1].response.result;
  console.log("迁移后列:", r2.rows.map((row) => row[1].value || row[1]).join(", "));
})().catch((e) => { console.error("FAIL:", e.message); process.exit(1); });
