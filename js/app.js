import { questionBank, topics, difficulties, questionCounts, topicDetails, topicDifficultyCounts } from "./questions.js";
import { createAdaptiveState, evaluateAnswer, selectQuestion } from "./adaptiveEngine.js";
import { misconceptionDashboard, misconceptionPractice, recordMisconception } from "./misconceptionTracker.js";
import { getAnalytics } from "./analytics.js";
<<<<<<< HEAD
import { createSimulationResultsState, resetSimulationResultsState, runComparison, runStrongSimulation, runWeakSimulation } from "./simulation.js";
=======
import { buildConsistencyData } from "./consistency.js";
import { runComparison } from "./simulation.js";
>>>>>>> 521eeac1812eed50adb4f519997f3e184bd69502
import { loadProgress, saveProgress, resetProgress, switchLearner } from "./storage.js";

const pageNames = {
  dashboard: "Dashboard",
  quiz: "Take quiz",
  misconceptions: "Misconception tracker",
  analytics: "Learning analytics",
  simulation: "Learner simulation",
};
const THEME_STORAGE_KEY = "mindtrack-theme";
const charts = {};
let progress = loadProgress();
let simulationResults = createSimulationResultsState();
let selectedTopic = "All topics";
let session = createSession();

function isDarkTheme() {
  return document.documentElement.dataset.theme === "dark";
}

function applyTheme(theme) {
  const dark = theme === "dark";
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#121024" : "#F1EDFF");
  const toggle = document.querySelector("#themeToggle");
  if (toggle) {
    toggle.setAttribute("aria-pressed", String(dark));
    toggle.setAttribute("aria-label", dark ? "Switch to light theme" : "Switch to dark theme");
  }
  try {
    localStorage.setItem(THEME_STORAGE_KEY, dark ? "dark" : "light");
  } catch { }
}

function initTheme() {
  let saved = "light";
  try {
    saved = localStorage.getItem(THEME_STORAGE_KEY) || "light";
  } catch { }
  applyTheme(saved);
}

function createSession(topic = null, focus = null, questionIds = null) {
  return {
    ...createAdaptiveState(topic),
    sessionId: globalThis.crypto?.randomUUID?.() ?? `session-${Date.now()}-${Math.random().toString(36).slice(2)}`,
    active: false,
    complete: false,
    selectedAnswer: null,
    result: null,
    streak: 0,
    focus,
    questionPoolIds: Array.isArray(questionIds) ? [...questionIds] : null,
    selectionNotice: "",
  };
}

function navigateTo(page) {
  if (!pageNames[page]) return;
  document.querySelectorAll("[data-view]").forEach((view) => view.classList.toggle("is-visible", view.dataset.view === page));
  document.querySelectorAll("[data-page]").forEach((link) => {
    const active = link.dataset.page === page;
    link.classList.toggle("is-active", active);
    if (active) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  document.querySelector("#pageTitle").textContent = pageNames[page];
  document.querySelector("#sidebar").classList.remove("is-open");
  document.querySelector("#sidebarBackdrop")?.classList.remove("is-open");
  history.replaceState(null, "", `#${page}`);
}

function makeChart(name, canvasId, config) {
  const canvas = document.querySelector(`#${canvasId}`);
  if (!canvas || !window.Chart) return;
  if (charts[name]) charts[name].destroy();
  charts[name] = new window.Chart(canvas, config);
}

function chartOptions({ min = 0, max = 100, step = 25, yLabels = null } = {}) {
  const dark = isDarkTheme();
  const tickColor = dark ? "#A9A0CA" : "#746B91";
  const gridColor = dark ? "rgba(188, 164, 255, .14)" : "rgba(188, 164, 255, .24)";
  return {
    responsive: true,
    maintainAspectRatio: false,
    animation: { duration: 450 },
    plugins: { legend: { display: false }, tooltip: { backgroundColor: dark ? "#2A2450" : "#211747", titleColor: "#FAF8FF", bodyColor: "#E8E0FF", borderColor: "rgba(188, 164, 255, .35)", borderWidth: 1, padding: 10, cornerRadius: 10, titleFont: { family: "DM Sans", size: 11 }, bodyFont: { family: "DM Sans", size: 11 } } },
    scales: {
      x: { grid: { display: false }, border: { display: false }, ticks: { color: tickColor, font: { family: "DM Sans", size: 10 }, maxRotation: 0, autoSkip: true } },
      y: { min, max, ticks: { stepSize: step, color: tickColor, font: { family: "DM Sans", size: 10 }, callback: yLabels ? (value) => yLabels[value] ?? "" : (value) => `${value}%` }, grid: { color: gridColor }, border: { display: false } },
    },
  };
}

function toggleEmpty(id, visible) {
  const element = document.querySelector(`#${id}`);
  if (element) element.style.display = visible ? "flex" : "none";
}

function renderDashboard(analytics) {
  document.querySelector("#metricAttempts").textContent = analytics.total;
  document.querySelector("#metricAccuracy").innerHTML = analytics.accuracy === null ? "—<small>%</small>" : `${Math.round(analytics.accuracy)}<small>%</small>`;
  document.querySelector("#accuracyContext").textContent = analytics.total ? `${analytics.correct} correct` : "No answers yet";
  document.querySelector("#metricLevel").textContent = progress.difficulty;
  document.querySelector("#metricMisconceptions").textContent = analytics.misconceptions.length;
  document.querySelector("#flaggedContext").textContent = `${analytics.flaggedCount} repeated`;
  document.querySelector("#learningStatus").textContent = analytics.total ? `${analytics.total} ${analytics.total === 1 ? "answer" : "answers"} · ${progress.difficulty}` : "Ready to learn";
  document.querySelector("#notificationTitle").textContent = analytics.flaggedCount ? `${analytics.flaggedCount} repeated pattern${analytics.flaggedCount === 1 ? "" : "s"} detected` : analytics.misconceptions.length ? `${analytics.misconceptions.length} learning signal${analytics.misconceptions.length === 1 ? "" : "s"} tracked` : "You're all caught up.";
  document.querySelector("#notificationText").textContent = analytics.flaggedCount ? "A repeated misconception is ready for focused practice in the tracker." : analytics.misconceptions.length ? "An incorrect answer is being tracked. A pattern is flagged only after it repeats." : "Your learning signals will appear here as you practice.";
  const topicMetaByName = Object.fromEntries(topicDetails.map((item) => [item.name, item]));
  document.querySelector("#topicProgress").innerHTML = analytics.topicStats.map((stat) => {
    const accuracy = stat.accuracy ?? 0;
    const shownAccuracy = stat.accuracy === null ? "—" : `${Math.round(stat.accuracy)}%`;
    const statusClass = stat.classification === "Strong" ? "status-strong" : stat.classification === "Needs improvement" ? "status-needs" : "";
    const meta = topicMetaByName[stat.topic] ?? { badgeClass: "topic-badge-js", icon: "◈" };
    return `<div class="topic-row"><div class="topic-head-cell"><span class="topic-icon-badge ${meta.badgeClass}" aria-hidden="true">${meta.icon}</span><div class="topic-name"><strong>${stat.topic}</strong><small>${stat.attempted} ${stat.attempted === 1 ? "question" : "questions"} · ${stat.incorrect} incorrect</small></div></div><div class="progress-track"><span style="width:${accuracy}%"></span></div><div class="topic-accuracy">${shownAccuracy}<span class="topic-status ${statusClass}">${stat.classification}</span></div></div>`;
  }).join("");
  document.querySelector("#strongestTopic").textContent = analytics.strongConcepts[0]?.concept ?? (analytics.strongestTopic ? analytics.strongestTopic.topic : "Insufficient data");
  document.querySelector("#weakestTopic").textContent = analytics.weakConcepts[0]?.concept ?? (analytics.weakestTopic ? analytics.weakestTopic.topic : "Insufficient data");
  document.querySelector("#insightSummary").textContent = analytics.totalAttempted === 0
    ? "Your strengths and areas to improve will appear after your first answers."
    : analytics.strongestTopic
    ? `${analytics.strongestTopic.topic} is ${Math.round(analytics.strongestTopic.accuracy)}% accurate across ${analytics.strongestTopic.attempted} answers.`
    : "Keep practicing to build a reliable topic-level signal.";
  if (analytics.recommendation?.available) {
    document.querySelector("#recommendationTitle").textContent = analytics.recommendation.title;
    document.querySelector("#recommendationText").textContent = analytics.recommendation.text;
    document.querySelector("#recommendationPractice").innerHTML = `Practice ${analytics.recommendation.recommendedQuestionCount} questions <span>→</span>`;
  } else {
    document.querySelector("#recommendationTitle").textContent = analytics.totalAttempted ? "You’re up to date." : "Your learner view starts here.";
    document.querySelector("#recommendationText").textContent = analytics.totalAttempted ? analytics.recommendation?.unavailableReason ?? "No targeted new questions remain for your current focus." : "Answer questions to discover real strengths, areas to improve, and a personalized next practice set.";
    document.querySelector("#recommendationPractice").innerHTML = analytics.totalAttempted ? "Review learner view <span>→</span>" : "Start a quiz <span>→</span>";
  }
  renderActivityChart();
  renderConsistency();
}

let selectedConsistencyDate = null;

function renderConsistency() {
  const heatmapEl = document.querySelector("#consistencyHeatmap");
  if (!heatmapEl) return;
  const data = buildConsistencyData(progress.history);
  const daysPlural = (n) => `${n} ${n === 1 ? "day" : "days"}`;
  document.querySelector("#streakCurrent").textContent = daysPlural(data.currentStreak);
  document.querySelector("#streakLongest").textContent = daysPlural(data.longestStreak);
  document.querySelector("#streakActiveDays").textContent = String(data.activeDays);
  const emptyNote = document.querySelector("#consistencyEmptyNote");
  if (emptyNote) emptyNote.hidden = data.hasActivity;

  const weekCount = data.weeks.length;
  const monthByWeek = Object.fromEntries(data.monthLabels.map((m) => [m.weekIndex, m.label]));
  const monthCells = Array.from({ length: weekCount }, (_, i) => `<span>${monthByWeek[i] ?? ""}</span>`).join("");

  const weekdayLabels = ["Mon", "", "Wed", "", "Fri", "", "Sun"]
    .map((label) => `<span>${label}</span>`)
    .join("");

  const gridColumns = data.weeks.map((week) => {
    const cells = week.map((day) => {
      if (day.isFuture) {
        return `<span class="heatmap-cell is-future" aria-hidden="true"></span>`;
      }
      const isSelected = selectedConsistencyDate === day.dateKey;
      const aria = `${day.displayDate}: ${day.attempts} ${day.attempts === 1 ? "attempt" : "attempts"}, ${day.correct} correct`;
      return `<button type="button" class="heatmap-cell level-${day.level}${day.isToday ? " is-today" : ""}${isSelected ? " is-selected" : ""}" data-date="${day.dateKey}" data-display="${day.displayDate}" data-attempts="${day.attempts}" data-correct="${day.correct}" data-intensity="${day.intensityLabel}" data-topics="${day.topics.join(", ")}" aria-label="${aria}"></button>`;
    }).join("");
    return `<div class="heatmap-week">${cells}</div>`;
  }).join("");

  heatmapEl.innerHTML = `
    <div class="heatmap-inner">
      <div class="heatmap-months" style="grid-template-columns: repeat(${weekCount}, var(--heatmap-cell-size))">${monthCells}</div>
      <div class="heatmap-matrix">
        <div class="heatmap-weekdays" aria-hidden="true">${weekdayLabels}</div>
        <div class="heatmap-weeks">${gridColumns}</div>
      </div>
    </div>
  `;

  // Keep selected day detail synced if a day is currently selected
  if (selectedConsistencyDate) {
    const selectedCell = heatmapEl.querySelector(`[data-date="${selectedConsistencyDate}"]`);
    if (selectedCell) showConsistencyDayDetail(selectedCell);
  }
}

function showConsistencyDayDetail(cell) {
  const detail = document.querySelector("#consistencyDayDetail");
  if (!detail || !cell) return;
  const attempts = Number(cell.dataset.attempts);
  const correct = Number(cell.dataset.correct);
  const accuracy = attempts > 0 ? `${Math.round((correct / attempts) * 100)}% accuracy` : "No attempts recorded";
  const topics = cell.dataset.topics ? ` · ${cell.dataset.topics}` : "";
  detail.hidden = false;
  detail.innerHTML = `<strong>${cell.dataset.display}</strong><span>${attempts} ${attempts === 1 ? "question" : "questions"} attempted · ${correct} correct · ${accuracy}${topics}</span>`;
}

function renderActivityChart() {
  const recent = progress.history.slice(-10);
  toggleEmpty("activityEmpty", recent.length === 0);
  if (!recent.length) {
    charts.activity?.destroy();
    delete charts.activity;
    return;
  }
  const defaults = chartOptions();
  makeChart("activity", "activityChart", {
    type: "line",
    data: { labels: recent.map((answer, index) => `Q${progress.history.length - recent.length + index + 1}`), datasets: [{ data: recent.map((answer) => answer.correct ? 100 : 0), borderColor: "#8052E8", backgroundColor: "rgba(128, 82, 232, .14)", fill: true, tension: .35, pointRadius: 4, pointHoverRadius: 6, pointBackgroundColor: recent.map((answer) => answer.correct ? "#75D6A1" : "#FF929F"), pointBorderColor: "#FAF8FF", pointBorderWidth: 2, borderWidth: 2.5 }] },
    options: { ...defaults, plugins: { ...defaults.plugins, tooltip: { ...defaults.plugins.tooltip, callbacks: { label: (context) => `${context.raw ? "Correct" : "Review needed"} · ${recent[context.dataIndex].topic}` } } } },
  });
}

function renderAnalytics(analytics) {
  toggleEmpty("topicChartEmpty", analytics.totalAttempted === 0);
  if (analytics.totalAttempted) {
    const topicMetaByName = Object.fromEntries(topicDetails.map((item) => [item.name, item]));
    const defaults = chartOptions();
    makeChart("topics", "topicChart", {
      type: "bar",
      data: {
        labels: analytics.topicStats.map((stat) => topicMetaByName[stat.topic]?.shortLabel ?? stat.topic),
        datasets: [{
          data: analytics.topicStats.map((stat) => stat.accuracy === null ? 0 : stat.accuracy),
          backgroundColor: analytics.topicStats.map((stat) => topicMetaByName[stat.topic]?.color ?? "#8052E8"),
          borderRadius: 10,
          borderSkipped: false,
          maxBarThickness: 36,
          barPercentage: 0.68,
          categoryPercentage: 0.72,
        }],
      },
      options: {
        ...defaults,
        scales: {
          ...defaults.scales,
          y: { ...defaults.scales.y, min: 0, max: 100, ticks: { ...defaults.scales.y.ticks, stepSize: 25 } },
        },
        plugins: {
          ...defaults.plugins,
          tooltip: {
            ...defaults.plugins.tooltip,
            callbacks: {
              label: (context) => {
                const stat = analytics.topicStats[context.dataIndex];
                if (!stat || stat.accuracy === null) return `${stat?.topic ?? "Topic"}: No attempts yet`;
                return `${stat.topic}: ${Math.round(stat.accuracy)}% (${stat.correct}/${stat.attempted})`;
              },
            },
          },
        },
      },
    });
  } else {
    charts.topics?.destroy();
    delete charts.topics;
  }
  document.querySelector("#strongConcepts").innerHTML = analytics.strongConcepts.length
    ? analytics.strongConcepts.slice(0, 6).map((concept) => `<div class="concept-row"><div><strong>${concept.concept}</strong><small>${concept.topic} · ${concept.attempted} attempts</small></div><span class="concept-score">${Math.round(concept.accuracy)}%</span></div>`).join("")
    : `<div class="empty-inline"><span class="empty-icon">↗</span><div><strong>No confirmed strengths yet</strong><p>Concepts need at least ${2} attempts before a strength label is assigned.</p></div></div>`;
  document.querySelector("#weakConcepts").innerHTML = analytics.weakConcepts.length
    ? analytics.weakConcepts.slice(0, 8).map((concept) => `<div class="concept-row"><div><strong>${concept.concept}</strong><small>${concept.topic} · ${concept.attempted} attempts · ${concept.correct} correct</small></div><span class="concept-score concept-weak-score">${Math.round(concept.accuracy)}%</span></div>`).join("")
    : `<div class="empty-inline"><span class="empty-icon">⌖</span><div><strong>No concepts currently need improvement</strong><p>Repeated answers build a more reliable picture of areas to work on.</p></div></div>`;
  const insufficientConcepts = analytics.allConceptStats.filter((concept) => concept.classification === "Insufficient data");
  document.querySelector("#insufficientConceptCount").textContent = `${insufficientConcepts.length} concepts`;
  document.querySelector("#insufficientConcepts").innerHTML = insufficientConcepts.length
    ? `<p class="insufficient-explainer">These concepts have fewer than two attempts, so they are not labeled strong or weak.</p><div class="insufficient-concept-chips">${insufficientConcepts.slice(0, 24).map((concept) => `<span>${concept.concept}<small>${concept.topic}</small></span>`).join("")}${insufficientConcepts.length > 24 ? `<span class="more-concepts">+${insufficientConcepts.length - 24} more</span>` : ""}</div>`
    : `<div class="empty-inline"><span class="empty-icon">✓</span><div><strong>All bank concepts have enough attempts</strong><p>Every concept now has at least two recorded answers.</p></div></div>`;
  document.querySelector("#analyticsTopicRows").innerHTML = analytics.topicStats.map((stat) => {
    const accuracy = stat.accuracy ?? 0;
    const label = stat.classification;
    const statusClass = stat.classification === "Strong" ? "status-strong" : stat.classification === "Needs improvement" ? "status-needs" : "";
    const difficultyBreakdown = difficulties.map((difficulty) => {
      const item = stat.byDifficulty[difficulty];
      return `<span class="difficulty-result"><i class="difficulty-dot dot-${difficulty.toLowerCase()}"></i>${difficulty} ${item.attempted ? `${item.correct}/${item.attempted}` : "—"}</span>`;
    }).join("");
    return `<div class="learner-topic-row"><div class="analytics-topic-row"><div class="topic-name"><strong>${stat.topic}</strong><small>${stat.attempted} attempted · ${stat.correct} correct · ${stat.incorrect} incorrect</small></div><div class="progress-track"><span style="width:${accuracy}%"></span></div><div class="topic-accuracy">${stat.accuracy === null ? "—" : `${Math.round(stat.accuracy)}%`}<span class="topic-status ${statusClass}">${label}</span></div></div><div class="topic-difficulty-results">${difficultyBreakdown}</div></div>`;
  }).join("");
  renderLearnerMetrics(analytics);
  renderLearnerCharts(analytics);
  renderMisconceptionSummary(analytics);
  renderPracticeRecommendations(analytics);
}

let selectedTimelineRange = "all";

function filterDailyPerformance(dailyPerformance = [], range = "all") {
  if (range === "all" || !dailyPerformance.length) return dailyPerformance;
  const days = Number(range);
  if (!Number.isFinite(days) || days <= 0) return dailyPerformance;
  const cutoff = new Date();
  cutoff.setUTCHours(0, 0, 0, 0);
  cutoff.setUTCDate(cutoff.getUTCDate() - (days - 1));
  const cutoffKey = cutoff.toISOString().slice(0, 10);
  return dailyPerformance.filter((day) => day.date >= cutoffKey);
}

function formatTimelineDateLabel(dateKey) {
  const [year, month, day] = dateKey.split("-").map(Number);
  if (!year || !month || !day) return dateKey;
  return new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric" }).format(
    new Date(Date.UTC(year, month - 1, day))
  );
}

function renderLearnerMetrics(analytics) {
  document.querySelector("#learnerAttempted").textContent = analytics.totalAttempted;
  document.querySelector("#learnerAttemptedNote").textContent = analytics.totalAttempted ? "Recorded answers" : "No answers yet";
  document.querySelector("#learnerCorrect").textContent = analytics.correct;
  document.querySelector("#learnerIncorrect").textContent = `${analytics.incorrect} incorrect`;
  document.querySelector("#learnerAccuracy").textContent = analytics.accuracy === null ? "—" : `${Math.round(analytics.accuracy)}%`;
  document.querySelector("#learnerMisconceptions").textContent = analytics.totalMisconceptions;
  document.querySelector("#learnerFlagged").textContent = `${analytics.flaggedMisconceptions} flagged`;
  document.querySelector("#learnerDifficulty").textContent = analytics.currentDifficulty;
  document.querySelector("#learnerDifficultyNote").textContent = `${analytics.difficultyChanges} adaptive changes · ${analytics.topicsAttempted} of ${analytics.topicStats.length} topics attempted`;
  document.querySelectorAll("[data-timeline-range]").forEach((btn) => {
    const active = btn.dataset.timelineRange === selectedTimelineRange;
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-pressed", String(active));
  });
}

function createClayGradient(chart, topColor, bottomColor) {
  const { ctx, chartArea } = chart;
  if (!chartArea) return topColor;
  const gradient = ctx.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
  gradient.addColorStop(0, topColor);
  gradient.addColorStop(1, bottomColor);
  return gradient;
}

const clayChartShadowPlugin = {
  id: "clayChartShadow",
  beforeDatasetsDraw(chart) {
    const { ctx } = chart;
    ctx.save();
    ctx.shadowColor = isDarkTheme() ? "rgba(7, 4, 22, 0.42)" : "rgba(88, 53, 181, 0.14)";
    ctx.shadowBlur = 10;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 4;
  },
  afterDatasetsDraw(chart) {
    chart.ctx.restore();
  },
};

function renderLearnerCharts(analytics) {
  const dark = isDarkTheme();
  const cardSurface = dark ? "#1B1736" : "#FAF8FF";
  const textPrimary = dark ? "#F3F0FF" : "#211747";
  const textSecondary = dark ? "#A9A0CA" : "#746B91";
  const accentText = dark ? "#CBB7FF" : "#5835B5";

  const outcomesEmpty = analytics.totalAttempted === 0;
  toggleEmpty("answerOutcomeEmpty", outcomesEmpty);
  if (outcomesEmpty) {
    charts.outcomes?.destroy();
    delete charts.outcomes;
  } else {
    const defaults = chartOptions();
    const totalAttempts = analytics.totalAttempted;
    const accuracyText = analytics.accuracy === null ? "" : `${Math.round(analytics.accuracy)}% accuracy`;
    const donutCenterPlugin = {
      id: "donutCenterSummary",
      afterDraw(chart) {
        const meta = chart.getDatasetMeta(0);
        const arc = meta?.data?.[0];
        if (!arc) return;
        const { ctx } = chart;
        const { x, y } = arc;
        ctx.save();
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = textPrimary;
        ctx.font = '800 22px "Plus Jakarta Sans", "DM Sans", sans-serif';
        ctx.fillText(String(totalAttempts), x, y - (accuracyText ? 11 : 6));
        ctx.fillStyle = textSecondary;
        ctx.font = '600 10.5px "DM Sans", sans-serif';
        ctx.fillText(totalAttempts === 1 ? "Total Answer" : "Total Answers", x, y + (accuracyText ? 6 : 11));
        if (accuracyText) {
          ctx.fillStyle = accentText;
          ctx.font = '700 10.5px "DM Sans", sans-serif';
          ctx.fillText(accuracyText, x, y + 20);
        }
        ctx.restore();
      },
    };
    makeChart("outcomes", "answerOutcomeChart", {
      type: "doughnut",
      data: {
        labels: ["Correct", "Incorrect"],
        datasets: [{
          data: [analytics.correct, analytics.incorrect],
          backgroundColor: (context) => (
            context.dataIndex === 0
              ? createClayGradient(context.chart, "#8BE6B5", "#56C68C")
              : createClayGradient(context.chart, "#FFB3BD", "#FF7E91")
          ),
          borderColor: cardSurface,
          borderWidth: 3,
          borderRadius: 8,
          spacing: 3,
          hoverOffset: 6,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: "70%",
        animation: { animateRotate: true, animateScale: true, duration: 550 },
        plugins: {
          legend: {
            position: "bottom",
            labels: {
              color: textPrimary,
              usePointStyle: true,
              pointStyle: "circle",
              boxWidth: 9,
              boxHeight: 9,
              padding: 18,
              font: { family: "DM Sans", size: 11.5, weight: "600" },
            },
          },
          tooltip: {
            ...defaults.plugins.tooltip,
            callbacks: {
              label: (context) => {
                const value = context.raw ?? 0;
                const pct = totalAttempts ? Math.round((value / totalAttempts) * 100) : 0;
                return `${context.label}: ${value} (${pct}%)`;
              },
            },
          },
        },
      },
      plugins: [clayChartShadowPlugin, donutCenterPlugin],
    });
  }

  const difficultyAttempts = difficulties.reduce((sum, difficulty) => sum + analytics.difficultyStats[difficulty].attempted, 0);
  toggleEmpty("difficultyPerformanceEmpty", difficultyAttempts === 0);
  if (!difficultyAttempts) {
    charts.difficulty?.destroy();
    delete charts.difficulty;
  } else {
    const defaults = chartOptions();
    makeChart("difficulty", "difficultyPerformanceChart", {
      type: "bar",
      data: {
        labels: difficulties,
        datasets: [
          {
            label: "Correct",
            data: difficulties.map((difficulty) => analytics.difficultyStats[difficulty].correct),
            backgroundColor: (context) => createClayGradient(context.chart, "#8BE6B5", "#59C88F"),
            borderColor: cardSurface,
            borderWidth: 1.5,
            borderRadius: 10,
            borderSkipped: false,
            maxBarThickness: 42,
            barPercentage: 0.56,
            categoryPercentage: 0.7,
          },
          {
            label: "Incorrect",
            data: difficulties.map((difficulty) => analytics.difficultyStats[difficulty].incorrect),
            backgroundColor: (context) => createClayGradient(context.chart, "#FFB3BD", "#FF8093"),
            borderColor: cardSurface,
            borderWidth: 1.5,
            borderRadius: 10,
            borderSkipped: false,
            maxBarThickness: 42,
            barPercentage: 0.56,
            categoryPercentage: 0.7,
          },
        ],
      },
      options: {
        ...defaults,
        animation: { duration: 500 },
        scales: {
          ...defaults.scales,
          x: {
            ...defaults.scales.x,
            stacked: true,
            ticks: { ...defaults.scales.x.ticks, color: textPrimary, font: { family: "DM Sans", size: 11.5, weight: "600" } },
          },
          y: {
            ...defaults.scales.y,
            stacked: true,
            min: 0,
            max: undefined,
            grid: { color: dark ? "rgba(188, 164, 255, 0.1)" : "rgba(188, 164, 255, 0.16)" },
            ticks: { ...defaults.scales.y.ticks, precision: 0, stepSize: undefined, callback: (value) => value },
          },
        },
        plugins: {
          ...defaults.plugins,
          legend: {
            display: true,
            position: "bottom",
            labels: {
              color: textPrimary,
              usePointStyle: true,
              pointStyle: "circle",
              boxWidth: 9,
              boxHeight: 9,
              padding: 18,
              font: { family: "DM Sans", size: 11.5, weight: "600" },
            },
          },
          tooltip: {
            ...defaults.plugins.tooltip,
            callbacks: {
              afterBody: (items) => {
                const idx = items?.[0]?.dataIndex;
                const diff = difficulties[idx];
                const stat = diff ? analytics.difficultyStats[diff] : null;
                if (!stat || !stat.attempted) return "";
                return `Total: ${stat.attempted} · Accuracy: ${Math.round((stat.correct / stat.attempted) * 100)}%`;
              },
            },
          },
        },
      },
      plugins: [clayChartShadowPlugin],
    });
  }

  const filteredTimeline = filterDailyPerformance(analytics.dailyPerformance, selectedTimelineRange);
  const timelineEmptyTitle = document.querySelector("#timelineEmptyTitle");
  const timelineEmptyText = document.querySelector("#timelineEmptyText");
  const timelineStartBtn = document.querySelector("#timelineStartPractice");

  if (analytics.totalAttempted === 0) {
    charts.timeline?.destroy();
    delete charts.timeline;
    if (timelineEmptyTitle) timelineEmptyTitle.textContent = "Your learning journey starts here";
    if (timelineEmptyText) timelineEmptyText.textContent = "Complete your first practice session to see your learning progress over time.";
    if (timelineStartBtn) timelineStartBtn.hidden = false;
    toggleEmpty("timelineEmpty", true);
  } else if (analytics.dailyPerformance.length === 0) {
    charts.timeline?.destroy();
    delete charts.timeline;
    if (timelineEmptyTitle) timelineEmptyTitle.textContent = "Timeline data is unavailable";
    if (timelineEmptyText) timelineEmptyText.textContent = "Recorded attempts do not include valid timestamps.";
    if (timelineStartBtn) timelineStartBtn.hidden = true;
    toggleEmpty("timelineEmpty", true);
  } else if (filteredTimeline.length === 0) {
    charts.timeline?.destroy();
    delete charts.timeline;
    if (timelineEmptyTitle) timelineEmptyTitle.textContent = "No practice in this period";
    if (timelineEmptyText) timelineEmptyText.textContent = "Try switching to All time or start a new practice session.";
    if (timelineStartBtn) timelineStartBtn.hidden = false;
    toggleEmpty("timelineEmpty", true);
  } else {
    toggleEmpty("timelineEmpty", false);
    const defaults = chartOptions();
    makeChart("timeline", "learnerTimelineChart", {
      type: "line",
      data: {
        labels: filteredTimeline.map((day) => formatTimelineDateLabel(day.date)),
        datasets: [
          {
            label: "Correct",
            data: filteredTimeline.map((day) => day.correct),
            borderColor: "#75D6A1",
            backgroundColor: (context) => createClayGradient(context.chart, "rgba(117, 214, 161, 0.34)", "rgba(117, 214, 161, 0.02)"),
            fill: true,
            tension: 0.36,
            borderWidth: 2.5,
            borderCapStyle: "round",
            borderJoinStyle: "round",
            pointRadius: 4,
            pointHoverRadius: 6,
            pointBackgroundColor: "#75D6A1",
            pointBorderColor: cardSurface,
            pointBorderWidth: 2,
          },
          {
            label: "Incorrect",
            data: filteredTimeline.map((day) => day.incorrect),
            borderColor: "#FF929F",
            backgroundColor: (context) => createClayGradient(context.chart, "rgba(255, 146, 159, 0.28)", "rgba(255, 146, 159, 0.02)"),
            fill: true,
            tension: 0.36,
            borderWidth: 2.5,
            borderCapStyle: "round",
            borderJoinStyle: "round",
            pointRadius: 4,
            pointHoverRadius: 6,
            pointBackgroundColor: "#FF929F",
            pointBorderColor: cardSurface,
            pointBorderWidth: 2,
          },
        ],
      },
      options: {
        ...defaults,
        animation: { duration: 480 },
        interaction: { mode: "index", intersect: false },
        scales: {
          ...defaults.scales,
          x: {
            ...defaults.scales.x,
            ticks: { ...defaults.scales.x.ticks, color: textSecondary, font: { family: "DM Sans", size: 11, weight: "600" } },
          },
          y: {
            ...defaults.scales.y,
            min: 0,
            max: undefined,
            grid: { color: dark ? "rgba(188, 164, 255, 0.1)" : "rgba(188, 164, 255, 0.16)" },
            ticks: { ...defaults.scales.y.ticks, precision: 0, stepSize: undefined, callback: (value) => value },
          },
        },
        plugins: {
          ...defaults.plugins,
          legend: {
            display: true,
            position: "bottom",
            labels: {
              color: textPrimary,
              usePointStyle: true,
              pointStyle: "circle",
              boxWidth: 9,
              boxHeight: 9,
              padding: 18,
              font: { family: "DM Sans", size: 11.5, weight: "600" },
            },
          },
          tooltip: {
            ...defaults.plugins.tooltip,
            callbacks: {
              title: (items) => {
                const idx = items?.[0]?.dataIndex;
                return filteredTimeline[idx]?.date ?? items?.[0]?.label ?? "";
              },
              afterBody: (items) => {
                const idx = items?.[0]?.dataIndex;
                const day = filteredTimeline[idx];
                if (!day) return "";
                return `Attempted: ${day.attempted} · Accuracy: ${Math.round(day.accuracy)}%`;
              },
            },
          },
        },
      },
      plugins: [clayChartShadowPlugin],
    });
  }
}

function renderMisconceptionSummary(analytics) {
  const container = document.querySelector("#learnerMisconceptionSummary");
  if (!analytics.misconceptions.length) {
    container.innerHTML = `<div class="empty-inline"><span class="empty-icon">◎</span><div><strong>No misconceptions detected</strong><p>Incorrect options with mapped concepts appear here and are flagged when repeated.</p></div></div>`;
    return;
  }
  const top = analytics.mostFrequentMisconception;
  container.innerHTML = `<div class="misconception-summary-counts"><span>${analytics.totalMisconceptions} unique</span><span>${analytics.flaggedMisconceptions} flagged</span></div>${top ? `<article class="frequent-misconception"><span class="misconception-status ${top.isFlagged ? "is-flagged" : ""}">${top.isFlagged ? "Flagged" : "Watch"}</span><strong>${top.misconceptionName}</strong><p>${top.descriptionVariants?.[0] ?? top.description}</p><small>${top.topic} · ${top.concept} · ${top.occurrenceCount} occurrences</small><small class="misconception-corrective">Suggested corrective practice: ${analytics.misconceptions.find((item) => item.misconceptionId === top.misconceptionId)?.practice ?? "Review the related topic."}</small></article>` : ""}<a class="text-link" href="#misconceptions" data-page="misconceptions">Review all misconception patterns ↗</a>`;
}

function renderPracticeRecommendations(analytics) {
  const container = document.querySelector("#practiceRecommendations");
  if (!analytics.totalAttempted) {
    container.innerHTML = `<div class="learner-empty-state"><span class="empty-icon">✳</span><strong>Your next practice set will be personalized.</strong><p>Answer a few questions to reveal concepts and topics worth revisiting.</p><button class="button button-primary" data-go="quiz">Start a quiz <span>→</span></button></div>`;
    return;
  }
  if (!analytics.recommendations.length) {
    container.innerHTML = `<div class="empty-inline"><span class="empty-icon">✓</span><div><strong>No targeted practice needed right now</strong><p>Your completed answers do not show weak or developing topics yet.</p></div></div>`;
    return;
  }
  container.innerHTML = analytics.recommendations.slice(0, 5).map((recommendation) => `<article class="practice-recommendation ${recommendation.priority === 1 ? "priority-flagged" : ""}"><div class="practice-recommendation-main"><div class="practice-recommendation-heading"><strong>${recommendation.concept ?? recommendation.topic}</strong><span class="priority-tag">${recommendation.priority === 1 ? "Repeated misconception" : recommendation.source.replaceAll("-", " ")}</span></div><p>${recommendation.reason}</p><small>${recommendation.topic}${recommendation.concept ? ` · ${recommendation.concept}` : ""} · Start at ${recommendation.startDifficulty} · ${recommendation.recommendedQuestionCount} questions</small>${recommendation.available ? `<small class="recommended-ids">Questions: ${recommendation.questionIds.join(", ")}</small>` : `<small class="unavailable-practice">${recommendation.unavailableReason}</small>`}</div>${recommendation.available ? `<button type="button" class="button button-quiet start-recommendation" data-recommendation-id="${recommendation.id}">Start set <span>→</span></button>` : ""}</article>`).join("");
}

function renderLearnerSwitcher() {
  const select = document.querySelector("#learnerSelect");
  if (select) select.value = progress.learnerId;
  const avatar = document.querySelector("#learnerAvatar");
  const learnerName = progress.learnerId === "student-2" ? "Learner 2" : "Student";
  if (avatar) avatar.textContent = progress.learnerId === "student-2" ? "2" : "S";
  document.querySelectorAll(".profile-copy strong").forEach((label) => { label.textContent = learnerName; });
}

function renderMisconceptions(analytics) {
  const dashboard = misconceptionDashboard(progress);
  document.querySelector("#trackerTotal").textContent = dashboard.totalMisconceptions;
  document.querySelector("#trackerFlagged").textContent = dashboard.flaggedMisconceptions;
  document.querySelector("#trackerOccurrences").textContent = `${dashboard.totalOccurrences} ${dashboard.totalOccurrences === 1 ? "occurrence" : "occurrences"}`;
  document.querySelector("#misconceptionTopicRows").innerHTML = dashboard.topicBreakdown.map((item) => `<div class="tracker-topic-row"><span>${item.topic}</span><strong>${item.occurrences}</strong><small>${item.misconceptionCount} patterns · ${item.flaggedCount} flagged</small></div>`).join("");
  document.querySelector("#misconceptionConceptBreakdown").innerHTML = dashboard.conceptBreakdown.length
    ? dashboard.conceptBreakdown.map((item) => `<div class="tracker-concept-row"><div><strong>${item.concept}</strong><small>${item.topic}</small></div><span>${item.occurrences} ${item.occurrences === 1 ? "error" : "errors"}</span><small>${item.flaggedCount} flagged</small></div>`).join("")
    : `<div class="empty-inline"><span class="empty-icon">⌖</span><div><strong>No concepts to review yet</strong><p>Concept counts appear after an incorrect answer.</p></div></div>`;
  const chartColors = Object.fromEntries(topicDetails.map((detail) => [detail.name, detail.color]));
  const maxOccurrences = Math.max(1, ...dashboard.topicBreakdown.map((item) => item.occurrences));
  const topicChartDefaults = chartOptions({ max: Math.ceil(maxOccurrences * 1.2) || 1, step: Math.max(1, Math.ceil(maxOccurrences / 4)) });
  makeChart("misconceptions", "misconceptionTopicChart", {
    type: "bar",
    data: {
      labels: dashboard.topicBreakdown.map((item) => item.topic),
      datasets: [{
        data: dashboard.topicBreakdown.map((item) => item.occurrences),
        backgroundColor: dashboard.topicBreakdown.map((item) => chartColors[item.topic] ?? "#8052E8"),
        borderRadius: 7,
        maxBarThickness: 32,
      }],
    },
    options: {
      ...topicChartDefaults,
      plugins: {
        ...topicChartDefaults.plugins,
        tooltip: { ...topicChartDefaults.plugins.tooltip, callbacks: { label: (context) => {
          const item = dashboard.topicBreakdown[context.dataIndex];
          return `${item.occurrences} occurrences · ${item.flaggedCount} flagged patterns`;
        } } },
      },
      scales: { ...topicChartDefaults.scales, y: { ...topicChartDefaults.scales.y, beginAtZero: true, ticks: { ...topicChartDefaults.scales.y.ticks, callback: (value) => value } } },
    },
  });
  const list = document.querySelector("#misconceptionList");
  if (!analytics.misconceptions.length) {
    list.innerHTML = `<div class="large-empty panel"><div class="large-empty-icon">◉</div><h2>No patterns yet.</h2><p>When an answer is incorrect, we'll connect the selected option to the concept behind it.</p><button class="button button-primary" data-go="quiz">Start a quiz <span class="button-arrow">↗</span></button></div>`;
    return;
  }
  list.innerHTML = analytics.misconceptions.map((item) => {
    const contexts = item.contexts.map((context) => `${context.topic} · ${context.concept}`).join("; ");
    const description = item.descriptionVariants?.length > 1 ? item.descriptionVariants.join(" ") : item.description;
    return `<article class="misconception-card"><div class="misconception-main"><div class="misconception-titleline"><h2>${item.misconceptionName}</h2><span class="misconception-status ${item.isFlagged ? "is-flagged" : ""}"><i class="severity-dot ${item.isFlagged ? "dot-flagged" : "dot-watch"}"></i>${item.isFlagged ? "Repeated pattern" : "Watch"}</span></div><p>${description}</p><small class="misconception-practice">${contexts}</small><p class="misconception-practice">Suggested corrective practice: ${item.practice}</p>${item.practiceQuestions.length ? `<button class="misconception-practice practice-trigger" data-practice-topic="${item.topic}" data-practice-concept="${item.concept}" type="button">Practice this concept → <span>${item.practiceQuestions.map((question) => question.id).join(", ")}</span></button>` : ""}</div><div class="misconception-detail"><small>QUESTION IDS</small><span>${item.affectedQuestionIds.join(", ")}</span><small>FLAG STATUS</small><span>${item.isFlagged ? "Flagged for review" : "First occurrence"}</span></div><div class="misconception-count">${item.occurrenceCount}<small>${item.occurrenceCount === 1 ? "occurrence" : "occurrences"}</small></div></article>`;
  }).join("");
}

function renderSessionStats() {
  const answered = session.answeredQuestionIds.length;
  const total = session.questionPoolIds?.length ?? (session.topic ? questionCounts[session.topic] : questionBank.length);
  document.querySelector("#sessionCounter").textContent = `${answered} / ${total} answered`;
  document.querySelector("#sessionCorrect").textContent = session.correctCount;
  document.querySelector("#sessionAccuracy").textContent = answered ? `${Math.round(session.correctCount / answered * 100)}%` : "—";
  document.querySelector("#sessionStreak").textContent = session.streak;
  document.querySelector("#sessionProgressBar").style.width = `${Math.min(answered / total * 100, 100)}%`;
  document.querySelector("#quizDifficulty").textContent = session.currentDifficulty;
}

function renderAdaptationHistory() {
  const list = document.querySelector("#adaptationHistory");
  const entries = session.adaptationHistory.slice(-5).reverse();
  list.innerHTML = entries.length ? entries.map((entry) => `<div class="adaptation-entry"><span class="adaptation-entry-icon">${entry.previousDifficulty !== entry.newDifficulty ? "↕" : "·"}</span><div><p><strong>${entry.questionId}</strong> · ${entry.correct ? "Correct" : "Incorrect"}</p><p>${entry.previousDifficulty} → ${entry.newDifficulty}</p><small>${entry.reason}</small></div></div>`).join("") : `<div class="empty-log"><span>⌁</span><p>Your difficulty decisions will appear here after each answer.</p></div>`;
}

function renderTopicChooser(analytics = getAnalytics(progress)) {
  const statsByTopic = Object.fromEntries(analytics.topicStats.map((stat) => [stat.topic, stat]));
  const options = ["All topics", ...topics].map((topic) => {
    const count = topic === "All topics" ? questionBank.length : questionCounts[topic];
    return `<option value="${topic}" ${selectedTopic === topic ? "selected" : ""}>${topic} · ${count}</option>`;
  }).join("");

  const cards = topicDetails.map((detail) => {
    const counts = topicDifficultyCounts[detail.name];
    const stat = statsByTopic[detail.name];
    const isSelected = selectedTopic === detail.name;
    const progressText = stat && stat.attempted > 0
      ? `${stat.attempted}/${counts.total} answered · ${Math.round(stat.accuracy)}% accuracy`
      : "Not started yet";

    return `
      <button type="button" class="topic-select-card ${isSelected ? "is-selected" : ""}" data-select-topic="${detail.name}" aria-pressed="${isSelected}">
        <div class="topic-card-top">
          <span class="topic-icon-badge ${detail.badgeClass}" aria-hidden="true">${detail.icon}</span>
          <div class="topic-card-heading">
            <strong>${detail.name}</strong>
            <span class="topic-card-total">${counts.total} questions</span>
          </div>
        </div>
        <p class="topic-card-desc">${detail.description}</p>
        <div class="topic-card-meta">
          <span class="diff-pill diff-easy">Easy ${counts.Easy}</span>
          <span class="diff-pill diff-medium">Medium ${counts.Medium}</span>
          <span class="diff-pill diff-hard">Hard ${counts.Hard}</span>
        </div>
        <div class="topic-card-progress">${progressText}</div>
      </button>
    `;
  }).join("");

  return `
    <div class="topic-choice">
      <div class="topic-all-row">
        <label class="topic-select-wrap" for="quizTopicSelect">
          <span>Selected focus</span>
          <select id="quizTopicSelect">${options}</select>
        </label>
        <button type="button" class="topic-all-pill ${selectedTopic === "All topics" ? "is-selected" : ""}" data-select-topic="All topics" aria-pressed="${selectedTopic === "All topics"}">
          All topics · ${questionBank.length}
        </button>
      </div>
      <div class="topic-card-grid" role="group" aria-label="Choose a learning topic">${cards}</div>
    </div>
  `;
}

function renderQuiz() {
  renderSessionStats();
  renderAdaptationHistory();
  const card = document.querySelector("#quizCard");
  if (session.complete) {
    const answered = session.answeredQuestionIds.length;
    const accuracy = answered ? Math.round(session.correctCount / answered * 100) : 0;
    const completionScope = session.questionPoolIds ? "Your recommended practice set is complete." : `All available questions for ${session.topic ?? "All topics"} have been answered.`;
    card.innerHTML = `<div class="next-session"><span class="empty-icon">✳</span><p class="eyebrow">SESSION COMPLETE</p><h2>${session.correctCount} of ${answered} correct.</h2><p>${session.incorrectCount} incorrect · ${accuracy}% accuracy. Final difficulty: ${session.currentDifficulty}.</p><p>${completionScope}</p>${renderTopicChooser()}<button class="button button-primary" id="startQuiz"><span class="button-spark">↻</span> Start another practice set</button></div>`;
    return;
  }
  if (!session.active || !session.currentQuestion) {
    const recommendation = getAnalytics(progress).recommendation;
    card.innerHTML = `<div class="quiz-welcome"><div class="quiz-welcome-mark">✳</div><p class="eyebrow">YOUR NEXT SESSION</p><h2>${recommendation ? `A little focus on ${recommendation.concept}.` : "Practice with a purpose."}</h2><p>${recommendation ? recommendation.text : "Choose an answer, learn why it works, and let your next question adapt to your progress."}</p>${renderTopicChooser()}<button class="button button-primary" id="startQuiz"><span class="button-spark">✳</span> Begin practice <span class="button-arrow">↗</span></button></div>`;
    return;
  }
  const question = session.currentQuestion;
  const answered = Boolean(session.result);
  const total = session.questionPoolIds?.length ?? (session.topic ? questionCounts[session.topic] : questionBank.length);
  const questionNumber = session.answeredQuestionIds.length + 1;
  const optionLetters = ["A", "B", "C", "D"];
  const optionMarkup = question.options.map((option, index) => {
    let classes = "quiz-option";
    if (!answered && session.selectedAnswer === index) classes += " is-selected";
    if (answered && index === question.correctAnswer) classes += " is-correct";
    if (answered && index === session.selectedAnswer && !session.result.correct) classes += " is-wrong";
    return `<button class="${classes}" type="button" data-answer="${index}" ${answered ? "disabled" : ""}><span class="option-key">${optionLetters[index]}</span><span>${option}</span></button>`;
  }).join("");
  const tracking = session.result?.misconceptionTracking;
  const feedback = answered ? `<div class="answer-feedback ${session.result.correct ? "" : "is-wrong"}"><strong>${session.result.correct ? "That's right." : "Not quite. Here's the useful part."}</strong>${session.result.explanation}</div>${session.result.correct ? "" : tracking?.status === "recorded" ? `<div class="misconception-feedback ${tracking.record.isFlagged ? "is-flagged" : ""}" ${tracking.newlyFlagged ? 'role="alert"' : ""}><div class="misconception-feedback-heading"><strong>${tracking.record.misconceptionName}</strong><span class="misconception-status ${tracking.record.isFlagged ? "is-flagged" : ""}">${tracking.record.isFlagged ? tracking.newlyFlagged ? "Newly flagged" : "Flagged" : "Watch"}</span></div><p>${session.result.misconception.description}</p><div class="misconception-feedback-meta">${question.topic} · ${question.concept} · ${tracking.record.occurrenceCount} ${tracking.record.occurrenceCount === 1 ? "occurrence" : "occurrences"}</div><small>${tracking.practice ?? ""}</small>${tracking.newlyFlagged ? `<strong class="new-flag-warning">⚠ This misconception has appeared twice and is now flagged for focused review.</strong>` : ""}</div>` : `<div class="misconception-feedback mapping-missing" role="status"><strong>No misconception mapping is available for this option.</strong><p>The incorrect answer was recorded, but no label was assigned.</p></div>`}` : "";
  const fallbackMessage = session.selectionNotice ? `<div class="selection-notice">${session.selectionNotice}</div>` : "";
  const adaptationFeedback = answered ? `<div class="adaptation-feedback"><div><small>PREVIOUS</small><strong>${session.result.previousDifficulty}</strong></div><span class="adaptation-arrow">→</span><div><small>NEXT DIFFICULTY</small><strong class="difficulty-${session.result.newDifficulty.toLowerCase()}">${session.result.newDifficulty}</strong></div><p>${session.result.reason}</p></div>` : "";
  card.innerHTML = `<div class="question-card"><div class="question-topline"><div class="question-meta"><span class="question-tag">${question.topic}</span><span class="question-tag difficulty-${question.difficulty.toLowerCase()}">${question.difficulty}</span></div><div class="question-progress"><span style="width:${session.answeredQuestionIds.length / total * 100}%"></span></div><span>Question ${questionNumber} of ${total}</span></div>${fallbackMessage}<p class="eyebrow">${question.concept.toUpperCase()}</p><h2>${question.question}</h2><div class="option-list">${optionMarkup}</div>${feedback}${adaptationFeedback}<div class="question-submit-row">${answered ? `<span class="question-hint">${question.id} · ${question.difficulty} question</span><button class="button button-primary" id="nextQuestion">Next question <span>→</span></button>` : `<span class="question-hint">Select one answer to continue</span><button class="button button-primary" id="submitAnswer" ${session.selectedAnswer === null ? "disabled" : ""}>Submit answer <span>→</span></button>`}</div></div>`;
}

function chooseQuestion() {
  const question = selectQuestion(session, [], { topic: session.topic, concept: session.focus?.concept, questionIds: session.questionPoolIds ?? undefined });
  if (!question) {
    session.complete = true;
    session.active = false;
    session.currentQuestion = null;
    return;
  }
  session.selectionNotice = question.difficulty !== session.currentDifficulty
    ? `No unanswered ${session.currentDifficulty} questions remain${session.topic ? ` in ${session.topic}` : ""}. Showing the nearest available difficulty: ${question.difficulty}.`
    : "";
  session.currentQuestion = question;
  session.selectedAnswer = null;
  session.result = null;
}

function startSession(focus = null, questionIds = null) {
  const recommendation = getAnalytics(progress).recommendation;
  const sessionFocus = focus ?? (selectedTopic === "All topics" && recommendation ? { topic: recommendation.topic, concept: recommendation.concept } : null);
  const topic = sessionFocus?.topic ?? (selectedTopic === "All topics" ? null : selectedTopic);
  session = createSession(topic, sessionFocus, questionIds);
  const requestedDifficulty = focus?.startDifficulty;
  if (difficulties.includes(requestedDifficulty)) session.currentDifficulty = requestedDifficulty;
  session.active = true;
  chooseQuestion();
  progress.difficulty = session.currentDifficulty;
  saveProgress(progress);
  navigateTo("quiz");
  renderQuiz();
}

function submitAnswer() {
  if (!session.currentQuestion || session.selectedAnswer === null || session.result) return;
  session.result = evaluateAnswer(session, session.currentQuestion, session.selectedAnswer);
  session.result.answerId = `${session.sessionId}:${session.currentQuestion.id}`;
  const tracking = recordMisconception(progress, session.currentQuestion, session.selectedAnswer, session.result, {
    learnerId: progress.learnerId,
    eventId: session.result.answerId,
  });
  session.result.misconceptionTracking = tracking;
  if (tracking.record) {
    tracking.practice = misconceptionPractice(progress, questionBank).find((item) => item.misconceptionId === tracking.record.misconceptionId)?.practice;
  }
  if (session.result.correct) {
    session.streak += 1;
  } else {
    session.streak = 0;
  }
  progress.history.push(session.result);
  if (!progress.answeredQuestionIds.includes(session.currentQuestion.id)) progress.answeredQuestionIds.push(session.currentQuestion.id);
  progress.difficulty = session.currentDifficulty;
  progress.adaptationHistory.push(session.adaptationHistory.at(-1));
  if (progress.adaptationHistory.length > 30) progress.adaptationHistory.shift();
  saveProgress(progress);
  renderAll();
}

function advanceQuestion() {
  chooseQuestion();
  renderQuiz();
}

function renderSimulationLearner(result, type) {
  if (!result) return;
  const strong = type === "strong";
  const prefix = strong ? "simStrong" : "simWeak";
  const canvasName = strong ? "strongPath" : "weakPath";
  const color = strong ? "#8052E8" : "#5B8DEF";
  document.querySelector(`#${prefix}Accuracy`).textContent = result.attempted ? `${result.accuracy}%` : "—";
  document.querySelector(`#${prefix}Counts`).textContent = `${result.correct} / ${result.incorrect}`;
  document.querySelector(`#${prefix}Level`).textContent = result.attempted ? result.difficulty : "Medium";
  document.querySelector(`#${prefix}Misconceptions`).textContent = `${result.misconceptions.length} · ${result.flagged.length} flagged`;
  document.querySelector(`#${type}Status`).textContent = result.attempted
    ? `Complete · ${result.attempted} of ${result.limit} questions`
    : `No questions available for ${result.topic ?? "this selection"}.`;
  document.querySelector(`#${type}ProgressBar`).style.width = `${result.limit ? result.attempted / result.limit * 100 : 0}%`;

  const topicSummary = result.topicStats.map((stat) => `${stat.topic}: ${stat.attempted ? `${stat.correct}/${stat.attempted} correct` : "not sampled"}`).join(" · ");
  const distribution = difficulties.map((difficulty) => `${difficulty} ${result.difficultyDistribution[difficulty]}`).join(" · ");
  const flaggedText = result.flagged.length
    ? result.flagged.map((record) => `${record.misconceptionName} (${record.occurrenceCount}) · ${Object.keys(record.conceptCounts).map((key) => key.split("::").slice(1).join("::")).join(", ")}`).join("; ")
    : result.misconceptions.length ? `${result.misconceptions.length} mapped misconception${result.misconceptions.length === 1 ? "" : "s"}; none repeated yet.` : "No mapped misconception occurred.";
  document.querySelector(`#${type}Report`).innerHTML = `<span><strong>Topic performance:</strong> ${topicSummary}</span><br><span><strong>Difficulty mix:</strong> ${distribution}</span><br><span><strong>Misconceptions:</strong> ${flaggedText}</span>`;
  document.querySelector(`#${type}Steps`).innerHTML = result.path.map((step) => `<details class="simulation-step"><summary><span>${step.step}. ${step.questionId}</span><span class="simulation-step-outcome ${step.correct ? "is-correct" : "is-incorrect"}">${step.correct ? "Correct" : "Incorrect"}</span><span>${step.difficulty} → ${step.newDifficulty}</span></summary><div class="simulation-step-detail"><strong>${step.concept}</strong><p>${step.question}</p><p><strong>Selected:</strong> ${step.selectedOption}${step.correct ? "" : ` · <strong>Correct:</strong> ${step.correctOption}`}</p><p><strong>Explanation:</strong> ${step.explanation}</p><p><strong>Why this question:</strong> ${step.selectionReason}</p><p><strong>Adaptation:</strong> ${step.reason}</p>${step.misconceptionId ? `<p><strong>Mapped misconception:</strong> ${step.misconceptionName} · ${step.misconceptionId} · ${step.misconceptionOccurrenceCount} occurrence${step.misconceptionOccurrenceCount === 1 ? "" : "s"}${step.misconceptionFlagged ? " · Flagged" : ""}</p>` : step.mappingMissing ? "<p>No mapped misconception for this selected option.</p>" : ""}</div></details>`).join("");

  const levelNumber = { Easy: 1, Medium: 2, Hard: 3 };
  if (!result.path.length) {
    toggleEmpty(strong ? "strongPathEmpty" : "weakPathEmpty", true);
    charts[canvasName]?.destroy();
    delete charts[canvasName];
    return;
  }
  toggleEmpty(strong ? "strongPathEmpty" : "weakPathEmpty", false);
  const defaults = chartOptions({ min: 1, max: 3, step: 1, yLabels: { 1: "Easy", 2: "Medium", 3: "Hard" } });
  makeChart(canvasName, strong ? "strongPathChart" : "weakPathChart", {
    type: "line",
    data: { labels: result.path.map((step) => step.step), datasets: [{ data: result.path.map((step) => levelNumber[step.newDifficulty]), borderColor: color, backgroundColor: `${color}22`, fill: true, tension: .28, pointRadius: 3, pointBackgroundColor: result.path.map((step) => step.correct ? "#75D6A1" : "#FF929F"), pointBorderColor: "#FAF8FF", borderWidth: 2.5 }] },
    options: { ...defaults, plugins: { ...defaults.plugins, tooltip: { ...defaults.plugins.tooltip, callbacks: { label: (context) => { const step = result.path[context.dataIndex]; return `${step.correct ? "Correct" : "Incorrect"} · ${step.difficulty} question → ${step.newDifficulty}`; } } } } },
  });
}

function renderSimulationComparison() {
  const { strong, support } = simulationResults ?? {};
  const bothComplete = Boolean(strong && support);
  document.querySelector("#simulationComparisonPanel").classList.toggle("simulation-comparison-pending", !bothComplete);
  if (!bothComplete) {
    toggleEmpty("comparisonEmpty", true);
    charts.comparison?.destroy();
    delete charts.comparison;
    document.querySelector("#comparisonCaption").textContent = strong || support ? "Run the other learner to compare paths" : "Run both learners to compare outcomes";
    document.querySelector("#simulationDifferencePanel").hidden = true;
    return;
  }
  toggleEmpty("comparisonEmpty", false);
  document.querySelector("#comparisonCaption").textContent = `${strong.accuracy}% vs ${support.accuracy}% accuracy · ${strong.attempted}/${support.attempted} questions`;
  document.querySelector("#simulationRounds").textContent = `${strong.attempted} questions each · ${simulationResults.topic ?? "All topics"}`;
  const difference = strong.accuracy - support.accuracy;
  document.querySelector("#simulationDifferencePanel").hidden = false;
  document.querySelector("#simulationDifferenceText").textContent = `Both learners used the same adaptive rules, starting at Medium. The strong learner answered ${strong.correct} correctly and finished at ${strong.difficulty}; the weak learner answered ${support.correct} correctly and finished at ${support.difficulty}. The ${Math.abs(difference)}-point accuracy gap comes from their answer strategies. ${support.flagged.length ? `The weak learner repeated ${support.flagged.map((record) => record.misconceptionName).join(", ")}, triggering the existing flag threshold.` : "No repeated mapped misconception occurred in this run."}`;
  const levelNumber = { Easy: 1, Medium: 2, Hard: 3 };
  const maxSteps = Math.max(strong.path.length, support.path.length);
  const defaults = chartOptions({ min: 1, max: 3, step: 1, yLabels: { 1: "Easy", 2: "Medium", 3: "Hard" } });
  makeChart("comparison", "comparisonChart", {
    type: "line",
<<<<<<< HEAD
    data: { labels: Array.from({ length: maxSteps }, (_, index) => index + 1), datasets: [
      { label: "Strong learner", data: strong.path.map((step) => levelNumber[step.newDifficulty]), borderColor: "#8052E8", backgroundColor: "transparent", tension: .28, pointRadius: 2.5, borderWidth: 2.5 },
      { label: "Weak learner", data: support.path.map((step) => levelNumber[step.newDifficulty]), borderColor: "#5B8DEF", backgroundColor: "transparent", tension: .28, pointRadius: 2.5, borderWidth: 2.5 },
    ] },
=======
    data: {
      labels: strong.path.map((step) => step.step), datasets: [
        { label: "Strong student", data: strong.path.map((step) => levelNumber[step.levelAfter]), borderColor: "#8052E8", backgroundColor: "transparent", tension: .28, pointRadius: 3, borderWidth: 2.5 },
        { label: "Needs support", data: support.path.map((step) => levelNumber[step.levelAfter]), borderColor: "#5B8DEF", backgroundColor: "transparent", tension: .28, pointRadius: 3, borderWidth: 2.5 },
      ]
    },
>>>>>>> 521eeac1812eed50adb4f519997f3e184bd69502
    options: { ...defaults, plugins: { ...defaults.plugins, legend: { display: true, labels: { color: isDarkTheme() ? "#F3F0FF" : "#211747", usePointStyle: true, boxWidth: 8, boxHeight: 8, font: { family: "DM Sans", size: 11, weight: "600" } } } } },
  });
}

function renderSimulation() {
  renderSimulationLearner(simulationResults?.strong, "strong");
  renderSimulationLearner(simulationResults?.support, "weak");
  renderSimulationComparison();
}

function setSimulationStatus(type, status, progressValue = 0) {
  document.querySelector(`#${type}Status`).textContent = status;
  document.querySelector(`#${type}ProgressBar`).style.width = `${progressValue}%`;
}

async function startSimulationLearner(type) {
  const resultKey = type === "strong" ? "strong" : "support";
  const topic = document.querySelector("#simulationTopic").value || null;
  const questions = Number(document.querySelector("#simulationQuestionLimit").value);
  if (simulationResults && (simulationResults.topic !== topic || simulationResults.questions !== questions)) {
    resetSimulationResults();
  }
  const control = document.querySelector(type === "strong" ? "#runStrongSimulation" : "#runWeakSimulation");
  control.disabled = true;
  setSimulationStatus(type, "Running deterministic simulation…", 20);
  await new Promise((resolve) => setTimeout(resolve, 24));
  try {
    simulationResults ??= { topic, questions };
    simulationResults.topic = topic;
    simulationResults.questions = questions;
    simulationResults[resultKey] = type === "strong" ? runStrongSimulation({ topic, questions }) : runWeakSimulation({ topic, questions });
    renderSimulationLearner(simulationResults[resultKey], type);
    renderSimulationComparison();
  } catch (error) {
    setSimulationStatus(type, `Simulation error: ${error.message}`, 0);
  } finally {
    control.disabled = false;
  }
}

function resetSimulationResults() {
  simulationResults = resetSimulationResultsState();
  for (const name of ["strongPath", "weakPath", "comparison"]) {
    charts[name]?.destroy();
    delete charts[name];
  }
  for (const type of ["strong", "weak"]) {
    const prefix = type === "strong" ? "simStrong" : "simWeak";
    document.querySelector(`#${prefix}Accuracy`).textContent = "—";
    document.querySelector(`#${prefix}Counts`).textContent = "—";
    document.querySelector(`#${prefix}Level`).textContent = "Medium";
    document.querySelector(`#${prefix}Misconceptions`).textContent = "—";
    document.querySelector(`#${type}Status`).textContent = "Waiting to run";
    document.querySelector(`#${type}ProgressBar`).style.width = "0%";
    document.querySelector(`#${type}Report`).innerHTML = `<span class="report-empty">Waiting for a simulation run.</span>`;
    document.querySelector(`#${type}Steps`).innerHTML = "";
    toggleEmpty(`${type}PathEmpty`, true);
  }
  renderSimulationComparison();
}

function renderAll() {
  const analytics = getAnalytics(progress);
  document.querySelector("#metricAttempts").textContent = analytics.totalAttempted;
  document.querySelector("#metricAccuracy").innerHTML = analytics.accuracy === null ? "—<small>%</small>" : `${Math.round(analytics.accuracy)}<small>%</small>`;
  document.querySelector("#accuracyContext").textContent = analytics.totalAttempted ? `${analytics.correct} correct · ${analytics.incorrect} incorrect` : "No answers yet";
  document.querySelector("#metricMisconceptions").textContent = analytics.totalMisconceptions;
  document.querySelector("#flaggedContext").textContent = `${analytics.flaggedMisconceptions} repeated`;
  document.querySelector("#metricLevel").textContent = analytics.currentDifficulty;
  document.querySelector("#learningStatus").textContent = analytics.totalAttempted ? `${analytics.totalAttempted} answers · ${analytics.currentDifficulty}` : "Ready to learn";
  renderDashboard(analytics);
  renderAnalytics(analytics);
  renderMisconceptions(analytics);
  renderQuiz();
  if (simulationResults) renderSimulation();
  renderLearnerSwitcher();
  document.querySelector("#quizNavCount").textContent = questionBank.length;
  document.querySelector("#quizNavCount").setAttribute("aria-label", `${questionBank.length} questions available`);
}

document.querySelectorAll("[data-page]").forEach((link) => link.addEventListener("click", (event) => {
  event.preventDefault();
  navigateTo(link.dataset.page);
}));
document.querySelectorAll("[data-go]").forEach((button) => button.addEventListener("click", () => navigateTo(button.dataset.go)));
document.querySelector("#mobileMenu").addEventListener("click", () => {
  document.querySelector("#sidebar").classList.toggle("is-open");
  document.querySelector("#sidebarBackdrop")?.classList.toggle("is-open");
});
document.querySelector("#sidebarBackdrop")?.addEventListener("click", () => {
  document.querySelector("#sidebar").classList.remove("is-open");
  document.querySelector("#sidebarBackdrop").classList.remove("is-open");
});
document.querySelector("#notificationsButton").addEventListener("click", () => {
  const popover = document.querySelector("#notificationPopover");
  const isOpen = popover.hidden;
  popover.hidden = !isOpen;
  document.querySelector("#notificationsButton").setAttribute("aria-expanded", String(isOpen));
});
document.addEventListener("click", (event) => {
  if (!event.target.closest(".notification-wrap")) {
    document.querySelector("#notificationPopover").hidden = true;
    document.querySelector("#notificationsButton").setAttribute("aria-expanded", "false");
  }
});
document.querySelector("#quizCard").addEventListener("click", (event) => {
  const target = event.target.closest("button");
  if (!target) return;
  if (target.id === "startQuiz") startSession();
  else if (target.id === "submitAnswer") submitAnswer();
  else if (target.id === "nextQuestion") advanceQuestion();
  else if (target.dataset.selectTopic !== undefined) {
    selectedTopic = target.dataset.selectTopic;
    renderQuiz();
  }
  else if (target.dataset.answer !== undefined && !session.result) {
    session.selectedAnswer = Number(target.dataset.answer);
    renderQuiz();
  }
});
document.querySelector("#quizCard").addEventListener("change", (event) => {
  if (event.target.id === "quizTopicSelect") {
    selectedTopic = event.target.value;
    renderQuiz();
  }
});
document.querySelector("#recommendationPractice").addEventListener("click", () => {
  const recommendation = getAnalytics(progress).recommendation;
  if (!recommendation) {
    navigateTo("quiz");
    return;
  }
  if (!recommendation.available) {
    navigateTo("analytics");
    return;
  }
  startSession({ topic: recommendation.topic, concept: recommendation.concept, startDifficulty: recommendation.startDifficulty }, recommendation.questionIds);
});
document.querySelector("#learnerSelect").addEventListener("change", (event) => {
  progress = switchLearner(progress, event.target.value);
  session = createSession();
  renderAll();
});
document.querySelector("#simulationTopic").innerHTML = `<option value="">All topics</option>${topics.map((topic) => `<option value="${topic}">${topic}</option>`).join("")}`;
document.querySelector("#practiceRecommendations").addEventListener("click", (event) => {
  const button = event.target.closest(".start-recommendation");
  if (!button) return;
  const recommendation = getAnalytics(progress).recommendations.find((item) => item.id === button.dataset.recommendationId);
  if (recommendation?.available) {
    startSession({ topic: recommendation.topic, concept: recommendation.concept, startDifficulty: recommendation.startDifficulty }, recommendation.questionIds);
  }
});
document.querySelector("#misconceptionList").addEventListener("click", (event) => {
  const target = event.target.closest(".practice-trigger");
  if (target) startSession({ topic: target.dataset.practiceTopic, concept: target.dataset.practiceConcept });
  else if (event.target.closest("[data-go='quiz']")) startSession();
});
document.querySelector("#runSimulations").addEventListener("click", () => {
  resetSimulationResults();
  Promise.all([startSimulationLearner("strong"), startSimulationLearner("weak")]);
});
document.querySelector("#runStrongSimulation").addEventListener("click", () => startSimulationLearner("strong"));
document.querySelector("#runWeakSimulation").addEventListener("click", () => startSimulationLearner("weak"));
document.querySelector("#resetSimulations").addEventListener("click", resetSimulationResults);
document.querySelector("#resetProgress").addEventListener("click", () => {
  if (!window.confirm("Reset all saved MindTrack progress? This cannot be undone.")) return;
  progress = resetProgress();
  session = createSession();
  resetSimulationResults();
  document.querySelector("#simStrongAccuracy").textContent = "—";
  document.querySelector("#simStrongLevel").textContent = "Medium";
  document.querySelector("#simStrongMisconceptions").textContent = "—";
  document.querySelector("#simWeakAccuracy").textContent = "—";
  document.querySelector("#simWeakLevel").textContent = "Medium";
  document.querySelector("#simWeakMisconceptions").textContent = "—";
  document.querySelector("#strongReport").innerHTML = `<span class="report-empty">Waiting for a simulation run.</span>`;
  document.querySelector("#weakReport").innerHTML = `<span class="report-empty">Waiting for a simulation run.</span>`;
  renderAll();
});

document.querySelector("#themeToggle")?.addEventListener("click", () => {
  applyTheme(isDarkTheme() ? "light" : "dark");
  renderAll();
});

document.querySelectorAll("[data-timeline-range]").forEach((btn) => {
  btn.addEventListener("click", () => {
    selectedTimelineRange = btn.dataset.timelineRange;
    const analytics = getLearnerView(progress);
    renderLearnerMetrics(analytics);
    renderLearnerCharts(analytics);
  });
});

const consistencyPanel = document.querySelector("#consistencyPanel");
const heatmapTooltip = document.querySelector("#heatmapTooltip");
if (consistencyPanel && heatmapTooltip) {
  const showTooltipForCell = (cell) => {
    const panelRect = consistencyPanel.getBoundingClientRect();
    const cellRect = cell.getBoundingClientRect();
    const attempts = Number(cell.dataset.attempts);
    const correct = Number(cell.dataset.correct);
    heatmapTooltip.innerHTML = `
      <strong>${cell.dataset.display}</strong>
      <span>${attempts} ${attempts === 1 ? "question" : "questions"} attempted · ${correct} correct</span>
      <small>${cell.dataset.intensity}</small>
    `;
    heatmapTooltip.hidden = false;
    const tipRect = heatmapTooltip.getBoundingClientRect();
    const left = Math.min(
      Math.max(8, cellRect.left - panelRect.left + cellRect.width / 2 - tipRect.width / 2),
      panelRect.width - tipRect.width - 8
    );
    const top = Math.max(8, cellRect.top - panelRect.top - tipRect.height - 8);
    heatmapTooltip.style.left = `${left}px`;
    heatmapTooltip.style.top = `${top}px`;
  };
  const hideTooltip = () => {
    heatmapTooltip.hidden = true;
  };
  consistencyPanel.addEventListener("mouseover", (event) => {
    const cell = event.target.closest("button.heatmap-cell");
    if (cell) showTooltipForCell(cell);
  });
  consistencyPanel.addEventListener("mouseout", (event) => {
    if (event.target.closest("button.heatmap-cell")) hideTooltip();
  });
  consistencyPanel.addEventListener("focusin", (event) => {
    const cell = event.target.closest("button.heatmap-cell");
    if (cell) showTooltipForCell(cell);
  });
  consistencyPanel.addEventListener("focusout", (event) => {
    if (event.target.closest("button.heatmap-cell")) hideTooltip();
  });
  consistencyPanel.addEventListener("click", (event) => {
    const cell = event.target.closest("button.heatmap-cell");
    if (!cell) return;
    selectedConsistencyDate = cell.dataset.date;
    consistencyPanel.querySelectorAll("button.heatmap-cell.is-selected").forEach((el) => el.classList.remove("is-selected"));
    cell.classList.add("is-selected");
    showConsistencyDayDetail(cell);
  });
}
initTheme();
renderAll();
const initialPage = window.location.hash.slice(1);
if (pageNames[initialPage]) navigateTo(initialPage);