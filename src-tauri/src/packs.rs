use rusqlite::params;
use serde::{Deserialize, Serialize};
use std::fs;
use std::io::Read;
use std::path::Path;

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
        let meta: PackMeta = serde_json::from_value(v.get("pack").cloned().unwrap_or(v.clone()))
            .unwrap_or_default();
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
    let mut rdr = csv::ReaderBuilder::new()
        .flexible(true)
        .from_reader(raw);
    let mut entries = Vec::new();
    for rec in rdr.deserialize::<std::collections::HashMap<String, String>>() {
        let row = rec.map_err(|e| e.to_string())?;
        let get = |k: &str| row.get(k).cloned().or_else(|| row.get(&k.to_lowercase()).cloned());
        let simplified = get("simplified").or_else(|| get("simp")).unwrap_or_default();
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
    if meta.id == "core" {
        return Err("Không được ghi đè gói lõi. Đổi trường id trong pack.json.".into());
    }

    let tx = db.conn.transaction().map_err(|e| e.to_string())?;
    tx.execute("DELETE FROM examples WHERE entry_id IN (SELECT id FROM entries WHERE pack_id = ?1)", params![meta.id])
        .map_err(|e| e.to_string())?;
    tx.execute("DELETE FROM senses WHERE entry_id IN (SELECT id FROM entries WHERE pack_id = ?1)", params![meta.id])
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
    tx.commit().map_err(|e| e.to_string())?;
    db.rebuild_fts()?;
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
    db.conn
        .execute(
            "UPDATE packs SET enabled = ?1 WHERE id = ?2",
            params![enabled as i64, id],
        )
        .map_err(|e| e.to_string())?;
    db.rebuild_fts()
}

pub fn remove_pack(db: &Db, id: &str) -> Result<(), String> {
    if id == "core" || id == "en-vi" {
        return Err("Không thể gỡ gói lõi.".into());
    }
    db.conn
        .execute("DELETE FROM examples WHERE entry_id IN (SELECT id FROM entries WHERE pack_id = ?1)", params![id])
        .map_err(|e| e.to_string())?;
    db.conn
        .execute("DELETE FROM senses WHERE entry_id IN (SELECT id FROM entries WHERE pack_id = ?1)", params![id])
        .map_err(|e| e.to_string())?;
    db.conn
        .execute("DELETE FROM favorites WHERE entry_id IN (SELECT id FROM entries WHERE pack_id = ?1)", params![id])
        .map_err(|e| e.to_string())?;
    db.conn
        .execute("DELETE FROM reviews WHERE entry_id IN (SELECT id FROM entries WHERE pack_id = ?1)", params![id])
        .map_err(|e| e.to_string())?;
    db.conn
        .execute("DELETE FROM entries WHERE pack_id = ?1", params![id])
        .map_err(|e| e.to_string())?;
    db.conn
        .execute("DELETE FROM packs WHERE id = ?1", params![id])
        .map_err(|e| e.to_string())?;
    db.rebuild_fts()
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
        .query_map(params![id], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?)))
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
    fs::write(dest, serde_json::to_string_pretty(&doc).map_err(|e| e.to_string())?)
        .map_err(|e| e.to_string())?;
    Ok(())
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
