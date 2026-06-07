const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const DEFAULT_BASE_URL = "https://fresh.warcraftlogs.com";
const DEFAULT_AUTH_BASE_URL = "https://www.warcraftlogs.com";
const TOKEN_PATH = path.join(__dirname, "cache", "user-oauth-token.json");
const STATE_TTL_MS = 10 * 60 * 1000;

const pendingStates = new Map();

function getBaseUrl() {
  return String(process.env.WARCRAFTLOGS_BASE_URL || DEFAULT_BASE_URL).replace(/\/$/, "");
}

function getAuthBaseUrl() {
  return String(process.env.WARCRAFTLOGS_AUTH_BASE_URL || DEFAULT_AUTH_BASE_URL).replace(/\/$/, "");
}

function hasOAuthClientCredentials() {
  return Boolean(process.env.WARCRAFTLOGS_CLIENT_ID && process.env.WARCRAFTLOGS_CLIENT_SECRET);
}

function getConfiguredRedirectUri(req) {
  if (process.env.WARCRAFTLOGS_REDIRECT_URI) {
    return process.env.WARCRAFTLOGS_REDIRECT_URI;
  }

  const protocol = req.headers["x-forwarded-proto"] || req.protocol || "http";
  const host = req.headers["x-forwarded-host"] || req.get("host");
  return `${protocol}://${host}/auth/warcraftlogs/callback`;
}

function createLoginUrl(req) {
  if (!hasOAuthClientCredentials()) {
    throw new Error("Missing WARCRAFTLOGS_CLIENT_ID or WARCRAFTLOGS_CLIENT_SECRET.");
  }

  const redirectUri = getConfiguredRedirectUri(req);
  const state = crypto.randomBytes(24).toString("hex");

  pendingStates.set(state, {
    redirectUri,
    createdAt: Date.now()
  });

  cleanupStates();

  const params = new URLSearchParams({
    client_id: process.env.WARCRAFTLOGS_CLIENT_ID,
    redirect_uri: redirectUri,
    response_type: "code",
    state
  });

  return {
    url: `${getAuthBaseUrl()}/oauth/authorize?${params.toString()}`,
    redirectUri,
    state
  };
}

async function handleOAuthCallback({ code, state }) {
  if (!code) {
    throw new Error("OAuth callback did not include a code.");
  }

  const stateRecord = pendingStates.get(String(state || ""));

  if (!stateRecord) {
    throw new Error("OAuth state was missing, expired, or did not match this server session.");
  }

  pendingStates.delete(String(state));

  if (Date.now() - stateRecord.createdAt > STATE_TTL_MS) {
    throw new Error("OAuth state expired. Start the login flow again.");
  }

  const token = await exchangeCodeForToken(code, stateRecord.redirectUri);
  await saveUserToken(token);

  return {
    ok: true,
    redirectUri: stateRecord.redirectUri,
    tokenInfo: sanitizeTokenInfo(token)
  };
}

async function exchangeCodeForToken(code, redirectUri) {
  if (!hasOAuthClientCredentials()) {
    throw new Error("Missing Warcraft Logs OAuth client credentials.");
  }

  const basicToken = Buffer.from(`${process.env.WARCRAFTLOGS_CLIENT_ID}:${process.env.WARCRAFTLOGS_CLIENT_SECRET}`).toString("base64");
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code,
    redirect_uri: redirectUri
  });

  const res = await fetch(`${getAuthBaseUrl()}/oauth/token`, {
    method: "POST",
    headers: {
      "Authorization": `Basic ${basicToken}`,
      "Content-Type": "application/x-www-form-urlencoded"
    },
    body
  });

  const json = await res.json().catch(() => null);

  if (!res.ok) {
    throw new Error(`User OAuth token exchange failed with ${res.status}: ${JSON.stringify(json)}`);
  }

  if (!json || !json.access_token) {
    throw new Error("User OAuth token exchange did not return an access token.");
  }

  const now = Date.now();
  return {
    accessToken: json.access_token,
    refreshToken: json.refresh_token || null,
    tokenType: json.token_type || "Bearer",
    scope: json.scope || null,
    expiresIn: Number(json.expires_in || 3600),
    expiresAt: now + Number(json.expires_in || 3600) * 1000,
    createdAt: now
  };
}

async function refreshUserTokenIfNeeded(token) {
  if (!token || !token.refreshToken) {
    return token;
  }

  if (token.expiresAt && token.expiresAt > Date.now() + 60000) {
    return token;
  }

  const basicToken = Buffer.from(`${process.env.WARCRAFTLOGS_CLIENT_ID}:${process.env.WARCRAFTLOGS_CLIENT_SECRET}`).toString("base64");
  const body = new URLSearchParams({
    grant_type: "refresh_token",
    refresh_token: token.refreshToken
  });

  const res = await fetch(`${getAuthBaseUrl()}/oauth/token`, {
    method: "POST",
    headers: {
      "Authorization": `Basic ${basicToken}`,
      "Content-Type": "application/x-www-form-urlencoded"
    },
    body
  });

  const json = await res.json().catch(() => null);

  if (!res.ok || !json?.access_token) {
    throw new Error(`User OAuth refresh failed with ${res.status}: ${JSON.stringify(json)}`);
  }

  const refreshed = {
    accessToken: json.access_token,
    refreshToken: json.refresh_token || token.refreshToken,
    tokenType: json.token_type || token.tokenType || "Bearer",
    scope: json.scope || token.scope || null,
    expiresIn: Number(json.expires_in || 3600),
    expiresAt: Date.now() + Number(json.expires_in || 3600) * 1000,
    createdAt: token.createdAt || Date.now(),
    refreshedAt: Date.now()
  };

  await saveUserToken(refreshed);
  return refreshed;
}

async function userGraphqlRequest(query, variables = {}) {
  const token = await getUsableUserToken();
  const endpoint = `${getBaseUrl()}/api/v2/user`;

  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${token.accessToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ query, variables })
  });

  const json = await res.json().catch(() => null);

  if (!res.ok) {
    throw new Error(`User GraphQL request failed with ${res.status}: ${JSON.stringify(json)}`);
  }

  if (json && json.errors) {
    const err = new Error(`User GraphQL errors: ${JSON.stringify(json.errors)}`);
    err.graphqlErrors = json.errors;
    throw err;
  }

  return json ? json.data : null;
}

async function testUserApi() {
  const query = `
    query ParseDoctorUserAuthTest {
      worldData {
        zones {
          id
          name
        }
      }
    }
  `;

  const data = await userGraphqlRequest(query);

  return {
    ok: true,
    baseUrl: getBaseUrl(),
    endpoint: "/api/v2/user",
    zonesFound: Array.isArray(data?.worldData?.zones) ? data.worldData.zones.length : 0
  };
}

async function getUserReportCastEvents({ reportCode, fightId, playerName, className, maxPages = 3 }) {
  const code = String(reportCode || "").trim();
  const numericFightId = Number(fightId);

  if (!code || code === "unknown" || code.startsWith("a:")) {
    throw new Error("A non-anonymous Warcraft Logs reportCode is required.");
  }

  if (!Number.isFinite(numericFightId)) {
    throw new Error("fightId is required.");
  }

  const fightInfo = await getUserReportFightWindow(code, numericFightId);
  const actorIds = findMatchingActors(fightInfo.actors, playerName, className);
  const exactActorIds = findExactActors(fightInfo.actors, playerName);
  const sourceIdsToTry = exactActorIds.length ? exactActorIds : actorIds.slice(0, 3);
  const errors = [];
  let rawEvents = [];
  let eventFetchMode = "none";

  for (const sourceId of sourceIdsToTry) {
    try {
      rawEvents = await fetchUserCastEventPages({
        code,
        fightId: numericFightId,
        sourceId,
        startTime: fightInfo.fight.startTime,
        endTime: fightInfo.fight.endTime,
        maxPages
      });
      eventFetchMode = `sourceID:${sourceId}`;
      if (rawEvents.length) break;
    } catch (error) {
      errors.push({ mode: "sourceID", sourceId, error: error.message, graphqlErrors: error.graphqlErrors || null });
    }
  }

  if (!rawEvents.length) {
    try {
      rawEvents = await fetchUserCastEventPages({
        code,
        fightId: numericFightId,
        sourceId: null,
        startTime: fightInfo.fight.startTime,
        endTime: fightInfo.fight.endTime,
        maxPages
      });
      eventFetchMode = "unfiltered";
    } catch (error) {
      errors.push({ mode: "unfiltered", sourceId: null, error: error.message, graphqlErrors: error.graphqlErrors || null });
    }
  }

  let filteredEvents = filterEvents(rawEvents, sourceIdsToTry, playerName);
  let actorMatchMode = filteredEvents.length ? "matched-player" : "none";

  if (!filteredEvents.length && rawEvents.length) {
    filteredEvents = rawEvents.slice(0, 250);
    actorMatchMode = "unfiltered-fight-cast-sample";
  }

  const events = filteredEvents.map((event) => normalizeCastEvent(event, fightInfo.fight.startTime));

  return {
    ok: true,
    source: "user-auth",
    report: fightInfo.report,
    fight: fightInfo.fight,
    playerName: playerName || null,
    eventFetchMode,
    actorMatchMode,
    candidateActorIds: actorIds,
    exactActorIds,
    rawEventCount: rawEvents.length,
    filteredEventCount: filteredEvents.length,
    eventFetchErrors: errors,
    opener: events
      .filter((event) => Number.isFinite(event.relativeSeconds) && event.relativeSeconds >= -3 && event.relativeSeconds <= 25)
      .slice(0, 20),
    abilityCounts: summarizeAbilityCounts(events),
    events: events.slice(0, 250)
  };
}

async function getUserReportFightWindow(code, fightId) {
  const query = `
    query ParseDoctorUserReportFight($code: String!, $fightIDs: [Int]) {
      reportData {
        report(code: $code) {
          code
          title
          startTime
          endTime
          fights(fightIDs: $fightIDs) {
            id
            name
            startTime
            endTime
            kill
          }
          masterData {
            actors {
              id
              name
              type
              subType
            }
          }
        }
      }
    }
  `;

  const data = await userGraphqlRequest(query, { code, fightIDs: [Number(fightId)] });
  const report = data?.reportData?.report;
  const fight = Array.isArray(report?.fights)
    ? report.fights.find((item) => Number(item.id) === Number(fightId)) || report.fights[0]
    : null;

  if (!report || !fight) {
    throw new Error(`Could not resolve fight ${fightId} in report ${code} via user API.`);
  }

  let startTime = Number(fight.startTime || 0);
  let endTime = Number(fight.endTime || 0);

  if (!Number.isFinite(startTime)) startTime = 0;
  if (!Number.isFinite(endTime)) endTime = 0;

  return {
    report: {
      code: report.code || code,
      title: report.title || null,
      startTime: report.startTime || null,
      endTime: report.endTime || null
    },
    fight: {
      ...fight,
      startTime,
      endTime
    },
    actors: Array.isArray(report.masterData?.actors) ? report.masterData.actors : []
  };
}

async function fetchUserCastEventPages({ code, fightId, sourceId, startTime, endTime, maxPages }) {
  const events = [];
  let currentStartTime = Math.max(0, Number(startTime || 0));
  const safeEnd = Math.max(currentStartTime + 1, Number(endTime || 0));
  const limit = 10000;

  for (let page = 0; page < Math.max(1, Math.min(Number(maxPages || 3), 10)); page += 1) {
    const variables = {
      code,
      fightIDs: [Number(fightId)],
      startTime: currentStartTime,
      endTime: safeEnd,
      limit
    };

    const sourceArg = sourceId ? "sourceID: $sourceID" : "";
    const varDefs = ["$code: String!", "$fightIDs: [Int]", "$startTime: Float", "$endTime: Float", "$limit: Int"];

    if (sourceId) {
      variables.sourceID = Number(sourceId);
      varDefs.push("$sourceID: Int");
    }

    const query = `
      query ParseDoctorUserReportCastEvents(${varDefs.join(", ")}) {
        reportData {
          report(code: $code) {
            code
            events(
              fightIDs: $fightIDs
              dataType: Casts
              startTime: $startTime
              endTime: $endTime
              limit: $limit
              useActorIDs: false
              useAbilityIDs: false
              ${sourceArg}
            ) {
              data
              nextPageTimestamp
            }
          }
        }
      }
    `;

    const data = await userGraphqlRequest(query, variables);
    const block = data?.reportData?.report?.events;
    const pageEvents = Array.isArray(block?.data) ? block.data : [];
    events.push(...pageEvents);

    const nextPageTimestamp = Number(block?.nextPageTimestamp || 0);
    if (!nextPageTimestamp || nextPageTimestamp <= currentStartTime || nextPageTimestamp >= safeEnd || pageEvents.length === 0) {
      break;
    }

    currentStartTime = nextPageTimestamp;
  }

  return events;
}

async function saveUserToken(token) {
  await fs.promises.mkdir(path.dirname(TOKEN_PATH), { recursive: true });
  await fs.promises.writeFile(TOKEN_PATH, JSON.stringify(token, null, 2), "utf8");
}

async function readUserToken() {
  try {
    const text = await fs.promises.readFile(TOKEN_PATH, "utf8");
    return JSON.parse(text);
  } catch (error) {
    return null;
  }
}

async function getUsableUserToken() {
  const token = await readUserToken();

  if (!token?.accessToken) {
    throw new Error("No Warcraft Logs user OAuth token is connected. Visit /auth/warcraftlogs/login first.");
  }

  return refreshUserTokenIfNeeded(token);
}

async function getUserAuthStatus() {
  const token = await readUserToken();
  return {
    connected: Boolean(token?.accessToken),
    baseUrl: getBaseUrl(),
    endpoint: "/api/v2/user",
    tokenInfo: sanitizeTokenInfo(token)
  };
}

async function clearUserToken() {
  try {
    await fs.promises.unlink(TOKEN_PATH);
  } catch (error) {}
}

function sanitizeTokenInfo(token) {
  if (!token) {
    return null;
  }

  return {
    tokenType: token.tokenType || "Bearer",
    scope: token.scope || null,
    expiresAt: token.expiresAt || null,
    createdAt: token.createdAt || null,
    refreshedAt: token.refreshedAt || null,
    hasRefreshToken: Boolean(token.refreshToken)
  };
}

function cleanupStates() {
  const now = Date.now();
  for (const [state, record] of pendingStates.entries()) {
    if (now - record.createdAt > STATE_TTL_MS) {
      pendingStates.delete(state);
    }
  }
}

function findMatchingActors(actors, playerName, className) {
  const exact = findExactActors(actors, playerName);
  if (exact.length) return exact;

  const wantedClass = normalizeName(className || "");
  if (!wantedClass || !Array.isArray(actors)) return [];

  return actors
    .filter((actor) => normalizeName(actor.subType || actor.type || "") === wantedClass)
    .map((actor) => Number(actor.id))
    .filter(Number.isFinite);
}

function findExactActors(actors, playerName) {
  const wanted = normalizeDisplayName(playerName || "");
  if (!wanted || wanted === "anonymous" || !Array.isArray(actors)) return [];

  return actors
    .filter((actor) => normalizeDisplayName(actor.name || "") === wanted)
    .map((actor) => Number(actor.id))
    .filter(Number.isFinite);
}

function filterEvents(events, actorIds, playerName) {
  if (!Array.isArray(events)) return [];

  const ids = new Set((actorIds || []).map(Number).filter(Number.isFinite));
  const wantedName = normalizeDisplayName(playerName || "");

  if (ids.size) {
    const byId = events.filter((event) => ids.has(Number(event.sourceID || event.sourceId || event.source?.id)));
    if (byId.length) return byId;
  }

  if (wantedName && wantedName !== "anonymous") {
    const byName = events.filter((event) => normalizeDisplayName(event.source?.name || event.sourceName || "") === wantedName);
    if (byName.length) return byName;
  }

  return [];
}

function normalizeCastEvent(event, fightStartTime) {
  const timestamp = Number(event.timestamp || 0);
  const relativeSeconds = Number.isFinite(timestamp) ? (timestamp - Number(fightStartTime || 0)) / 1000 : null;
  const ability = event.ability || null;
  const source = event.source || null;

  return {
    timestamp: timestamp || null,
    relativeSeconds,
    sourceID: event.sourceID || event.sourceId || source?.id || null,
    sourceName: source?.name || event.sourceName || null,
    abilityGameID: event.abilityGameID || event.abilityGameId || ability?.gameID || ability?.guid || event.abilityID || null,
    abilityName: ability?.name || event.abilityName || String(event.abilityGameID || event.abilityGameId || event.abilityID || "Unknown Ability"),
    type: event.type || "cast"
  };
}

function summarizeAbilityCounts(events) {
  const map = new Map();

  for (const event of events || []) {
    const name = String(event.abilityName || "Unknown Ability");
    const current = map.get(name) || { name, casts: 0, firstCastSeconds: [] };
    current.casts += 1;
    if (Number.isFinite(event.relativeSeconds)) current.firstCastSeconds.push(event.relativeSeconds);
    map.set(name, current);
  }

  return [...map.values()]
    .map((item) => ({
      name: item.name,
      casts: item.casts,
      firstCast: item.firstCastSeconds.length ? formatRelativeTime(Math.min(...item.firstCastSeconds)) : null
    }))
    .sort((a, b) => b.casts - a.casts)
    .slice(0, 30);
}

function formatRelativeTime(seconds) {
  const value = Number(seconds || 0);
  const sign = value < 0 ? "-" : "+";
  const abs = Math.abs(value);
  return `${sign}${abs.toFixed(1)}s`;
}

function normalizeName(value) {
  return String(value || "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

function normalizeDisplayName(value) {
  return String(value || "").normalize("NFKC").trim().toLowerCase();
}

module.exports = {
  createLoginUrl,
  handleOAuthCallback,
  getUserAuthStatus,
  clearUserToken,
  testUserApi,
  getUserReportCastEvents,
  userGraphqlRequest
};
