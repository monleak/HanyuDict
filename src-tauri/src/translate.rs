use serde::Serialize;

use crate::db::Db;

#[derive(Debug, Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct TranslateSegment {
    pub src: String,
    pub dst: String,
    pub entry_id: Option<i64>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TranslateResult {
    pub text: String,
    pub engine: String,
    pub note: String,
    pub segments: Vec<TranslateSegment>,
}

fn is_cjk(c: char) -> bool {
    let u = c as u32;
    (0x3400..=0x9FFF).contains(&u) || (0xF900..=0xFAFF).contains(&u)
}

fn first_gloss(gloss: &str) -> String {
    gloss
        .split(['；', ';', ',', '，'])
        .next()
        .unwrap_or(gloss)
        .trim()
        .to_string()
}

pub fn translate(db: &Db, text: &str, direction: &str) -> TranslateResult {
    let text = text.trim();
    if text.is_empty() {
        return TranslateResult {
            text: String::new(),
            engine: "none".into(),
            note: String::new(),
            segments: vec![],
        };
    }
    match direction {
        "vi-zh" => translate_vi_zh(db, text),
        "en-vi" => translate_en_vi(db, text),
        "vi-en" => translate_vi_en(db, text),
        _ => translate_zh_vi(db, text),
    }
}

fn translate_zh_vi(db: &Db, text: &str) -> TranslateResult {
    static JIEBA: std::sync::OnceLock<jieba_rs::Jieba> = std::sync::OnceLock::new();
    let jieba = JIEBA.get_or_init(jieba_rs::Jieba::new);
    let words = jieba.cut(text, false);
    let mut out = Vec::new();
    let mut segments = Vec::new();
    for w in words {
        if w.chars().all(|c| !is_cjk(c)) {
            out.push(w.to_string());
            segments.push(TranslateSegment {
                src: w.to_string(),
                dst: w.to_string(),
                entry_id: None,
            });
            continue;
        }
        if let Some((id, _, gloss)) = db.lookup_word(w) {
            let dst = first_gloss(&gloss);
            out.push(dst.clone());
            segments.push(TranslateSegment {
                src: w.to_string(),
                dst,
                entry_id: Some(id),
            });
        } else if w.chars().count() > 1 {
            let mut buf = String::new();
            for ch in w.chars() {
                let s = ch.to_string();
                if let Some((id, _, gloss)) = db.lookup_word(&s) {
                    let dst = first_gloss(&gloss);
                    buf.push_str(&dst);
                    segments.push(TranslateSegment {
                        src: s,
                        dst,
                        entry_id: Some(id),
                    });
                } else {
                    buf.push(ch);
                    segments.push(TranslateSegment {
                        src: s,
                        dst: ch.to_string(),
                        entry_id: None,
                    });
                }
            }
            out.push(buf);
        } else {
            out.push(w.to_string());
            segments.push(TranslateSegment {
                src: w.to_string(),
                dst: w.to_string(),
                entry_id: None,
            });
        }
    }
    TranslateResult {
        text: out.join(" "),
        engine: "dictionary".into(),
        note: "Dịch từng từ bằng từ điển. Bấm chữ nguồn bên dưới để tra. Nếu đã tải model neural, bản dịch câu sẽ hiện phía trên.".into(),
        segments,
    }
}

fn translate_vi_zh(db: &Db, text: &str) -> TranslateResult {
    translate_vi_target(db, text, false)
}

fn translate_vi_en(db: &Db, text: &str) -> TranslateResult {
    translate_vi_target(db, text, true)
}

fn translate_vi_target(db: &Db, text: &str, to_en: bool) -> TranslateResult {
    let mut out = Vec::new();
    let mut segments = Vec::new();
    for token in text.split_whitespace() {
        let clean = token.trim_matches(|c: char| c.is_ascii_punctuation());
        if clean.is_empty() {
            out.push(token.to_string());
            segments.push(TranslateSegment {
                src: token.to_string(),
                dst: token.to_string(),
                entry_id: None,
            });
            continue;
        }
        let hit = if to_en {
            db.lookup_vi_to_en(clean)
        } else {
            db.lookup_vi_to_zh(clean)
        };
        if let Some(hit) = hit {
            out.push(hit.simplified.clone());
            segments.push(TranslateSegment {
                src: clean.to_string(),
                dst: hit.simplified,
                entry_id: Some(hit.id),
            });
        } else {
            out.push(token.to_string());
            segments.push(TranslateSegment {
                src: token.to_string(),
                dst: token.to_string(),
                entry_id: None,
            });
        }
    }
    TranslateResult {
        text: out.join(if to_en { " " } else { "" }),
        engine: "dictionary".into(),
        note: if to_en {
            "Dịch Việt→Anh bằng tra nghĩa từ điển. Bấm cụm để tra.".into()
        } else {
            "Dịch Việt→Trung bằng tra nghĩa từ điển. Bấm cụm để tra.".into()
        },
        segments,
    }
}

fn clean_en_token(token: &str) -> String {
    token
        .trim_matches(|c: char| !c.is_ascii_alphanumeric() && c != '/' && c != '+' && c != '%')
        .to_string()
}

fn translate_en_vi(db: &Db, text: &str) -> TranslateResult {
    let tokens: Vec<&str> = text.split_whitespace().collect();
    let mut out = Vec::new();
    let mut segments = Vec::new();
    let mut i = 0;
    while i < tokens.len() {
        let mut matched: Option<(usize, i64, String)> = None;
        let max = (tokens.len() - i).min(6);
        for len in (1..=max).rev() {
            let parts: Vec<String> = tokens[i..i + len].iter().map(|t| clean_en_token(t)).collect();
            if parts.iter().any(|p| p.is_empty()) {
                continue;
            }
            let phrase = parts.join(" ");
            if let Some((id, head, gloss)) = db.lookup_word(&phrase) {
                if !is_cjk_str(&head) {
                    matched = Some((len, id, first_gloss(&gloss)));
                    break;
                }
            }
        }
        if let Some((len, id, dst)) = matched {
            let src = tokens[i..i + len].join(" ");
            out.push(dst.clone());
            segments.push(TranslateSegment {
                src,
                dst,
                entry_id: Some(id),
            });
            i += len;
        } else {
            out.push(tokens[i].to_string());
            segments.push(TranslateSegment {
                src: tokens[i].to_string(),
                dst: tokens[i].to_string(),
                entry_id: None,
            });
            i += 1;
        }
    }
    TranslateResult {
        text: out.join(" "),
        engine: "dictionary".into(),
        note: "Dịch Anh→Việt bằng từ điển (ưu tiên thuật ngữ tự động hoá). Bấm cụm nguồn để tra.".into(),
        segments,
    }
}

fn is_cjk_str(s: &str) -> bool {
    s.chars().any(is_cjk)
}

pub fn convert_script(text: &str, to: &str) -> String {
    let target = match to {
        "hant" | "zh-hant" | "traditional" => zhconv::Variant::ZhTW,
        _ => zhconv::Variant::ZhCN,
    };
    zhconv::zhconv(text, target)
}
