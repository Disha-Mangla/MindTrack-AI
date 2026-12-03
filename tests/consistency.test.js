import assert from "node:assert/strict";
import {
  ACTIVITY_THRESHOLDS,
  buildConsistencyData,
  formatDateKeyInTimeZone,
  getActivityLevel,
} from "../js/consistency.js";

// 1. Intensity thresholds
assert.equal(getActivityLevel(0), 0);
assert.equal(getActivityLevel(1), 1);
assert.equal(getActivityLevel(2), 1);
assert.equal(getActivityLevel(3), 2);
assert.equal(getActivityLevel(5), 2);
assert.equal(getActivityLevel(6), 3);
assert.equal(getActivityLevel(12), 3);
assert.equal(getActivityLevel(4, { light: 1, moderate: 5, high: 10 }), 1);

// 2. Empty state
{
  const now = new Date("2026-12-03T12:00:00Z");
  const empty = buildConsistencyData([], { now, timeZone: "UTC" });
  assert.equal(empty.currentStreak, 0);
  assert.equal(empty.longestStreak, 0);
  assert.equal(empty.activeDays, 0);
  assert.equal(empty.hasActivity, false);
  assert.ok(empty.weeks.length >= 25);
  assert.ok(empty.weeks.every((week) => week.length === 7));
  assert.ok(empty.monthLabels.length >= 5);
  const nonFuture = empty.weeks.flat().filter((d) => !d.isFuture);
  assert.ok(nonFuture.every((d) => d.level === 0 && d.attempts === 0));
}

// 3. Current streak (active today), longest streak, deduplication, and future date exclusion
{
  const now = new Date("2026-12-03T12:00:00Z");
  const history = [
    // Historical 4-day streak in November
    { questionId: "JS001", topic: "JavaScript", correct: true, timestamp: "2026-11-10T10:00:00Z" },
    { questionId: "JS002", topic: "JavaScript", correct: false, timestamp: "2026-11-11T10:00:00Z" },
    { questionId: "DB001", topic: "DBMS", correct: true, timestamp: "2026-11-12T10:00:00Z" },
    { questionId: "DB002", topic: "DBMS", correct: true, timestamp: "2026-11-13T10:00:00Z" },
    // Current 2-day streak (Dec 2 & Dec 3), with duplicate entry on Dec 3 and 6 unique attempts on Dec 3
    { questionId: "PY001", topic: "Python Programming", correct: true, timestamp: "2026-12-02T09:00:00Z" },
    { questionId: "PY002", topic: "Python Programming", correct: true, timestamp: "2026-12-03T08:00:00Z" },
    { questionId: "PY002", topic: "Python Programming", correct: true, timestamp: "2026-12-03T08:00:00Z" }, // duplicate
    { questionId: "PY003", topic: "Python Programming", correct: false, timestamp: "2026-12-03T08:01:00Z" },
    { questionId: "PY004", topic: "Python Programming", correct: true, timestamp: "2026-12-03T08:02:00Z" },
    { questionId: "PY005", topic: "Python Programming", correct: true, timestamp: "2026-12-03T08:03:00Z" },
    { questionId: "PY006", topic: "Python Programming", correct: true, timestamp: "2026-12-03T08:04:00Z" },
    { questionId: "PY007", topic: "Python Programming", correct: false, timestamp: "2026-12-03T08:05:00Z" },
    // Future date should be ignored
    { questionId: "OS001", topic: "Operating Systems", correct: true, timestamp: "2026-12-05T10:00:00Z" },
  ];

  const data = buildConsistencyData(history, { now, timeZone: "UTC" });
  assert.equal(data.currentStreak, 2);
  assert.equal(data.longestStreak, 4);
  assert.equal(data.activeDays, 6);
  assert.equal(data.hasActivity, true);

  const todayCell = data.weeks.flat().find((d) => d.dateKey === "2026-12-03");
  assert.ok(todayCell);
  assert.equal(todayCell.attempts, 6);
  assert.equal(todayCell.correct, 4);
  assert.equal(todayCell.level, 3);
}

// 4. Yesterday maintains current streak if today has no activity yet; missing yesterday breaks it
{
  const now = new Date("2026-12-03T12:00:00Z");
  const yesterdayActive = buildConsistencyData(
    [
      { questionId: "JS001", correct: true, timestamp: "2026-12-01T10:00:00Z" },
      { questionId: "JS002", correct: true, timestamp: "2026-12-02T10:00:00Z" },
    ],
    { now, timeZone: "UTC" }
  );
  assert.equal(yesterdayActive.currentStreak, 2);

  const broken = buildConsistencyData(
    [{ questionId: "JS001", correct: true, timestamp: "2026-12-01T10:00:00Z" }],
    { now, timeZone: "UTC" }
  );
  assert.equal(broken.currentStreak, 0);
  assert.equal(broken.longestStreak, 1);
}

// 5. Timezone boundary handling
{
  const utcIso = "2026-12-02T20:00:00Z";
  assert.equal(formatDateKeyInTimeZone(utcIso, "UTC"), "2026-12-02");
  assert.equal(formatDateKeyInTimeZone(utcIso, "Asia/Kolkata"), "2026-12-03");
}

console.log(`PASS: consistency & streak tracker tests passed (thresholds: ${JSON.stringify(ACTIVITY_THRESHOLDS)}).`);
