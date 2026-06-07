const EMPTY_SNAPSHOT_MESSAGE = "No TBC Anniversary parse snapshot exists for this exact combination yet.";

const state = {
  options: [],
  apiAvailable: false,
  currentData: null,
  selected: {
    gameVersion: "",
    raid: "",
    boss: "",
    className: "",
    spec: ""
  }
};

const els = {
  apiStatus: document.getElementById("apiStatus"),
  apiStatusText: document.getElementById("apiStatusText"),

  gameVersionSelect: document.getElementById("gameVersionSelect"),
  raidSelect: document.getElementById("raidSelect"),
  bossSelect: document.getElementById("bossSelect"),
  classSelect: document.getElementById("classSelect"),
  specSelect: document.getElementById("specSelect"),

  fetchButton: document.getElementById("fetchButton"),

  sourceBadge: document.getElementById("sourceBadge"),
  lastUpdated: document.getElementById("lastUpdated"),

  loadingState: document.getElementById("loadingState"),
  errorState: document.getElementById("errorState"),
  errorMessage: document.getElementById("errorMessage"),
  dashboard: document.getElementById("dashboard"),

  p95: document.getElementById("p95"),
  p99: document.getElementById("p99"),
  p100: document.getElementById("p100"),
  safe99: document.getElementById("safe99"),

  averageTop: document.getElementById("averageTop"),
  fastestTop: document.getElementById("fastestTop"),
  recommendedKillTime: document.getElementById("recommendedKillTime"),

  topLogsList: document.getElementById("topLogsList"),

  rotationOpener: document.getElementById("rotationOpener"),
  rotationCooldowns: document.getElementById("rotationCooldowns"),
  rotationPriority: document.getElementById("rotationPriority"),
  rotationNotes: document.getElementById("rotationNotes"),
  rotationConfidence: document.getElementById("rotationConfidence"),

  characterNameInput: document.getElementById("characterNameInput"),
  serverSlugInput: document.getElementById("serverSlugInput"),
  serverRegionSelect: document.getElementById("serverRegionSelect"),
  compareButton: document.getElementById("compareButton"),
  compareResult: document.getElementById("compareResult"),
  compareCharacterName: document.getElementById("compareCharacterName"),
  compareCharacterDps: document.getElementById("compareCharacterDps"),
  compareCharacterKillTime: document.getElementById("compareCharacterKillTime"),
  compareSummary: document.getElementById("compareSummary"),
  compareDps99: document.getElementById("compareDps99"),
  compareDps99Detail: document.getElementById("compareDps99Detail"),
  compareDps100: document.getElementById("compareDps100"),
  compareDps100Detail: document.getElementById("compareDps100Detail"),
  compareKillAverage: document.getElementById("compareKillAverage"),
  compareKillAverageDetail: document.getElementById("compareKillAverageDetail"),
  compareKillFastest: document.getElementById("compareKillFastest"),
  compareKillFastestDetail: document.getElementById("compareKillFastestDetail"),
  compareReportLink: document.getElementById("compareReportLink"),

  userAuthStatus: document.getElementById("userAuthStatus"),
  userAuthMessage: document.getElementById("userAuthMessage"),
  userAuthCheckButton: document.getElementById("userAuthCheckButton"),
  userAuthTestButton: document.getElementById("userAuthTestButton"),
  userAuthRotationButton: document.getElementById("userAuthRotationButton"),
  userAuthLogoutButton: document.getElementById("userAuthLogoutButton"),
  userAuthResult: document.getElementById("userAuthResult")
};

document.addEventListener("DOMContentLoaded", init);

async function init() {
  setupExpandableCards();
  setupSelectors();
  setupComparePanel();
  setupUserAuthPanel();
  setupPWA();

  await loadOptions();
  await checkStatus();

  els.fetchButton.addEventListener("click", fetchParseTargets);

  await fetchParseTargets();
}

function setupExpandableCards() {
  document.querySelectorAll("[data-card]").forEach((card) => {
    const button = card.querySelector(".card-toggle");

    button.addEventListener("click", () => {
      card.classList.toggle("expanded");
    });
  });
}

function setupSelectors() {
  els.gameVersionSelect.addEventListener("change", () => {
    state.selected.gameVersion = els.gameVersionSelect.value;
    rebuildRaidOptions();
    rebuildBossOptions();
    rebuildClassOptions();
    rebuildSpecOptions();
    fetchParseTargets();
  });

  els.raidSelect.addEventListener("change", () => {
    state.selected.raid = els.raidSelect.value;
    rebuildBossOptions();
    rebuildClassOptions();
    rebuildSpecOptions();
    fetchParseTargets();
  });

  els.bossSelect.addEventListener("change", () => {
    state.selected.boss = els.bossSelect.value;
    rebuildClassOptions();
    rebuildSpecOptions();
    fetchParseTargets();
  });

  els.classSelect.addEventListener("change", () => {
    state.selected.className = els.classSelect.value;
    rebuildSpecOptions();
    fetchParseTargets();
  });

  els.specSelect.addEventListener("change", () => {
    state.selected.spec = els.specSelect.value;
    fetchParseTargets();
  });
}


function setupUserAuthPanel() {
  if (els.userAuthCheckButton) {
    els.userAuthCheckButton.addEventListener("click", checkUserAuthStatus);
  }

  if (els.userAuthTestButton) {
    els.userAuthTestButton.addEventListener("click", testUserApiAccess);
  }

  if (els.userAuthRotationButton) {
    els.userAuthRotationButton.addEventListener("click", testUserRotationEvents);
  }

  if (els.userAuthLogoutButton) {
    els.userAuthLogoutButton.addEventListener("click", disconnectUserAuth);
  }

  checkUserAuthStatus();
}

async function checkUserAuthStatus() {
  if (!els.userAuthStatus) {
    return;
  }

  try {
    const res = await fetch("/auth/warcraftlogs/status", { cache: "no-store" });
    const data = await res.json();

    if (data.connected) {
      els.userAuthStatus.textContent = "Connected";
      els.userAuthMessage.textContent = "Warcraft Logs user OAuth is connected. You can test /api/v2/user and archived report event access.";
    } else {
      els.userAuthStatus.textContent = "Not Connected";
      els.userAuthMessage.textContent = "Connect Warcraft Logs to test archived report event access through the user-authenticated API.";
    }

    renderUserAuthResult(data);
  } catch (error) {
    els.userAuthStatus.textContent = "Unavailable";
    els.userAuthMessage.textContent = "Could not reach the user-auth status route. Make sure the Node backend is running.";
    renderUserAuthResult({ ok: false, error: error.message });
  }
}

async function testUserApiAccess() {
  setUserAuthButtonLoading(els.userAuthTestButton, true, "Testing...");

  try {
    const res = await fetch("/api/live/user-test", { cache: "no-store" });
    const data = await res.json();
    renderUserAuthResult(data);

    if (!res.ok) {
      els.userAuthMessage.textContent = data.error || "User API test failed.";
      return;
    }

    els.userAuthStatus.textContent = "Connected";
    els.userAuthMessage.textContent = "User-authenticated Warcraft Logs API test succeeded.";
  } catch (error) {
    renderUserAuthResult({ ok: false, error: error.message });
  } finally {
    setUserAuthButtonLoading(els.userAuthTestButton, false, "Verify Account API");
  }
}

async function testUserRotationEvents() {
  if (!state.currentData || state.currentData.source !== "live") {
    renderUserAuthResult({ ok: false, error: "Load live parse targets before testing rotation events." });
    return;
  }

  setUserAuthButtonLoading(els.userAuthRotationButton, true, "Testing...");

  try {
    const params = new URLSearchParams({
      gameVersion: state.selected.gameVersion,
      raid: state.selected.raid,
      boss: state.selected.boss,
      className: state.selected.className,
      spec: state.selected.spec,
      maxReports: 3,
      maxPages: 3,
      pageLimit: 1,
      size: 25
    });

    const res = await fetch(`/api/live/user-rotation-diagnostic?${params.toString()}`, { cache: "no-store" });
    const data = await res.json();
    renderUserAuthResult(data);

    if (!res.ok) {
      els.userAuthMessage.textContent = data.details || data.error || "User-auth rotation diagnostic failed.";
      return;
    }

    els.userAuthMessage.textContent = `User-auth rotation test finished. Reports with events: ${data.logsAnalyzed || 0}.`;
  } catch (error) {
    renderUserAuthResult({ ok: false, error: error.message });
  } finally {
    setUserAuthButtonLoading(els.userAuthRotationButton, false, "Test Archived Events");
  }
}

async function disconnectUserAuth() {
  setUserAuthButtonLoading(els.userAuthLogoutButton, true, "Disconnecting...");

  try {
    const res = await fetch("/auth/warcraftlogs/logout", { method: "POST" });
    const data = await res.json();
    renderUserAuthResult(data);
    els.userAuthStatus.textContent = "Not Connected";
    els.userAuthMessage.textContent = "Warcraft Logs user token was cleared from this server.";
  } catch (error) {
    renderUserAuthResult({ ok: false, error: error.message });
  } finally {
    setUserAuthButtonLoading(els.userAuthLogoutButton, false, "Disconnect");
  }
}

function renderUserAuthResult(data) {
  if (!els.userAuthResult) {
    return;
  }

  els.userAuthResult.classList.remove("hidden");
  els.userAuthResult.textContent = JSON.stringify(data, null, 2);
}

function setUserAuthButtonLoading(button, isLoading, text) {
  if (!button) {
    return;
  }

  button.disabled = isLoading;
  button.textContent = text;
}

function setupComparePanel() {
  loadSavedCompareInputs();

  if (els.compareButton) {
    els.compareButton.addEventListener("click", fetchCharacterComparison);
  }
}

function loadSavedCompareInputs() {
  try {
    const saved = JSON.parse(localStorage.getItem("parse-doctor-character-compare") || "{}");

    if (els.characterNameInput && saved.characterName) {
      els.characterNameInput.value = saved.characterName;
    }

    if (els.serverSlugInput && saved.serverSlug) {
      els.serverSlugInput.value = saved.serverSlug;
    }

    if (els.serverRegionSelect && saved.serverRegion) {
      els.serverRegionSelect.value = saved.serverRegion;
    }
  } catch (error) {
    console.warn("Could not load saved compare inputs", error);
  }
}

function saveCompareInputs() {
  try {
    localStorage.setItem("parse-doctor-character-compare", JSON.stringify({
      characterName: els.characterNameInput?.value?.trim() || "",
      serverSlug: els.serverSlugInput?.value?.trim() || "",
      serverRegion: els.serverRegionSelect?.value || "US"
    }));
  } catch (error) {
    console.warn("Could not save compare inputs", error);
  }
}

async function checkStatus() {
  els.apiStatus.classList.remove("online", "offline", "mock");

  try {
    const res = await fetch("/api/status", {
      cache: "no-store"
    });

    if (!res.ok) {
      throw new Error("Status endpoint unavailable.");
    }

    const data = await res.json();
    state.apiAvailable = true;

    if (data.hasCredentials) {
      els.apiStatus.classList.add("online");
      els.apiStatusText.textContent = "Live API";
    } else {
      els.apiStatus.classList.add("mock");
      els.apiStatusText.textContent = "Mock Mode";
      console.log("No Warcraft Logs credentials found, using TBC mock fallback");
    }
  } catch (error) {
    state.apiAvailable = false;

    if (getStaticMockItems().length > 0) {
      els.apiStatus.classList.add("mock");
      els.apiStatusText.textContent = "Local Mock";
      console.log("API unavailable, using local TBC mock fallback");
    } else {
      els.apiStatus.classList.add("offline");
      els.apiStatusText.textContent = "API Offline";
    }
  }
}

async function loadOptions() {
  hideError();

  const staticItems = getStaticMockItems();

  if (staticItems.length > 0) {
    state.options = staticItems;
    console.log("Mock data loaded", state.options.length);
    initializeSelections();
    console.log("Selectors populated");
    return;
  }

  try {
    const res = await fetch("/api/mock", {
      cache: "no-store"
    });

    if (!res.ok) {
      throw new Error("Mock data endpoint failed.");
    }

    const data = await res.json();
    state.options = Array.isArray(data.items) ? data.items : [];

    console.log("Mock data loaded", state.options.length);
    initializeSelections();
    console.log("Selectors populated");
  } catch (error) {
    state.options = [];
    showError("TBC mock data could not be loaded. Check that data/mock-data.js is present or run the Node server.");
  }
}

function getStaticMockItems() {
  if (Array.isArray(window.PARSE_SCOUT_MOCK_DATA)) {
    return window.PARSE_SCOUT_MOCK_DATA;
  }

  return [];
}

function initializeSelections() {
  const firstComplete = state.options.find((item) => item.hasSnapshot) || state.options[0];

  if (!firstComplete) {
    showError("No mock options were available.");
    return;
  }

  state.selected = {
    gameVersion: firstComplete.gameVersion,
    raid: firstComplete.raid,
    boss: firstComplete.boss,
    className: firstComplete.className,
    spec: firstComplete.spec
  };

  rebuildGameVersionOptions();
  rebuildRaidOptions();
  rebuildBossOptions();
  rebuildClassOptions();
  rebuildSpecOptions();
}

function unique(values) {
  return [...new Set(values)].filter(Boolean);
}

function fillSelect(select, values, selectedValue) {
  select.innerHTML = "";

  values.forEach((value) => {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = value;
    select.appendChild(option);
  });

  select.disabled = values.length === 0;

  if (values.includes(selectedValue)) {
    select.value = selectedValue;
  } else if (values.length > 0) {
    select.value = values[0];
  } else {
    select.value = "";
  }
}

function filteredOptions(filters = {}) {
  return state.options.filter((item) => {
    return (!filters.gameVersion || item.gameVersion === filters.gameVersion) &&
      (!filters.raid || item.raid === filters.raid) &&
      (!filters.boss || item.boss === filters.boss) &&
      (!filters.className || item.className === filters.className) &&
      (!filters.spec || item.spec === filters.spec);
  });
}

function rebuildGameVersionOptions() {
  const values = unique(state.options.map((item) => item.gameVersion));
  fillSelect(els.gameVersionSelect, values, state.selected.gameVersion);
  state.selected.gameVersion = els.gameVersionSelect.value;
}

function rebuildRaidOptions() {
  const values = unique(
    filteredOptions({
      gameVersion: state.selected.gameVersion
    }).map((item) => item.raid)
  );

  fillSelect(els.raidSelect, values, state.selected.raid);
  state.selected.raid = els.raidSelect.value;
}

function rebuildBossOptions() {
  const values = unique(
    filteredOptions({
      gameVersion: state.selected.gameVersion,
      raid: state.selected.raid
    }).map((item) => item.boss)
  );

  fillSelect(els.bossSelect, values, state.selected.boss);
  state.selected.boss = els.bossSelect.value;
}

function rebuildClassOptions() {
  const values = unique(
    filteredOptions({
      gameVersion: state.selected.gameVersion,
      raid: state.selected.raid,
      boss: state.selected.boss
    }).map((item) => item.className)
  );

  fillSelect(els.classSelect, values, state.selected.className);
  state.selected.className = els.classSelect.value;
}

function rebuildSpecOptions() {
  const values = unique(
    filteredOptions({
      gameVersion: state.selected.gameVersion,
      raid: state.selected.raid,
      boss: state.selected.boss,
      className: state.selected.className
    }).map((item) => item.spec)
  );

  fillSelect(els.specSelect, values, state.selected.spec);
  state.selected.spec = els.specSelect.value;
}

async function fetchParseTargets() {
  if (!state.selected.gameVersion || !state.selected.raid || !state.selected.boss || !state.selected.className || !state.selected.spec) {
    renderEmptySnapshot({
      source: "mock",
      lastUpdated: new Date().toISOString(),
      message: EMPTY_SNAPSHOT_MESSAGE
    });
    return;
  }

  setLoading(true);
  hideError();

  try {
    const localRecord = findSelectedRecord();

    if (localRecord && localRecord.hasSnapshot) {
      console.log("Selected parse record found", localRecord);
    } else {
      console.log("No record found for selected filters", { ...state.selected });
    }

    if (!state.apiAvailable) {
      renderLocalRecord(localRecord);
      return;
    }

    try {
      const params = new URLSearchParams({
        gameVersion: state.selected.gameVersion,
        raid: state.selected.raid,
        boss: state.selected.boss,
        className: state.selected.className,
        spec: state.selected.spec
      });

      const res = await fetch(`/api/parse-targets?${params.toString()}`, {
        cache: "no-store"
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.error || "The backend returned an error.");
      }

      const data = await res.json();

      if (data.liveError) {
        showError(`Live Warcraft Logs request failed. Showing fallback data. ${data.liveError}`);
      }

      if (data.warning && !data.liveError) {
        console.warn(data.warning);
      }

      if (data.hasSnapshot === false || data.empty === true) {
        renderEmptySnapshot(data);
        return;
      }

      renderDashboard(data);
    } catch (apiError) {
      console.warn("API parse target fetch failed, using local TBC mock fallback", apiError);
      state.apiAvailable = false;
      els.apiStatus.classList.remove("online", "offline");
      els.apiStatus.classList.add("mock");
      els.apiStatusText.textContent = "Local Mock";
      renderLocalRecord(localRecord);
    }
  } catch (error) {
    showError(error.message);
  } finally {
    setLoading(false);
  }
}

function renderLocalRecord(localRecord) {
  if (localRecord && localRecord.hasSnapshot) {
    renderDashboard(localRecord);
    return;
  }

  renderEmptySnapshot(localRecord || {
    source: "mock",
    lastUpdated: new Date().toISOString(),
    message: EMPTY_SNAPSHOT_MESSAGE
  });
}

function findSelectedRecord() {
  return state.options.find((item) => {
    return item.gameVersion === state.selected.gameVersion &&
      item.raid === state.selected.raid &&
      item.boss === state.selected.boss &&
      item.className === state.selected.className &&
      item.spec === state.selected.spec;
  });
}

function renderDashboard(data) {
  state.currentData = data;
  els.sourceBadge.textContent = String(data.source || "unknown").toUpperCase();
  els.lastUpdated.textContent = formatDateTime(data.lastUpdated);

  els.p95.textContent = formatDps(data.dpsTargets?.p95);
  els.p99.textContent = formatDps(data.dpsTargets?.p99);
  els.p100.textContent = formatDps(data.dpsTargets?.p100);
  els.safe99.textContent = formatDps(data.dpsTargets?.safe99);

  els.averageTop.textContent = data.killTimes?.averageTop || "-";
  els.fastestTop.textContent = data.killTimes?.fastestTop || "-";
  els.recommendedKillTime.textContent = data.killTimes?.recommended || "-";

  renderTopLogs(data.topLogs || []);

  els.rotationOpener.textContent = data.rotationSummary?.opener || "-";
  els.rotationCooldowns.textContent = data.rotationSummary?.cooldowns || "-";
  els.rotationPriority.textContent = data.rotationSummary?.priority || "-";
  els.rotationNotes.textContent = data.rotationSummary?.notes || "-";
  els.rotationConfidence.textContent = data.rotationSummary?.confidence || "-";
}

function renderEmptySnapshot(data = {}) {
  const message = data.message || EMPTY_SNAPSHOT_MESSAGE;

  renderDashboard({
    source: data.source || "mock",
    lastUpdated: data.lastUpdated || new Date().toISOString(),
    dpsTargets: {
      p95: null,
      p99: null,
      p100: null,
      safe99: null
    },
    killTimes: {
      averageTop: null,
      fastestTop: null,
      recommended: null
    },
    topLogs: [],
    rotationSummary: {
      opener: message,
      cooldowns: message,
      priority: message,
      notes: message,
      confidence: "mock"
    }
  });

  renderTopLogs([], message);
}

function renderTopLogs(logs, emptyMessage = "No recent logs available for this selection.") {
  els.topLogsList.innerHTML = "";

  if (!logs.length) {
    const empty = document.createElement("p");
    empty.textContent = emptyMessage;
    els.topLogsList.appendChild(empty);
    return;
  }

  logs.slice(0, 5).forEach((log) => {
    const item = document.createElement("div");
    item.className = "log-item";

    item.innerHTML = `
      <div class="log-main">
        <div class="log-player">${escapeHtml(log.player)}</div>
        <div class="log-dps">${formatDps(log.dps)}</div>
      </div>

      <div class="log-meta">
        <span>${escapeHtml(log.spec)}</span>
        <span>${Number(log.parse || 0)} parse</span>
        <span>${escapeHtml(log.killTime)}</span>
        <span>Fight ${escapeHtml(String(log.fightId))}</span>
      </div>

      <a class="log-link" href="${escapeAttribute(log.reportUrl)}" target="_blank" rel="noreferrer">
        Open Warcraft Logs Report
      </a>
    `;

    els.topLogsList.appendChild(item);
  });
}


async function fetchCharacterComparison() {
  const characterName = els.characterNameInput?.value?.trim() || "";
  const serverSlug = els.serverSlugInput?.value?.trim() || "";
  const serverRegion = els.serverRegionSelect?.value || "US";

  if (!characterName || !serverSlug) {
    renderCompareMessage("Enter both a character name and Warcraft Logs server slug before comparing.");
    return;
  }

  if (!state.apiAvailable) {
    renderCompareMessage("Character comparison requires the Node backend and Warcraft Logs live API connection.");
    return;
  }

  if (!state.currentData || state.currentData.source !== "live") {
    renderCompareMessage("Load live parse targets for the selected boss/spec before comparing a character.");
    return;
  }

  saveCompareInputs();
  setCompareLoading(true);

  try {
    const params = new URLSearchParams({
      gameVersion: state.selected.gameVersion,
      raid: state.selected.raid,
      boss: state.selected.boss,
      className: state.selected.className,
      spec: state.selected.spec,
      characterName,
      serverSlug,
      serverRegion
    });

    const res = await fetch(`/api/live/character-compare?${params.toString()}`, {
      cache: "no-store"
    });

    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      throw new Error(data.details || data.error || "Character comparison request failed.");
    }

    renderCharacterComparison(data);
  } catch (error) {
    renderCompareMessage(error.message || "Character comparison failed.");
  } finally {
    setCompareLoading(false);
  }
}

function setCompareLoading(isLoading) {
  if (!els.compareButton) {
    return;
  }

  els.compareButton.disabled = isLoading;
  els.compareButton.textContent = isLoading ? "Comparing..." : "Compare Character";
}

function renderCharacterComparison(data) {
  if (!data.found || !data.character) {
    const attemptCount = Array.isArray(data.attempts) ? data.attempts.length : 0;
    const extra = attemptCount ? ` Lookup attempts made: ${attemptCount}. Try the exact Warcraft Logs character name, server slug, and region. Use lowercase server slug, for example: whitemane, faerlina, pagle, benediction.` : "";
    renderCompareMessage((data.message || "No logged ranking found for this character on this selected encounter/spec.") + extra);
    return;
  }

  els.compareResult.classList.remove("hidden");
  els.compareCharacterName.textContent = `${data.character.name || data.character.requestedName} - ${String(data.character.serverRegion || "").toUpperCase()} ${data.character.serverSlug || ""}`;
  els.compareCharacterDps.textContent = formatDps(data.character.dps);
  els.compareCharacterKillTime.textContent = data.character.killTime || "-";
  els.compareSummary.textContent = data.comparison?.summary || "Comparison generated from current live ranking thresholds.";

  renderDpsComparison(els.compareDps99, els.compareDps99Detail, data.comparison?.dps?.p99);
  renderDpsComparison(els.compareDps100, els.compareDps100Detail, data.comparison?.dps?.p100);
  renderKillComparison(els.compareKillAverage, els.compareKillAverageDetail, data.comparison?.killSpeed?.vsTopAverage);
  renderKillComparison(els.compareKillFastest, els.compareKillFastestDetail, data.comparison?.killSpeed?.vsFastestTop);

  if (data.character.reportUrl && data.character.reportUrl.includes("/reports/")) {
    els.compareReportLink.href = data.character.reportUrl;
    els.compareReportLink.classList.remove("hidden");
  } else {
    els.compareReportLink.classList.add("hidden");
  }
}

function renderDpsComparison(valueEl, detailEl, comparison) {
  if (!comparison || comparison.difference === null || comparison.difference === undefined) {
    valueEl.textContent = "-";
    detailEl.textContent = "No comparison available.";
    return;
  }

  const sign = comparison.difference > 0 ? "+" : "";
  valueEl.textContent = `${sign}${Number(comparison.difference).toLocaleString()} DPS`;

  if (comparison.status === "above") {
    detailEl.textContent = `${comparison.actual.toLocaleString()} vs ${comparison.target.toLocaleString()} target, ${sign}${comparison.percentDifference}% above.`;
  } else {
    detailEl.textContent = `${comparison.actual.toLocaleString()} vs ${comparison.target.toLocaleString()} target, ${Math.abs(comparison.percentDifference)}% short.`;
  }
}

function renderKillComparison(valueEl, detailEl, comparison) {
  if (!comparison || comparison.differenceSeconds === null || comparison.differenceSeconds === undefined) {
    valueEl.textContent = "-";
    detailEl.textContent = "No kill-speed comparison available.";
    return;
  }

  valueEl.textContent = comparison.difference || "-";
  detailEl.textContent = `${comparison.actual} vs ${comparison.target}. ${comparison.status === "faster" ? "Faster than" : "Slower than"} ${comparison.label}.`;
}

function renderCompareMessage(message) {
  if (!els.compareResult) {
    return;
  }

  els.compareResult.classList.remove("hidden");
  els.compareCharacterName.textContent = "-";
  els.compareCharacterDps.textContent = "-";
  els.compareCharacterKillTime.textContent = "-";
  els.compareSummary.textContent = message || "No comparison available.";
  els.compareDps99.textContent = "-";
  els.compareDps99Detail.textContent = "-";
  els.compareDps100.textContent = "-";
  els.compareDps100Detail.textContent = "-";
  els.compareKillAverage.textContent = "-";
  els.compareKillAverageDetail.textContent = "-";
  els.compareKillFastest.textContent = "-";
  els.compareKillFastestDetail.textContent = "-";
  els.compareReportLink.classList.add("hidden");
}

function clearCompareResult() {
  if (els.compareResult) {
    els.compareResult.classList.add("hidden");
  }
}

function setLoading(isLoading) {
  els.loadingState.classList.toggle("hidden", !isLoading);
  els.fetchButton.disabled = isLoading;
  els.fetchButton.textContent = isLoading ? "Loading..." : "Diagnose Parse Targets";
}

function showError(message) {
  els.errorState.classList.remove("hidden");
  els.errorMessage.textContent = message || "Something went wrong.";
}

function hideError() {
  els.errorState.classList.add("hidden");
}

function formatDps(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return "-";
  }

  return `${Number(value).toLocaleString()} DPS`;
}

function formatDateTime(value) {
  if (!value) {
    return "Not loaded";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return date.toLocaleString();
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function escapeAttribute(value) {
  return escapeHtml(value).replaceAll("`", "&#096;");
}

function setupPWA() {
  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    navigator.serviceWorker
      .register("./service-worker.js")
      .catch((error) => {
        console.warn("[ParseDoctor] Service worker registration failed:", error);
      });
  }
}
