use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use std::fs;
use std::io::Read;
use std::path::Path;

pub const USER_PACK_ID: &str = "user-words";
const USER_PACK_NAME: &str = "Từ tự thêm";

use crate::db::Db;

#[derive(Debug, Deserialize, Default, Clone)]
pub struct PackMeta {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub name: String,
    #[serde(default = "one")]
    pub version: i64,
    #[serde(default = "default_priority")]
    pub priority: i64,
    #[serde(default = "upsert")]
    pub mode: String,
}

fn one() -> i64 {
    1
}
fn default_priority() -> i64 {
    100
}
fn upsert() -> String {
    "upsert".into()
}

#[derive(Debug, Deserialize, Clone)]
pub struct PackEntry {
    pub simplified: String,
    #[serde(default)]
    pub traditional: Option<String>,
    #[serde(default)]
    pub pinyin: Option<String>,
    #[serde(default)]
    pub senses: Vec<String>,
    #[serde(default)]
    pub examples: Vec<PackExample>,
    #[serde(default)]
    pub hsk: Option<i64>,
}

#[derive(Debug, Deserialize, Clone)]
pub struct PackExample {
    #[serde(default)]
    pub zh: Option<String>,
    #[serde(default)]
    pub vi: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NewEntry {
    pub simplified: String,
    #[serde(default)]
    pub traditional: Option<String>,
    #[serde(default)]
    pub pinyin: Option<String>,
    #[serde(default)]
    pub hsk: Option<i64>,
    #[serde(default)]
    pub senses: Vec<String>,
    #[serde(default)]
    pub examples: Vec<PackExample>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AddEntryResult {
    pub id: i64,
    pub updated: bool,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportReport {
    pub pack_id: String,
    pub added: i64,
    pub updated: i64,
    pub skipped: i64,
    pub errors: Vec<String>,
}

fn pinyin_norm(p: &str) -> String {
    p.to_lowercase()
        .chars()
        .filter(|c| c.is_ascii_alphabetic() || *c == 'ü' || *c == 'v')
        .map(|c| if c == 'ü' { 'v' } else { c })
        .collect()
}

fn parse_json_entries(raw: &str) -> Result<(PackMeta, Vec<PackEntry>), String> {
    if let Ok(v) = serde_json::from_str::<serde_json::Value>(raw) {
        if v.is_array() {
            let entries: Vec<PackEntry> = serde_json::from_value(v).map_err(|e| e.to_string())?;
            return Ok((
                PackMeta {
                    id: String::new(),
                    name: "Gói JSON".into(),
                    version: 1,
                    priority: 100,
                    mode: "upsert".into(),
                },
                entries,
            ));
        }
        let meta: PackMeta =
            serde_json::from_value(v.get("pack").cloned().unwrap_or(v.clone())).unwrap_or_default();
        let entries = if let Some(arr) = v.get("entries") {
            serde_json::from_value(arr.clone()).map_err(|e| format!("entries: {e}"))?
        } else {
            vec![]
        };
        if entries.is_empty() {
            return Err("File JSON không có mục từ (mảng entries).".into());
        }
        return Ok((meta, entries));
    }
    Err("Không đọc được JSON".into())
}

fn parse_csv(raw: &[u8]) -> Result<(PackMeta, Vec<PackEntry>), String> {
    let raw = raw.strip_prefix(b"\xEF\xBB\xBF").unwrap_or(raw);
    let mut rdr = csv::ReaderBuilder::new().flexible(true).from_reader(raw);
    let mut entries = Vec::new();
    for rec in rdr.deserialize::<std::collections::HashMap<String, String>>() {
        let row = rec.map_err(|e| e.to_string())?;
        let get = |k: &str| {
            row.get(k)
                .cloned()
                .or_else(|| row.get(&k.to_lowercase()).cloned())
        };
        let simplified = get("simplified")
            .or_else(|| get("simp"))
            .unwrap_or_default();
        if simplified.trim().is_empty() {
            continue;
        }
        let senses = get("senses")
            .or_else(|| get("vi"))
            .unwrap_or_default()
            .split('|')
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
            .collect::<Vec<_>>();
        entries.push(PackEntry {
            simplified: simplified.trim().to_string(),
            traditional: get("traditional").filter(|s| !s.is_empty()),
            pinyin: get("pinyin").filter(|s| !s.is_empty()),
            senses,
            examples: vec![],
            hsk: get("hsk").and_then(|s| s.parse().ok()),
        });
    }
    Ok((
        PackMeta {
            id: String::new(),
            name: "Gói CSV".into(),
            version: 1,
            priority: 100,
            mode: "upsert".into(),
        },
        entries,
    ))
}

fn parse_hydict(path: &Path) -> Result<(PackMeta, Vec<PackEntry>), String> {
    let file = fs::File::open(path).map_err(|e| e.to_string())?;
    let mut archive = zip::ZipArchive::new(file).map_err(|e| format!("hydict: {e}"))?;
    let mut meta = PackMeta::default();
    let mut entries = Vec::new();
    for i in 0..archive.len() {
        let mut f = archive.by_index(i).map_err(|e| e.to_string())?;
        let name = f.name().to_string();
        let mut buf = String::new();
        f.read_to_string(&mut buf).map_err(|e| e.to_string())?;
        if name.ends_with("pack.json") {
            meta = serde_json::from_str(&buf).unwrap_or_default();
        } else if name.ends_with("entries.json") {
            entries = serde_json::from_str(&buf).map_err(|e| format!("entries.json: {e}"))?;
        }
    }
    if entries.is_empty() {
        return Err("File .hydict thiếu entries.json".into());
    }
    Ok((meta, entries))
}

fn load_pack(path: &Path) -> Result<(PackMeta, Vec<PackEntry>), String> {
    let ext = path
        .extension()
        .and_then(|s| s.to_str())
        .unwrap_or("")
        .to_lowercase();
    match ext.as_str() {
        "hydict" | "zip" => parse_hydict(path),
        "csv" => parse_csv(&fs::read(path).map_err(|e| e.to_string())?),
        _ => {
            let raw = fs::read_to_string(path).map_err(|e| e.to_string())?;
            parse_json_entries(&raw)
        }
    }
}

struct KeptFavorite {
    simplified: String,
    pinyin_num: String,
    saved_at: String,
}

struct KeptReview {
    simplified: String,
    pinyin_num: String,
    ease: f64,
    interval_days: i64,
    reps: i64,
    lapses: i64,
    due_at: String,
    last_reviewed_at: Option<String>,
}

struct KeptHistory {
    id: i64,
    simplified: String,
    pinyin_num: String,
}

struct KeptLinks {
    favorites: Vec<KeptFavorite>,
    reviews: Vec<KeptReview>,
    history: Vec<KeptHistory>,
}

fn sqlite_table(conn: &Connection, name: &str) -> Result<bool, String> {
    conn.query_row(
        "SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name = ?1",
        params![name],
        |r| r.get::<_, i64>(0),
    )
    .map(|n| n > 0)
    .map_err(|e| e.to_string())
}

fn snapshot_pack_links(conn: &Connection, pack_id: &str) -> Result<KeptLinks, String> {
    let mut kept = KeptLinks {
        favorites: Vec::new(),
        reviews: Vec::new(),
        history: Vec::new(),
    };
    if sqlite_table(conn, "favorites")? {
        let mut stmt = conn
            .prepare(
                "SELECT e.simplified, IFNULL(e.pinyin_num, ''), f.saved_at
                 FROM favorites f
                 JOIN entries e ON e.id = f.entry_id
                 WHERE e.pack_id = ?1",
            )
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map(params![pack_id], |r| {
                Ok(KeptFavorite {
                    simplified: r.get(0)?,
                    pinyin_num: r.get(1)?,
                    saved_at: r.get(2)?,
                })
            })
            .map_err(|e| e.to_string())?;
        kept.favorites = rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())?;
    }
    if sqlite_table(conn, "reviews")? {
        let mut stmt = conn
            .prepare(
                "SELECT e.simplified, IFNULL(e.pinyin_num, ''),
                        r.ease, r.interval_days, r.reps, r.lapses, r.due_at, r.last_reviewed_at
                 FROM reviews r
                 JOIN entries e ON e.id = r.entry_id
                 WHERE e.pack_id = ?1",
            )
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map(params![pack_id], |r| {
                Ok(KeptReview {
                    simplified: r.get(0)?,
                    pinyin_num: r.get(1)?,
                    ease: r.get(2)?,
                    interval_days: r.get(3)?,
                    reps: r.get(4)?,
                    lapses: r.get(5)?,
                    due_at: r.get(6)?,
                    last_reviewed_at: r.get(7)?,
                })
            })
            .map_err(|e| e.to_string())?;
        kept.reviews = rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())?;
    }
    if sqlite_table(conn, "history")? {
        let mut stmt = conn
            .prepare(
                "SELECT h.id, e.simplified, IFNULL(e.pinyin_num, '')
                 FROM history h
                 JOIN entries e ON e.id = h.entry_id
                 WHERE e.pack_id = ?1",
            )
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map(params![pack_id], |r| {
                Ok(KeptHistory {
                    id: r.get(0)?,
                    simplified: r.get(1)?,
                    pinyin_num: r.get(2)?,
                })
            })
            .map_err(|e| e.to_string())?;
        kept.history = rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())?;
    }
    Ok(kept)
}

fn find_headword(conn: &Connection, pack_id: &str, simplified: &str, pinyin_num: &str) -> Result<Option<i64>, String> {
    conn.query_row(
        "SELECT e.id
         FROM entries e
         JOIN packs p ON p.id = e.pack_id
         WHERE e.simplified = ?1 AND IFNULL(e.pinyin_num, '') = ?2
         ORDER BY CASE WHEN e.pack_id = ?3 THEN 0 ELSE 1 END, p.priority DESC, e.id
         LIMIT 1",
        params![simplified, pinyin_num, pack_id],
        |r| r.get(0),
    )
    .optional()
    .map_err(|e| e.to_string())
}

fn restore_pack_links(conn: &Connection, pack_id: &str, kept: &KeptLinks) -> Result<(), String> {
    for fav in &kept.favorites {
        let Some(id) = find_headword(conn, pack_id, &fav.simplified, &fav.pinyin_num)? else {
            continue;
        };
        conn.execute(
            "INSERT OR IGNORE INTO favorites (entry_id, saved_at) VALUES (?1, ?2)",
            params![id, fav.saved_at],
        )
        .map_err(|e| e.to_string())?;
    }
    for rev in &kept.reviews {
        let Some(id) = find_headword(conn, pack_id, &rev.simplified, &rev.pinyin_num)? else {
            continue;
        };
        conn.execute(
            "INSERT OR REPLACE INTO reviews
               (entry_id, ease, interval_days, reps, lapses, due_at, last_reviewed_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            params![
                id,
                rev.ease,
                rev.interval_days,
                rev.reps,
                rev.lapses,
                rev.due_at,
                rev.last_reviewed_at
            ],
        )
        .map_err(|e| e.to_string())?;
    }
    for row in &kept.history {
        let id = find_headword(conn, pack_id, &row.simplified, &row.pinyin_num)?;
        conn.execute("UPDATE history SET entry_id = ?1 WHERE id = ?2", params![id, row.id])
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

pub fn import_pack(db: &mut Db, path: &Path) -> Result<ImportReport, String> {
    let (mut meta, entries) = load_pack(path)?;
    if meta.id.trim().is_empty() {
        let stem = path
            .file_stem()
            .and_then(|s| s.to_str())
            .unwrap_or("pack")
            .to_string();
        meta.id = format!("user-{}", stem.replace(' ', "-").to_lowercase());
    }
    if meta.name.trim().is_empty() {
        meta.name = meta.id.clone();
    }
    if meta.id == "core" || meta.id == "en-vi" || meta.id == "zh-auto" {
        return Err("Không được ghi đè gói đi kèm ứng dụng. Đổi trường id trong pack.json.".into());
    }

    db.begin_durable();
    let tx = db.conn.transaction().map_err(|e| e.to_string())?;
    let kept = snapshot_pack_links(&tx, &meta.id)?;
    tx.execute(
        "DELETE FROM examples WHERE entry_id IN (SELECT id FROM entries WHERE pack_id = ?1)",
        params![meta.id],
    )
    .map_err(|e| e.to_string())?;
    tx.execute(
        "DELETE FROM senses WHERE entry_id IN (SELECT id FROM entries WHERE pack_id = ?1)",
        params![meta.id],
    )
    .map_err(|e| e.to_string())?;
    tx.execute("DELETE FROM entries WHERE pack_id = ?1", params![meta.id])
        .map_err(|e| e.to_string())?;
    tx.execute(
        "INSERT INTO packs (id, name, version, priority, enabled, imported_at, file_path, entry_count)
         VALUES (?1, ?2, ?3, ?4, 1, datetime('now'), ?5, 0)
         ON CONFLICT(id) DO UPDATE SET
           name=excluded.name, version=excluded.version, priority=excluded.priority,
           enabled=1, imported_at=excluded.imported_at, file_path=excluded.file_path",
        params![meta.id, meta.name, meta.version, meta.priority, path.to_string_lossy()],
    )
    .map_err(|e| e.to_string())?;

    let mut added = 0i64;
    let mut skipped = 0i64;
    let mut errors = Vec::new();
    let add_only = meta.mode == "add_only";

    for (i, e) in entries.iter().enumerate() {
        let simp = e.simplified.trim();
        if simp.is_empty() {
            skipped += 1;
            errors.push(format!("Dòng {}: thiếu simplified", i + 1));
            continue;
        }
        let senses: Vec<String> = e
            .senses
            .iter()
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
            .collect();
        if senses.is_empty() {
            skipped += 1;
            errors.push(format!("Dòng {} ({simp}): thiếu nghĩa Việt", i + 1));
            continue;
        }
        if add_only {
            let exists: i64 = tx
                .query_row(
                    "SELECT COUNT(*) FROM entries WHERE simplified = ?1",
                    params![simp],
                    |r| r.get(0),
                )
                .unwrap_or(0);
            if exists > 0 {
                skipped += 1;
                continue;
            }
        }
        let pinyin = e.pinyin.clone().unwrap_or_default();
        let pinyin_num = pinyin.clone();
        let pinyin_n = pinyin_norm(&pinyin);
        tx.execute(
            "INSERT INTO entries (simplified, traditional, pinyin, pinyin_num, pinyin_norm, hsk, pack_id)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            params![
                simp,
                e.traditional,
                if pinyin.is_empty() { None } else { Some(pinyin) },
                if pinyin_num.is_empty() { None } else { Some(pinyin_num) },
                if pinyin_n.is_empty() { None } else { Some(pinyin_n) },
                e.hsk,
                meta.id
            ],
        )
        .map_err(|err| err.to_string())?;
        let eid = tx.last_insert_rowid();
        for (ord, g) in senses.iter().enumerate() {
            tx.execute(
                "INSERT INTO senses (entry_id, gloss_vi, source, ord) VALUES (?1, ?2, ?3, ?4)",
                params![eid, g, format!("pack:{}", meta.id), ord as i64],
            )
            .map_err(|err| err.to_string())?;
        }
        for ex in &e.examples {
            tx.execute(
                "INSERT INTO examples (entry_id, zh, vi, source) VALUES (?1, ?2, ?3, ?4)",
                params![eid, ex.zh, ex.vi, format!("pack:{}", meta.id)],
            )
            .map_err(|err| err.to_string())?;
        }
        added += 1;
    }

    tx.execute(
        "UPDATE packs SET entry_count = ?1 WHERE id = ?2",
        params![added, meta.id],
    )
    .map_err(|e| e.to_string())?;
    restore_pack_links(&tx, &meta.id, &kept)?;
    tx.commit().map_err(|e| e.to_string())?;
    db.rebuild_fts()?;
    db.end_durable();
    errors.truncate(40);
    Ok(ImportReport {
        pack_id: meta.id,
        added,
        updated: 0,
        skipped,
        errors,
    })
}

pub fn set_enabled(db: &Db, id: &str, enabled: bool) -> Result<(), String> {
    if id == "core" && !enabled {
        return Err("Không thể tắt gói lõi.".into());
    }
    db.begin_durable();
    db.conn
        .execute(
            "UPDATE packs SET enabled = ?1 WHERE id = ?2",
            params![enabled as i64, id],
        )
        .map_err(|e| e.to_string())?;
    let result = db.rebuild_fts();
    db.end_durable();
    result
}

pub fn remove_pack(db: &Db, id: &str) -> Result<(), String> {
    if id == "core" || id == "en-vi" || id == "zh-auto" {
        return Err("Không thể gỡ gói đi kèm ứng dụng.".into());
    }
    db.begin_durable();
    db.conn
        .execute(
            "DELETE FROM examples WHERE entry_id IN (SELECT id FROM entries WHERE pack_id = ?1)",
            params![id],
        )
        .map_err(|e| e.to_string())?;
    db.conn
        .execute(
            "DELETE FROM senses WHERE entry_id IN (SELECT id FROM entries WHERE pack_id = ?1)",
            params![id],
        )
        .map_err(|e| e.to_string())?;
    db.conn
        .execute(
            "DELETE FROM favorites WHERE entry_id IN (SELECT id FROM entries WHERE pack_id = ?1)",
            params![id],
        )
        .map_err(|e| e.to_string())?;
    db.conn
        .execute(
            "DELETE FROM reviews WHERE entry_id IN (SELECT id FROM entries WHERE pack_id = ?1)",
            params![id],
        )
        .map_err(|e| e.to_string())?;
    db.conn
        .execute("DELETE FROM entries WHERE pack_id = ?1", params![id])
        .map_err(|e| e.to_string())?;
    db.conn
        .execute("DELETE FROM packs WHERE id = ?1", params![id])
        .map_err(|e| e.to_string())?;
    let result = db.rebuild_fts();
    db.end_durable();
    result
}

pub fn export_pack(db: &Db, id: &str, dest: &Path) -> Result<(), String> {
    let (name, version, priority): (String, i64, i64) = db
        .conn
        .query_row(
            "SELECT name, version, priority FROM packs WHERE id = ?1",
            params![id],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
        )
        .map_err(|_| "Không tìm thấy gói".to_string())?;

    let mut stmt = db
        .conn
        .prepare(
            "SELECT e.id, e.simplified, e.traditional, e.pinyin, e.hsk FROM entries e WHERE e.pack_id = ?1",
        )
        .map_err(|e| e.to_string())?;
    let entry_rows: Vec<(i64, String, Option<String>, Option<String>, Option<i64>)> = stmt
        .query_map(params![id], |r| {
            Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?))
        })
        .map_err(|e| e.to_string())?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())?;

    let mut entries = Vec::new();
    for (eid, simplified, traditional, pinyin, hsk) in entry_rows {
        let mut sstmt = db
            .conn
            .prepare("SELECT gloss_vi FROM senses WHERE entry_id = ?1 ORDER BY ord")
            .map_err(|e| e.to_string())?;
        let senses: Vec<String> = sstmt
            .query_map(params![eid], |r| r.get(0))
            .map_err(|e| e.to_string())?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())?;
        let mut estmt = db
            .conn
            .prepare("SELECT zh, vi FROM examples WHERE entry_id = ?1")
            .map_err(|e| e.to_string())?;
        let examples: Vec<serde_json::Value> = estmt
            .query_map(params![eid], |r| {
                Ok(serde_json::json!({
                    "zh": r.get::<_, Option<String>>(0)?,
                    "vi": r.get::<_, Option<String>>(1)?,
                }))
            })
            .map_err(|e| e.to_string())?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())?;
        entries.push(serde_json::json!({
            "simplified": simplified,
            "traditional": traditional,
            "pinyin": pinyin,
            "hsk": hsk,
            "senses": senses,
            "examples": examples,
        }));
    }

    let doc = serde_json::json!({
        "pack": {
            "id": id,
            "name": name,
            "version": version,
            "priority": priority,
            "locale": "zh-vi",
            "mode": "upsert"
        },
        "entries": entries
    });
    fs::write(
        dest,
        serde_json::to_string_pretty(&doc).map_err(|e| e.to_string())?,
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

fn blank_to_none(value: Option<String>) -> Option<String> {
    value
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
}

pub fn add_manual_entry(db: &mut Db, draft: NewEntry) -> Result<AddEntryResult, String> {
    let simp = draft.simplified.trim().to_string();
    if simp.is_empty() {
        return Err("Thiếu chữ (simplified).".into());
    }
    let senses: Vec<String> = draft
        .senses
        .iter()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .collect();
    if senses.is_empty() {
        return Err("Cần ít nhất một nghĩa tiếng Việt.".into());
    }
    let hsk = match draft.hsk {
        Some(n) if (1..=9).contains(&n) => Some(n),
        Some(_) => return Err("HSK phải từ 1 đến 9, hoặc để trống.".into()),
        None => None,
    };
    let traditional = blank_to_none(draft.traditional);
    let pinyin = blank_to_none(draft.pinyin).unwrap_or_default();
    let pinyin_n = pinyin_norm(&pinyin);
    let pinyin_opt = if pinyin.is_empty() {
        None
    } else {
        Some(pinyin)
    };
    let pinyin_n_opt = if pinyin_n.is_empty() {
        None
    } else {
        Some(pinyin_n.clone())
    };
    let examples: Vec<(Option<String>, Option<String>)> = draft
        .examples
        .iter()
        .filter_map(|ex| {
            let zh = blank_to_none(ex.zh.clone());
            let vi = blank_to_none(ex.vi.clone());
            if zh.is_none() && vi.is_none() {
                None
            } else {
                Some((zh, vi))
            }
        })
        .collect();

    db.begin_durable();
    let tx = db.conn.transaction().map_err(|e| e.to_string())?;
    tx.execute(
        "INSERT INTO packs (id, name, version, priority, enabled, imported_at, entry_count)
         VALUES (?1, ?2, 1, 200, 1, datetime('now'), 0)
         ON CONFLICT(id) DO NOTHING",
        params![USER_PACK_ID, USER_PACK_NAME],
    )
    .map_err(|e| e.to_string())?;

    let existing: Option<i64> = tx
        .query_row(
            "SELECT id FROM entries
             WHERE pack_id = ?1 AND simplified = ?2 AND IFNULL(pinyin_norm, '') = ?3
             LIMIT 1",
            params![USER_PACK_ID, simp, pinyin_n],
            |r| r.get(0),
        )
        .optional()
        .map_err(|e| e.to_string())?;

    let (id, updated) = if let Some(eid) = existing {
        tx.execute(
            "UPDATE entries
             SET traditional = ?1, pinyin = ?2, pinyin_num = ?3, pinyin_norm = ?4, hsk = ?5
             WHERE id = ?6",
            params![
                traditional,
                &pinyin_opt,
                &pinyin_opt,
                &pinyin_n_opt,
                hsk,
                eid
            ],
        )
        .map_err(|e| e.to_string())?;
        tx.execute("DELETE FROM senses WHERE entry_id = ?1", params![eid])
            .map_err(|e| e.to_string())?;
        tx.execute("DELETE FROM examples WHERE entry_id = ?1", params![eid])
            .map_err(|e| e.to_string())?;
        (eid, true)
    } else {
        tx.execute(
            "INSERT INTO entries (simplified, traditional, pinyin, pinyin_num, pinyin_norm, hsk, pack_id)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            params![simp, &traditional, &pinyin_opt, &pinyin_opt, &pinyin_n_opt, hsk, USER_PACK_ID],
        )
        .map_err(|e| e.to_string())?;
        (tx.last_insert_rowid(), false)
    };

    for (ord, gloss) in senses.iter().enumerate() {
        tx.execute(
            "INSERT INTO senses (entry_id, gloss_vi, source, ord) VALUES (?1, ?2, 'user', ?3)",
            params![id, gloss, ord as i64],
        )
        .map_err(|e| e.to_string())?;
    }
    for (zh, vi) in &examples {
        tx.execute(
            "INSERT INTO examples (entry_id, zh, vi, source) VALUES (?1, ?2, ?3, 'user')",
            params![id, zh, vi],
        )
        .map_err(|e| e.to_string())?;
    }

    let enabled: i64 = tx
        .query_row(
            "SELECT enabled FROM packs WHERE id = ?1",
            params![USER_PACK_ID],
            |r| r.get(0),
        )
        .unwrap_or(0);
    if enabled != 0 {
        tx.execute("DELETE FROM fts_entries WHERE entry_id = ?1", params![id])
            .map_err(|e| e.to_string())?;
        tx.execute(
            "INSERT INTO fts_entries (simplified, traditional, pinyin_norm, pinyin_num, gloss_vi, entry_id)
             SELECT e.simplified, IFNULL(e.traditional,''), IFNULL(e.pinyin_norm,''),
                    IFNULL(e.pinyin_num,''), GROUP_CONCAT(s.gloss_vi, ' '), e.id
             FROM entries e JOIN senses s ON s.entry_id = e.id
             WHERE e.id = ?1
             GROUP BY e.id",
            params![id],
        )
        .map_err(|e| e.to_string())?;
    }

    tx.execute(
        "UPDATE packs SET entry_count = (SELECT COUNT(*) FROM entries WHERE pack_id = ?1) WHERE id = ?1",
        params![USER_PACK_ID],
    )
    .map_err(|e| e.to_string())?;
    tx.commit().map_err(|e| e.to_string())?;
    db.end_durable();
    Ok(AddEntryResult { id, updated })
}

pub fn write_template(path: &Path, kind: &str) -> Result<(), String> {
    let body = match kind {
        "csv" => csv_template(),
        "json" => json_template()?,
        _ => return Err("Định dạng mẫu chỉ hỗ trợ json hoặc csv.".into()),
    };
    if let Some(parent) = path.parent() {
        if !parent.as_os_str().is_empty() {
            fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }
    }
    fs::write(path, body).map_err(|e| e.to_string())?;
    Ok(())
}

fn json_template() -> Result<String, String> {
    let doc = serde_json::json!({
        "_huong_dan": {
            "cach_dung": "Đây là một gói hợp lệ. Sửa pack.id, pack.name và mảng entries, rồi dùng nút Thêm gói. Trường _huong_dan bị bỏ qua khi nhập.",
            "pack.id": "Mã gói, không dấu cách. Không dùng core, en-vi hoặc zh-auto. Nhập lại cùng id sẽ thay toàn bộ từ của gói đó. id user-words là gói từ nhập tay trong app: nhập file với id này sẽ thay các từ đã gõ.",
            "pack.name": "Tên hiển thị trong tab Gói dữ liệu.",
            "pack.version": "Số phiên bản, tuỳ ý.",
            "pack.priority": "Số càng lớn càng được ưu tiên khi một chữ có nhiều mục. Lõi là 0, Anh–Việt là 50, gói người dùng thường để 100.",
            "pack.mode": "upsert: ghi lại cả gói. add_only: bỏ qua chữ đã có simplified trong từ điển.",
            "entries.simplified": "Bắt buộc. Chữ giản thể, hoặc headword tiếng Anh.",
            "entries.traditional": "Phồn thể. Bỏ qua hoặc để trống nếu không có.",
            "entries.pinyin": "Phiên âm có dấu. Có thể bỏ.",
            "entries.hsk": "Số từ 1 đến 9, hoặc bỏ.",
            "entries.senses": "Mảng nghĩa tiếng Việt. Bắt buộc, ít nhất một nghĩa không rỗng.",
            "entries.examples": "Tuỳ chọn. Mỗi phần tử có zh và vi. File CSV không có cột ví dụ."
        },
        "pack": {
            "id": "goi-mau",
            "name": "Gói mẫu",
            "version": 1,
            "locale": "zh-vi",
            "priority": 100,
            "mode": "upsert"
        },
        "entries": [
            {
                "simplified": "汉语",
                "traditional": "漢語",
                "pinyin": "hàn yǔ",
                "hsk": 1,
                "senses": ["tiếng Hán", "tiếng Trung (ngôn ngữ)"],
                "examples": [
                    { "zh": "我在学习汉语。", "vi": "Tôi đang học tiếng Trung." }
                ]
            },
            {
                "simplified": "词典",
                "traditional": "詞典",
                "pinyin": "cí diǎn",
                "hsk": 3,
                "senses": ["từ điển"],
                "examples": []
            }
        ]
    });
    serde_json::to_string_pretty(&doc).map_err(|e| e.to_string())
}

fn csv_template() -> String {
    // BOM so Excel on Windows reads Vietnamese. Header names match the importer.
    let mut out = String::from("\u{feff}");
    out.push_str("simplified,traditional,pinyin,hsk,senses\n");
    out.push_str("汉语,漢語,hàn yǔ,1,tiếng Hán|tiếng Trung (ngôn ngữ)\n");
    out.push_str("词典,詞典,cí diǎn,3,từ điển\n");
    out
}

pub fn scan_packs(db: &mut Db, dir: &Path) -> Result<Vec<ImportReport>, String> {
    let mut reports = Vec::new();
    if !dir.exists() {
        return Ok(reports);
    }
    let mut files: Vec<std::path::PathBuf> = fs::read_dir(dir)
        .map_err(|e| e.to_string())?
        .filter_map(|e| e.ok().map(|e| e.path()))
        .collect();
    files.sort();
    for p in files {
        let ext = p
            .extension()
            .and_then(|s| s.to_str())
            .unwrap_or("")
            .to_lowercase();
        if !matches!(ext.as_str(), "json" | "csv" | "hydict" | "zip") {
            continue;
        }
        match import_pack(db, &p) {
            Ok(r) => reports.push(r),
            Err(e) => reports.push(ImportReport {
                pack_id: p.file_name().and_then(|s| s.to_str()).unwrap_or("?").into(),
                added: 0,
                updated: 0,
                skipped: 0,
                errors: vec![e],
            }),
        }
    }
    Ok(reports)
}

#[cfg(test)]
mod tests {
    use super::*;
    use rusqlite::Connection;
    use std::time::{SystemTime, UNIX_EPOCH};

    const SCHEMA: &str = "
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
          pack_id TEXT NOT NULL REFERENCES packs(id)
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
        CREATE VIRTUAL TABLE fts_entries USING fts5(
          simplified, traditional, pinyin_norm, pinyin_num, gloss_vi, entry_id UNINDEXED
        );
    ";

    fn mem() -> Db {
        let conn = Connection::open_in_memory().unwrap();
        conn.execute_batch(SCHEMA).unwrap();
        Db { conn }
    }

    fn draft(simp: &str, pinyin: &str, senses: &[&str]) -> NewEntry {
        NewEntry {
            simplified: simp.into(),
            traditional: None,
            pinyin: Some(pinyin.into()),
            hsk: Some(1),
            senses: senses.iter().map(|s| (*s).to_string()).collect(),
            examples: vec![PackExample {
                zh: Some("例".into()),
                vi: Some("ví dụ".into()),
            }],
        }
    }

    #[test]
    fn manual_entry_inserts_then_updates_same_headword() {
        let mut db = mem();
        let first = add_manual_entry(&mut db, draft("汉语", "hàn yǔ", &["tiếng Hán"])).unwrap();
        assert!(!first.updated);
        let second = add_manual_entry(&mut db, draft("汉语", "hàn yǔ", &["tiếng Trung"])).unwrap();
        assert!(second.updated);
        assert_eq!(first.id, second.id);

        let count: i64 = db
            .conn
            .query_row(
                "SELECT COUNT(*) FROM entries WHERE pack_id = 'user-words'",
                [],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(count, 1);
        let gloss: String = db
            .conn
            .query_row(
                "SELECT gloss_vi FROM senses WHERE entry_id = ?1",
                [first.id],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(gloss, "tiếng Trung");
        let hit: i64 = db
            .conn
            .query_row(
                "SELECT entry_id FROM fts_entries WHERE fts_entries MATCH 'Trung'",
                [],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(hit, first.id);

        let other = add_manual_entry(&mut db, draft("汉语", "hàn yǔ xué", &["khác"])).unwrap();
        assert!(!other.updated);
        assert_ne!(other.id, first.id);
    }

    #[test]
    fn manual_entry_rejects_empty_fields() {
        let mut db = mem();
        assert!(add_manual_entry(&mut db, draft("  ", "a", &["n"])).is_err());
        assert!(add_manual_entry(&mut db, draft("字", "a", &["  "])).is_err());
    }

    #[test]
    fn templates_import_as_valid_packs() {
        let stamp = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_millis();
        let dir = std::env::temp_dir().join(format!("hydict-tpl-{stamp}"));
        fs::create_dir_all(&dir).unwrap();
        let json_path = dir.join("mau.json");
        let csv_path = dir.join("mau.csv");
        write_template(&json_path, "json").unwrap();
        write_template(&csv_path, "csv").unwrap();

        let raw = fs::read_to_string(&json_path).unwrap();
        let (meta, entries) = parse_json_entries(&raw).unwrap();
        assert_eq!(meta.id, "goi-mau");
        assert_eq!(entries.len(), 2);
        assert_eq!(entries[0].senses.len(), 2);
        assert_eq!(entries[0].examples.len(), 1);

        let mut db = mem();
        let report = import_pack(&mut db, &json_path).unwrap();
        assert_eq!(report.added, 2);
        assert!(report.errors.is_empty());

        let mut db = mem();
        let report = import_pack(&mut db, &csv_path).unwrap();
        assert_eq!(report.added, 2);
        let senses: i64 = db
            .conn
            .query_row(
                "SELECT COUNT(*) FROM senses WHERE entry_id IN (SELECT id FROM entries WHERE simplified = '汉语')",
                [],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(senses, 2);
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn reimport_keeps_wordbook_and_review() {
        let stamp = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_millis();
        let path = std::env::temp_dir().join(format!("hydict-reimport-{stamp}.json"));
        fs::write(
            &path,
            r#"{
              "id": "goi-xuong",
              "name": "Xưởng",
              "entries": [
                {"simplified": "急停", "pinyin": "jí tíng", "senses": ["dừng khẩn"]},
                {"simplified": "气缸", "pinyin": "qì gāng", "senses": ["xi lanh"]}
              ]
            }"#,
        )
        .unwrap();

        let mut db = mem();
        db.conn
            .execute_batch(
                "PRAGMA foreign_keys = ON;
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
                 );",
            )
            .unwrap();
        import_pack(&mut db, &path).unwrap();
        let old_id: i64 = db
            .conn
            .query_row(
                "SELECT id FROM entries WHERE simplified = '急停'",
                [],
                |r| r.get(0),
            )
            .unwrap();
        db.conn
            .execute(
                "INSERT INTO favorites (entry_id, saved_at) VALUES (?1, '2020-01-02')",
                [old_id],
            )
            .unwrap();
        db.conn
            .execute(
                "INSERT INTO reviews (entry_id, ease, interval_days, reps, lapses, due_at)
                 VALUES (?1, 2.8, 4, 3, 1, '2030-05-01')",
                [old_id],
            )
            .unwrap();
        db.conn
            .execute(
                "INSERT INTO history (query, entry_id, looked_up_at) VALUES ('急停', ?1, '2020-01-02')",
                [old_id],
            )
            .unwrap();

        fs::write(
            &path,
            r#"{
              "id": "goi-xuong",
              "name": "Xưởng",
              "entries": [
                {"simplified": "急停", "pinyin": "jí tíng", "senses": ["dừng khẩn cấp"]}
              ]
            }"#,
        )
        .unwrap();
        import_pack(&mut db, &path).unwrap();

        let saved: (i64, String) = db
            .conn
            .query_row(
                "SELECT e.id, f.saved_at
                 FROM favorites f JOIN entries e ON e.id = f.entry_id
                 WHERE e.simplified = '急停'",
                [],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .unwrap();
        assert_eq!(saved.1, "2020-01-02");
        let due: String = db
            .conn
            .query_row(
                "SELECT due_at FROM reviews WHERE entry_id = ?1",
                [saved.0],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(due, "2030-05-01");
        let linked: i64 = db
            .conn
            .query_row("SELECT entry_id FROM history", [], |r| r.get(0))
            .unwrap();
        assert_eq!(linked, saved.0);
        let gone: i64 = db
            .conn
            .query_row(
                "SELECT COUNT(*) FROM entries WHERE simplified = '气缸'",
                [],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(gone, 0);
        let favs: i64 = db
            .conn
            .query_row("SELECT COUNT(*) FROM favorites", [], |r| r.get(0))
            .unwrap();
        assert_eq!(favs, 1);
        let _ = fs::remove_file(&path);
    }
}
