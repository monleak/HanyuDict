#!/usr/bin/env python3
"""Print core_version and whether pack en-vi exists. Usage: core_meta.py core.sqlite"""

import sqlite3
import sys

def main() -> int:
    if len(sys.argv) < 2:
        print("usage: core_meta.py core.sqlite", file=sys.stderr)
        return 2
    conn = sqlite3.connect(sys.argv[1])
    row = conn.execute("SELECT value FROM meta WHERE key='core_version'").fetchone()
    print(row[0] if row else "?")
    n = conn.execute("SELECT COUNT(*) FROM packs WHERE id='en-vi'").fetchone()[0]
    print(n)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
