use rusqlite::{params, Connection, OptionalExtension};
use serde::Serialize;
use std::fs;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager};

pub struct Db {
    pub conn: Connection,
}

#[derive(Debug, Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct SearchHit {
    pub id: i64,
    pub simplified: String,
    pub traditional: Option<String>,
    pub pinyin: Option<String>,
    pub hsk: Option<i64>,
    pub gloss: String,
    pub pack_id: String,
}

#[derive(Debug, Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Sense {
    pub gloss_vi: String,
    pub source: Option<String>,
}

#[derive(Debug, Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Example {
    pub zh: Option<String>,
    pub vi: Option<String>,
}

#[derive(Debug, Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct EntryDetail {
    pub id: i64,
    pub simplified: String,
    pub traditional: Option<String>,
    pub pinyin: Option<String>,
    pub pinyin_num: Option<String>,
    pub hsk: Option<i64>,
    pub radical: Option<String>,
    pub pack_id: String,
    pub pack_name: String,
    pub senses: Vec<Sense>,
    pub examples: Vec<Example>,
    pub favorite: bool,
}

#[derive(Debug, Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct HistoryItem {
    pub id: i64,
    pub query: String,
    pub entry_id: Option<i64>,
    pub looked_up_at: String,
    pub simplified: Option<String>,
    pub gloss: Option<String>,
}

#[derive(Debug, Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct PackInfo {
    pub id: String,
    pub name: String,
    pub version: i64,
    pub priority: i64,
    pub enabled: bool,
    pub imported_at: Option<String>,
    pub entry_count: i64,
}

fn app_data_dir(app: &AppHandle) -> Result<PathBuf, String> {
    app.path()
        .app_data_dir()
        .map_err(|e| format!("Không mở được thư mục dữ liệu: {e}"))
}

fn resource_core(app: &AppHandle) -> Result<PathBuf, String> {
    let manifest = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("resources/core.sqlite");
    let candidates = [
        app.path()
            .resolve("resources/core.sqlite", tauri::path::BaseDirectory::Resource)
            .ok(),
        app.path()
            .resolve("core.sqlite", tauri::path::BaseDirectory::Resource)
            .ok(),
        Some(manifest),
        Some(PathBuf::from("resources/core.sqlite")),
        Some(PathBuf::from("src-tauri/resources/core.sqlite")),
    ];
    for p in candidates.into_iter().flatten() {
        if p.exists() {
            return Ok(p);
        }
    }
    Err("Không tìm thấy core.sqlite. Chạy: python data/scripts/build_core.py".into())
}

pub fn packs_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app_data_dir(app)?;
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    fs::create_dir_all(dir.join("packs")).map_err(|e| e.to_string())?;
    Ok(dir.join("packs"))
}

pub fn data_dir(app: &AppHandle) -> Result<PathBuf, String> {
    app_data_dir(app)
}

fn meta_get(conn: &Connection, key: &str) -> Option<String> {
    conn.query_row("SELECT value FROM meta WHERE key = ?1", [key], |r| r.get(0))
        .ok()
}

fn ensure_aux_tables(conn: &Connection) -> Result<(), String> {
    conn.execute_batch(
        "CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
         CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);",
    )
    .map_err(|e| e.to_string())
}

fn refresh_core(conn: &Connection, bundled: &Path) -> Result<(), String> {
    conn.execute_batch(
        "CREATE TEMP TABLE IF NOT EXISTS fav_keys (simplified TEXT, pinyin_num TEXT);
         DELETE FROM fav_keys;
         INSERT INTO fav_keys
           SELECT e.simplified, e.pinyin_num FROM favorites f JOIN entries e ON e.id = f.entry_id;",
    )
    .map_err(|e| e.to_string())?;
    conn.execute("DELETE FROM entries WHERE pack_id = 'core'", [])
        .map_err(|e| e.to_string())?;
    let _ = conn.execute("DETACH DATABASE bundled", []);
    conn.execute(
        "ATTACH DATABASE ?1 AS bundled",
        params![bundled.to_string_lossy().as_ref()],
    )
    .map_err(|e| format!("ATTACH core: {e}"))?;
    conn.execute(
        "INSERT OR REPLACE INTO packs (id, name, version, priority, enabled, imported_at, file_path, entry_count)
         SELECT id, name, version, priority, enabled, imported_at, file_path, entry_count
         FROM bundled.packs WHERE id = 'core'",
        [],
    )
    .map_err(|e| e.to_string())?;
    conn.execute(
        "INSERT INTO entries (simplified, traditional, pinyin, pinyin_num, pinyin_norm, hsk, radical, pack_id)
         SELECT simplified, traditional, pinyin, pinyin_num, pinyin_norm, hsk, radical, pack_id
         FROM bundled.entries WHERE pack_id = 'core'",
        [],
    )
    .map_err(|e| e.to_string())?;
    conn.execute(
        "INSERT INTO senses (entry_id, gloss_vi, source, ord)
         SELECT e.id, s.gloss_vi, s.source, s.ord
         FROM bundled.senses s
         JOIN bundled.entries be ON be.id = s.entry_id AND be.pack_id = 'core'
         JOIN entries e ON e.pack_id = 'core' AND e.simplified = be.simplified
           AND IFNULL(e.pinyin_num,'') = IFNULL(be.pinyin_num,'')",
        [],
    )
    .map_err(|e| e.to_string())?;
    conn.execute(
        "INSERT INTO examples (entry_id, zh, vi, source)
         SELECT e.id, x.zh, x.vi, x.source
         FROM bundled.examples x
         JOIN bundled.entries be ON be.id = x.entry_id AND be.pack_id = 'core'
         JOIN entries e ON e.pack_id = 'core' AND e.simplified = be.simplified
           AND IFNULL(e.pinyin_num,'') = IFNULL(be.pinyin_num,'')",
        [],
    )
    .map_err(|e| e.to_string())?;
    conn.execute(
        "INSERT OR IGNORE INTO favorites (entry_id, saved_at)
         SELECT e.id, datetime('now') FROM entries e
         JOIN fav_keys k ON k.simplified = e.simplified
           AND IFNULL(k.pinyin_num,'') = IFNULL(e.pinyin_num,'')",
        [],
    )
    .map_err(|e| e.to_string())?;
    conn.execute(
        "INSERT OR REPLACE INTO meta(key, value) SELECT key, value FROM bundled.meta",
        [],
    )
    .map_err(|e| e.to_string())?;
    conn.execute("DETACH DATABASE bundled", []).map_err(|e| e.to_string())?;
    Ok(())
}

pub fn open_db(app: &AppHandle) -> Result<Db, String> {
    let data_dir = app_data_dir(app)?;
    fs::create_dir_all(&data_dir).map_err(|e| e.to_string())?;
    fs::create_dir_all(data_dir.join("packs")).map_err(|e| e.to_string())?;

    let dest = data_dir.join("hanyudict.sqlite");
    let src = resource_core(app)?;
    if !dest.exists() {
        fs::copy(&src, &dest).map_err(|e| format!("Không copy được từ điển lõi: {e}"))?;
    }

    let conn = Connection::open(&dest).map_err(|e| e.to_string())?;
    conn.busy_timeout(std::time::Duration::from_secs(5))
        .map_err(|e| e.to_string())?;
    conn.execute_batch(
        "PRAGMA foreign_keys = ON;
         PRAGMA journal_mode = WAL;
         PRAGMA synchronous = NORMAL;",
    )
    .map_err(|e| e.to_string())?;
    ensure_aux_tables(&conn)?;

    let bundled_ver = {
        let b = Connection::open_with_flags(
            &src,
            rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY,
        )
        .map_err(|e| e.to_string())?;
        meta_get(&b, "core_version").unwrap_or_else(|| "0".into())
    };
    let local_ver = meta_get(&conn, "core_version").unwrap_or_else(|| "1".into());
    if bundled_ver != local_ver {
        refresh_core(&conn, &src)?;
        let db = Db { conn };
        db.rebuild_fts()?;
        return Ok(db);
    }
    Ok(Db { conn })
}

fn is_hanzi_query(q: &str) -> bool {
    q.chars().any(|c| {
        let u = c as u32;
        (0x3400..=0x9FFF).contains(&u) || (0xF900..=0xFAFF).contains(&u)
    })
}

fn looks_like_pinyin(q: &str) -> bool {
    let t = q.trim();
    !t.is_empty()
        && !is_hanzi_query(t)
        && t.chars()
            .all(|c| c.is_ascii_alphabetic() || c.is_ascii_digit() || c.is_whitespace() || "āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜüv'".contains(c))
}

fn pinyin_norm(q: &str) -> String {
    q.to_lowercase()
        .chars()
        .filter(|c| c.is_ascii_alphabetic() || *c == 'ü' || *c == 'v')
        .map(|c| if c == 'ü' { 'v' } else { c })
        .collect()
}

const LOOKUP_SQL: &str = r#"
WITH ranked AS (
  SELECT e.id, e.simplified, e.traditional, e.pinyin, e.pinyin_norm, e.hsk, e.pack_id, p.priority,
         GROUP_CONCAT(s.gloss_vi, ' · ') AS gloss,
         ROW_NUMBER() OVER (
           PARTITION BY e.simplified, IFNULL(e.pinyin_num, '')
           ORDER BY p.priority DESC, e.id
         ) AS rn
  FROM entries e
  JOIN packs p ON p.id = e.pack_id AND p.enabled = 1
  JOIN senses s ON s.entry_id = e.id
  WHERE {where}
  GROUP BY e.id
)
SELECT id, simplified, traditional, pinyin, hsk, gloss, pack_id
FROM ranked
WHERE rn = 1
ORDER BY {order}
LIMIT ?1
"#;

fn map_hit(row: &rusqlite::Row) -> rusqlite::Result<SearchHit> {
    Ok(SearchHit {
        id: row.get(0)?,
        simplified: row.get(1)?,
        traditional: row.get(2)?,
        pinyin: row.get(3)?,
        hsk: row.get(4)?,
        gloss: row.get(5)?,
        pack_id: row.get(6)?,
    })
}

impl Db {
    pub fn search(&self, query: &str, limit: i64) -> Result<Vec<SearchHit>, String> {
        let q = query.trim();
        if q.is_empty() {
            return Ok(vec![]);
        }
        let limit = limit.clamp(1, 80);
        if is_hanzi_query(q) {
            self.search_hanzi(q, limit)
        } else if looks_like_pinyin(q) {
            self.search_pinyin(q, limit)
        } else {
            self.search_gloss(q, limit)
        }
    }

    fn search_hanzi(&self, q: &str, limit: i64) -> Result<Vec<SearchHit>, String> {
        let sql = LOOKUP_SQL
            .replace("{where}", "(e.simplified = ?2 OR e.traditional = ?2 OR e.simplified LIKE ?3 OR e.traditional LIKE ?3)")
            .replace("{order}", "CASE WHEN simplified = ?2 OR traditional = ?2 THEN 0 ELSE 1 END, LENGTH(simplified), id");
        let like = format!("{q}%");
        let mut stmt = self.conn.prepare(&sql).map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map(params![limit, q, like], map_hit)
            .map_err(|e| e.to_string())?;
        rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
    }

    fn search_pinyin(&self, q: &str, limit: i64) -> Result<Vec<SearchHit>, String> {
        let norm = pinyin_norm(q);
        if norm.is_empty() {
            return Ok(vec![]);
        }
        let sql = LOOKUP_SQL
            .replace("{where}", "(e.pinyin_norm = ?2 OR e.pinyin_num LIKE ?3 OR e.pinyin_norm LIKE ?4)")
            .replace("{order}", "CASE WHEN pinyin_norm = ?2 THEN 0 ELSE 1 END, LENGTH(simplified), id");
        let num_like = format!("{}%", q.trim().to_lowercase());
        let norm_like = format!("{norm}%");
        let mut stmt = self.conn.prepare(&sql).map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map(params![limit, norm, num_like, norm_like], map_hit)
            .map_err(|e| e.to_string())?;
        rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
    }

    fn search_gloss(&self, q: &str, limit: i64) -> Result<Vec<SearchHit>, String> {
        let fts = q.replace('"', " ").trim().to_string();
        if fts.is_empty() {
            return Ok(vec![]);
        }
        let sql = r#"
            WITH ranked AS (
              SELECT e.id, e.simplified, e.traditional, e.pinyin, e.hsk, e.pack_id, p.priority,
                     GROUP_CONCAT(s.gloss_vi, ' · ') AS gloss,
                     ROW_NUMBER() OVER (
                       PARTITION BY e.simplified, IFNULL(e.pinyin_num, '')
                       ORDER BY p.priority DESC, e.id
                     ) AS rn
              FROM fts_entries f
              JOIN entries e ON e.id = f.entry_id
              JOIN packs p ON p.id = e.pack_id AND p.enabled = 1
              JOIN senses s ON s.entry_id = e.id
              WHERE f.gloss_vi MATCH ?2
              GROUP BY e.id
            )
            SELECT id, simplified, traditional, pinyin, hsk, gloss, pack_id
            FROM ranked WHERE rn = 1
            LIMIT ?1
        "#;
        let fts_hits = (|| -> Result<Vec<SearchHit>, String> {
            let mut stmt = self.conn.prepare(sql).map_err(|e| e.to_string())?;
            let rows = stmt
                .query_map(params![limit, fts], map_hit)
                .map_err(|e| e.to_string())?;
            rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
        })();
        if let Ok(hits) = fts_hits {
            return Ok(hits);
        }
        let like = format!("%{q}%");
        let sql2 = LOOKUP_SQL
            .replace("{where}", "s.gloss_vi LIKE ?2")
            .replace("{order}", "LENGTH(simplified), id");
        let mut stmt2 = self.conn.prepare(&sql2).map_err(|e| e.to_string())?;
        let rows = stmt2
            .query_map(params![limit, like], map_hit)
            .map_err(|e| e.to_string())?;
        rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
    }

    pub fn get_entry(&self, id: i64) -> Result<EntryDetail, String> {
        let mut stmt = self.conn.prepare(
            "SELECT e.id, e.simplified, e.traditional, e.pinyin, e.pinyin_num, e.hsk, e.radical,
                    e.pack_id, p.name,
                    EXISTS(SELECT 1 FROM favorites f WHERE f.entry_id = e.id)
             FROM entries e JOIN packs p ON p.id = e.pack_id
             WHERE e.id = ?1",
        )
        .map_err(|e| e.to_string())?;
        let mut entry = stmt
            .query_row(params![id], |row| {
                Ok(EntryDetail {
                    id: row.get(0)?,
                    simplified: row.get(1)?,
                    traditional: row.get(2)?,
                    pinyin: row.get(3)?,
                    pinyin_num: row.get(4)?,
                    hsk: row.get(5)?,
                    radical: row.get(6)?,
                    pack_id: row.get(7)?,
                    pack_name: row.get(8)?,
                    senses: vec![],
                    examples: vec![],
                    favorite: row.get::<_, i64>(9)? != 0,
                })
            })
            .optional()
            .map_err(|e| e.to_string())?
            .ok_or_else(|| "Không tìm thấy mục từ".to_string())?;

        let mut sstmt = self
            .conn
            .prepare("SELECT gloss_vi, source FROM senses WHERE entry_id = ?1 ORDER BY ord, id")
            .map_err(|e| e.to_string())?;
        entry.senses = sstmt
            .query_map(params![id], |row| {
                Ok(Sense {
                    gloss_vi: row.get(0)?,
                    source: row.get(1)?,
                })
            })
            .map_err(|e| e.to_string())?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())?;

        let mut estmt = self
            .conn
            .prepare("SELECT zh, vi FROM examples WHERE entry_id = ?1")
            .map_err(|e| e.to_string())?;
        entry.examples = estmt
            .query_map(params![id], |row| {
                Ok(Example {
                    zh: row.get(0)?,
                    vi: row.get(1)?,
                })
            })
            .map_err(|e| e.to_string())?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())?;
        Ok(entry)
    }

    pub fn add_history(&self, query: &str, entry_id: Option<i64>) -> Result<(), String> {
        self.conn
            .execute(
                "INSERT INTO history (query, entry_id, looked_up_at) VALUES (?1, ?2, datetime('now'))",
                params![query, entry_id],
            )
            .map_err(|e| e.to_string())?;
        self.conn
            .execute(
                "DELETE FROM history WHERE id NOT IN (SELECT id FROM history ORDER BY id DESC LIMIT 200)",
                [],
            )
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn list_history(&self) -> Result<Vec<HistoryItem>, String> {
        let mut stmt = self
            .conn
            .prepare(
                "SELECT h.id, h.query, h.entry_id, h.looked_up_at, e.simplified,
                        (SELECT s.gloss_vi FROM senses s WHERE s.entry_id = e.id ORDER BY s.ord LIMIT 1)
                 FROM history h
                 LEFT JOIN entries e ON e.id = h.entry_id
                 ORDER BY h.id DESC LIMIT 80",
            )
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([], |row| {
                Ok(HistoryItem {
                    id: row.get(0)?,
                    query: row.get(1)?,
                    entry_id: row.get(2)?,
                    looked_up_at: row.get(3)?,
                    simplified: row.get(4)?,
                    gloss: row.get(5)?,
                })
            })
            .map_err(|e| e.to_string())?;
        rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
    }

    pub fn clear_history(&self) -> Result<(), String> {
        self.conn.execute("DELETE FROM history", []).map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn toggle_favorite(&self, entry_id: i64) -> Result<bool, String> {
        let exists: i64 = self
            .conn
            .query_row(
                "SELECT COUNT(*) FROM favorites WHERE entry_id = ?1",
                params![entry_id],
                |r| r.get(0),
            )
            .map_err(|e| e.to_string())?;
        if exists > 0 {
            self.conn
                .execute("DELETE FROM favorites WHERE entry_id = ?1", params![entry_id])
                .map_err(|e| e.to_string())?;
            Ok(false)
        } else {
            self.conn
                .execute(
                    "INSERT INTO favorites (entry_id, saved_at) VALUES (?1, datetime('now'))",
                    params![entry_id],
                )
                .map_err(|e| e.to_string())?;
            Ok(true)
        }
    }

    pub fn list_favorites(&self) -> Result<Vec<SearchHit>, String> {
        let mut stmt = self
            .conn
            .prepare(
                "SELECT e.id, e.simplified, e.traditional, e.pinyin, e.hsk,
                        GROUP_CONCAT(s.gloss_vi, ' · '), e.pack_id
                 FROM favorites f
                 JOIN entries e ON e.id = f.entry_id
                 JOIN senses s ON s.entry_id = e.id
                 GROUP BY e.id
                 ORDER BY f.saved_at DESC",
            )
            .map_err(|e| e.to_string())?;
        let rows = stmt.query_map([], map_hit).map_err(|e| e.to_string())?;
        rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
    }

    pub fn list_packs(&self) -> Result<Vec<PackInfo>, String> {
        let mut stmt = self
            .conn
            .prepare(
                "SELECT id, name, version, priority, enabled, imported_at, entry_count FROM packs ORDER BY priority, id",
            )
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([], |row| {
                Ok(PackInfo {
                    id: row.get(0)?,
                    name: row.get(1)?,
                    version: row.get(2)?,
                    priority: row.get(3)?,
                    enabled: row.get::<_, i64>(4)? != 0,
                    imported_at: row.get(5)?,
                    entry_count: row.get(6)?,
                })
            })
            .map_err(|e| e.to_string())?;
        rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
    }

    pub fn lookup_word(&self, word: &str) -> Option<(i64, String, String)> {
        self.conn
            .query_row(
                "SELECT e.id, e.simplified, s.gloss_vi
                 FROM entries e
                 JOIN packs p ON p.id = e.pack_id AND p.enabled = 1
                 JOIN senses s ON s.entry_id = e.id
                 WHERE e.simplified = ?1 OR e.traditional = ?1
                 ORDER BY p.priority DESC, s.ord
                 LIMIT 1",
                params![word],
                |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
            )
            .optional()
            .ok()
            .flatten()
    }

    pub fn lookup_vi_to_zh(&self, phrase: &str) -> Option<SearchHit> {
        let like = format!("%{phrase}%");
        self.conn
            .query_row(
                "SELECT e.id, e.simplified, e.traditional, e.pinyin, e.hsk, s.gloss_vi, e.pack_id
                 FROM senses s
                 JOIN entries e ON e.id = s.entry_id
                 JOIN packs p ON p.id = e.pack_id AND p.enabled = 1
                 WHERE s.gloss_vi LIKE ?1
                 ORDER BY LENGTH(s.gloss_vi), p.priority DESC
                 LIMIT 1",
                params![like],
                map_hit,
            )
            .optional()
            .ok()
            .flatten()
    }

    pub fn rebuild_fts(&self) -> Result<(), String> {
        self.conn.execute("DELETE FROM fts_entries", []).map_err(|e| e.to_string())?;
        self.conn
            .execute(
                "INSERT INTO fts_entries (simplified, traditional, pinyin_norm, pinyin_num, gloss_vi, entry_id)
                 SELECT e.simplified, IFNULL(e.traditional,''), IFNULL(e.pinyin_norm,''),
                        IFNULL(e.pinyin_num,''), GROUP_CONCAT(s.gloss_vi, ' '), e.id
                 FROM entries e JOIN senses s ON s.entry_id = e.id
                 JOIN packs p ON p.id = e.pack_id AND p.enabled = 1
                 GROUP BY e.id",
                [],
            )
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn set_setting(&self, key: &str, value: &str) -> Result<(), String> {
        self.conn
            .execute(
                "INSERT INTO settings(key, value) VALUES (?1, ?2)
                 ON CONFLICT(key) DO UPDATE SET value = excluded.value",
                params![key, value],
            )
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn all_settings(&self) -> Result<std::collections::HashMap<String, String>, String> {
        let mut stmt = self
            .conn
            .prepare("SELECT key, value FROM settings")
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)))
            .map_err(|e| e.to_string())?;
        let mut map = std::collections::HashMap::new();
        for row in rows {
            let (k, v) = row.map_err(|e| e.to_string())?;
            map.insert(k, v);
        }
        Ok(map)
    }

    pub fn core_version(&self) -> String {
        meta_get(&self.conn, "core_version").unwrap_or_else(|| "1".into())
    }

    pub fn core_name(&self) -> String {
        meta_get(&self.conn, "core_name").unwrap_or_else(|| "CVDICT".into())
    }

    pub fn entry_count(&self) -> i64 {
        self.conn
            .query_row("SELECT COUNT(*) FROM entries", [], |r| r.get(0))
            .unwrap_or(0)
    }

    pub fn clear_favorites(&self) -> Result<(), String> {
        self.conn.execute("DELETE FROM favorites", []).map_err(|e| e.to_string())?;
        Ok(())
    }
}

pub fn copy_into_packs(dest_dir: &Path, src: &Path) -> Result<PathBuf, String> {
    let name = src
        .file_name()
        .ok_or_else(|| "Tên file không hợp lệ".to_string())?;
    let dest = dest_dir.join(name);
    fs::copy(src, &dest).map_err(|e| e.to_string())?;
    Ok(dest)
}
