/**
 * Local persistence — expo-sqlite.
 *
 * Tables:
 *   sessions  — one row per study session (topic, start, duration, mode, note, quiz score)
 *   settings  — key/value store for user preferences
 *   quizzes   — summary row per quiz attempt (kept for analytics; sessions holds source of truth)
 */
import * as SQLite from 'expo-sqlite';
import { computeBoost } from './freshness-boost';

let _db: SQLite.SQLiteDatabase | null = null;

export function db(): SQLite.SQLiteDatabase {
  if (!_db) _db = SQLite.openDatabaseSync('prep.db');
  return _db;
}

export function initDb() {
  const d = db();
  d.execSync(`
    PRAGMA journal_mode = WAL;

    CREATE TABLE IF NOT EXISTS sessions (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      topic_id   TEXT NOT NULL,
      started_at INTEGER NOT NULL,
      ended_at   INTEGER NOT NULL,
      minutes    REAL NOT NULL,
      mode       TEXT NOT NULL CHECK (mode IN ('study','quiz','reference')),
      note       TEXT,
      correct    INTEGER,
      total      INTEGER
    );

    CREATE INDEX IF NOT EXISTS idx_sessions_topic ON sessions(topic_id);
    CREATE INDEX IF NOT EXISTS idx_sessions_ended ON sessions(ended_at);

    CREATE TABLE IF NOT EXISTS settings (
      key   TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS quizzes (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      topic_id    TEXT NOT NULL,
      answered_at INTEGER NOT NULL,
      correct     INTEGER NOT NULL,
      total       INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_quizzes_topic ON quizzes(topic_id);
  `);
}

export type SessionRow = {
  id: number;
  topic_id: string;
  started_at: number;
  ended_at: number;
  minutes: number;
  mode: 'study' | 'quiz' | 'reference';
  note: string | null;
  correct: number | null;
  total: number | null;
};

export type TopicStats = {
  topicId: string;
  totalMinutes: number;     // effective minutes (post-boost)
  rawMinutes: number;       // raw wall-clock minutes
  lastStudiedAt: number | null;
  sessionCount: number;
  lastQuizScore: number | null;
};

export function logSession(params: {
  topicId: string;
  startedAt: number;
  endedAt: number;
  mode: 'study' | 'quiz' | 'reference';
  note?: string | null;
  correct?: number | null;
  total?: number | null;
}): number {
  const d = db();
  const minutes = Math.max(0, (params.endedAt - params.startedAt) / 60000);
  const res = d.runSync(
    `INSERT INTO sessions (topic_id, started_at, ended_at, minutes, mode, note, correct, total)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    params.topicId,
    params.startedAt,
    params.endedAt,
    minutes,
    params.mode,
    params.note ?? null,
    params.correct ?? null,
    params.total ?? null,
  );
  return res.lastInsertRowId as number;
}

export function logQuiz(topicId: string, correct: number, total: number) {
  const d = db();
  d.runSync(
    `INSERT INTO quizzes (topic_id, answered_at, correct, total) VALUES (?, ?, ?, ?)`,
    topicId,
    Date.now(),
    correct,
    total,
  );
}

/**
 * Returns freshness-relevant stats for all topics.
 *
 * The `totalMinutes` field is EFFECTIVE minutes (after applying the
 * boost formula in freshness-boost.ts), not raw wall-clock minutes.
 * That's the number the color buckets and crown threshold read from.
 */
export function statsForAllTopics(): Record<string, TopicStats> {
  const d = db();
  const rows = d.getAllSync<SessionRow>(
    `SELECT * FROM sessions WHERE mode IN ('study','quiz') ORDER BY ended_at ASC`,
  );

  const quizRows = d.getAllSync<{ topic_id: string; last_score: number }>(
    `SELECT topic_id,
            (CAST(correct AS REAL) / NULLIF(total, 0)) AS last_score
     FROM quizzes
     WHERE id IN (SELECT MAX(id) FROM quizzes GROUP BY topic_id)`,
  );
  const quizMap = new Map(quizRows.map((r) => [r.topic_id, r.last_score]));

  const out: Record<string, TopicStats> = {};
  for (const r of rows) {
    const boost = computeBoost({
      mode: r.mode as 'study' | 'quiz' | 'reference',
      startedAt: r.started_at,
      endedAt: r.ended_at,
      correct: r.correct ?? undefined,
      total: r.total ?? undefined,
    });
    const prev = out[r.topic_id] ?? {
      topicId: r.topic_id,
      totalMinutes: 0,
      rawMinutes: 0,
      lastStudiedAt: null,
      sessionCount: 0,
      lastQuizScore: quizMap.get(r.topic_id) ?? null,
    };
    prev.totalMinutes += boost;
    prev.rawMinutes += r.minutes;
    prev.lastStudiedAt = Math.max(prev.lastStudiedAt ?? 0, r.ended_at);
    prev.sessionCount += 1;
    out[r.topic_id] = prev;
  }
  return out;
}

export function statsForTopic(topicId: string): TopicStats {
  return statsForAllTopics()[topicId] ?? {
    topicId,
    totalMinutes: 0,
    rawMinutes: 0,
    lastStudiedAt: null,
    sessionCount: 0,
    lastQuizScore: null,
  };
}

export function recentSessionsForTopic(topicId: string, limit = 20): SessionRow[] {
  const d = db();
  return d.getAllSync<SessionRow>(
    `SELECT * FROM sessions WHERE topic_id = ? ORDER BY ended_at DESC LIMIT ?`,
    topicId,
    limit,
  );
}

export function currentStreakDays(): number {
  const d = db();
  const rows = d.getAllSync<{ day: string }>(
    `SELECT DISTINCT date(ended_at / 1000, 'unixepoch', 'localtime') AS day
     FROM sessions
     WHERE mode IN ('study','quiz')
     ORDER BY day DESC`,
  );
  if (rows.length === 0) return 0;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  let streak = 0;
  for (let i = 0; i < rows.length; i++) {
    const expected = new Date(today);
    expected.setDate(today.getDate() - i);
    const key = expected.toISOString().slice(0, 10);
    if (rows[i].day === key) streak++;
    else break;
  }
  return streak;
}

export function totalLifetimeMinutes(): number {
  const d = db();
  const r = d.getFirstSync<{ t: number }>(
    `SELECT COALESCE(SUM(minutes), 0) AS t FROM sessions WHERE mode IN ('study','quiz')`,
  );
  return r?.t ?? 0;
}

export function resetAll() {
  const d = db();
  d.execSync(`DELETE FROM sessions; DELETE FROM quizzes; DELETE FROM settings;`);
}

// ───────────── Settings helpers ─────────────

export function getSetting(key: string): string | null {
  const d = db();
  const r = d.getFirstSync<{ value: string }>(`SELECT value FROM settings WHERE key = ?`, key);
  return r?.value ?? null;
}

export function setSetting(key: string, value: string) {
  const d = db();
  d.runSync(
    `INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = ?`,
    key,
    value,
    value,
  );
}

// Days with any study/quiz activity within the last N days (local-date keys YYYY-MM-DD)
export function activeDaysInLast(n: number): Set<string> {
  const d = db();
  const since = Date.now() - n * 24 * 60 * 60 * 1000;
  const rows = d.getAllSync<{ day: string }>(
    `SELECT DISTINCT date(ended_at / 1000, 'unixepoch', 'localtime') AS day
     FROM sessions
     WHERE mode IN ('study','quiz') AND ended_at >= ?`,
    since,
  );
  return new Set(rows.map((r) => r.day));
}
