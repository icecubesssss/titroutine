#!/usr/bin/env python3
"""Thợ Gemini: chạy hàng đợi việc bằng Antigravity CLI (agy).

Rút gọn từ giaoanMathtech/scripts/gemini/tho.py. Cách dùng: docs/goi-agent.md.

  python3 scripts/gemini/tho.py --song-song 3        # chạy hết hàng đợi
  python3 scripts/gemini/tho.py --mot <id>           # chạy một việc
  python3 scripts/gemini/tho.py --thu                # chỉ in ra, không gọi

Một việc = .gemini-tho/hang-doi/<id>.json:
  {"id": "...", "model": "gemini-4-hydrogen-high", "prompt": "...",
   "files": ["apps/web/src/lib/goals.ts"], "timeout": 900}

Thợ chạy trong thư mục tạm CHỈ có các file được giao và không được cấp thêm quyền,
nên không đụng vào repo. File thợ viết nằm ở .gemini-tho/xong/<id>/, chờ soát rồi
mới chép vào mã nguồn.
"""
from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
GOC = REPO / ".gemini-tho"
HANG_DOI, XONG, LOI = GOC / "hang-doi", GOC / "xong", GOC / "loi"
AGY = Path(os.environ.get("AGY", Path.home() / ".gemini/bin/agy"))
MO_HINH = "gemini-4-hydrogen-high"
CAM = (".env", "secret", "credential", "token", ".pem", ".key")

SCHEMA = {
    "type": "object",
    "properties": {
        "files": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {"path": {"type": "string"}, "content": {"type": "string"}},
                "required": ["path", "content"],
            },
        },
        "notes": {"type": "string"},
    },
    "required": ["files", "notes"],
}


def boc_json(text: str):
    """Kết quả nằm trong vỏ {"structured_output" | "response"} của agy."""
    try:
        vo = json.loads(text)
    except json.JSONDecodeError:
        return None
    kq = vo.get("structured_output") or vo.get("response") if isinstance(vo, dict) else None
    if isinstance(kq, str):
        a, b = kq.find("{"), kq.rfind("}")
        try:
            kq = json.loads(kq[a : b + 1])
        except json.JSONDecodeError:
            return None
    return kq if isinstance(kq, dict) and isinstance(kq.get("files"), list) else None


def chay(duong_dan: Path, thu: bool) -> bool:
    viec = json.loads(duong_dan.read_text())
    ma, model, gio = viec["id"], viec.get("model", MO_HINH), int(viec.get("timeout", 900))
    files = [REPO / f for f in viec.get("files", [])]
    for f in files:
        if any(c in f.name.lower() for c in CAM):
            print(f"   ! {ma}: không giao file nhạy cảm {f.name}", file=sys.stderr)
            return False
    if thu:
        print(f"{ma}: {model}, {len(files)} file, tối đa {gio}s")
        return True
    # Nhúng thẳng nội dung file: chế độ không tương tác từ chối mọi quyền cần hỏi.
    prompt = viec["prompt"].rstrip() + "\n\nREFERENCE FILES:\n" + "\n".join(
        f"\n=== {f.relative_to(REPO)} ===\n{f.read_text()}" for f in files
    )
    prompt += "\n\nDo not use any tools. Return the files as structured output: files[{path, content}] and notes."
    wd = Path(tempfile.mkdtemp(prefix=f"tho-{ma}-"))
    lenh = [str(AGY), "-p", prompt, "--model", model, "--sandbox", "--output-format", "json",
            "--json-schema", json.dumps(SCHEMA), "--print-timeout", f"{gio}s", "--disable-slash-commands"]
    t0 = time.time()
    print(f"→ {ma} ({model}) …", flush=True)
    try:
        r = subprocess.run(lenh, cwd=wd, capture_output=True, text=True, timeout=gio + 60)
        out, err = r.stdout, r.stderr
    except subprocess.TimeoutExpired:
        out, err = "", "TIMEOUT"
    finally:
        shutil.rmtree(wd, ignore_errors=True)
    kq, giay = boc_json(out), round(time.time() - t0)
    if kq is None:
        (LOI / f"{ma}.txt").write_text(f"{err[-5000:]}\n---\n{out[-50000:]}")
        print(f"   LỖI {ma} sau {giay}s → .gemini-tho/loi/{ma}.txt", flush=True)
        return False
    dich = (XONG / ma).resolve()
    shutil.rmtree(dich, ignore_errors=True)
    for f in kq["files"]:
        p = (dich / f["path"]).resolve()
        if not p.is_relative_to(dich):
            print(f"   ! bỏ qua đường dẫn lạ: {f['path']}", file=sys.stderr)
            continue
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(f["content"])
    dich.mkdir(parents=True, exist_ok=True)
    (dich / "NOTES.md").write_text(kq.get("notes", ""))
    duong_dan.rename(duong_dan.with_suffix(".json.da-chay"))
    print(f"   OK {ma} sau {giay}s: {len(kq['files'])} file → .gemini-tho/xong/{ma}/", flush=True)
    return True


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--mot", help="chỉ chạy việc có id này")
    ap.add_argument("--song-song", type=int, default=1, help="số việc chạy cùng lúc")
    ap.add_argument("--thu", action="store_true", help="in ra, không gọi agy")
    a = ap.parse_args()
    for d in (HANG_DOI, XONG, LOI):
        d.mkdir(parents=True, exist_ok=True)
    viec = [p for p in sorted(HANG_DOI.glob("*.json")) if not a.mot or p.stem == a.mot]
    if not viec:
        print("Hàng đợi trống.")
        return 0
    with ThreadPoolExecutor(max(1, a.song_song)) as ex:
        ok = sum(ex.map(lambda p: chay(p, a.thu), viec))
    print(f"Xong {ok}/{len(viec)} việc.")
    return 0 if ok == len(viec) else 1


if __name__ == "__main__":
    sys.exit(main())
