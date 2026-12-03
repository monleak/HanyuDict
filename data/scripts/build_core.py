#!/usr/bin/env python3
"""Build src-tauri/resources/core.sqlite from CVDICT + HSK lists."""

from __future__ import annotations

import json
import re
import sqlite3
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(Path(__file__).resolve().parent))
from en_vi_entries import iter_entries as iter_en_vi
RAW = ROOT / "data" / "raw"
OUT = ROOT / "src-tauri" / "resources" / "core.sqlite"
CVDICT = RAW / "CVDICT.u8"
HSK_DIR = RAW / "hsk"

LINE_RE = re.compile(
    r"^(\S+)\s+(\S+)\s+\[([^\]]*)\]\s+/(.+)/\s*$"
)

TONE_MAP = {
    "a": "āáǎàa",
    "e": "ēéěèe",
    "i": "īíǐìi",
    "o": "ōóǒòo",
    "u": "ūúǔùu",
    "ü": "ǖǘǚǜü",
}


def tone_syllable(raw: str) -> str:
    s = raw.replace("u:", "ü").replace("U:", "Ü")
    m = re.match(r"^([A-Za-züÜ:]+)([1-5])$", s)
    if not m:
        return s
    letters, tone = m.group(1), int(m.group(2))
    if tone == 5:
        return letters
    lower = letters.lower()
    idx = None
    for ch in "aoe":
        pos = lower.find(ch)
        if pos != -1:
            idx = pos
            break
    if idx is None:
        if "ou" in lower:
            idx = lower.find("ou")
        else:
            for i in range(len(lower) - 1, -1, -1):
                if lower[i] in "aiueü":
                    idx = i
                    break
    if idx is None:
        return letters
    vowel = lower[idx]
    if vowel == "v":
        vowel = "ü"
    marked = TONE_MAP[vowel][tone - 1]
    if letters[idx].isupper():
        marked = marked.upper()
    return letters[:idx] + marked + letters[idx + 1 :]


def pinyin_forms(bracket: str) -> tuple[str, str, str]:
    parts = [p for p in bracket.strip().split() if p]
    numbered = " ".join(parts)
    marked = " ".join(tone_syllable(p) for p in parts)
    norm = re.sub(r"[0-9\s·'\-]", "", numbered.lower()).replace("ü", "v").replace("u:", "v")
    return marked, numbered, norm


def load_hsk() -> dict[str, int]:
    mapping: dict[str, int] = {}
    if not HSK_DIR.exists():
        return mapping
    for level in range(1, 7):
        path = HSK_DIR / f"hsk{level}.json"
        if not path.exists():
            continue
        data = json.loads(path.read_text(encoding="utf-8"))
        for item in data:
            simp = item.get("simplified")
            if simp:
                mapping[simp] = min(level, mapping.get(simp, level))
    return mapping


def parse_cvdict(path: Path):
    with path.open(encoding="utf-8") as f:
        for line in f:
            line = line.rstrip("\n")
            if not line or line.startswith("#") or line.startswith("%") or line.startswith("!"):
                continue
            m = LINE_RE.match(line)
            if not m:
                continue
            trad, simp, pinyin, rest = m.groups()
            senses = [s.strip() for s in rest.split("/") if s.strip()]
            senses = [s for s in senses if not s.startswith("LT:")]
            if not senses:
                continue
            yield trad, simp, pinyin, senses


SCHEMA = """
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE packs (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  priority INTEGER NOT NULL DEFAULT 0,
  enabled INTEGER NOT NULL DEFAULT 1,
  imported_at TEXT,
  file_path TEXT,
  entry_count INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE entries (
  id INTEGER PRIMARY KEY,
  simplified TEXT NOT NULL,
  traditional TEXT,
  pinyin TEXT,
  pinyin_num TEXT,
  pinyin_norm TEXT,
  hsk INTEGER,
  radical TEXT,
  pack_id TEXT NOT NULL DEFAULT 'core' REFERENCES packs(id)
);

CREATE TABLE senses (
  id INTEGER PRIMARY KEY,
  entry_id INTEGER NOT NULL REFERENCES entries(id) ON DELETE CASCADE,
  gloss_vi TEXT NOT NULL,
  source TEXT,
  ord INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE examples (
  id INTEGER PRIMARY KEY,
  entry_id INTEGER NOT NULL REFERENCES entries(id) ON DELETE CASCADE,
  zh TEXT,
  vi TEXT,
  source TEXT
);

CREATE TABLE meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE history (
  id INTEGER PRIMARY KEY,
  query TEXT NOT NULL,
  entry_id INTEGER,
  looked_up_at TEXT NOT NULL
);

CREATE TABLE favorites (
  entry_id INTEGER PRIMARY KEY REFERENCES entries(id) ON DELETE CASCADE,
  saved_at TEXT NOT NULL
);

CREATE TABLE reviews (
  entry_id INTEGER PRIMARY KEY REFERENCES entries(id) ON DELETE CASCADE,
  ease REAL NOT NULL DEFAULT 2.5,
  interval_days INTEGER NOT NULL DEFAULT 0,
  reps INTEGER NOT NULL DEFAULT 0,
  lapses INTEGER NOT NULL DEFAULT 0,
  due_at TEXT NOT NULL,
  last_reviewed_at TEXT
);

CREATE INDEX idx_entries_simp ON entries(simplified);
CREATE INDEX idx_entries_simp_nocase ON entries(simplified COLLATE NOCASE);
CREATE INDEX idx_entries_trad ON entries(traditional);
CREATE INDEX idx_entries_pinyin_norm ON entries(pinyin_norm);
CREATE INDEX idx_entries_pinyin_num ON entries(pinyin_num);
CREATE INDEX idx_entries_pack ON entries(pack_id);
CREATE INDEX idx_senses_entry ON senses(entry_id);

CREATE VIRTUAL TABLE fts_entries USING fts5(
  simplified,
  traditional,
  pinyin_norm,
  pinyin_num,
  gloss_vi,
  entry_id UNINDEXED
);
"""


def attach_examples(conn: sqlite3.Connection) -> int:
    cmn = RAW / "tatoeba" / "Tatoeba.cmn-vi.cmn"
    vi = RAW / "tatoeba" / "Tatoeba.cmn-vi.vi"
    if not cmn.exists() or not vi.exists():
        print("No Tatoeba files, skip examples")
        return 0

    by_simp: dict[str, list[int]] = {}
    by_trad: dict[str, list[int]] = {}
    hsk_of: dict[int, int] = {}
    for eid, simp, trad, hsk in conn.execute(
        "SELECT id, simplified, traditional, hsk FROM entries WHERE pack_id='core'"
    ):
        by_simp.setdefault(simp, []).append(eid)
        if trad:
            by_trad.setdefault(trad, []).append(eid)
        if hsk is not None:
            hsk_of[eid] = int(hsk)

    words = sorted({*by_simp.keys(), *by_trad.keys()}, key=len, reverse=True)
    words = [w for w in words]  # kept for type; matching uses dict lookup

    counts: dict[int, int] = {}
    rows: list[tuple] = []
    zh_lines = cmn.read_text(encoding="utf-8").splitlines()
    vi_lines = vi.read_text(encoding="utf-8").splitlines()
    for zh, viet in zip(zh_lines, vi_lines):
        zh, viet = zh.strip(), viet.strip()
        if not zh or not viet or len(zh) > 48:
            continue
        hit_ids: set[int] = set()
        chars = list(zh)
        n = len(chars)
        for i in range(n):
            chunk = ""
            for L in range(1, 8):
                if i + L > n:
                    break
                chunk += chars[i + L - 1]
                ids = by_simp.get(chunk, []) + by_trad.get(chunk, [])
                if not ids:
                    continue
                if L >= 2:
                    hit_ids.update(ids)
                else:
                    for eid in ids:
                        if hsk_of.get(eid, 99) <= 3:
                            hit_ids.add(eid)
        for eid in hit_ids:
            if counts.get(eid, 0) >= 3:
                continue
            counts[eid] = counts.get(eid, 0) + 1
            rows.append((eid, zh, viet, "tatoeba"))
    conn.executemany(
        "INSERT INTO examples (entry_id, zh, vi, source) VALUES (?, ?, ?, ?)",
        rows,
    )
    return len(rows)


CORE_VERSION = "3"


def main() -> int:
    if not CVDICT.exists():
        print(f"Missing {CVDICT}", file=sys.stderr)
        return 1

    hsk = load_hsk()
    OUT.parent.mkdir(parents=True, exist_ok=True)
    if OUT.exists():
        OUT.unlink()

    conn = sqlite3.connect(OUT)
    conn.execute("PRAGMA synchronous = OFF")
    conn.executescript(SCHEMA)
    conn.execute(
        "INSERT INTO packs (id, name, version, priority, enabled, imported_at) "
        "VALUES ('core', 'Từ điển lõi CVDICT', 1, 0, 1, datetime('now'))"
    )

    seen: dict[tuple[str, str], int] = {}
    entry_rows = []
    sense_rows = []
    next_id = 1

    for trad, simp, pinyin, senses in parse_cvdict(CVDICT):
        marked, numbered, norm = pinyin_forms(pinyin)
        key = (simp, numbered)
        if key in seen:
            continue
        eid = next_id
        next_id += 1
        seen[key] = eid
        entry_rows.append(
            (
                eid,
                simp,
                trad,
                marked,
                numbered,
                norm,
                hsk.get(simp),
                "core",
            )
        )
        for i, g in enumerate(senses):
            sense_rows.append((eid, g, "cvdict", i))

    conn.executemany(
        "INSERT INTO entries (id, simplified, traditional, pinyin, pinyin_num, pinyin_norm, hsk, pack_id) "
        "VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        entry_rows,
    )
    conn.executemany(
        "INSERT INTO senses (entry_id, gloss_vi, source, ord) VALUES (?, ?, ?, ?)",
        sense_rows,
    )

    conn.execute(
        "INSERT INTO packs (id, name, version, priority, enabled, imported_at) "
        "VALUES ('en-vi', 'Từ điển Anh–Việt (tự động hoá)', 1, 50, 1, datetime('now'))"
    )
    en_rows = []
    en_senses = []
    en_examples = []
    en_count = 0
    for head, senses, examples in iter_en_vi():
        eid = next_id
        next_id += 1
        en_count += 1
        en_rows.append((eid, head, None, None, None, None, None, "en-vi"))
        for i, g in enumerate(senses):
            en_senses.append((eid, g, "en-vi", i))
        for zh, vi in examples:
            en_examples.append((eid, zh, vi, "en-vi"))
    conn.executemany(
        "INSERT INTO entries (id, simplified, traditional, pinyin, pinyin_num, pinyin_norm, hsk, pack_id) "
        "VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        en_rows,
    )
    conn.executemany(
        "INSERT INTO senses (entry_id, gloss_vi, source, ord) VALUES (?, ?, ?, ?)",
        en_senses,
    )
    if en_examples:
        conn.executemany(
            "INSERT INTO examples (entry_id, zh, vi, source) VALUES (?, ?, ?, ?)",
            en_examples,
        )

    conn.execute(
        """
        INSERT INTO fts_entries (simplified, traditional, pinyin_norm, pinyin_num, gloss_vi, entry_id)
        SELECT e.simplified, IFNULL(e.traditional, ''), IFNULL(e.pinyin_norm, ''),
               IFNULL(e.pinyin_num, ''), GROUP_CONCAT(s.gloss_vi, ' '), e.id
        FROM entries e
        JOIN senses s ON s.entry_id = e.id
        GROUP BY e.id
        """
    )
    n_ex = attach_examples(conn)
    conn.execute("UPDATE packs SET entry_count = ? WHERE id = 'core'", (len(entry_rows),))
    conn.execute("UPDATE packs SET entry_count = ? WHERE id = 'en-vi'", (en_count,))
    conn.execute("INSERT INTO meta(key, value) VALUES ('core_version', ?)", (CORE_VERSION,))
    conn.execute(
        "INSERT INTO meta(key, value) VALUES ('core_name', 'CVDICT + HSK + Tatoeba + Anh–Việt')"
    )
    conn.commit()
    conn.close()
    print(
        f"Wrote {OUT} with {len(entry_rows)} ZH–VI, {en_count} EN–VI, {len(sense_rows) + len(en_senses)} senses, "
        f"{n_ex} examples, HSK tags={len(hsk)}, version={CORE_VERSION}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
