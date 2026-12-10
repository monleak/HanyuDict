use chrono::{Duration, Utc};
use rusqlite::{params, Connection, OptionalExtension};
use serde::Serialize;
use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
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
    pub original_senses: Vec<Sense>,
    pub examples: Vec<Example>,
    pub favorite: bool,
    pub gloss_corrected: bool,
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
    let mut candidates: Vec<PathBuf> = Vec::new();
    if let Some(dir) = std::env::current_exe()
        .ok()
        .and_then(|p| p.parent().map(|p| p.to_path_buf()))
    {
        candidates.push(dir.join("resources/core.sqlite"));
        candidates.push(dir.join("core.sqlite"));
    }
    if let Ok(p) = app
        .path()
        .resolve("resources/core.sqlite", tauri::path::BaseDirectory::Resource)
    {
        candidates.push(p);
    }
    if let Ok(p) = app
        .path()
        .resolve("core.sqlite", tauri::path::BaseDirectory::Resource)
    {
        candidates.push(p);
    }
    candidates.push(PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("resources/core.sqlite"));
    candidates.push(PathBuf::from("resources/core.sqlite"));
    candidates.push(PathBuf::from("src-tauri/resources/core.sqlite"));
    for p in candidates {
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

#[derive(Debug, Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ReviewStats {
    pub total: i64,
    pub due: i64,
}

#[derive(Debug, Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct FavoritePackResult {
    pub added: i64,
    pub total: i64,
}

const GLOSS_OVERRIDE_DDL: &str = "CREATE TABLE IF NOT EXISTS gloss_overrides (
  simplified TEXT NOT NULL,
  pinyin_num TEXT NOT NULL DEFAULT '',
  ord INTEGER NOT NULL,
  gloss_vi TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (simplified, pinyin_num, ord)
);";

fn ensure_aux_tables(conn: &Connection) -> Result<(), String> {
    conn.execute_batch(
        "CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
         CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
         CREATE TABLE IF NOT EXISTS reviews (
           entry_id INTEGER PRIMARY KEY REFERENCES entries(id) ON DELETE CASCADE,
           ease REAL NOT NULL DEFAULT 2.5,
           interval_days INTEGER NOT NULL DEFAULT 0,
           reps INTEGER NOT NULL DEFAULT 0,
           lapses INTEGER NOT NULL DEFAULT 0,
           due_at TEXT NOT NULL,
           last_reviewed_at TEXT
         );
         CREATE INDEX IF NOT EXISTS idx_entries_simp_nocase ON entries(simplified COLLATE NOCASE);",
    )
    .map_err(|e| e.to_string())?;
    conn.execute_batch(GLOSS_OVERRIDE_DDL).map_err(|e| e.to_string())
}

fn sqlite_sidecar(dest: &Path, suffix: &str) -> PathBuf {
    PathBuf::from(format!("{}{}", dest.to_string_lossy(), suffix))
}

fn remove_sidecars(dest: &Path) {
    let _ = fs::remove_file(sqlite_sidecar(dest, "-wal"));
    let _ = fs::remove_file(sqlite_sidecar(dest, "-shm"));
}

fn wal_is_huge(dest: &Path) -> bool {
    fs::metadata(sqlite_sidecar(dest, "-wal"))
        .map(|m| m.len() > 2_000_000)
        .unwrap_or(false)
}

/// Merge the WAL into the main database file and fsync it.
/// Favorites live in the WAL until this runs. A power loss, or replacing the
/// core file without this step, drops them.
fn checkpoint_file(path: &Path) -> Result<(), String> {
    if !path.exists() {
        return Ok(());
    }
    let conn = Connection::open(path).map_err(|e| e.to_string())?;
    conn.busy_timeout(std::time::Duration::from_secs(8))
        .map_err(|e| e.to_string())?;
    conn.execute_batch("PRAGMA synchronous = FULL; PRAGMA wal_checkpoint(TRUNCATE);")
        .map_err(|e| format!("Không ghi được sổ từ xuống đĩa: {e}"))?;
    Ok(())
}

fn is_builtin_pack(id: &str) -> bool {
    matches!(id, "core" | "en-vi" | "zh-auto")
}

fn peek_core_version(path: &Path) -> Option<String> {
    if wal_is_huge(path) {
        return None;
    }
    let conn = Connection::open_with_flags(path, rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY).ok()?;
    let _ = conn.busy_timeout(std::time::Duration::from_millis(400));
    meta_get(&conn, "core_version")
}

fn restore_user_data(conn: &Connection, old: &Path) -> Result<(), String> {
    if !old.exists() {
        return Ok(());
    }
    let _ = conn.execute("DETACH DATABASE old", []);
    conn.execute(
        "ATTACH DATABASE ?1 AS old",
        params![old.to_string_lossy().as_ref()],
    )
    .map_err(|e| format!("ATTACH old: {e}"))?;
    let _ = conn.execute_batch(
        "INSERT OR REPLACE INTO settings(key, value) SELECT key, value FROM old.settings;
         INSERT INTO history (query, entry_id, looked_up_at)
           SELECT h.query,
                  (
                    SELECT e2.id
                    FROM entries e2
                    JOIN packs p2 ON p2.id = e2.pack_id
                    JOIN old.entries be ON be.id = h.entry_id
                    WHERE e2.simplified = be.simplified
                      AND IFNULL(e2.pinyin_num, '') = IFNULL(be.pinyin_num, '')
                    ORDER BY p2.priority DESC, e2.id
                    LIMIT 1
                  ),
                  h.looked_up_at
           FROM old.history h;
         INSERT OR REPLACE INTO packs (id, name, version, priority, enabled, imported_at, file_path, entry_count)
           SELECT id, name, version, priority, enabled, imported_at, file_path, entry_count
           FROM old.packs WHERE id NOT IN ('core', 'en-vi', 'zh-auto');
         INSERT INTO entries (simplified, traditional, pinyin, pinyin_num, pinyin_norm, hsk, radical, pack_id)
           SELECT simplified, traditional, pinyin, pinyin_num, pinyin_norm, hsk, radical, pack_id
           FROM old.entries WHERE pack_id NOT IN ('core', 'en-vi', 'zh-auto');
         INSERT INTO senses (entry_id, gloss_vi, source, ord)
           SELECT e.id, s.gloss_vi, s.source, s.ord
           FROM old.senses s
           JOIN old.entries be ON be.id = s.entry_id AND be.pack_id NOT IN ('core', 'en-vi', 'zh-auto')
           JOIN entries e ON e.pack_id = be.pack_id AND e.simplified = be.simplified
             AND IFNULL(e.pinyin_num,'') = IFNULL(be.pinyin_num,'');
         INSERT INTO examples (entry_id, zh, vi, source)
           SELECT e.id, x.zh, x.vi, x.source
           FROM old.examples x
           JOIN old.entries be ON be.id = x.entry_id AND be.pack_id NOT IN ('core', 'en-vi', 'zh-auto')
           JOIN entries e ON e.pack_id = be.pack_id AND e.simplified = be.simplified
             AND IFNULL(e.pinyin_num,'') = IFNULL(be.pinyin_num,'');
         INSERT OR IGNORE INTO favorites (entry_id, saved_at)
           SELECT picked.id, f.saved_at
           FROM old.favorites f
           JOIN old.entries be ON be.id = f.entry_id
           JOIN entries picked ON picked.id = (
             SELECT e2.id FROM entries e2
             JOIN packs p2 ON p2.id = e2.pack_id
             WHERE e2.simplified = be.simplified
               AND IFNULL(e2.pinyin_num,'') = IFNULL(be.pinyin_num,'')
             ORDER BY p2.priority DESC, e2.id
             LIMIT 1
           );
         INSERT OR REPLACE INTO reviews (entry_id, ease, interval_days, reps, lapses, due_at, last_reviewed_at)
           SELECT picked.id, r.ease, r.interval_days, r.reps, r.lapses, r.due_at, r.last_reviewed_at
           FROM old.reviews r
           JOIN old.entries be ON be.id = r.entry_id
           JOIN entries picked ON picked.id = (
             SELECT e2.id FROM entries e2
             JOIN packs p2 ON p2.id = e2.pack_id
             WHERE e2.simplified = be.simplified
               AND IFNULL(e2.pinyin_num,'') = IFNULL(be.pinyin_num,'')
             ORDER BY p2.priority DESC, e2.id
             LIMIT 1
           );",
    );
    let _ = conn.execute_batch(GLOSS_OVERRIDE_DDL);
    let has_overrides: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM old.sqlite_master WHERE type = 'table' AND name = 'gloss_overrides'",
            [],
            |r| r.get(0),
        )
        .unwrap_or(0);
    if has_overrides > 0 {
        let _ = conn.execute(
            "INSERT OR REPLACE INTO gloss_overrides (simplified, pinyin_num, ord, gloss_vi, updated_at)
             SELECT simplified, pinyin_num, ord, gloss_vi, updated_at FROM old.gloss_overrides",
            [],
        );
    }
    let _ = conn.execute("DETACH DATABASE old", []);
    Ok(())
}

fn replace_with_bundled(dest: &Path, bundled: &Path) -> Result<(), String> {
    checkpoint_file(dest)?;
    let bak = dest.with_extension("sqlite.bak");
    if dest.exists() {
        fs::copy(dest, &bak).map_err(|e| format!("Không sao lưu DB cũ: {e}"))?;
    }
    // Sidecars belong to the old file. Drop them before the new core lands,
    // otherwise SQLite replays the old WAL onto the replacement and corrupts it.
    remove_sidecars(dest);
    fs::copy(bundled, dest).map_err(|e| format!("Không copy được từ điển lõi: {e}"))?;
    let conn = Connection::open(dest).map_err(|e| e.to_string())?;
    conn.busy_timeout(std::time::Duration::from_secs(5))
        .map_err(|e| e.to_string())?;
    conn.execute_batch(
        "PRAGMA foreign_keys = OFF;
         PRAGMA journal_mode = WAL;
         PRAGMA synchronous = NORMAL;",
    )
    .map_err(|e| e.to_string())?;
    let _ = restore_user_data(&conn, &bak);
    conn.execute_batch("PRAGMA foreign_keys = ON;")
        .map_err(|e| e.to_string())?;
    let user_packs: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM entries WHERE pack_id NOT IN ('core', 'en-vi', 'zh-auto')",
            [],
            |r| r.get(0),
        )
        .unwrap_or(0);
    if user_packs > 0 {
        let db = Db { conn };
        db.rebuild_user_fts()?;
        db.end_durable();
    } else {
        let _ = conn.execute_batch("PRAGMA synchronous = FULL; PRAGMA wal_checkpoint(TRUNCATE);");
    }
    let _ = fs::remove_file(&bak);
    Ok(())
}

pub fn open_db(app: &AppHandle) -> Result<Db, String> {
    let data_dir = app_data_dir(app)?;
    fs::create_dir_all(&data_dir).map_err(|e| e.to_string())?;
    fs::create_dir_all(data_dir.join("packs")).map_err(|e| e.to_string())?;

    let dest = data_dir.join("hanyudict.sqlite");
    let src = resource_core(app)?;
    let bundled_ver = peek_core_version(&src).unwrap_or_else(|| "0".into());

    if !dest.exists() {
        fs::copy(&src, &dest).map_err(|e| format!("Không copy được từ điển lõi: {e}"))?;
        remove_sidecars(&dest);
    } else {
        // Replay the WAL before any version check. A read-only peek that fails,
        // or a core swap, used to delete the WAL and the saved words with it.
        let merged = checkpoint_file(&dest).is_ok();
        let local_ver = peek_core_version(&dest);
        let stale = local_ver.as_deref() != Some(bundled_ver.as_str());
        if merged && (stale || wal_is_huge(&dest)) {
            replace_with_bundled(&dest, &src)?;
        }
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
    Ok(Db { conn })
}

fn is_cjk_char(c: char) -> bool {
    let u = c as u32;
    (0x3400..=0x9FFF).contains(&u) || (0xF900..=0xFAFF).contains(&u)
}

struct Segmenter {
    jieba: jieba_rs::Jieba,
    fingerprint: String,
}

static SEGMENTER: Mutex<Option<Segmenter>> = Mutex::new(None);

fn pack_fingerprint(db: &Db) -> String {
    db.conn
        .query_row(
            "SELECT COUNT(*), IFNULL(MAX(e.id), 0), IFNULL(SUM(LENGTH(e.simplified)), 0)
             FROM entries e
             JOIN packs p ON p.id = e.pack_id AND p.enabled = 1
             WHERE e.pack_id NOT IN ('core', 'en-vi')",
            [],
            |r| Ok(format!("{}:{}:{}", r.get::<_, i64>(0)?, r.get::<_, i64>(1)?, r.get::<_, i64>(2)?)),
        )
        .unwrap_or_else(|_| "0".into())
}

fn build_segmenter(db: &Db) -> jieba_rs::Jieba {
    let mut jieba = jieba_rs::Jieba::new();
    let Ok(mut stmt) = db.conn.prepare(
        "SELECT e.simplified FROM entries e
         JOIN packs p ON p.id = e.pack_id AND p.enabled = 1
         WHERE e.pack_id NOT IN ('core', 'en-vi') AND length(e.simplified) >= 3",
    ) else {
        return jieba;
    };
    let Ok(rows) = stmt.query_map([], |row| row.get::<_, String>(0)) else {
        return jieba;
    };
    for word in rows.flatten() {
        if word.chars().count() >= 2 {
            jieba.add_word(&word, Some(300_000), None);
        }
    }
    jieba
}

pub fn cut_hanzi(db: &Db, text: &str) -> Vec<String> {
    let fingerprint = pack_fingerprint(db);
    let mut guard = SEGMENTER.lock().unwrap_or_else(|err| err.into_inner());
    let stale = guard.as_ref().map(|seg| seg.fingerprint != fingerprint).unwrap_or(true);
    if stale {
        *guard = Some(Segmenter {
            jieba: build_segmenter(db),
            fingerprint,
        });
    }
    guard
        .as_ref()
        .expect("segmenter")
        .jieba
        .cut(text, false)
        .into_iter()
        .map(|part| part.to_string())
        .collect()
}

fn is_hanzi_query(q: &str) -> bool {
    q.chars().any(is_cjk_char)
}

fn first_clause(gloss: &str) -> &str {
    gloss
        .split(['；', ';', ',', '，', '/', '|'])
        .next()
        .unwrap_or(gloss)
        .trim()
}

fn starts_phrase(gloss: &str, phrase: &str) -> bool {
    let Some(rest) = gloss.strip_prefix(phrase) else {
        return false;
    };
    match rest.chars().next() {
        None => true,
        Some(c) => !c.is_alphanumeric(),
    }
}

fn gloss_rank(gloss: &str, phrase: &str, exact_only: bool) -> Option<(i32, usize)> {
    let gloss = gloss.trim().to_lowercase();
    let phrase = phrase.trim().to_lowercase();
    if phrase.is_empty() {
        return None;
    }
    let rank = if gloss == phrase {
        0
    } else if first_clause(&gloss) == phrase {
        1
    } else if starts_phrase(&gloss, &phrase) {
        2
    } else if !exact_only && gloss.contains(&phrase) {
        3
    } else {
        return None;
    };
    Some((rank, gloss.chars().count()))
}

fn consider_vi_hit(
    best: &mut Option<(i32, usize, SearchHit)>,
    hit: SearchHit,
    want_latin: bool,
    phrase: &str,
    exact_only: bool,
) {
    if is_hanzi_query(&hit.simplified) == want_latin {
        return;
    }
    let Some((rank, len)) = gloss_rank(&hit.gloss, phrase, exact_only) else {
        return;
    };
    let replace = match best {
        None => true,
        Some((best_rank, best_len, _)) => rank < *best_rank || (rank == *best_rank && len < *best_len),
    };
    if replace {
        *best = Some((rank, len, hit));
    }
}

fn is_cjk_punct(c: char) -> bool {
    matches!(
        c,
        '，' | '。' | '！' | '？' | '、' | '；' | '：'
            | '“' | '”' | '‘' | '’' | '「' | '」' | '『' | '』'
            | '（' | '）' | '《' | '》' | '【' | '】'
            | '…' | '—' | '–' | '～' | '·' | '．' | '‧' | '　'
    )
}

fn trim_token(raw: &str) -> &str {
    raw.trim_matches(|c: char| c.is_whitespace() || c.is_ascii_punctuation() || is_cjk_punct(c))
}

fn looks_like_pinyin(q: &str) -> bool {
    let t = q.trim();
    !t.is_empty()
        && !is_hanzi_query(t)
        && !looks_like_english(t)
        && t.chars()
            .all(|c| c.is_ascii_alphabetic() || c.is_ascii_digit() || c.is_whitespace() || "āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜüv'".contains(c))
}

fn looks_like_english(q: &str) -> bool {
    let t = q.trim();
    t.chars().any(|c| matches!(c, '-' | '/' | '+' | '&' | '%' | '.' | ','))
        || t.split_whitespace().nth(1).is_some()
        || (t.chars().any(|c| c.is_ascii_digit()) && t.chars().any(|c| c.is_ascii_alphabetic()))
}

fn is_ascii_query(q: &str) -> bool {
    q.chars()
        .all(|c| c.is_ascii() || "āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜü".contains(c))
}

fn pinyin_norm(q: &str) -> String {
    q.to_lowercase()
        .chars()
        .filter(|c| c.is_ascii_alphabetic() || *c == 'ü' || *c == 'v')
        .map(|c| if c == 'ü' { 'v' } else { c })
        .collect()
}

fn like_escape(q: &str) -> String {
    q.replace('\\', "\\\\").replace('%', "\\%").replace('_', "\\_")
}

fn merge_hits(limit: i64, batches: impl IntoIterator<Item = Vec<SearchHit>>) -> Vec<SearchHit> {
    let mut out = Vec::new();
    let mut seen = HashSet::new();
    for batch in batches {
        for hit in batch {
            if seen.insert(hit.id) {
                out.push(hit);
                if out.len() as i64 >= limit {
                    return out;
                }
            }
        }
    }
    out
}

const LOOKUP_SQL: &str = r#"
WITH ranked AS (
  SELECT e.id, e.simplified, e.traditional, e.pinyin, e.pinyin_norm, e.hsk, e.pack_id, e.pinyin_num, p.priority,
         ROW_NUMBER() OVER (
           PARTITION BY e.simplified, IFNULL(e.pinyin_num, '')
           ORDER BY p.priority DESC, e.id
         ) AS rn
  FROM entries e
  JOIN packs p ON p.id = e.pack_id AND p.enabled = 1
  WHERE {where}
)
SELECT r.id, r.simplified, r.traditional, r.pinyin, r.hsk,
       (SELECT GROUP_CONCAT(s.gloss_vi, ' · ' ORDER BY s.ord, s.id) FROM senses s WHERE s.entry_id = r.id) AS gloss,
       r.pack_id
FROM ranked r
WHERE r.rn = 1
ORDER BY {order}
LIMIT ?1
"#;

fn clean_glosses(glosses: &[String]) -> Result<Vec<String>, String> {
    let cleaned: Vec<String> = glosses
        .iter()
        .map(|gloss| gloss.trim().to_string())
        .filter(|gloss| !gloss.is_empty())
        .collect();
    if cleaned.is_empty() {
        return Err("Cần ít nhất một nghĩa.".into());
    }
    if cleaned.len() > 12 {
        return Err("Tối đa 12 nghĩa.".into());
    }
    if cleaned.iter().any(|gloss| gloss.chars().count() > 500) {
        return Err("Mỗi nghĩa tối đa 500 ký tự.".into());
    }
    Ok(cleaned)
}

fn map_hit(row: &rusqlite::Row) -> rusqlite::Result<SearchHit> {
    Ok(SearchHit {
        id: row.get(0)?,
        simplified: row.get(1)?,
        traditional: row.get(2)?,
        pinyin: row.get(3)?,
        hsk: row.get(4)?,
        gloss: row.get::<_, Option<String>>(5)?.unwrap_or_default(),
        pack_id: row.get(6)?,
    })
}

impl Db {
    /// Next user-data transaction is fsynced, so a power cut does not drop it.
    pub fn begin_durable(&self) {
        let _ = self.conn.execute_batch("PRAGMA synchronous = FULL;");
    }

    /// Fold the WAL into the main file, then return to the faster setting.
    pub fn end_durable(&self) {
        let _ = self.conn.execute_batch("PRAGMA synchronous = FULL;");
        let _ = self.conn.execute_batch("PRAGMA wal_checkpoint(TRUNCATE);");
        let _ = self.conn.execute_batch("PRAGMA synchronous = NORMAL;");
    }

    pub fn search(&self, query: &str, limit: i64) -> Result<Vec<SearchHit>, String> {
        let mut hits = self.collect_hits(query, limit)?;
        self.overlay_hits(&mut hits)?;
        Ok(hits)
    }

    fn collect_hits(&self, query: &str, limit: i64) -> Result<Vec<SearchHit>, String> {
        let q = query.trim();
        if q.is_empty() {
            return Ok(vec![]);
        }
        let limit = limit.clamp(1, 80);
        if is_hanzi_query(q) {
            let hits = self.search_hanzi(q, limit)?;
            if !hits.is_empty() {
                return Ok(hits);
            }
            return self.search_hanzi_sentence(q, limit);
        }
        let hits = self.search_non_hanzi(q, limit)?;
        if !hits.is_empty() {
            return Ok(hits);
        }
        let pieces: Vec<String> = q
            .split_whitespace()
            .map(trim_token)
            .filter(|s| !s.is_empty())
            .map(|s| s.to_string())
            .collect();
        if pieces.len() < 2 {
            return Ok(hits);
        }
        self.lookup_tokens(&pieces, limit)
    }

    fn search_non_hanzi(&self, q: &str, limit: i64) -> Result<Vec<SearchHit>, String> {
        let latin = self.search_latin(q, limit)?;
        let pinyin = if looks_like_pinyin(q) {
            self.search_pinyin(q, limit)?
        } else {
            vec![]
        };
        let gloss = if !is_ascii_query(q) || (latin.is_empty() && pinyin.is_empty() && q.chars().count() >= 3) {
            self.search_gloss(q, limit)?
        } else {
            vec![]
        };
        Ok(merge_hits(limit, [latin, pinyin, gloss]))
    }

    fn exact_word_hits(&self, word: &str, limit: i64) -> Result<Vec<SearchHit>, String> {
        let sql = LOOKUP_SQL
            .replace("{where}", "(e.simplified = ?2 OR e.traditional = ?2)")
            .replace("{order}", "CASE WHEN simplified = ?2 THEN 0 ELSE 1 END, id");
        let mut stmt = self.conn.prepare(&sql).map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map(params![limit, word], map_hit)
            .map_err(|e| e.to_string())?;
        rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
    }

    fn search_hanzi_sentence(&self, q: &str, limit: i64) -> Result<Vec<SearchHit>, String> {
        let mut tokens: Vec<String> = Vec::new();
        for word in cut_hanzi(self, q) {
            let token = trim_token(&word);
            if token.is_empty() {
                continue;
            }
            if token.chars().any(is_cjk_char) {
                let known = self.exact_word_hits(token, 1)?;
                if known.is_empty() {
                    let chars: Vec<String> = token
                        .chars()
                        .filter(|c| is_cjk_char(*c))
                        .map(|c| c.to_string())
                        .collect();
                    if chars.is_empty() {
                        tokens.push(token.to_string());
                    } else {
                        tokens.extend(chars);
                    }
                } else {
                    tokens.push(token.to_string());
                }
            } else if token.chars().any(|c| c.is_alphanumeric()) {
                tokens.push(token.to_string());
            }
        }
        if tokens.is_empty() {
            return Ok(vec![]);
        }
        self.lookup_tokens(&tokens, limit)
    }

    fn lookup_tokens(&self, tokens: &[String], limit: i64) -> Result<Vec<SearchHit>, String> {
        let mut primary = Vec::new();
        let mut extra = Vec::new();
        let mut seen = HashSet::new();
        for token in tokens {
            let hits = if is_hanzi_query(token) {
                self.exact_word_hits(token, 6)?
            } else {
                self.search_non_hanzi(token, 6)?
            };
            let mut first = true;
            for hit in hits {
                if !seen.insert(hit.id) {
                    continue;
                }
                if first {
                    primary.push(hit);
                    first = false;
                } else {
                    extra.push(hit);
                }
            }
        }
        let cap = (tokens.len() as i64).max(limit).min(120) as usize;
        let extra_room = cap.saturating_sub(primary.len());
        if extra_room > 0 {
            primary.extend(extra.into_iter().take(extra_room));
        } else if primary.len() > cap {
            primary.truncate(cap);
        }
        Ok(primary)
    }

    fn search_latin(&self, q: &str, limit: i64) -> Result<Vec<SearchHit>, String> {
        let escaped = like_escape(q);
        let prefix = format!("{escaped}%");
        let contains = format!("%{escaped}%");
        let use_contains = q.chars().count() >= 3;
        let where_sql = if use_contains {
            "(e.pack_id = 'en-vi' OR (e.pinyin IS NULL AND IFNULL(e.pinyin_norm,'') = '')) \
             AND (e.simplified = ?2 COLLATE NOCASE OR e.simplified LIKE ?3 ESCAPE '\\' OR e.simplified LIKE ?4 ESCAPE '\\')"
        } else {
            "(e.pack_id = 'en-vi' OR (e.pinyin IS NULL AND IFNULL(e.pinyin_norm,'') = '')) \
             AND (e.simplified = ?2 COLLATE NOCASE OR e.simplified LIKE ?3 ESCAPE '\\')"
        };
        let sql = LOOKUP_SQL
            .replace("{where}", where_sql)
            .replace(
                "{order}",
                "CASE WHEN simplified = ?2 COLLATE NOCASE THEN 0 WHEN simplified LIKE ?3 ESCAPE '\\' THEN 1 ELSE 2 END, LENGTH(simplified), id",
            );
        let mut stmt = self.conn.prepare(&sql).map_err(|e| e.to_string())?;
        if use_contains {
            let rows = stmt
                .query_map(params![limit, q, prefix, contains], map_hit)
                .map_err(|e| e.to_string())?;
            rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
        } else {
            let rows = stmt
                .query_map(params![limit, q, prefix], map_hit)
                .map_err(|e| e.to_string())?;
            rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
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
        let exact_only = norm.chars().count() < 2;
        let sql = LOOKUP_SQL
            .replace(
                "{where}",
                if exact_only {
                    "e.pinyin_norm = ?2"
                } else {
                    "(e.pinyin_norm = ?2 OR e.pinyin_num LIKE ?3 OR e.pinyin_norm LIKE ?4)"
                },
            )
            .replace("{order}", "CASE WHEN pinyin_norm = ?2 THEN 0 ELSE 1 END, LENGTH(simplified), id");
        let mut stmt = self.conn.prepare(&sql).map_err(|e| e.to_string())?;
        if exact_only {
            let rows = stmt
                .query_map(params![limit, norm], map_hit)
                .map_err(|e| e.to_string())?;
            return rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string());
        }
        let num_like = format!("{}%", q.trim().to_lowercase());
        let norm_like = format!("{norm}%");
        let rows = stmt
            .query_map(params![limit, norm, num_like, norm_like], map_hit)
            .map_err(|e| e.to_string())?;
        rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
    }

    fn search_gloss(&self, q: &str, limit: i64) -> Result<Vec<SearchHit>, String> {
        let fts = q.replace('"', " ").trim().to_string();
        let base = if fts.is_empty() {
            vec![]
        } else {
            let sql = r#"
            WITH hits AS (
              SELECT entry_id FROM fts_entries WHERE gloss_vi MATCH ?2 LIMIT 80
            ),
            ranked AS (
              SELECT e.id, e.simplified, e.traditional, e.pinyin, e.hsk, e.pack_id, p.priority,
                     ROW_NUMBER() OVER (
                       PARTITION BY e.simplified, IFNULL(e.pinyin_num, '')
                       ORDER BY p.priority DESC, e.id
                     ) AS rn
              FROM hits h
              JOIN entries e ON e.id = h.entry_id
              JOIN packs p ON p.id = e.pack_id AND p.enabled = 1
            )
            SELECT r.id, r.simplified, r.traditional, r.pinyin, r.hsk,
                   (SELECT GROUP_CONCAT(s.gloss_vi, ' · ' ORDER BY s.ord, s.id) FROM senses s WHERE s.entry_id = r.id) AS gloss,
                   r.pack_id
            FROM ranked r WHERE r.rn = 1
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
                hits
            } else {
                let like = format!("%{q}%");
                let sql2 = LOOKUP_SQL
                    .replace(
                        "{where}",
                        "EXISTS (SELECT 1 FROM senses s WHERE s.entry_id = e.id AND s.gloss_vi LIKE ?2)",
                    )
                    .replace("{order}", "LENGTH(simplified), id");
                let mut stmt2 = self.conn.prepare(&sql2).map_err(|e| e.to_string())?;
                let rows = stmt2
                    .query_map(params![limit, like], map_hit)
                    .map_err(|e| e.to_string())?;
                rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())?
            }
        };
        let extra = self.search_by_override(q, limit)?;
        Ok(merge_hits(limit, [extra, base]))
    }

    fn search_by_override(&self, q: &str, limit: i64) -> Result<Vec<SearchHit>, String> {
        if q.trim().is_empty() || !self.gloss_override_table() {
            return Ok(vec![]);
        }
        let like = format!("%{}%", like_escape(q.trim()));
        let sql = LOOKUP_SQL
            .replace(
                "{where}",
                "EXISTS (SELECT 1 FROM gloss_overrides o WHERE o.simplified = e.simplified AND o.pinyin_num = IFNULL(e.pinyin_num, '') AND o.gloss_vi LIKE ?2 ESCAPE '\\')",
            )
            .replace("{order}", "LENGTH(simplified), id");
        let mut stmt = self.conn.prepare(&sql).map_err(|e| e.to_string())?;
        let rows = stmt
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
                    original_senses: vec![],
                    examples: vec![],
                    favorite: row.get::<_, i64>(9)? != 0,
                    gloss_corrected: false,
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
        self.apply_gloss(&mut entry)?;
        Ok(entry)
    }

    pub fn set_gloss_override(&self, entry_id: i64, glosses: &[String]) -> Result<EntryDetail, String> {
        let cleaned = clean_glosses(glosses)?;
        let (simplified, pinyin_num) = self.entry_head(entry_id)?;
        let original = self.sense_texts(entry_id)?;
        self.begin_durable();
        let tx = self.conn.unchecked_transaction().map_err(|e| e.to_string())?;
        tx.execute(
            "DELETE FROM gloss_overrides WHERE simplified = ?1 AND pinyin_num = ?2",
            params![simplified, pinyin_num],
        )
        .map_err(|e| e.to_string())?;
        if cleaned != original {
            for (ord, gloss) in cleaned.iter().enumerate() {
                tx.execute(
                    "INSERT INTO gloss_overrides (simplified, pinyin_num, ord, gloss_vi, updated_at)
                     VALUES (?1, ?2, ?3, ?4, datetime('now'))",
                    params![simplified, pinyin_num, ord as i64, gloss],
                )
                .map_err(|e| e.to_string())?;
            }
        }
        tx.commit().map_err(|e| e.to_string())?;
        self.end_durable();
        self.get_entry(entry_id)
    }

    pub fn clear_gloss_override(&self, entry_id: i64) -> Result<EntryDetail, String> {
        let (simplified, pinyin_num) = self.entry_head(entry_id)?;
        self.begin_durable();
        self.conn
            .execute(
                "DELETE FROM gloss_overrides WHERE simplified = ?1 AND pinyin_num = ?2",
                params![simplified, pinyin_num],
            )
            .map_err(|e| e.to_string())?;
        self.end_durable();
        self.get_entry(entry_id)
    }

    fn gloss_override_table(&self) -> bool {
        self.conn
            .query_row(
                "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'gloss_overrides'",
                [],
                |_| Ok(1i64),
            )
            .optional()
            .ok()
            .flatten()
            .is_some()
    }

    fn entry_head(&self, id: i64) -> Result<(String, String), String> {
        self.conn
            .query_row(
                "SELECT simplified, IFNULL(pinyin_num, '') FROM entries WHERE id = ?1",
                params![id],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .optional()
            .map_err(|e| e.to_string())?
            .ok_or_else(|| "Không tìm thấy mục từ".to_string())
    }

    fn sense_texts(&self, id: i64) -> Result<Vec<String>, String> {
        let mut stmt = self
            .conn
            .prepare("SELECT gloss_vi FROM senses WHERE entry_id = ?1 ORDER BY ord, id")
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map(params![id], |r| r.get::<_, String>(0))
            .map_err(|e| e.to_string())?;
        let mut out = rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())?;
        for gloss in &mut out {
            *gloss = gloss.trim().to_string();
        }
        out.retain(|gloss| !gloss.is_empty());
        Ok(out)
    }

    fn apply_gloss(&self, entry: &mut EntryDetail) -> Result<(), String> {
        entry.original_senses = entry.senses.clone();
        entry.gloss_corrected = false;
        let pinyin_num = entry.pinyin_num.clone().unwrap_or_default();
        let corrected = self.override_sense_rows(&entry.simplified, &pinyin_num)?;
        if !corrected.is_empty() {
            entry.senses = corrected;
            entry.gloss_corrected = true;
        }
        Ok(())
    }

    fn override_sense_rows(&self, simplified: &str, pinyin_num: &str) -> Result<Vec<Sense>, String> {
        if !self.gloss_override_table() {
            return Ok(vec![]);
        }
        let mut stmt = self
            .conn
            .prepare(
                "SELECT gloss_vi FROM gloss_overrides
                 WHERE simplified = ?1 AND pinyin_num = ?2
                 ORDER BY ord",
            )
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map(params![simplified, pinyin_num], |row| {
                Ok(Sense {
                    gloss_vi: row.get(0)?,
                    source: Some("user".into()),
                })
            })
            .map_err(|e| e.to_string())?;
        rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
    }

    fn override_first_gloss(&self, entry_id: i64) -> Result<Option<String>, String> {
        if !self.gloss_override_table() {
            return Ok(None);
        }
        self.conn
            .query_row(
                "SELECT o.gloss_vi FROM entries e
                 JOIN gloss_overrides o
                   ON o.simplified = e.simplified AND o.pinyin_num = IFNULL(e.pinyin_num, '')
                 WHERE e.id = ?1
                 ORDER BY o.ord
                 LIMIT 1",
                params![entry_id],
                |r| r.get(0),
            )
            .optional()
            .map_err(|e| e.to_string())
    }

    fn override_gloss_map(&self, ids: &[i64]) -> Result<HashMap<i64, String>, String> {
        if ids.is_empty() || !self.gloss_override_table() {
            return Ok(HashMap::new());
        }
        let list = ids.iter().map(|id| id.to_string()).collect::<Vec<_>>().join(",");
        let sql = format!(
            "SELECT e.id, o.gloss_vi
             FROM entries e
             JOIN gloss_overrides o
               ON o.simplified = e.simplified AND o.pinyin_num = IFNULL(e.pinyin_num, '')
             WHERE e.id IN ({list})
             ORDER BY e.id, o.ord"
        );
        let mut stmt = self.conn.prepare(&sql).map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([], |r| Ok((r.get::<_, i64>(0)?, r.get::<_, String>(1)?)))
            .map_err(|e| e.to_string())?;
        let mut grouped: HashMap<i64, Vec<String>> = HashMap::new();
        for row in rows {
            let (id, gloss) = row.map_err(|e| e.to_string())?;
            grouped.entry(id).or_default().push(gloss);
        }
        Ok(grouped
            .into_iter()
            .map(|(id, parts)| (id, parts.join(" · ")))
            .collect())
    }

    fn overlay_hits(&self, hits: &mut [SearchHit]) -> Result<(), String> {
        let ids: Vec<i64> = hits.iter().map(|hit| hit.id).collect();
        let map = self.override_gloss_map(&ids)?;
        for hit in hits.iter_mut() {
            if let Some(gloss) = map.get(&hit.id) {
                hit.gloss = gloss.clone();
            }
        }
        Ok(())
    }

    fn overlay_history(&self, items: &mut [HistoryItem]) -> Result<(), String> {
        let ids: Vec<i64> = items.iter().filter_map(|item| item.entry_id).collect();
        let map = self.override_gloss_map(&ids)?;
        for item in items.iter_mut() {
            if let Some(id) = item.entry_id {
                if let Some(gloss) = map.get(&id) {
                    item.gloss = Some(gloss.clone());
                }
            }
        }
        Ok(())
    }

    fn prune_history(&self) -> Result<(), String> {
        self.conn
            .execute(
                "DELETE FROM history WHERE looked_up_at < datetime('now', '-30 days')",
                [],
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

    pub fn add_history(&self, query: &str, entry_id: Option<i64>) -> Result<(), String> {
        self.conn
            .execute(
                "INSERT INTO history (query, entry_id, looked_up_at) VALUES (?1, ?2, datetime('now'))",
                params![query, entry_id],
            )
            .map_err(|e| e.to_string())?;
        self.prune_history()
    }

    pub fn list_history(&self) -> Result<Vec<HistoryItem>, String> {
        self.prune_history()?;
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
        let mut items = rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())?;
        self.overlay_history(&mut items)?;
        Ok(items)
    }

    pub fn clear_history(&self) -> Result<(), String> {
        self.conn.execute("DELETE FROM history", []).map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn toggle_favorite(&self, entry_id: i64) -> Result<bool, String> {
        self.begin_durable();
        let result = (|| {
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
        })();
        self.end_durable();
        result
    }

    pub fn favorite_pack(&self, pack_id: &str) -> Result<FavoritePackResult, String> {
        if is_builtin_pack(pack_id) {
            return Err("Chỉ thêm được gói bạn tự tạo hoặc nhập.".into());
        }
        let exists: i64 = self
            .conn
            .query_row("SELECT COUNT(*) FROM packs WHERE id = ?1", params![pack_id], |r| r.get(0))
            .map_err(|e| e.to_string())?;
        if exists == 0 {
            return Err("Không thấy gói này.".into());
        }
        self.begin_durable();
        let result = (|| {
            let added = self
                .conn
                .execute(
                    "INSERT OR IGNORE INTO favorites (entry_id, saved_at)
                     SELECT id, datetime('now') FROM entries WHERE pack_id = ?1",
                    params![pack_id],
                )
                .map_err(|e| e.to_string())?;
            let total: i64 = self
                .conn
                .query_row(
                    "SELECT COUNT(*) FROM favorites f
                     JOIN entries e ON e.id = f.entry_id
                     WHERE e.pack_id = ?1",
                    params![pack_id],
                    |r| r.get(0),
                )
                .map_err(|e| e.to_string())?;
            Ok(FavoritePackResult {
                added: added as i64,
                total,
            })
        })();
        self.end_durable();
        result
    }

    pub fn list_favorites(&self) -> Result<Vec<SearchHit>, String> {
        let mut stmt = self
            .conn
            .prepare(
                "SELECT e.id, e.simplified, e.traditional, e.pinyin, e.hsk,
                        GROUP_CONCAT(s.gloss_vi, ' · ' ORDER BY s.ord, s.id), e.pack_id
                 FROM favorites f
                 JOIN entries e ON e.id = f.entry_id
                 JOIN senses s ON s.entry_id = e.id
                 GROUP BY e.id
                 ORDER BY f.saved_at DESC",
            )
            .map_err(|e| e.to_string())?;
        let rows = stmt.query_map([], map_hit).map_err(|e| e.to_string())?;
        let mut hits = rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())?;
        self.overlay_hits(&mut hits)?;
        Ok(hits)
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
        let sql = "SELECT e.id, e.simplified, s.gloss_vi
                 FROM entries e
                 JOIN packs p ON p.id = e.pack_id AND p.enabled = 1
                 JOIN senses s ON s.entry_id = e.id
                 WHERE e.simplified = ?1 OR e.traditional = ?1
                 ORDER BY p.priority DESC, s.ord
                 LIMIT 1";
        let hit = if let Some(hit) = self
            .conn
            .query_row(sql, params![word], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))
            .optional()
            .ok()
            .flatten()
        {
            Some(hit)
        } else {
            let sql_ci = "SELECT e.id, e.simplified, s.gloss_vi
                 FROM entries e
                 JOIN packs p ON p.id = e.pack_id AND p.enabled = 1
                 JOIN senses s ON s.entry_id = e.id
                 WHERE (e.pack_id = 'en-vi' OR e.pinyin IS NULL)
                   AND e.simplified = ?1 COLLATE NOCASE
                 ORDER BY p.priority DESC, s.ord
                 LIMIT 1";
            self.conn
                .query_row(sql_ci, params![word], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))
                .optional()
                .ok()
                .flatten()
        };
        hit.map(|(id, head, gloss)| {
            let gloss = self.override_first_gloss(id).ok().flatten().unwrap_or(gloss);
            (id, head, gloss)
        })
    }

    pub fn lookup_vi_phrase(&self, phrase: &str, want_latin: bool, exact_only: bool) -> Option<SearchHit> {
        let phrase = phrase.trim();
        if phrase.is_empty() {
            return None;
        }
        let pattern = if exact_only {
            format!("{}%", like_escape(phrase))
        } else {
            format!("%{}%", like_escape(phrase))
        };
        let mut best: Option<(i32, usize, SearchHit)> = None;
        self.collect_vi_overrides(&pattern, want_latin, phrase, exact_only, &mut best);
        self.collect_vi_senses(&pattern, want_latin, phrase, exact_only, &mut best);
        best.map(|(_, _, hit)| hit)
    }

    fn collect_vi_overrides(
        &self,
        pattern: &str,
        want_latin: bool,
        phrase: &str,
        exact_only: bool,
        best: &mut Option<(i32, usize, SearchHit)>,
    ) {
        if !self.gloss_override_table() {
            return;
        }
        let Ok(mut stmt) = self.conn.prepare(
            "SELECT e.id, e.simplified, e.traditional, e.pinyin, e.hsk, o.gloss_vi, e.pack_id
             FROM gloss_overrides o
             JOIN entries e ON e.simplified = o.simplified AND o.pinyin_num = IFNULL(e.pinyin_num, '')
             JOIN packs p ON p.id = e.pack_id AND p.enabled = 1
             WHERE o.gloss_vi LIKE ?1 ESCAPE '\\'
             ORDER BY LENGTH(o.gloss_vi), p.priority DESC, o.ord
             LIMIT 40",
        ) else {
            return;
        };
        let Ok(rows) = stmt.query_map(params![pattern], map_hit) else {
            return;
        };
        for row in rows.flatten() {
            consider_vi_hit(best, row, want_latin, phrase, exact_only);
        }
    }

    fn collect_vi_senses(
        &self,
        pattern: &str,
        want_latin: bool,
        phrase: &str,
        exact_only: bool,
        best: &mut Option<(i32, usize, SearchHit)>,
    ) {
        let Ok(mut stmt) = self.conn.prepare(
            "SELECT e.id, e.simplified, e.traditional, e.pinyin, e.hsk, s.gloss_vi, e.pack_id
             FROM senses s
             JOIN entries e ON e.id = s.entry_id
             JOIN packs p ON p.id = e.pack_id AND p.enabled = 1
             WHERE s.gloss_vi LIKE ?1 ESCAPE '\\'
             ORDER BY LENGTH(s.gloss_vi), p.priority DESC
             LIMIT 40",
        ) else {
            return;
        };
        let Ok(rows) = stmt.query_map(params![pattern], map_hit) else {
            return;
        };
        for row in rows.flatten() {
            consider_vi_hit(best, row, want_latin, phrase, exact_only);
        }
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

    pub fn rebuild_user_fts(&self) -> Result<(), String> {
        self.conn
            .execute(
                "INSERT INTO fts_entries (simplified, traditional, pinyin_norm, pinyin_num, gloss_vi, entry_id)
                 SELECT e.simplified, IFNULL(e.traditional,''), IFNULL(e.pinyin_norm,''),
                        IFNULL(e.pinyin_num,''), GROUP_CONCAT(s.gloss_vi, ' '), e.id
                 FROM entries e JOIN senses s ON s.entry_id = e.id
                 JOIN packs p ON p.id = e.pack_id AND p.enabled = 1
                 WHERE e.pack_id NOT IN ('core', 'en-vi', 'zh-auto')
                 GROUP BY e.id",
                [],
            )
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn set_setting(&self, key: &str, value: &str) -> Result<(), String> {
        self.begin_durable();
        self.conn
            .execute(
                "INSERT INTO settings(key, value) VALUES (?1, ?2)
                 ON CONFLICT(key) DO UPDATE SET value = excluded.value",
                params![key, value],
            )
            .map_err(|e| e.to_string())?;
        self.end_durable();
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
            .query_row(
                "SELECT COUNT(*) FROM entries e
                 JOIN packs p ON p.id = e.pack_id AND p.enabled = 1",
                [],
                |r| r.get(0),
            )
            .unwrap_or(0)
    }

    pub fn list_review_queue(&self, due_only: bool) -> Result<Vec<SearchHit>, String> {
        let sql = if due_only {
            "SELECT e.id, e.simplified, e.traditional, e.pinyin, e.hsk,
                    GROUP_CONCAT(s.gloss_vi, ' · ' ORDER BY s.ord, s.id), e.pack_id
             FROM favorites f
             JOIN entries e ON e.id = f.entry_id
             JOIN senses s ON s.entry_id = e.id
             LEFT JOIN reviews r ON r.entry_id = e.id
             WHERE r.entry_id IS NULL OR r.due_at <= datetime('now')
             GROUP BY e.id
             ORDER BY COALESCE(r.due_at, f.saved_at) ASC"
        } else {
            "SELECT e.id, e.simplified, e.traditional, e.pinyin, e.hsk,
                    GROUP_CONCAT(s.gloss_vi, ' · ' ORDER BY s.ord, s.id), e.pack_id
             FROM favorites f
             JOIN entries e ON e.id = f.entry_id
             JOIN senses s ON s.entry_id = e.id
             LEFT JOIN reviews r ON r.entry_id = e.id
             GROUP BY e.id
             ORDER BY COALESCE(r.due_at, f.saved_at) ASC"
        };
        let mut stmt = self.conn.prepare(sql).map_err(|e| e.to_string())?;
        let rows = stmt.query_map([], map_hit).map_err(|e| e.to_string())?;
        let mut hits = rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())?;
        self.overlay_hits(&mut hits)?;
        Ok(hits)
    }

    pub fn review_stats(&self) -> Result<ReviewStats, String> {
        let total: i64 = self
            .conn
            .query_row("SELECT COUNT(*) FROM favorites", [], |r| r.get(0))
            .map_err(|e| e.to_string())?;
        let due: i64 = self
            .conn
            .query_row(
                "SELECT COUNT(*) FROM favorites f
                 LEFT JOIN reviews r ON r.entry_id = f.entry_id
                 WHERE r.entry_id IS NULL OR r.due_at <= datetime('now')",
                [],
                |r| r.get(0),
            )
            .map_err(|e| e.to_string())?;
        Ok(ReviewStats { total, due })
    }

    pub fn grade_review(&self, entry_id: i64, grade: i64) -> Result<(), String> {
        let exists: i64 = self
            .conn
            .query_row(
                "SELECT COUNT(*) FROM favorites WHERE entry_id = ?1",
                params![entry_id],
                |r| r.get(0),
            )
            .map_err(|e| e.to_string())?;
        if exists == 0 {
            return Err("Từ này chưa nằm trong sổ từ.".into());
        }
        self.begin_durable();
        let grade = grade.clamp(1, 3);
        let row = self
            .conn
            .query_row(
                "SELECT ease, interval_days, reps, lapses FROM reviews WHERE entry_id = ?1",
                params![entry_id],
                |r| {
                    Ok((
                        r.get::<_, f64>(0)?,
                        r.get::<_, i64>(1)?,
                        r.get::<_, i64>(2)?,
                        r.get::<_, i64>(3)?,
                    ))
                },
            )
            .optional()
            .map_err(|e| e.to_string())?;
        let (mut ease, mut interval, mut reps, mut lapses) = row.unwrap_or((2.5, 0, 0, 0));
        let now = Utc::now();
        let due_at = match grade {
            1 => {
                lapses += 1;
                reps = 0;
                interval = 0;
                ease = (ease - 0.2).max(1.3);
                now.format("%Y-%m-%d %H:%M:%S").to_string()
            }
            2 => {
                ease = (ease - 0.15).max(1.3);
                interval = if reps == 0 {
                    1
                } else {
                    ((interval as f64) * 1.2).round().max(1.0) as i64
                };
                reps += 1;
                (now + Duration::days(interval)).format("%Y-%m-%d %H:%M:%S").to_string()
            }
            _ => {
                interval = match reps {
                    0 => 1,
                    1 => 3,
                    _ => ((interval as f64) * ease).round().max(1.0) as i64,
                };
                reps += 1;
                (now + Duration::days(interval)).format("%Y-%m-%d %H:%M:%S").to_string()
            }
        };
        let last = now.format("%Y-%m-%d %H:%M:%S").to_string();
        self.conn
            .execute(
                "INSERT INTO reviews (entry_id, ease, interval_days, reps, lapses, due_at, last_reviewed_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
                 ON CONFLICT(entry_id) DO UPDATE SET
                   ease = excluded.ease,
                   interval_days = excluded.interval_days,
                   reps = excluded.reps,
                   lapses = excluded.lapses,
                   due_at = excluded.due_at,
                   last_reviewed_at = excluded.last_reviewed_at",
                params![entry_id, ease, interval, reps, lapses, due_at, last],
            )
            .map_err(|e| e.to_string())?;
        self.end_durable();
        Ok(())
    }

    pub fn clear_favorites(&self) -> Result<(), String> {
        self.begin_durable();
        let result = (|| {
            self.conn
                .execute(
                    "DELETE FROM reviews WHERE entry_id IN (SELECT entry_id FROM favorites)",
                    [],
                )
                .map_err(|e| e.to_string())?;
            self.conn.execute("DELETE FROM favorites", []).map_err(|e| e.to_string())?;
            Ok(())
        })();
        self.end_durable();
        result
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

#[cfg(test)]
mod search_sentence {
    use super::*;

    fn open_core() -> Db {
        let path = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("resources/core.sqlite");
        let conn = Connection::open(&path).expect("core.sqlite");
        Db { conn }
    }

    #[test]
    fn sentence_lists_each_word() {
        let hits = open_core().search("我今天去学校学习汉语", 50).unwrap();
        let words: Vec<&str> = hits.iter().map(|h| h.simplified.as_str()).collect();
        let want = ["我", "今天", "去", "学校", "学习", "汉语"];
        let mut at = 0;
        for word in &words {
            if at < want.len() && *word == want[at] {
                at += 1;
            }
        }
        assert_eq!(at, want.len(), "{words:?}");
    }

    #[test]
    fn punctuated_sentence_still_lists_words() {
        let hits = open_core().search("你好，世界！", 20).unwrap();
        let words: Vec<&str> = hits.iter().map(|h| h.simplified.as_str()).collect();
        assert!(words.iter().any(|w| *w == "你好"), "{words:?}");
        assert!(words.iter().any(|w| *w == "世界"), "{words:?}");
    }

    #[test]
    fn single_word_stays_a_headword() {
        let hits = open_core().search("你好", 20).unwrap();
        assert!(hits.iter().any(|h| h.simplified == "你好"), "{hits:?}");
    }
}

#[cfg(test)]
mod gloss_override {
    use super::*;

    fn mem() -> Db {
        let conn = Connection::open_in_memory().unwrap();
        conn.execute_batch(
            "CREATE TABLE packs (
               id TEXT PRIMARY KEY,
               name TEXT NOT NULL,
               version INTEGER NOT NULL DEFAULT 1,
               priority INTEGER NOT NULL DEFAULT 0,
               enabled INTEGER NOT NULL DEFAULT 1,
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
               pack_id TEXT NOT NULL
             );
             CREATE TABLE senses (
               id INTEGER PRIMARY KEY,
               entry_id INTEGER NOT NULL,
               gloss_vi TEXT NOT NULL,
               source TEXT,
               ord INTEGER NOT NULL DEFAULT 0
             );
             CREATE TABLE examples (
               id INTEGER PRIMARY KEY,
               entry_id INTEGER NOT NULL,
               zh TEXT,
               vi TEXT,
               source TEXT
             );
             CREATE TABLE favorites (
               entry_id INTEGER PRIMARY KEY,
               saved_at TEXT NOT NULL
             );",
        )
        .unwrap();
        ensure_aux_tables(&conn).unwrap();
        conn.execute(
            "INSERT INTO packs (id, name, priority, enabled) VALUES ('core', 'Lõi', 0, 1)",
            [],
        )
        .unwrap();
        conn.execute(
            "INSERT INTO entries (id, simplified, pinyin, pinyin_num, pinyin_norm, pack_id)
             VALUES (1, '泵', 'bèng', 'beng4', 'beng', 'core')",
            [],
        )
        .unwrap();
        conn.execute(
            "INSERT INTO senses (entry_id, gloss_vi, ord) VALUES (1, 'sai', 0)",
            [],
        )
        .unwrap();
        Db { conn }
    }

    #[test]
    fn correction_keeps_original_and_replaces_display() {
        let db = mem();
        let before = db.get_entry(1).unwrap();
        assert!(!before.gloss_corrected);
        assert_eq!(before.senses[0].gloss_vi, "sai");

        let edited = db.set_gloss_override(1, &["một".into(), "hai".into()]).unwrap();
        assert!(edited.gloss_corrected);
        assert_eq!(
            edited.senses.iter().map(|s| s.gloss_vi.as_str()).collect::<Vec<_>>(),
            vec!["một", "hai"]
        );
        assert_eq!(edited.original_senses[0].gloss_vi, "sai");

        let hits = db.search("泵", 5).unwrap();
        assert_eq!(hits[0].gloss, "một · hai");
        let by_new = db.search("một", 5).unwrap();
        assert_eq!(by_new[0].simplified, "泵");
        let by_old = db.search("sai", 5).unwrap();
        assert_eq!(by_old[0].simplified, "泵");
        assert_eq!(by_old[0].gloss, "một · hai");

        let same = db.set_gloss_override(1, &["sai".into()]).unwrap();
        assert!(!same.gloss_corrected);
        assert_eq!(same.senses[0].gloss_vi, "sai");

        let again = db.set_gloss_override(1, &["đúng".into()]).unwrap();
        assert!(again.gloss_corrected);
        let restored = db.clear_gloss_override(1).unwrap();
        assert!(!restored.gloss_corrected);
        assert_eq!(restored.original_senses[0].gloss_vi, "sai");
        assert_eq!(db.search("泵", 5).unwrap()[0].gloss, "sai");
    }
}

#[cfg(test)]
mod history_retention {
    use super::*;

    fn mem() -> Db {
        let conn = Connection::open_in_memory().unwrap();
        conn.execute_batch(
            "CREATE TABLE entries (
               id INTEGER PRIMARY KEY,
               simplified TEXT NOT NULL
             );
             CREATE TABLE senses (
               id INTEGER PRIMARY KEY,
               entry_id INTEGER NOT NULL,
               gloss_vi TEXT NOT NULL,
               ord INTEGER NOT NULL DEFAULT 0
             );
             CREATE TABLE history (
               id INTEGER PRIMARY KEY,
               query TEXT NOT NULL,
               entry_id INTEGER,
               looked_up_at TEXT NOT NULL
             );",
        )
        .unwrap();
        Db { conn }
    }

    #[test]
    fn drops_lookups_older_than_30_days() {
        let db = mem();
        db.conn
            .execute(
                "INSERT INTO history (query, looked_up_at) VALUES ('cũ', datetime('now', '-31 days'))",
                [],
            )
            .unwrap();
        db.conn
            .execute(
                "INSERT INTO history (query, looked_up_at) VALUES ('mới', datetime('now'))",
                [],
            )
            .unwrap();

        let items = db.list_history().unwrap();
        assert_eq!(items.len(), 1);
        assert_eq!(items[0].query, "mới");
        let left: i64 = db
            .conn
            .query_row("SELECT COUNT(*) FROM history", [], |r| r.get(0))
            .unwrap();
        assert_eq!(left, 1);
    }
}

#[cfg(test)]
mod wordbook_persist {
    use super::*;
    use std::time::{SystemTime, UNIX_EPOCH};

    fn fresh() -> (PathBuf, Db) {
        let stamp = SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_nanos();
        let path = std::env::temp_dir().join(format!("hanyudict-fav-{stamp}.sqlite"));
        let _ = fs::remove_file(&path);
        remove_sidecars(&path);
        let conn = Connection::open(&path).unwrap();
        conn.execute_batch(
            "PRAGMA journal_mode = WAL;
             PRAGMA synchronous = NORMAL;
             CREATE TABLE packs (
               id TEXT PRIMARY KEY,
               name TEXT NOT NULL,
               version INTEGER NOT NULL DEFAULT 1,
               priority INTEGER NOT NULL DEFAULT 0,
               enabled INTEGER NOT NULL DEFAULT 1,
               entry_count INTEGER NOT NULL DEFAULT 0
             );
             CREATE TABLE entries (
               id INTEGER PRIMARY KEY,
               simplified TEXT NOT NULL,
               pack_id TEXT NOT NULL
             );
             CREATE TABLE favorites (
               entry_id INTEGER PRIMARY KEY,
               saved_at TEXT NOT NULL
             );
             INSERT INTO packs (id, name) VALUES ('core', 'Lõi'), ('user-words', 'Từ tự thêm');
             INSERT INTO entries (id, simplified, pack_id) VALUES
               (1, '你好', 'user-words'),
               (2, '词典', 'user-words'),
               (3, '我', 'core');",
        )
        .unwrap();
        (path, Db { conn })
    }

    fn cleanup(path: &Path) {
        let _ = fs::remove_file(path);
        remove_sidecars(path);
    }

    #[test]
    fn favorite_is_in_the_main_file_before_the_connection_closes() {
        let (path, db) = fresh();
        let mode: String = db
            .conn
            .query_row("PRAGMA journal_mode", [], |r| r.get(0))
            .unwrap();
        assert_eq!(mode.to_lowercase(), "wal");
        assert!(db.toggle_favorite(1).unwrap());
        let wal_len = fs::metadata(sqlite_sidecar(&path, "-wal"))
            .map(|m| m.len())
            .unwrap_or(0);
        assert_eq!(wal_len, 0, "sổ từ phải nằm trong file chính, không chỉ trong WAL");
        drop(db);
        remove_sidecars(&path);
        let conn = Connection::open(&path).unwrap();
        let n: i64 = conn
            .query_row("SELECT COUNT(*) FROM favorites", [], |r| r.get(0))
            .unwrap();
        assert_eq!(n, 1);
        drop(conn);
        cleanup(&path);
    }

    #[test]
    fn favorite_pack_adds_the_user_pack_once() {
        let (path, db) = fresh();
        let first = db.favorite_pack("user-words").unwrap();
        assert_eq!(first.added, 2);
        assert_eq!(first.total, 2);
        let again = db.favorite_pack("user-words").unwrap();
        assert_eq!(again.added, 0);
        assert_eq!(again.total, 2);
        assert!(db.favorite_pack("core").is_err());
        let wal_len = fs::metadata(sqlite_sidecar(&path, "-wal"))
            .map(|m| m.len())
            .unwrap_or(0);
        assert_eq!(wal_len, 0);
        drop(db);
        cleanup(&path);
    }
}
