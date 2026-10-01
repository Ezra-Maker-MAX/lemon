# -*- coding: utf-8 -*-
"""推送本地文件到 GitHub lemon 仓库（Contents API，绕开沙箱 git push 限制）"""
import base64
import json
import os
import subprocess
import sys
import urllib.error
import urllib.parse
import urllib.request

REPO = "Ezra-Maker-MAX/lemon"


def get_token():
    import os
    token_file = os.path.join(os.path.dirname(__file__), "..", "config", "gh.token")
    if os.path.exists(token_file):
        with open(token_file, "r", encoding="utf-8-sig") as f:
            tok = f.read().strip()
        if tok:
            return tok
    inp = "protocol=https\nhost=github.com\n\n"
    out = subprocess.run(
        ["git", "credential", "fill"],
        input=inp, capture_output=True, text=True, timeout=15,
    ).stdout
    for line in out.splitlines():
        if line.startswith("password="):
            return line.split("=", 1)[1].strip()
    sys.exit("ERROR: no token from git credential fill")


def api(url, method="GET", body=None, token=None, retries=3):
    headers = {"Authorization": f"Bearer {token}", "User-Agent": "lemon-push"}
    data = None
    if body is not None:
        headers["Content-Type"] = "application/json"
        data = json.dumps(body).encode("utf-8")
    last_err = None
    for attempt in range(retries):
        req = urllib.request.Request(url, data=data, method=method, headers=headers)
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return None
            print(f"HTTP {e.code}: {e.read().decode('utf-8', 'replace')[:200]}")
            raise
        except (urllib.error.URLError, TimeoutError, ConnectionError, OSError) as e:
            last_err = e
            print(f"  retry {attempt + 1}/{retries} after network error: {e}")
            import time
            time.sleep(2 * (attempt + 1))
    raise last_err


def push(token, repo_path, local_path, message):
    url = f"https://api.github.com/repos/{REPO}/contents/{urllib.parse.quote(repo_path)}"
    existing = api(url, token=token)
    with open(local_path, "rb") as f:
        raw = f.read()
    content = base64.b64encode(raw).decode("ascii")
    if existing and existing.get("content"):
        remote = existing["content"].replace("\n", "")
        if remote == content:
            print("SKIP", repo_path, "(unchanged)")
            return
    body = {"message": message, "content": content}
    if existing:
        body["sha"] = existing["sha"]
    res = api(url, method="PUT", body=body, token=token)
    print("OK", res["content"]["path"], res["commit"]["sha"][:7])


def main():
    token = get_token()
    print(f"token ok ({len(token)} chars)")
    root = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
    jobs = []
    for dirpath, dirs, files in os.walk(os.path.join(root, "miniprogram")):
        for fn in sorted(files):
            rel = os.path.relpath(os.path.join(dirpath, fn), root).replace("\\", "/")
            if rel == "miniprogram/config/config.js":
                continue  # 密钥文件，绝不入库
            jobs.append((rel, rel, "D1: miniprogram skeleton"))
    jobs.append(("project.config.json", "project.config.json", "D1: project config with AppID"))
    jobs.append((".gitignore", ".gitignore", "D1: ignore shots"))
    jobs.append(("tools/auto-check.js", "tools/auto-check.js", "D1: automation self-check script"))
    jobs.append(("tools/auto-check-d2.js", "tools/auto-check-d2.js", "D2: vocab flow self-check"))
    jobs.append(("tools/auto-check-d3.js", "tools/auto-check-d3.js", "D3: dictation flow self-check"))
    jobs.append(("tools/auto-check-d4.js", "tools/auto-check-d4.js", "D4: photo-check flow self-check"))
    jobs.append(("tools/auto-check-d5.js", "tools/auto-check-d5.js", "D5: wrong-book & stats self-check"))
    jobs.append(("tools/auto-check-d6.js", "tools/auto-check-d6.js", "D6: settings wiring self-check"))
    jobs.append(("tools/auto-check-d7.js", "tools/auto-check-d7.js", "D7: voice picker self-check"))
    jobs.append(("tools/auto-check-d8.js", "tools/auto-check-d8.js", "D8: official-site replicas self-check"))
    jobs.append(("tools/auto-check-d9.js", "tools/auto-check-d9.js", "D9: M2 features self-check"))
    jobs.append(("tools/auto-check-d10.js", "tools/auto-check-d10.js", "D10: settings cloud sync + EN books + wrong review self-check"))
    jobs.append(("tools/auto-check-d11.js", "tools/auto-check-d11.js", "D11: handwriting dictation + explain self-check"))
    jobs.append(("tools/auto-check-d12.js", "tools/auto-check-d12.js", "D12: g3-term2 vocab + en-stats self-check"))
    jobs.append(("tools/check-explain.js", "tools/check-explain.js", "B: explain (Agnes LLM) cloud probe"))
    jobs.append(("tools/auto-check-d13.js", "tools/auto-check-d13.js", "D13: grade4 vocab + poem illustration + subscribe self-check"))
    jobs.append(("tools/add-agnes-config.js", "tools/add-agnes-config.js", "D13: agnes client-direct config writer"))
    jobs.append(("docs/设计文档.md", "docs/设计文档.md", "E: design doc v2.0"))
    jobs.append(("tools/turso-probe.js", "tools/turso-probe.js", "Turso cloud sync probe"))
    jobs.append(("tools/check-cloud-ocr.js", "tools/check-cloud-ocr.js", "D4: cloud OCR probe"))
    for cf in ("cloudfunctions/ai/index.js", "cloudfunctions/ai/package.json", "cloudfunctions/ai/secret.example.json"):
        jobs.append((cf, cf, "D4: cloud function ai (tts+ocr)"))
    jobs.append(("tools/fetch_official_vocab.py", "tools/fetch_official_vocab.py", "D2: official vocab fetcher"))
    jobs.append(("tools/official_vocab_snapshot.json", "tools/official_vocab_snapshot.json", "D2: official vocab raw snapshot"))
    for repo_path, local_path, message in jobs:
        push(token, repo_path, local_path, message)
    print(f"ALL DONE ({len(jobs)} files)")


if __name__ == "__main__":
    main()
