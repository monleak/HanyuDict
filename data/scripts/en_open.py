#!/usr/bin/env python3
"""Load the Free Vietnamese Dictionary Project English–Vietnamese lexicon.

Source file: data/raw/anhviet109K.txt
License: GNU GPL, Ho Ngoc Duc / Free Vietnamese Dictionary Project.
https://github.com/yenthanh132/avdict-database-sqlite-converter
"""

from __future__ import annotations

import urllib.request
from collections import OrderedDict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "data" / "raw" / "anhviet109K.txt"
URL = (
    "https://raw.githubusercontent.com/yenthanh132/"
    "avdict-database-sqlite-converter/master/anhviet109K.txt"
)

Entry = tuple[str, list[str], list[tuple[str, str]]]


def ensure_raw() -> Path:
    if RAW.exists() and RAW.stat().st_size > 1_000_000:
        return RAW
    RAW.parent.mkdir(parents=True, exist_ok=True)
    print(f"Downloading English–Vietnamese lexicon -> {RAW}")
    urllib.request.urlretrieve(URL, RAW)
    return RAW


def _clean(text: str, limit: int) -> str:
    text = " ".join(text.replace("_", " ").split())
    text = text.strip(" ;,")
    if len(text) > limit:
        text = text[: limit - 1].rstrip() + "…"
    return text


def _pos_label(raw: str) -> str:
    label = raw.strip()
    if not label:
        return ""
    label = label.split(",")[0].strip()
    label = " ".join(label.split())
    if not label or len(label) > 28:
        return ""
    return label


def _acceptable_head(head: str) -> bool:
    if not head or len(head) > 64:
        return False
    if head.count(" ") > 7:
        return False
    if any(ch in head for ch in "@/|<>"):
        return False
    return any(ch.isalpha() for ch in head)


class _Acc:
    __slots__ = ("head", "senses", "examples")

    def __init__(self, head: str) -> None:
        self.head = head
        self.senses: list[str] = []
        self.examples: list[tuple[str, str]] = []


def load_fvdp(path: Path | None = None) -> list[Entry]:
    path = path or ensure_raw()
    bag: OrderedDict[str, _Acc] = OrderedDict()
    current: str | None = None
    idiom: str | None = None
    pos = ""

    def acc_for(head: str) -> _Acc | None:
        if not _acceptable_head(head):
            return None
        key = head.casefold()
        row = bag.get(key)
        if row is None:
            row = _Acc(head)
            bag[key] = row
        return row

    def target() -> _Acc | None:
        key = idiom or current
        if key is None:
            return None
        return bag.get(key)

    with path.open(encoding="utf-8-sig") as handle:
        for line in handle:
            if not line.strip():
                continue
            mark = line.lstrip("\ufeff")[0]
            body = line.strip()[1:].strip()
            if mark == "@":
                idiom = None
                pos = ""
                head = body.split(" /", 1)[0].strip()
                row = acc_for(_clean(head, 64))
                current = row.head.casefold() if row else None
                continue
            if mark == "*":
                idiom = None
                pos = _pos_label(body)
                continue
            if mark == "!":
                phrase = body[1:].strip() if body.startswith("!") else body
                row = acc_for(_clean(phrase, 64))
                idiom = row.head.casefold() if row else None
                continue
            if mark == "-":
                row = target()
                if row is None or len(row.senses) >= 5:
                    continue
                gloss = _clean(body, 180)
                if len(gloss) < 2 or "\ufffd" in gloss:
                    continue
                if pos:
                    gloss = f"{pos}: {gloss}"
                if gloss.casefold() not in {s.casefold() for s in row.senses}:
                    row.senses.append(gloss)
                continue
            if mark == "=":
                row = target()
                if row is None or row.examples or "+" not in body:
                    continue
                en, vi = body.split("+", 1)
                en, vi = _clean(en, 150), _clean(vi, 150)
                if en and vi:
                    row.examples.append((en, vi))

    out: list[Entry] = []
    for row in bag.values():
        if row.senses:
            out.append((row.head, row.senses, row.examples))
    return out


def merge_entries(hand: list[Entry], opened: list[Entry], cap: int = 6) -> list[Entry]:
    """Keep hand-authored senses first, then fill from the open lexicon."""
    bag: OrderedDict[str, list[str]] = OrderedDict()
    hand_n: dict[str, int] = {}
    examples: dict[str, list[tuple[str, str]]] = {}

    def add(head: str, senses: list[str], extra: list[tuple[str, str]], front: bool) -> None:
        key = " ".join(head.split()).casefold()
        if not key:
            return
        if key not in bag:
            bag[key] = [head]
        elif front and (head.isupper() or any(ch in head for ch in "/-")):
            bag[key][0] = head
        if (
            not front
            and key in hand_n
            and bag[key][0].isupper()
            and len(bag[key][0]) <= 12
        ):
            if extra and key not in examples:
                examples[key] = extra[:1]
            return
        have = {s.casefold() for s in bag[key][1:]}
        cleaned = []
        for sense in senses:
            sense = " ".join(sense.split())
            if not sense:
                continue
            token = sense.casefold()
            core = token.split(":", 1)[-1].strip() if ":" in token[:32] else token
            if token in have or core in have:
                continue
            if any(core and min(len(core), len(old)) > 10 and (core in old or old in core) for old in have):
                continue
            cleaned.append(sense)
            have.add(token)
            if core:
                have.add(core)
        if front:
            bag[key][1:1] = cleaned
        else:
            limit = max(cap, hand_n.get(key, 0))
            for sense in cleaned:
                if len(bag[key]) - 1 >= limit:
                    break
                bag[key].append(sense)
        if extra and key not in examples:
            examples[key] = extra[:1]

    for head, senses, extra in hand:
        add(head, senses, extra, True)
    for key, row in bag.items():
        hand_n[key] = len(row) - 1
    for head, senses, extra in opened:
        add(head, senses, extra, False)

    out: list[Entry] = []
    for key, row in bag.items():
        if len(row) < 2:
            continue
        keep = max(hand_n.get(key, 0), min(len(row) - 1, cap))
        out.append((row[0], row[1 : 1 + keep], examples.get(key, [])))
    return out
