export const ACTIVITY_THRESHOLDS = {
  light: 1,
  moderate: 3,
  high: 6,
};

const WEEKDAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function getActivityLevel(attempts, thresholds = ACTIVITY_THRESHOLDS) {
  if (!attempts || attempts < thresholds.light) return 0;
  if (attempts < thresholds.moderate) return 1;
  if (attempts < thresholds.high) return 2;
  return 3;
}

export function getIntensityLabel(level) {
  return ["No activity", "Light activity", "Moderate activity", "High activity"][level] ?? "No activity";
}

export function formatDateKeyInTimeZone(dateInput, timeZone) {
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(date.getTime())) return null;
  const tz = timeZone || Intl.DateTimeFormat().resolvedOptions().timeZone;
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(date);
    const map = Object.fromEntries(parts.map((part) => [part.type, part.value]));
    if (map.year && map.month && map.day) {
      return `${map.year}-${map.month}-${map.day}`;
    }
  } catch {
    // Fallback to UTC/local if an invalid timezone string is passed
  }
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function parseDateKey(dateKey) {
  const [year, month, day] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

function addDaysToKey(dateKey, offsetDays) {
  const utc = parseDateKey(dateKey);
  utc.setUTCDate(utc.getUTCDate() + offsetDays);
  const year = utc.getUTCFullYear();
  const month = String(utc.getUTCMonth() + 1).padStart(2, "0");
  const day = String(utc.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getMondayIndex(dateKey) {
  // 0 = Monday ... 6 = Sunday
  const day = parseDateKey(dateKey).getUTCDay();
  return (day + 6) % 7;
}

export function formatDisplayDate(dateKey) {
  const utc = parseDateKey(dateKey);
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(utc);
}

export function buildConsistencyData(history = [], options = {}) {
  const {
    now = new Date(),
    timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone,
    months = 6,
    thresholds = ACTIVITY_THRESHOLDS,
  } = options;

  const todayKey = formatDateKeyInTimeZone(now, timeZone);
  const yesterdayKey = addDaysToKey(todayKey, -1);

  // Deduplicate attempts by timestamp + questionId so repeated entries never inflate counts
  const seenAttempts = new Set();
  const dailyMap = {};

  for (const entry of history) {
    if (!entry || !entry.timestamp) continue;
    const dedupeKey = `${entry.timestamp}::${entry.questionId ?? ""}`;
    if (seenAttempts.has(dedupeKey)) continue;
    seenAttempts.add(dedupeKey);

    const dateKey = formatDateKeyInTimeZone(entry.timestamp, timeZone);
    if (!dateKey || dateKey > todayKey) continue;

    if (!dailyMap[dateKey]) {
      dailyMap[dateKey] = {
        dateKey,
        attempts: 0,
        correct: 0,
        topics: {},
      };
    }
    dailyMap[dateKey].attempts += 1;
    if (entry.correct) dailyMap[dateKey].correct += 1;
    if (entry.topic) {
      dailyMap[dateKey].topics[entry.topic] = (dailyMap[dateKey].topics[entry.topic] ?? 0) + 1;
    }
  }

  // Calculate streaks from all valid active dates up to today
  const activeDatesSorted = Object.keys(dailyMap).filter((k) => dailyMap[k].attempts > 0).sort();

  let currentStreak = 0;
  let cursor = dailyMap[todayKey]?.attempts > 0
    ? todayKey
    : dailyMap[yesterdayKey]?.attempts > 0
      ? yesterdayKey
      : null;

  while (cursor && dailyMap[cursor]?.attempts > 0) {
    currentStreak += 1;
    cursor = addDaysToKey(cursor, -1);
  }

  let longestStreak = 0;
  let running = 0;
  let prevKey = null;
  for (const dateKey of activeDatesSorted) {
    if (prevKey && addDaysToKey(prevKey, 1) === dateKey) {
      running += 1;
    } else {
      running = 1;
    }
    if (running > longestStreak) longestStreak = running;
    prevKey = dateKey;
  }

  // Build 6-month Monday-to-Sunday calendar grid ending on the week of todayKey
  const approxStartDate = parseDateKey(todayKey);
  approxStartDate.setUTCMonth(approxStartDate.getUTCMonth() - months);
  const approxStartKey = formatDateKeyInTimeZone(approxStartDate, "UTC");
  const startKey = addDaysToKey(approxStartKey, -getMondayIndex(approxStartKey));
  const endKey = addDaysToKey(todayKey, 6 - getMondayIndex(todayKey));

  const weeks = [];
  const monthLabels = [];
  let lastLabeledMonth = null;
  let lastLabelCol = -3;

  let dayCursor = startKey;
  let weekIndex = 0;
  while (dayCursor <= endKey) {
    const days = [];
    for (let row = 0; row < 7; row += 1) {
      const isFuture = dayCursor > todayKey;
      const stats = !isFuture ? dailyMap[dayCursor] : null;
      const attempts = stats?.attempts ?? 0;
      const correct = stats?.correct ?? 0;
      const level = isFuture ? -1 : getActivityLevel(attempts, thresholds);
      days.push({
        dateKey: dayCursor,
        displayDate: formatDisplayDate(dayCursor),
        weekday: WEEKDAY_LABELS[row],
        attempts,
        correct,
        level,
        intensityLabel: isFuture ? "" : getIntensityLabel(level),
        topics: stats ? Object.keys(stats.topics) : [],
        isToday: dayCursor === todayKey,
        isFuture,
      });
      dayCursor = addDaysToKey(dayCursor, 1);
    }

    const firstVisibleDay = days.find((d) => !d.isFuture) ?? days[0];
    const monthIndex = Number(firstVisibleDay.dateKey.slice(5, 7)) - 1;
    if (monthIndex !== lastLabeledMonth && weekIndex - lastLabelCol >= 2) {
      monthLabels.push({ weekIndex, label: MONTH_NAMES[monthIndex] });
      lastLabeledMonth = monthIndex;
      lastLabelCol = weekIndex;
    }

    weeks.push(days);
    weekIndex += 1;
  }

  const activeDaysInPeriod = weeks
    .flat()
    .filter((day) => !day.isFuture && day.attempts > 0).length;

  const totalAttemptsInPeriod = weeks
    .flat()
    .filter((day) => !day.isFuture)
    .reduce((sum, day) => sum + day.attempts, 0);

  return {
    todayKey,
    timeZone,
    weeks,
    monthLabels,
    currentStreak,
    longestStreak,
    activeDays: activeDaysInPeriod,
    totalAttemptsInPeriod,
    hasActivity: activeDaysInPeriod > 0,
  };
}
