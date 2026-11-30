import { randomUUID } from 'node:crypto'

export const RETENTION_MS = 7 * 86400000
// 试用事件白名单：核心漏斗（send/card_*）+ 陪伴功能互动（羁绊/心情/朋友圈/形象/服务/仪式）。
// 表带 CHECK 约束，扩展时通过 analyticsEventsSql 与旧库自动迁移。
const EVENT_WHITELIST = ['send', 'first_send', 'card_preview', 'card_save', 'card_open', 'card_send',
  'mood_checkin', 'moment_post', 'moment_like', 'moment_comment', 'character_moment',
  'avatar_save', 'service_click', 'letter_open', 'wish_make', 'anniversary_save', 'gift_send',
  'feedback_send', 'memory_save', 'invite_redeemed', 'first_reply', 'message_retry', 'interaction_visit', 'interaction_card_save', 'interaction_card_send',
  ...['choices', 'story', 'timer', 'seasonal'].flatMap(kind =>
    ['start', 'finish'].map(step => 'interaction_' + kind + '_' + step))]
const analyticsEventsSql = () => `event TEXT NOT NULL CHECK(event IN (${EVENT_WHITELIST.map(name => "'" + name + "'").join(',')}))`
export function createAnalytics(db, clock = () => new Date()) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS analytics_visitors (
      visitorId TEXT PRIMARY KEY REFERENCES visitors(id) ON DELETE CASCADE,
      analysisId TEXT NOT NULL UNIQUE
    );
    CREATE TABLE IF NOT EXISTS trial_events (
      analysisId TEXT NOT NULL REFERENCES analytics_visitors(analysisId) ON DELETE CASCADE,
      ${analyticsEventsSql()},
      occurredAt TEXT NOT NULL
    );
  `)
  // SQLite CHECK constraints require a table rebuild for existing installations.
  const schema = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'trial_events'").get().sql
  if (EVENT_WHITELIST.some(event => !schema.includes("'" + event + "'"))) {
    db.exec('BEGIN IMMEDIATE')
    try {
      db.exec(`CREATE TABLE trial_events_next (
        analysisId TEXT NOT NULL REFERENCES analytics_visitors(analysisId) ON DELETE CASCADE,
        ${analyticsEventsSql()},
        occurredAt TEXT NOT NULL
      );
      INSERT INTO trial_events_next SELECT analysisId, event, occurredAt FROM trial_events ORDER BY rowid;
      DROP TABLE trial_events;
      ALTER TABLE trial_events_next RENAME TO trial_events;`)
      db.exec('COMMIT')
    } catch (error) { db.exec('ROLLBACK'); throw error }
  }
  db.exec(`
    CREATE INDEX IF NOT EXISTS trial_events_time ON trial_events(occurredAt);
    CREATE INDEX IF NOT EXISTS trial_events_visitor ON trial_events(analysisId, event, occurredAt);
    CREATE UNIQUE INDEX IF NOT EXISTS trial_first_send ON trial_events(analysisId) WHERE event = 'first_send';
  `)
  const prune = () => db.prepare('DELETE FROM trial_events WHERE occurredAt <= ?')
    .run(new Date(clock().getTime() - RETENTION_MS).toISOString())
  prune()
  return {
    prune,
    record(visitorId, event) {
      prune()
      db.prepare('INSERT INTO analytics_visitors VALUES (?, ?) ON CONFLICT(visitorId) DO NOTHING').run(visitorId, randomUUID())
      const { analysisId } = db.prepare('SELECT analysisId FROM analytics_visitors WHERE visitorId = ?').get(visitorId)
      db.prepare('INSERT OR IGNORE INTO trial_events VALUES (?, ?, ?)').run(analysisId, event, clock().toISOString())
    },
  }
}

// Inputs are already restricted to the event table's three allowlisted fields.
export function trialMetrics(events, asOf = new Date()) {
  const day = value => new Date(new Date(value).getTime() + 8 * 3600000).toISOString().slice(0, 10)
  const end = new Date(asOf).getTime()
  if (!Number.isFinite(end)) throw new Error('Invalid as-of timestamp')
  const start = end - RETENTION_MS
  const groups = new Map()
  for (const event of events) {
    const timestamp = new Date(event.occurredAt).getTime()
    if (!(timestamp > start && timestamp <= end)) continue
    if (!groups.has(event.analysisId)) groups.set(event.analysisId, [])
    groups.get(event.analysisId).push(event)
  }
  let senders = 0, savers = 0, matureSavers = 0, returners = 0, openers = 0, converters = 0, windowSavingVisitors = 0
  for (const rows of groups.values()) {
    const times = name => rows.filter(row => row.event === name).map(row => row.occurredAt).sort()
    const firstSend = times('send')[0]
    const save = times('card_save').find(time => firstSend && time >= firstSend)
    const opens = times('card_open')
    if (firstSend) senders++
    if (save) savers++
    const firstSave = times('card_save')[0]
    if (firstSave) {
      windowSavingVisitors++
      const nextDay = day(new Date(new Date(firstSave).getTime() + 86400000))
      if (day(asOf) > nextDay) {
        matureSavers++
        if (opens.some(time => day(time) === nextDay)) returners++
      }
    }
    if (opens.length) {
      openers++
      if (times('card_send').some(time => time >= opens[0])) converters++
    }
  }
  const metric = (numerator, denominator) => ({ numerator, denominator, rate: denominator ? numerator / denominator : null })
  const interactionGroups = [...groups.values()].map(rows => new Set(rows.map(row => row.event)))
  const count = predicate => interactionGroups.filter(predicate).length
  const byKind = Object.fromEntries(['choices', 'story', 'timer', 'seasonal'].map(kind => {
    const start = 'interaction_' + kind + '_start', finish = 'interaction_' + kind + '_finish'
    return [kind, metric(count(events => events.has(start) && events.has(finish)), count(events => events.has(start)))]
  }))
  const completedInteraction = events => Object.keys(byKind).some(kind => events.has('interaction_' + kind + '_finish'))
  return {
    windowSavingVisitors,
    ...(interactionGroups.some(events => ['invite_redeemed', 'first_reply', 'message_retry'].some(event => events.has(event))) && {
      trial: {
        redeemed: count(events => events.has('invite_redeemed')),
        firstReplyAfterRedemption: metric(count(events => events.has('invite_redeemed') && events.has('first_reply')), count(events => events.has('invite_redeemed'))),
        retryingSenders: metric(count(events => events.has('send') && events.has('message_retry')), count(events => events.has('send'))),
      },
    }),
    ...(interactionGroups.some(events => [...events].some(event => event.startsWith('interaction_'))) && {
      interactions: {
        visitors: count(events => events.has('interaction_visit')),
        completionByKind: byKind,
        cardSave: metric(count(events => completedInteraction(events) && events.has('interaction_card_save')), count(completedInteraction)),
        cardContinue: metric(count(events => events.has('interaction_card_save') && events.has('interaction_card_send')), count(events => events.has('interaction_card_save'))),
      },
    }),
    senderSaveRate: metric(savers, senders),
    saverNextDayReturnRate: metric(returners, matureSavers),
    openToSendRate: metric(converters, openers),
  }
}
