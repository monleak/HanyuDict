import { useMemo, type RefObject } from "react";
import { api } from "../lib/api";
import type { EntryDetail, HistoryItem, SearchHit } from "../lib/types";
import { isLatinHead } from "../lib/types";
import { GlossActions, GlossSession, OpenSenses } from "./GlossEdit";
import Icon from "./Icon";

type ReadingHit = {
  id: number;
  pinyin?: string | null;
  gloss: string;
  hsk?: number | null;
  packId: string;
};

type HitGroup = {
  key: string;
  simplified: string;
  traditional?: string | null;
  readings: ReadingHit[];
};

function groupSearchHits(hits: SearchHit[]): HitGroup[] {
  const out: HitGroup[] = [];
  const byHead = new Map<string, HitGroup>();
  for (const hit of hits) {
    const latin = isLatinHead(hit.simplified);
    const key = latin ? `id:${hit.id}` : hit.simplified;
    let group = latin ? undefined : byHead.get(key);
    if (!group) {
      group = {
        key,
        simplified: hit.simplified,
        traditional: hit.traditional ?? null,
        readings: [],
      };
      out.push(group);
      if (!latin) byHead.set(key, group);
    }
    const pinyin = hit.pinyin?.trim() || "";
    const same = group.readings.find((reading) => (reading.pinyin?.trim() || "") === pinyin);
    if (same) {
      if (hit.gloss && !same.gloss.split(" · ").includes(hit.gloss)) {
        same.gloss = same.gloss ? `${same.gloss} · ${hit.gloss}` : hit.gloss;
      }
      if (same.hsk == null && hit.hsk) same.hsk = hit.hsk;
    } else {
      group.readings.push({
        id: hit.id,
        pinyin: hit.pinyin ?? null,
        gloss: hit.gloss,
        hsk: hit.hsk ?? null,
        packId: hit.packId,
      });
    }
    if (hit.traditional && (!group.traditional || group.traditional === group.simplified)) {
      group.traditional = hit.traditional;
    }
  }
  return out;
}

function sharedHsk(readings: ReadingHit[]): number | null {
  const levels = [...new Set(readings.map((reading) => reading.hsk).filter((level): level is number => level != null))];
  return levels.length === 1 ? levels[0] : null;
}

type Props = {
  query: string;
  hits: SearchHit[];
  entry: EntryDetail | null;
  script: "hans" | "hant";
  history: HistoryItem[];
  booting: boolean;
  captureShortcut: string;
  searchRef: RefObject<HTMLInputElement | null>;
  onQuery: (q: string) => void;
  onRememberCaret: (el: HTMLInputElement) => void;
  onOpenEntry: (id: number) => void;
  onInk: () => void;
  onCapture: () => void;
  onPaste: () => void;
  onFav: () => void;
  onGlossUpdated: (entry: EntryDetail) => void;
  onStatus: (msg: string) => void;
  onClearHistory: () => void;
};

export default function SearchScreen({
  query,
  hits,
  entry,
  script,
  history,
  booting,
  captureShortcut,
  searchRef,
  onQuery,
  onRememberCaret,
  onOpenEntry,
  onInk,
  onCapture,
  onPaste,
  onFav,
  onGlossUpdated,
  onStatus,
  onClearHistory,
}: Props) {
  const groups = useMemo(() => groupSearchHits(hits), [hits]);
  const openGroup = entry ? groups.find((group) => group.readings.some((reading) => reading.id === entry.id)) : undefined;
  const multiReadings = openGroup && openGroup.readings.length > 1 ? openGroup.readings : null;
  const openHsk = multiReadings ? sharedHsk(multiReadings) : null;
  const qTrim = query.trim();
  const hanziCount = [...qTrim].filter((c) => /[\u3400-\u9FFF\uF900-\uFAFF]/.test(c)).length;
  const sentenceBreak =
    hanziCount >= 2 &&
    hits.length > 0 &&
    !hits.some((h) => h.simplified === qTrim || h.traditional === qTrim) &&
    hits.every((h) => [...h.simplified].length < hanziCount);
  const hero = entry ? (script === "hant" ? entry.traditional || entry.simplified : entry.simplified) : "";

  return (
    <>
      <header className="toolbar">
        <label className="search-field">
          <Icon name="search" />
          <input
            ref={searchRef}
            value={query}
            onChange={(e) => {
              onRememberCaret(e.target);
              onQuery(e.target.value);
            }}
            onSelect={(e) => onRememberCaret(e.currentTarget)}
            onBlur={(e) => onRememberCaret(e.currentTarget)}
            placeholder="Gõ chữ Hán, pinyin, tiếng Anh hoặc nghĩa tiếng Việt…"
            aria-label="Tra từ"
            autoFocus
            disabled={booting}
          />
        </label>
        <button
          type="button"
          onClick={async () => {
            const next = await api.convert(query, "hans");
            onQuery(next);
          }}
        >
          <span className="script-mark">简</span>
          Giản
        </button>
        <button
          type="button"
          onClick={async () => {
            const next = await api.convert(query, "hant");
            onQuery(next);
          }}
        >
          <span className="script-mark">繁</span>
          Phồn
        </button>
        <button type="button" className="primary" onClick={onInk}>
          <Icon name="pen" />
          Vẽ tay
        </button>
        <button type="button" onClick={onCapture} disabled={booting}>
          <Icon name="camera" />
          Chụp{captureShortcut ? <kbd>{captureShortcut}</kbd> : null}
        </button>
        <button type="button" onClick={onPaste} disabled={booting}>
          <Icon name="clipboard" />
          Dán ảnh
        </button>
      </header>
      <div className="split">
        <section className="list">
          {hits.length === 0 && !query && (
            <div className="empty">
              <p>Tra từ Hán, pinyin (nihao / nǐ hǎo), tiếng Anh (PLC, sensor) hoặc nghĩa Việt.</p>
              <h3>Lịch sử</h3>
              {history.length === 0 && <p className="muted">Chưa có lịch sử.</p>}
              {history.map((h) => (
                <button
                  key={h.id}
                  className="hit"
                  type="button"
                  onClick={() => (h.entryId ? onOpenEntry(h.entryId) : onQuery(h.query))}
                >
                  <b>{h.simplified || h.query}</b>
                  <span>{h.gloss || ""}</span>
                </button>
              ))}
              {history.length > 0 && (
                <button type="button" className="ghost" onClick={onClearHistory}>
                  <Icon name="trash" />
                  Xóa lịch sử
                </button>
              )}
            </div>
          )}
          {sentenceBreak && <p className="muted pad">Các từ trong câu</p>}
          {groups.map((group) => {
            const head = script === "hant" ? group.traditional || group.simplified : group.simplified;
            const latin = isLatinHead(group.simplified);
            const selected = group.readings.some((reading) => reading.id === entry?.id);
            const hsk = sharedHsk(group.readings);
            const single = group.readings.length === 1 ? group.readings[0] : null;
            if (!single) {
              return (
                <div key={group.key} className={`hit multi${selected ? " on" : ""}`}>
                  <b>{head}</b>
                  <span className="reads">
                    {group.readings.map((reading) => (
                      <button
                        key={reading.id}
                        type="button"
                        className={`read${reading.id === entry?.id ? " on" : ""}`}
                        onClick={() => void onOpenEntry(reading.id)}
                      >
                        <i>{reading.pinyin}</i>
                        <span>{reading.gloss}</span>
                      </button>
                    ))}
                  </span>
                  {hsk ? <em>HSK {hsk}</em> : null}
                </div>
              );
            }
            return (
              <button
                key={group.key}
                className={`hit${latin ? " latin" : ""}${selected ? " on" : ""}`}
                type="button"
                onClick={() => void onOpenEntry(single.id)}
              >
                <b>{head}</b>
                <i>{single.pinyin}</i>
                {hsk ? <em>HSK {hsk}</em> : single.packId === "en-vi" ? <em>EN–VI</em> : single.packId === "zh-auto" ? <em>TĐH</em> : null}
                <span>{single.gloss}</span>
              </button>
            );
          })}
        </section>
        <section className="detail">
          {!entry && <p className="muted">Chọn một mục từ để xem nghĩa.</p>}
          {entry && (
            <GlossSession entry={entry} onUpdated={onGlossUpdated} onStatus={onStatus}>
              <div className={isLatinHead(hero) ? "hanzi-hero latin" : "hanzi-hero"}>{hero}</div>
              {entry.traditional && entry.traditional !== entry.simplified && (
                <p className="trad">{script === "hant" ? `Giản thể: ${entry.simplified}` : `Phồn thể: ${entry.traditional}`}</p>
              )}
              {multiReadings ? (
                <>
                  <div className="meta">
                    {openHsk ? <span>HSK {openHsk}</span> : null}
                    <span>{entry.packName}</span>
                    {entry.glossCorrected ? <span>Đã sửa</span> : null}
                  </div>
                  {multiReadings.map((reading) => (
                    <div className="reading" key={reading.id}>
                      {reading.id === entry.id ? (
                        <p className="py">{reading.pinyin}</p>
                      ) : (
                        <button type="button" className="reading-switch" onClick={() => void onOpenEntry(reading.id)}>
                          <span className="py">{reading.pinyin}</span>
                          <small>Xem mục này</small>
                        </button>
                      )}
                      {reading.id === entry.id ? (
                        <OpenSenses />
                      ) : (
                        <ol className="senses">
                          {reading.gloss
                            .split(" · ")
                            .filter(Boolean)
                            .map((sense, i) => (
                              <li key={i}>{sense}</li>
                            ))}
                        </ol>
                      )}
                    </div>
                  ))}
                </>
              ) : (
                <>
                  <p className="py">{entry.pinyin}</p>
                  <div className="meta">
                    {entry.hsk ? <span>HSK {entry.hsk}</span> : null}
                    <span>{entry.packName}</span>
                    {entry.glossCorrected ? <span>Đã sửa</span> : null}
                  </div>
                  <OpenSenses />
                </>
              )}
              {entry.examples.length > 0 && (
                <div className="examples">
                  {entry.examples.map((ex, i) => (
                    <p key={i}>
                      <b>{ex.zh}</b>
                      <span>{ex.vi}</span>
                    </p>
                  ))}
                </div>
              )}
              <GlossActions>
                <button type="button" className={entry.favorite ? "" : "primary"} aria-pressed={entry.favorite} onClick={onFav}>
                  <Icon name={entry.favorite ? "bookmarkOn" : "bookmark"} />
                  {entry.favorite ? "Đã lưu" : "Lưu vào sổ từ"}
                </button>
              </GlossActions>
            </GlossSession>
          )}
        </section>
      </div>
    </>
  );
}
