const path = require("path");
require("dotenv").config();
require("dotenv").config({ path: path.join(__dirname, ".env") });

const express = require("express");

const {
  createLoginUrl,
  handleOAuthCallback,
  getUserAuthStatus,
  clearUserToken,
  testUserApi,
  getUserReportCastEvents
} = require("./user-oauth");

const {
  LIVE_GAME_VERSION,
  TBC_LIVE_RAID_MAP,
  BOSS_ALIASES,
  hasWarcraftLogsCredentials,
  getParseTargetsFromWarcraftLogs,
  testWarcraftLogsConnection,
  getLiveZones,
  getLiveEncounters,
  getLiveRankings,
  resolveTbcLiveIds,
  getCharacterCompareFromWarcraftLogs,
  normalizeLiveRankings
} = require("./warcraftlogs");

const {
  readWeeklySnapshot,
  writeWeeklySnapshot
} = require("./cache");

const { MOCK_PARSE_DATA, RAID_BOSSES, CLASS_SPECS } = require("../data/mock-data");

const app = express();

const PORT = Number(process.env.PORT || 8787);
const ROOT_DIR = path.join(__dirname, "..");
const EMPTY_SNAPSHOT_MESSAGE = "No TBC Anniversary parse snapshot exists for this exact combination yet.";

app.use(express.json());
app.use(express.static(ROOT_DIR));
app.get("/auth/warcraftlogs/login", (req, res) => {
  try {
    const login = createLoginUrl(req);
    console.log("[ParseDoctor] Redirecting to Warcraft Logs user OAuth", { redirectUri: login.redirectUri });
    res.redirect(login.url);
  } catch (error) {
    res.status(500).send(renderAuthPage("Warcraft Logs login could not start", error.message));
  }
});

app.get("/auth/warcraftlogs/callback", async (req, res) => {
  try {
    const result = await handleOAuthCallback({
      code: req.query.code,
      state: req.query.state
    });

    console.log("[ParseDoctor] Warcraft Logs user OAuth connected", { redirectUri: result.redirectUri });
    res.send(renderAuthPage("Warcraft Logs connected", "User-authenticated API access is now stored on this local server. You can close this tab and return to ParseDoctor."));
  } catch (error) {
    console.warn("[ParseDoctor] Warcraft Logs user OAuth callback failed", error.message);
    res.status(500).send(renderAuthPage("Warcraft Logs connection failed", error.message));
  }
});

app.get("/auth/warcraftlogs/status", async (req, res) => {
  try {
    const status = await getUserAuthStatus();
    res.json({
      ok: true,
      ...status
    });
  } catch (error) {
    res.status(500).json({
      ok: false,
      error: "Could not read Warcraft Logs user-auth status.",
      details: error.message
    });
  }
});

app.post("/auth/warcraftlogs/logout", async (req, res) => {
  try {
    await clearUserToken();
    res.json({ ok: true, connected: false, message: "Warcraft Logs user token cleared from this server." });
  } catch (error) {
    res.status(500).json({ ok: false, error: "Could not clear Warcraft Logs user token.", details: error.message });
  }
});

app.get("/api/live/user-test", async (req, res) => {
  try {
    const status = await getUserAuthStatus();

    if (!status.connected) {
      res.status(401).json({
        ok: false,
        connected: false,
        error: "Warcraft Logs user OAuth is not connected.",
        loginUrl: "/auth/warcraftlogs/login"
      });
      return;
    }

    const result = await testUserApi();
    res.json({ ok: true, connected: true, result });
  } catch (error) {
    res.status(502).json({
      ok: false,
      error: "Warcraft Logs user API test failed.",
      details: error.message,
      graphqlErrors: error.graphqlErrors || null
    });
  }
});

app.get("/api/live/user-report-events", async (req, res) => {
  try {
    const status = await getUserAuthStatus();

    if (!status.connected) {
      res.status(401).json({
        ok: false,
        connected: false,
        error: "Warcraft Logs user OAuth is not connected.",
        loginUrl: "/auth/warcraftlogs/login"
      });
      return;
    }

    const result = await getUserReportCastEvents({
      reportCode: req.query.reportCode,
      fightId: req.query.fightId,
      playerName: req.query.playerName,
      className: req.query.className,
      maxPages: req.query.maxPages || 3
    });

    res.json({
      ok: true,
      connected: true,
      result
    });
  } catch (error) {
    res.status(502).json({
      ok: false,
      error: "Warcraft Logs user-auth report event request failed.",
      details: error.message,
      graphqlErrors: error.graphqlErrors || null,
      receivedQuery: sanitizeQueryForDebug(req.query)
    });
  }
});

app.get("/api/live/user-rotation-diagnostic", async (req, res) => {
  try {
    const status = await getUserAuthStatus();

    if (!status.connected) {
      res.status(401).json({
        ok: false,
        connected: false,
        error: "Warcraft Logs user OAuth is not connected.",
        loginUrl: "/auth/warcraftlogs/login"
      });
      return;
    }

    const filters = normalizeFilters(req.query);
    const resolved = await resolveRankingsRequest(filters);
    const raw = await getLiveRankings({
      ...filters,
      zoneId: resolved.zoneId,
      encounterId: resolved.encounterId,
      pageLimit: req.query.pageLimit || 1,
      size: req.query.size || 25
    });

    const normalized = normalizeLiveRankings({
      ...filters,
      zoneId: resolved.zoneId,
      encounterId: resolved.encounterId,
      warcraftLogsZoneName: resolved.warcraftLogsZoneName,
      warcraftLogsEncounterName: resolved.warcraftLogsEncounterName
    }, raw);

    const candidates = (normalized.topLogs || [])
      .filter((log) => log.reportCode && !String(log.reportCode).startsWith("a:") && log.fightId)
      .slice(0, Math.max(1, Math.min(Number(req.query.maxReports || 3), 5)));

    const analyzedReports = [];
    const errors = [];

    for (const log of candidates) {
      try {
        const events = await getUserReportCastEvents({
          reportCode: log.reportCode,
          fightId: log.fightId,
          playerName: log.player,
          className: filters.className,
          maxPages: req.query.maxPages || 3
        });

        analyzedReports.push({
          player: log.player,
          reportCode: log.reportCode,
          fightId: log.fightId,
          reportUrl: log.reportUrl,
          eventFetchMode: events.eventFetchMode,
          actorMatchMode: events.actorMatchMode,
          rawEventCount: events.rawEventCount,
          filteredEventCount: events.filteredEventCount,
          candidateActorIds: events.candidateActorIds,
          exactActorIds: events.exactActorIds,
          abilityCounts: events.abilityCounts,
          opener: events.opener,
          eventFetchErrors: events.eventFetchErrors
        });
      } catch (error) {
        errors.push({
          player: log.player,
          reportCode: log.reportCode,
          fightId: log.fightId,
          reportUrl: log.reportUrl,
          error: error.message,
          graphqlErrors: error.graphqlErrors || null
        });
      }
    }

    res.json({
      ok: true,
      source: "user-auth",
      target: {
        gameVersion: filters.gameVersion,
        raid: filters.raid,
        boss: filters.boss,
        className: filters.className,
        spec: filters.spec,
        ...resolved
      },
      topLogsUsed: candidates,
      logsAnalyzed: analyzedReports.filter((item) => item.filteredEventCount > 0).length,
      analyzedReports,
      errors
    });
  } catch (error) {
    res.status(502).json({
      ok: false,
      error: "Warcraft Logs user-auth rotation diagnostic failed.",
      details: error.message,
      graphqlErrors: error.graphqlErrors || null,
      receivedQuery: sanitizeQueryForDebug(req.query)
    });
  }
});


app.get("/api/status", async (req, res) => {
  const hasCredentials = hasWarcraftLogsCredentials();

  if (!hasCredentials) {
    console.log("[ParseDoctor] No Warcraft Logs credentials found, using mock fallback");
  }

  res.json({
    ok: true,
    app: "ParseDoctor",
    hasCredentials,
    mode: hasCredentials ? "live-ready" : "mock-fallback",
    supportedGameVersion: LIVE_GAME_VERSION,
    supportedRaids: Object.keys(TBC_LIVE_RAID_MAP),
    mockRecords: MOCK_PARSE_DATA.length,
    message: hasCredentials
      ? "Warcraft Logs credentials detected. TBC Anniversary live mode is enabled."
      : "No Warcraft Logs credentials found, using TBC mock fallback."
  });
});

app.get("/api/options", (req, res) => {
  res.json({
    ok: true,
    app: "ParseDoctor",
    source: "local-options",
    gameVersion: LIVE_GAME_VERSION,
    raidBosses: RAID_BOSSES,
    classSpecs: CLASS_SPECS,
    liveRaidMap: TBC_LIVE_RAID_MAP,
    items: MOCK_PARSE_DATA
  });
});

app.get("/api/mock", (req, res) => {
  console.log("[ParseDoctor] Mock endpoint hit");

  res.json({
    source: "mock",
    count: MOCK_PARSE_DATA.length,
    completeCount: MOCK_PARSE_DATA.filter((item) => item.hasSnapshot).length,
    items: MOCK_PARSE_DATA
  });
});

app.get("/api/mock/parse-targets", (req, res) => {
  console.log("[ParseDoctor] Mock endpoint hit");

  const filters = normalizeFilters(req.query);
  const record = findMatch(MOCK_PARSE_DATA, filters);

  if (!record) {
    console.log("[ParseDoctor] Returning mock empty state for", filters);
    res.json(createEmptySnapshot(filters));
    return;
  }

  console.log("[ParseDoctor] Returning mock data for", filters);
  res.json(markSource(record, "mock"));
});

app.get("/api/live/test", async (req, res) => {
  if (!hasWarcraftLogsCredentials()) {
    console.log("[ParseDoctor] No Warcraft Logs credentials found, using mock fallback");

    res.status(400).json({
      ok: false,
      error: "Missing Warcraft Logs credentials.",
      message: "Add WARCRAFTLOGS_CLIENT_ID and WARCRAFTLOGS_CLIENT_SECRET to server/.env."
    });
    return;
  }

  try {
    const result = await testWarcraftLogsConnection();

    res.json({
      ok: true,
      message: "Warcraft Logs OAuth and GraphQL connection succeeded.",
      result
    });
  } catch (error) {
    res.status(502).json({
      ok: false,
      error: "Warcraft Logs live test failed.",
      details: error.message,
      graphqlErrors: error.graphqlErrors || null
    });
  }
});

app.get("/api/live/zones", async (req, res) => {
  if (!hasWarcraftLogsCredentials()) {
    console.log("[ParseDoctor] No Warcraft Logs credentials found, using mock fallback");

    res.status(400).json({
      ok: false,
      error: "Missing Warcraft Logs credentials.",
      message: "Add WARCRAFTLOGS_CLIENT_ID and WARCRAFTLOGS_CLIENT_SECRET to server/.env."
    });
    return;
  }

  try {
    const zones = await getLiveZones();

    res.json({
      ok: true,
      count: zones.length,
      zones
    });
  } catch (error) {
    res.status(502).json({
      ok: false,
      error: "Warcraft Logs zones request failed.",
      details: error.message,
      graphqlErrors: error.graphqlErrors || null
    });
  }
});

app.get("/api/live/tbc-zones", async (req, res) => {
  res.json({
    ok: true,
    gameVersion: LIVE_GAME_VERSION,
    zones: Object.entries(TBC_LIVE_RAID_MAP).map(([raid, info]) => ({
      raid,
      zoneId: info.zoneId,
      warcraftLogsZoneName: info.warcraftLogsZoneName
    }))
  });
});

app.get("/api/live/encounters", async (req, res) => {
  if (!hasWarcraftLogsCredentials()) {
    console.log("[ParseDoctor] No Warcraft Logs credentials found, using mock fallback");

    res.status(400).json({
      ok: false,
      error: "Missing Warcraft Logs credentials.",
      message: "Add WARCRAFTLOGS_CLIENT_ID and WARCRAFTLOGS_CLIENT_SECRET to server/.env."
    });
    return;
  }

  try {
    const result = await getLiveEncounters(req.query.zoneId);

    res.json({
      ok: true,
      ...result
    });
  } catch (error) {
    res.status(502).json({
      ok: false,
      error: "Warcraft Logs encounters request failed.",
      details: error.message,
      graphqlErrors: error.graphqlErrors || null
    });
  }
});

app.get("/api/live/resolve", async (req, res) => {
  if (!hasWarcraftLogsCredentials()) {
    console.log("[ParseDoctor] No Warcraft Logs credentials found, using mock fallback");

    res.status(400).json({
      ok: false,
      error: "Missing Warcraft Logs credentials.",
      message: "Add WARCRAFTLOGS_CLIENT_ID and WARCRAFTLOGS_CLIENT_SECRET to server/.env."
    });
    return;
  }

  try {
    const filters = normalizeFilters(req.query);
    const resolved = await resolveTbcLiveIds(filters);

    res.json({
      ok: true,
      filters,
      resolved
    });
  } catch (error) {
    res.status(502).json({
      ok: false,
      error: "TBC live id resolution failed.",
      details: error.message,
      aliases: BOSS_ALIASES
    });
  }
});

app.get("/api/live/rankings", async (req, res) => {
  if (!hasWarcraftLogsCredentials()) {
    console.log("[ParseDoctor] No Warcraft Logs credentials found, using mock fallback");

    res.status(400).json({
      ok: false,
      error: "Missing Warcraft Logs credentials.",
      message: "Add WARCRAFTLOGS_CLIENT_ID and WARCRAFTLOGS_CLIENT_SECRET to server/.env."
    });
    return;
  }

  try {
    const filters = normalizeFilters(req.query);
    const resolved = await resolveRankingsRequest(filters);

    console.log("[ParseDoctor] Live rankings route resolved request", {
      raid: filters.raid,
      boss: filters.boss,
      className: filters.className,
      spec: filters.spec,
      zoneId: resolved.zoneId,
      encounterId: resolved.encounterId
    });

    const raw = await getLiveRankings({
      ...filters,
      zoneId: resolved.zoneId,
      encounterId: resolved.encounterId,
      pageLimit: req.query.pageLimit,
      size: req.query.size
    });

    const normalized = normalizeLiveRankings({
      ...filters,
      zoneId: resolved.zoneId,
      encounterId: resolved.encounterId,
      warcraftLogsZoneName: resolved.warcraftLogsZoneName,
      warcraftLogsEncounterName: resolved.warcraftLogsEncounterName
    }, raw);

    res.json({
      ok: true,
      source: "live",
      resolved,
      normalized,
      raw
    });
  } catch (error) {
    console.warn("[ParseDoctor] Live rankings failed", error.message);

    res.status(502).json({
      ok: false,
      error: "Warcraft Logs rankings request failed.",
      details: error.message,
      graphqlErrors: error.graphqlErrors || null,
      receivedQuery: sanitizeQueryForDebug(req.query),
      hint: "This route now accepts either raid/boss names or raw zoneId/encounterId. If you still see zoneId is required, the old server build is running."
    });
  }
});

app.get("/api/live/raw-rankings", async (req, res) => {
  if (!hasWarcraftLogsCredentials()) {
    console.log("[ParseDoctor] No Warcraft Logs credentials found, using mock fallback");

    res.status(400).json({
      ok: false,
      error: "Missing Warcraft Logs credentials.",
      message: "Add WARCRAFTLOGS_CLIENT_ID and WARCRAFTLOGS_CLIENT_SECRET to server/.env."
    });
    return;
  }

  try {
    const filters = normalizeFilters(req.query);
    const resolved = await resolveRankingsRequest(filters);
    const raw = await getLiveRankings({
      ...filters,
      zoneId: resolved.zoneId,
      encounterId: resolved.encounterId,
      pageLimit: req.query.pageLimit || 1,
      size: req.query.size || 25
    });

    let normalized = null;
    let normalizationError = null;

    try {
      normalized = normalizeLiveRankings({
        ...filters,
        zoneId: resolved.zoneId,
        encounterId: resolved.encounterId,
        warcraftLogsZoneName: resolved.warcraftLogsZoneName,
        warcraftLogsEncounterName: resolved.warcraftLogsEncounterName
      }, raw);
    } catch (error) {
      normalizationError = error.message;
    }

    res.json({
      ok: true,
      diagnostic: true,
      receivedQuery: sanitizeQueryForDebug(req.query),
      resolved,
      raw,
      normalized,
      normalizationError
    });
  } catch (error) {
    res.status(502).json({
      ok: false,
      diagnostic: true,
      error: "Raw Warcraft Logs rankings diagnostic failed.",
      details: error.message,
      graphqlErrors: error.graphqlErrors || null,
      receivedQuery: sanitizeQueryForDebug(req.query)
    });
  }
});

app.get("/api/parse-targets", async (req, res) => {
  const filters = normalizeFilters(req.query);

  try {
    if (!hasWarcraftLogsCredentials()) {
      console.log("[ParseDoctor] No Warcraft Logs credentials found, using mock fallback");
      return res.json(getMockFallback(filters));
    }

    if (filters.gameVersion !== LIVE_GAME_VERSION) {
      res.status(400).json({
        ok: false,
        error: "Unsupported game version.",
        details: `ParseDoctor is currently wired for ${LIVE_GAME_VERSION} only.`
      });
      return;
    }

    try {
      // IMPORTANT: /api/live/raw-rankings proved this exact request path returns usable WCL rows.
      // Keep /api/parse-targets on the same resolution + ranking + normalization path so the
      // dashboard does not incorrectly fall back to mock while the raw diagnostic route succeeds.
      const resolved = await resolveRankingsRequest(filters);
      const raw = await getLiveRankings({
        ...filters,
        zoneId: resolved.zoneId,
        encounterId: resolved.encounterId,
        pageLimit: req.query.pageLimit || 1,
        size: req.query.size || 25
      });

      const liveData = normalizeLiveRankings({
        ...filters,
        zoneId: resolved.zoneId,
        encounterId: resolved.encounterId,
        warcraftLogsZoneName: resolved.warcraftLogsZoneName,
        warcraftLogsEncounterName: resolved.warcraftLogsEncounterName
      }, raw);

      console.log("[ParseDoctor] Returning LIVE data for", filters);
      res.json(markSource(liveData, "live"));
      return;
    } catch (liveError) {
      console.warn("[ParseDoctor] Live rankings failed", liveError.message);
      console.log("[ParseDoctor] Mock fallback used after live rankings failure");

      const fallback = getMockFallback(filters);

      res.json({
        ...fallback,
        liveError: liveError.message,
        warning: "Live Warcraft Logs request failed. Showing mock fallback instead."
      });
      return;
    }
  } catch (error) {
    console.error("[ParseDoctor] /api/parse-targets error:", error);
    res.status(500).json({
      error: "Unable to load parse targets.",
      details: error.message
    });
  }
});


app.get("/api/live/character-compare", async (req, res) => {
  if (!hasWarcraftLogsCredentials()) {
    console.log("[ParseDoctor] No Warcraft Logs credentials found, character comparison unavailable");

    res.status(400).json({
      ok: false,
      error: "Missing Warcraft Logs credentials.",
      message: "Character comparison requires Warcraft Logs credentials because it uses live ranking data."
    });
    return;
  }

  try {
    const filters = normalizeFilters(req.query);
    const result = await getCharacterCompareFromWarcraftLogs({
      ...filters,
      characterName: req.query.characterName,
      serverSlug: req.query.serverSlug || req.query.server,
      serverRegion: req.query.serverRegion || req.query.region,
      pageLimit: req.query.pageLimit || 1,
      size: req.query.size || 100,
      characterPageLimit: req.query.characterPageLimit || 50,
      characterPageSize: req.query.characterPageSize || 100
    });

    res.json(result);
  } catch (error) {
    console.warn("[ParseDoctor] Character comparison failed", error.message);

    res.status(502).json({
      ok: false,
      error: "Character comparison failed.",
      details: error.message,
      graphqlErrors: error.graphqlErrors || null
    });
  }
});

app.post("/api/sync", async (req, res) => {
  const filters = normalizeFilters(req.body || req.query || {});

  if (!hasWarcraftLogsCredentials()) {
    const snapshot = {
      lastUpdated: new Date().toISOString(),
      items: MOCK_PARSE_DATA.map((item) => markSource(item, "mock"))
    };

    await writeWeeklySnapshot(snapshot);

    console.log("[ParseDoctor] No Warcraft Logs credentials found, using mock fallback");
    console.log("[ParseDoctor] Returning mock data");

    res.json({
      ok: true,
      source: "mock",
      message: "No Warcraft Logs credentials found. TBC mock snapshot was written.",
      snapshot
    });

    return;
  }

  try {
    const liveData = await getParseTargetsFromWarcraftLogs(filters);
    const snapshot = await readWeeklySnapshot();
    const nextItems = liveData ? upsertItem(snapshot.items || [], liveData) : snapshot.items || [];

    await writeWeeklySnapshot({
      lastUpdated: new Date().toISOString(),
      items: nextItems
    });

    console.log("[ParseDoctor] Sync completed with LIVE Warcraft Logs data.");

    res.json({
      ok: true,
      source: "live",
      message: "Live TBC Anniversary data fetched and cached.",
      liveData
    });
  } catch (error) {
    console.error("[ParseDoctor] Sync failed:", error.message);

    res.status(502).json({
      ok: false,
      error: "Warcraft Logs sync failed.",
      details: error.message,
      graphqlErrors: error.graphqlErrors || null
    });
  }
});

app.get("*", (req, res) => {
  res.sendFile(path.join(ROOT_DIR, "index.html"));
});

app.listen(PORT, () => {
  console.log(`[ParseDoctor] Server running on http://localhost:${PORT}`);
  console.log(
    hasWarcraftLogsCredentials()
      ? "[ParseDoctor] Warcraft Logs credentials detected. TBC Anniversary live mode is enabled."
      : "[ParseDoctor] No Warcraft Logs credentials detected. Mock fallback is enabled."
  );
});

function renderAuthPage(title, message) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
  <style>
    body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #050704; color: #f5f1de; font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
    main { width: min(680px, calc(100% - 32px)); border: 1px solid rgba(212,175,55,.24); border-radius: 22px; padding: 28px; background: #0b1208; box-shadow: 0 20px 60px rgba(0,0,0,.4); }
    h1 { margin: 0 0 12px; }
    p { color: #b8ad86; line-height: 1.5; }
    a { color: #d4af37; font-weight: 800; }
  </style>
</head>
<body>
  <main>
    <h1>${escapeHtml(title)}</h1>
    <p>${escapeHtml(message)}</p>
    <p><a href="/">Return to ParseDoctor</a></p>
    <p><a href="/auth/warcraftlogs/status">Check user-auth status</a></p>
  </main>
</body>
</html>`;
}

async function resolveRankingsRequest(filters) {
  const hasRawIds = Boolean(filters.zoneId && filters.encounterId);

  if (hasRawIds) {
    return {
      zoneId: filters.zoneId,
      encounterId: filters.encounterId,
      warcraftLogsZoneName: null,
      warcraftLogsEncounterName: filters.boss
    };
  }

  if (!filters.raid || !filters.boss) {
    throw new Error("raid and boss are required when zoneId and encounterId are not provided.");
  }

  return resolveTbcLiveIds(filters);
}

function sanitizeQueryForDebug(query) {
  return {
    gameVersion: query.gameVersion || null,
    raid: query.raid || null,
    boss: query.boss || null,
    className: query.className || null,
    spec: query.spec || null,
    zoneId: query.zoneId || null,
    encounterId: query.encounterId || null,
    metric: query.metric || null,
    difficulty: query.difficulty || null,
    partition: query.partition || null,
    pageLimit: query.pageLimit || null,
    size: query.size || null
  };
}

function escapeHtml(value) {
  return String(value || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function normalizeFilters(input) {
  return {
    gameVersion: String(input.gameVersion || LIVE_GAME_VERSION),
    raid: String(input.raid || "Gruul's Lair"),
    boss: String(input.boss || "Gruul the Dragonkiller"),
    className: String(input.className || "Mage"),
    spec: String(input.spec || "Fire"),
    zoneId: input.zoneId ? String(input.zoneId) : "",
    encounterId: input.encounterId ? String(input.encounterId) : "",
    metric: String(input.metric || "dps"),
    difficulty: input.difficulty ? String(input.difficulty) : "",
    partition: input.partition ? String(input.partition) : ""
  };
}

function getMockFallback(filters) {
  const mockMatch = findMatch(MOCK_PARSE_DATA, filters);

  if (!mockMatch) {
    console.log("[ParseDoctor] Returning mock empty state for", filters);
    return createEmptySnapshot(filters);
  }

  console.log("[ParseDoctor] Returning mock data for", filters);
  return markSource(mockMatch, "mock");
}

function findMatch(items, filters) {
  return items.find((item) => {
    return item.gameVersion === filters.gameVersion &&
      item.raid === filters.raid &&
      item.boss === filters.boss &&
      item.className === filters.className &&
      item.spec === filters.spec;
  });
}

function markSource(item, source) {
  return {
    ...item,
    source,
    lastUpdated: item.lastUpdated || new Date().toISOString()
  };
}

function createEmptySnapshot(filters) {
  return {
    ...filters,
    weekStart: null,
    weekEnd: null,
    source: "mock",
    lastUpdated: new Date().toISOString(),
    hasSnapshot: false,
    empty: true,
    message: EMPTY_SNAPSHOT_MESSAGE,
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
      opener: EMPTY_SNAPSHOT_MESSAGE,
      cooldowns: EMPTY_SNAPSHOT_MESSAGE,
      priority: EMPTY_SNAPSHOT_MESSAGE,
      notes: EMPTY_SNAPSHOT_MESSAGE,
      confidence: "mock"
    }
  };
}

function upsertItem(items, nextItem) {
  const next = [...items];
  const index = next.findIndex((item) => {
    return item.gameVersion === nextItem.gameVersion &&
      item.raid === nextItem.raid &&
      item.boss === nextItem.boss &&
      item.className === nextItem.className &&
      item.spec === nextItem.spec;
  });

  if (index >= 0) {
    next[index] = nextItem;
  } else {
    next.push(nextItem);
  }

  return next;
}
