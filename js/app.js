import { questionBank, topics, questionCounts, topicDetails, topicDifficultyCounts } from "./questions.js";
import { createAdaptiveState, evaluateAnswer, selectQuestion } from "./adaptiveEngine.js";
import { misconceptionDashboard, misconceptionPractice, recordMisconception } from "./misconceptionTracker.js";
import { getAnalytics } from "./analytics.js";
import { buildConsistencyData } from "./consistency.js";
import { runComparison } from "./simulation.js";
import { loadProgress, saveProgress, resetProgress } from "./storage.js";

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
let simulationResults = null;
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

function createSession(topic = null, focus = null) {
  return {
    ...createAdaptiveState(topic),
    sessionId: globalThis.crypto?.randomUUID?.() ?? `session-${Date.now()}-${Math.random().toString(36).slice(2)}`,
    active: false,
    complete: false,
    selectedAnswer: null,
    result: null,
    streak: 0,
    focus,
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
    const accuracy = stat.accuracy === null ? 0 : stat.accuracy;
    const shownAccuracy = stat.accuracy === null ? "—" : `${Math.round(stat.accuracy)}%`;
    const statusClass = stat.classification === "Strong" ? "status-strong" : stat.classification === "Needs improvement" ? "status-needs" : "";
    const meta = topicMetaByName[stat.topic] ?? { badgeClass: "topic-badge-js", icon: "◈" };
    return `<div class="topic-row"><div class="topic-head-cell"><span class="topic-icon-badge ${meta.badgeClass}" aria-hidden="true">${meta.icon}</span><div class="topic-name"><strong>${stat.topic}</strong><small>${stat.attempted} ${stat.attempted === 1 ? "question" : "questions"}</small></div></div><div class="progress-track"><span style="width:${accuracy}%"></span></div><div class="topic-accuracy">${shownAccuracy}<span class="topic-status ${statusClass}">${stat.attempted < 3 ? "Not enough data" : stat.classification}</span></div></div>`;
  }).join("");
  document.querySelector("#strongestTopic").textContent = analytics.strongestTopic ? analytics.strongestTopic.topic : "Not enough data";
  document.querySelector("#weakestTopic").textContent = analytics.weakestTopic ? analytics.weakestTopic.topic : "Not enough data";
  document.querySelector("#insightSummary").textContent = analytics.strongestTopic
    ? `${analytics.strongestTopic.topic} is ${Math.round(analytics.strongestTopic.accuracy)}% accurate across ${analytics.strongestTopic.attempted} answers.`
    : "Three answers in a topic unlock its first performance signal.";
  if (analytics.recommendation) {
    document.querySelector("#recommendationTitle").textContent = analytics.recommendation.title;
    document.querySelector("#recommendationText").textContent = analytics.recommendation.text;
    document.querySelector("#recommendationPractice").innerHTML = `Practice ${analytics.recommendation.concept} <span>→</span>`;
  } else {
    document.querySelector("#recommendationTitle").textContent = "Start with a little curiosity.";
    document.querySelector("#recommendationText").textContent = "A short practice session helps MindTrack find the concepts that deserve your attention.";
    document.querySelector("#recommendationPractice").innerHTML = "Explore a practice set <span>→</span>";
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
  toggleEmpty("topicChartEmpty", analytics.total === 0);
  if (analytics.total) {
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
          maxBarThickness: 38,
        }],
      },
      options: { ...defaults, scales: { ...defaults.scales, y: { ...defaults.scales.y, suggestedMax: 100 } } },
    });
  } else {
    charts.topics?.destroy();
    delete charts.topics;
  }
  document.querySelector("#conceptPerformance").innerHTML = analytics.conceptStats.length
    ? analytics.conceptStats.slice(0, 7).map((concept) => `<div class="concept-row"><div><strong>${concept.concept}</strong><small>${concept.topic} · ${concept.attempted} ${concept.attempted === 1 ? "answer" : "answers"}</small></div><span class="concept-score">${Math.round(concept.accuracy)}%</span></div>`).join("")
    : `<div class="empty-inline"><span class="empty-icon">⌖</span><div><strong>No concepts mapped yet</strong><p>Concept-level signals appear after your first answers.</p></div></div>`;
  document.querySelector("#analyticsTopicRows").innerHTML = analytics.topicStats.map((stat) => {
    const accuracy = stat.accuracy === null ? 0 : stat.accuracy;
    const label = stat.attempted < 3 ? "Not enough data" : stat.classification;
    const statusClass = stat.classification === "Strong" ? "status-strong" : stat.classification === "Needs improvement" ? "status-needs" : "";
    return `<div class="analytics-topic-row"><div class="topic-name"><strong>${stat.topic}</strong><small>${stat.attempted} attempted · ${stat.correct} correct</small></div><div class="progress-track"><span style="width:${accuracy}%"></span></div><div class="topic-accuracy">${stat.accuracy === null ? "—" : `${Math.round(stat.accuracy)}%`}<span class="topic-status ${statusClass}">${label}</span></div></div>`;
  }).join("");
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
  const total = session.topic ? questionCounts[session.topic] : questionBank.length;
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
    card.innerHTML = `<div class="next-session"><span class="empty-icon">✳</span><p class="eyebrow">SESSION COMPLETE</p><h2>${session.correctCount} of ${answered} correct.</h2><p>${session.incorrectCount} incorrect · ${accuracy}% accuracy. Final difficulty: ${session.currentDifficulty}.</p><p>All available questions for ${session.topic ?? "All topics"} have been answered.</p>${renderTopicChooser()}<button class="button button-primary" id="startQuiz"><span class="button-spark">↻</span> Start another practice set</button></div>`;
    return;
  }
  if (!session.active || !session.currentQuestion) {
    const recommendation = getAnalytics(progress).recommendation;
    card.innerHTML = `<div class="quiz-welcome"><div class="quiz-welcome-mark">✳</div><p class="eyebrow">YOUR NEXT SESSION</p><h2>${recommendation ? `A little focus on ${recommendation.concept}.` : "Practice with a purpose."}</h2><p>${recommendation ? recommendation.text : "Choose an answer, learn why it works, and let your next question adapt to your progress."}</p>${renderTopicChooser()}<button class="button button-primary" id="startQuiz"><span class="button-spark">✳</span> Begin practice <span class="button-arrow">↗</span></button></div>`;
    return;
  }
  const question = session.currentQuestion;
  const answered = Boolean(session.result);
  const total = session.topic ? questionCounts[session.topic] : questionBank.length;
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
  const question = selectQuestion(session, [], { topic: session.topic, concept: session.focus?.concept });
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

function startSession(focus = null) {
  const recommendation = getAnalytics(progress).recommendation;
  const sessionFocus = focus ?? (selectedTopic === "All topics" && recommendation ? { topic: recommendation.topic, concept: recommendation.concept } : null);
  const topic = sessionFocus?.topic ?? (selectedTopic === "All topics" ? null : selectedTopic);
  session = createSession(topic, sessionFocus);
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
  const tracking = recordMisconception(progress, session.currentQuestion, session.selectedAnswer, session.result, {
    learnerId: progress.learnerId,
    eventId: `${session.sessionId}:${session.currentQuestion.id}`,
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

function simulationReport(result) {
  const topicLines = result.topicStats.map((stat) => `${stat.topic}: ${stat.attempted ? `${stat.accuracy}% (${stat.attempted})` : "not sampled"}`).join(" · ");
  const repeatText = result.flagged.length ? `Repeated misconception: ${result.flagged.map((item) => `${item.id.replaceAll("_", " ")} (${item.count})`).join(", ")}.` : "No repeated misconception surfaced in this run.";
  const pathSummary = result.path.slice(0, 5).map((step) => `${step.questionId} ${step.correct ? "✓" : "×"} (${step.difficulty})`).join(" · ");
  return `<span><strong>Path:</strong> ${pathSummary} · …</span><br><span><strong>Topics:</strong> ${topicLines}</span><br><span><strong>Patterns:</strong> ${repeatText}</span>`;
}

function renderSimulation() {
  if (!simulationResults) return;
  const { strong, support } = simulationResults;
  document.querySelector("#simStrongAccuracy").textContent = `${strong.accuracy}%`;
  document.querySelector("#simStrongLevel").textContent = strong.difficulty;
  document.querySelector("#simStrongMisconceptions").textContent = `${strong.flagged.length} flagged`;
  document.querySelector("#simWeakAccuracy").textContent = `${support.accuracy}%`;
  document.querySelector("#simWeakLevel").textContent = support.difficulty;
  document.querySelector("#simWeakMisconceptions").textContent = `${support.flagged.length} flagged`;
  document.querySelector("#strongReport").innerHTML = simulationReport(strong);
  document.querySelector("#weakReport").innerHTML = simulationReport(support);
  document.querySelector("#simulationRounds").textContent = `${strong.attempted} questions each`;
  document.querySelector("#comparisonCaption").textContent = `${strong.accuracy}% vs ${support.accuracy}% accuracy · live adaptive paths`;
  toggleEmpty("strongPathEmpty", false);
  toggleEmpty("weakPathEmpty", false);
  toggleEmpty("comparisonEmpty", false);
  const levelNumber = { Easy: 1, Medium: 2, Hard: 3 };
  const pathChart = (result, color) => {
    const defaults = chartOptions({ min: 1, max: 3, step: 1, yLabels: { 1: "Easy", 2: "Medium", 3: "Hard" } });
    return {
      type: "line",
      data: { labels: result.path.map((step) => step.step), datasets: [{ data: result.path.map((step) => levelNumber[step.levelAfter]), borderColor: color, backgroundColor: `${color}22`, fill: true, tension: .28, pointRadius: 3.5, pointBackgroundColor: result.path.map((step) => step.correct ? "#75D6A1" : "#FF929F"), pointBorderColor: "#FAF8FF", pointBorderWidth: 1.5, borderWidth: 2.5 }] },
      options: { ...defaults, plugins: { ...defaults.plugins, tooltip: { ...defaults.plugins.tooltip, callbacks: { label: (context) => `${result.path[context.dataIndex].correct ? "Correct" : "Incorrect"} · ${result.path[context.dataIndex].difficulty} question → ${result.path[context.dataIndex].levelAfter}` } } } },
    };
  };
  makeChart("strongPath", "strongPathChart", pathChart(strong, "#8052E8"));
  makeChart("weakPath", "weakPathChart", pathChart(support, "#5B8DEF"));
  const defaults = chartOptions({ min: 1, max: 3, step: 1, yLabels: { 1: "Easy", 2: "Medium", 3: "Hard" } });
  makeChart("comparison", "comparisonChart", {
    type: "line",
    data: {
      labels: strong.path.map((step) => step.step), datasets: [
        { label: "Strong student", data: strong.path.map((step) => levelNumber[step.levelAfter]), borderColor: "#8052E8", backgroundColor: "transparent", tension: .28, pointRadius: 3, borderWidth: 2.5 },
        { label: "Needs support", data: support.path.map((step) => levelNumber[step.levelAfter]), borderColor: "#5B8DEF", backgroundColor: "transparent", tension: .28, pointRadius: 3, borderWidth: 2.5 },
      ]
    },
    options: { ...defaults, plugins: { ...defaults.plugins, legend: { display: true, labels: { color: isDarkTheme() ? "#F3F0FF" : "#211747", usePointStyle: true, boxWidth: 8, boxHeight: 8, font: { family: "DM Sans", size: 11, weight: "600" } } } } },
  });
}

function renderAll() {
  const analytics = getAnalytics(progress);
  renderDashboard(analytics);
  renderAnalytics(analytics);
  renderMisconceptions(analytics);
  renderQuiz();
  if (simulationResults) renderSimulation();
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
  startSession(recommendation ? { topic: recommendation.topic, concept: recommendation.concept } : null);
});
document.querySelector("#misconceptionList").addEventListener("click", (event) => {
  const target = event.target.closest(".practice-trigger");
  if (target) startSession({ topic: target.dataset.practiceTopic, concept: target.dataset.practiceConcept });
  else if (event.target.closest("[data-go='quiz']")) startSession();
});
document.querySelector("#runSimulations").addEventListener("click", () => {
  simulationResults = runComparison();
  renderSimulation();
});
document.querySelector("#resetProgress").addEventListener("click", () => {
  if (!window.confirm("Reset all saved MindTrack progress? This cannot be undone.")) return;
  progress = resetProgress();
  session = createSession();
  simulationResults = null;
  document.querySelector("#simStrongAccuracy").textContent = "—";
  document.querySelector("#simStrongLevel").textContent = "Medium";
  document.querySelector("#simStrongMisconceptions").textContent = "—";
  document.querySelector("#simWeakAccuracy").textContent = "—";
  document.querySelector("#simWeakLevel").textContent = "Medium";
  document.querySelector("#simWeakMisconceptions").textContent = "—";
  document.querySelector("#strongReport").innerHTML = `<span class="report-empty">Waiting for a simulation run.</span>`;
  document.querySelector("#weakReport").innerHTML = `<span class="report-empty">Waiting for a simulation run.</span>`;
  for (const name of ["strongPath", "weakPath", "comparison"]) {
    charts[name]?.destroy();
    delete charts[name];
  }
  toggleEmpty("strongPathEmpty", true);
  toggleEmpty("weakPathEmpty", true);
  toggleEmpty("comparisonEmpty", true);
  document.querySelector("#comparisonCaption").textContent = "Run a simulation to compare outcomes";
  document.querySelector("#simulationRounds").textContent = "15 questions each";
  renderAll();
});

document.querySelector("#themeToggle")?.addEventListener("click", () => {
  applyTheme(isDarkTheme() ? "light" : "dark");
  renderAll();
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