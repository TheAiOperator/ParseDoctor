const DEFAULT_BASE_URL = "https://fresh.warcraftlogs.com";
const DEFAULT_AUTH_BASE_URL = "https://www.warcraftlogs.com";
const LIVE_GAME_VERSION = "TBC Anniversary";

const TBC_LIVE_RAID_MAP = {
  "Karazhan": {
    zoneId: 1007,
    warcraftLogsZoneName: "Karazhan"
  },
  "Gruul's Lair": {
    zoneId: 1008,
    warcraftLogsZoneName: "Gruul / Magtheridon"
  },
  "Magtheridon's Lair": {
    zoneId: 1008,
    warcraftLogsZoneName: "Gruul / Magtheridon"
  },
  "Serpentshrine Cavern": {
    zoneId: 1010,
    warcraftLogsZoneName: "SSC / TK"
  },
  "Tempest Keep": {
    zoneId: 1010,
    warcraftLogsZoneName: "SSC / TK"
  }
};

const BOSS_ALIASES = {
  "Gruul the Dragonkiller": ["Gruul", "Gruul the Dragonkiller"],
  "High King Maulgar": ["High King Maulgar", "Maulgar"],
  "Magtheridon": ["Magtheridon"],
  "Attumen the Huntsman": ["Attumen the Huntsman", "Attumen"],
  "Moroes": ["Moroes"],
  "Maiden of Virtue": ["Maiden of Virtue"],
  "Opera Event": ["Opera Event", "Opera", "Romulo and Julianne", "The Big Bad Wolf", "Wizard of Oz"],
  "The Curator": ["The Curator", "Curator"],
  "Terestian Illhoof": ["Terestian Illhoof", "Illhoof"],
  "Shade of Aran": ["Shade of Aran", "Aran"],
  "Netherspite": ["Netherspite"],
  "Prince Malchezaar": ["Prince Malchezaar", "Malchezaar"],
  "Nightbane": ["Nightbane"],
  "Hydross the Unstable": ["Hydross the Unstable", "Hydross"],
  "The Lurker Below": ["The Lurker Below", "Lurker"],
  "Leotheras the Blind": ["Leotheras the Blind", "Leotheras"],
  "Fathom-Lord Karathress": ["Fathom-Lord Karathress", "Fathom Lord Karathress", "Karathress"],
  "Morogrim Tidewalker": ["Morogrim Tidewalker", "Morogrim"],
  "Lady Vashj": ["Lady Vashj", "Vashj"],
  "Al'ar": ["Al'ar", "Alar"],
  "Void Reaver": ["Void Reaver"],
  "High Astromancer Solarian": ["High Astromancer Solarian", "Solarian"],
  "Kael'thas Sunstrider": ["Kael'thas Sunstrider", "Kaelthas Sunstrider", "Kael'thas", "Kaelthas"]
};

let tokenCache = {
  accessToken: null,
  expiresAt: 0
};

let encountersCache = new Map();

function hasWarcraftLogsCredentials() {
  return Boolean(process.env.WARCRAFTLOGS_CLIENT_ID && process.env.WARCRAFTLOGS_CLIENT_SECRET);
}

function getBaseUrl() {
  return String(process.env.WARCRAFTLOGS_BASE_URL || DEFAULT_BASE_URL).replace(/\/$/, "");
}

function getAuthBaseUrl() {
  return String(process.env.WARCRAFTLOGS_AUTH_BASE_URL || DEFAULT_AUTH_BASE_URL).replace(/\/$/, "");
}

async function getOAuthToken() {
  if (!hasWarcraftLogsCredentials()) {
    throw new Error("Missing WARCRAFTLOGS_CLIENT_ID or WARCRAFTLOGS_CLIENT_SECRET.");
  }

  const now = Date.now();

  if (tokenCache.accessToken && tokenCache.expiresAt > now + 30000) {
    return tokenCache.accessToken;
  }

  console.log("[ParseDoctor] OAuth token requested");

  const tokenUrl = `${getAuthBaseUrl()}/oauth/token`;
  const body = new URLSearchParams({ grant_type: "client_credentials" });
  const basicToken = Buffer.from(`${process.env.WARCRAFTLOGS_CLIENT_ID}:${process.env.WARCRAFTLOGS_CLIENT_SECRET}`).toString("base64");

  const res = await fetch(tokenUrl, {
    method: "POST",
    headers: {
      "Authorization": `Basic ${basicToken}`,
      "Content-Type": "application/x-www-form-urlencoded"
    },
    body
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`OAuth token request failed with ${res.status}: ${text}`);
  }

  const data = await res.json();

  if (!data.access_token) {
    throw new Error("OAuth token response did not include an access token.");
  }

  tokenCache = {
    accessToken: data.access_token,
    expiresAt: Date.now() + Number(data.expires_in || 3600) * 1000
  };

  return tokenCache.accessToken;
}

async function graphqlRequest(query, variables = {}) {
  const token = await getOAuthToken();
  const endpoint = `${getBaseUrl()}/api/v2/client`;

  console.log("[ParseDoctor] GraphQL request sent");

  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${token}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ query, variables })
  });

  const json = await res.json().catch(() => null);

  if (!res.ok) {
    throw new Error(`GraphQL request failed with ${res.status}: ${JSON.stringify(json)}`);
  }

  if (json && json.errors) {
    const err = new Error(`GraphQL errors: ${JSON.stringify(json.errors)}`);
    err.graphqlErrors = json.errors;
    throw err;
  }

  return json ? json.data : null;
}

async function testWarcraftLogsConnection() {
  const query = `
    query ParseDoctorConnectionTest {
      worldData {
        zones {
          id
          name
        }
      }
    }
  `;

  const data = await graphqlRequest(query);

  return {
    ok: true,
    baseUrl: getBaseUrl(),
    zonesFound: Array.isArray(data?.worldData?.zones) ? data.worldData.zones.length : 0
  };
}

async function getLiveZones() {
  console.log("[ParseDoctor] Live zones requested");

  const withExpansionQuery = `
    query ParseDoctorZonesWithExpansion {
      worldData {
        zones {
          id
          name
          expansion {
            id
            name
          }
        }
      }
    }
  `;

  try {
    const data = await graphqlRequest(withExpansionQuery);
    return normalizeZones(data?.worldData?.zones || []);
  } catch (error) {
    console.warn("[ParseDoctor] Zone query with expansion failed. Retrying without expansion.", error.message);
  }

  const basicQuery = `
    query ParseDoctorZonesBasic {
      worldData {
        zones {
          id
          name
        }
      }
    }
  `;

  const data = await graphqlRequest(basicQuery);
  return normalizeZones(data?.worldData?.zones || []);
}

async function getLiveEncounters(zoneId) {
  console.log("[ParseDoctor] Live encounters requested", { zoneId });

  const numericZoneId = numberOrNull(zoneId);

  if (!numericZoneId) {
    throw new Error("zoneId is required.");
  }

  if (encountersCache.has(numericZoneId)) {
    return encountersCache.get(numericZoneId);
  }

  const query = `
    query ParseDoctorEncounters($zoneId: Int!) {
      worldData {
        zone(id: $zoneId) {
          id
          name
          encounters {
            id
            name
          }
        }
      }
    }
  `;

  const data = await graphqlRequest(query, {
    zoneId: numericZoneId
  });

  const zone = data?.worldData?.zone;
  const result = {
    zone: zone ? { id: zone.id, name: zone.name } : null,
    encounters: Array.isArray(zone?.encounters)
      ? zone.encounters.map((encounter) => ({ id: encounter.id, name: encounter.name }))
      : []
  };

  encountersCache.set(numericZoneId, result);
  return result;
}

async function resolveTbcLiveIds(filters) {
  const raidInfo = TBC_LIVE_RAID_MAP[filters.raid];

  if (!raidInfo) {
    throw new Error(`No TBC Anniversary live zone mapping exists for raid: ${filters.raid}`);
  }

  const encountersResult = await getLiveEncounters(raidInfo.zoneId);
  const encounter = findEncounterByBossName(encountersResult.encounters, filters.boss);

  if (!encounter) {
    const available = encountersResult.encounters.map((item) => `${item.name} (${item.id})`).join(", ");
    throw new Error(`No Warcraft Logs encounter match found for ${filters.boss} in ${filters.raid}. Available: ${available}`);
  }

  return {
    zoneId: raidInfo.zoneId,
    encounterId: encounter.id,
    warcraftLogsZoneName: raidInfo.warcraftLogsZoneName,
    warcraftLogsEncounterName: encounter.name
  };
}

function findEncounterByBossName(encounters, bossName) {
  const aliases = BOSS_ALIASES[bossName] || [bossName];
  const normalizedAliases = aliases.map(normalizeName);

  let match = encounters.find((encounter) => normalizedAliases.includes(normalizeName(encounter.name)));

  if (match) {
    return match;
  }

  match = encounters.find((encounter) => {
    const encounterName = normalizeName(encounter.name);
    return normalizedAliases.some((alias) => encounterName.includes(alias) || alias.includes(encounterName));
  });

  return match || null;
}

function normalizeName(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/['’`]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

async function getLiveRankings(params) {
  console.log("[ParseDoctor] Live rankings requested", sanitizeRankingParams(params));

  const encounterId = numberOrNull(params.encounterId);
  const className = String(params.className || "").trim();
  const spec = String(params.spec || "").trim();
  const difficulty = numberOrNull(params.difficulty);
  const partition = numberOrNull(params.partition);
  const pageLimit = Math.max(1, Math.min(Number(params.pageLimit || 6), 10));
  const size = Math.max(5, Math.min(Number(params.size || 100), 100));

  if (!encounterId) {
    throw new Error("encounterId is required for live rankings.");
  }

  if (!className) {
    throw new Error("className is required for live rankings.");
  }

  if (!spec) {
    throw new Error("spec is required for live rankings.");
  }

  const pages = [];
  let lastEncounter = null;

  for (let page = 1; page <= pageLimit; page += 1) {
    const data = await getLiveRankingsPage({
      encounterId,
      className,
      spec,
      difficulty,
      partition,
      page,
      size
    });

    const encounter = data?.worldData?.encounter || null;
    lastEncounter = encounter || lastEncounter;

    const rows = extractRankingRows(encounter?.characterRankings);
    pages.push(...rows);

    if (!rows.length || rows.length < size) {
      break;
    }
  }

  return {
    worldData: {
      encounter: lastEncounter
        ? {
            ...lastEncounter,
            characterRankings: {
              rankings: pages
            }
          }
        : null
    }
  };
}

async function getLiveRankingsPage({ encounterId, className, spec, difficulty, partition, page, size }) {
  const query = `
    query ParseDoctorRankings(
      $encounterId: Int!
      $className: String
      $specName: String
      $difficulty: Int
      $partition: Int
      $page: Int
      $size: Int
    ) {
      worldData {
        encounter(id: $encounterId) {
          id
          name
          characterRankings(
            metric: dps
            className: $className
            specName: $specName
            difficulty: $difficulty
            partition: $partition
            page: $page
            size: $size
          )
        }
      }
    }
  `;

  return graphqlRequest(query, {
    encounterId,
    className,
    specName: spec,
    difficulty,
    partition,
    page,
    size
  });
}

async function getParseTargetsFromWarcraftLogs(filters) {
  const resolved = filters.zoneId && filters.encounterId
    ? {
        zoneId: numberOrNull(filters.zoneId),
        encounterId: numberOrNull(filters.encounterId),
        warcraftLogsZoneName: null,
        warcraftLogsEncounterName: filters.boss
      }
    : await resolveTbcLiveIds(filters);

  const rankingsData = await getLiveRankings({
    ...filters,
    zoneId: resolved.zoneId,
    encounterId: resolved.encounterId,
    // Use the same bounded first-page query shape that the verified raw diagnostic route uses.
    // This avoids returning mock fallback when WCL has rankings but later pagination/filters are unstable.
    pageLimit: filters.pageLimit || 1,
    size: filters.size || 100
  });

  const normalized = normalizeLiveRankings({
    ...filters,
    zoneId: resolved.zoneId,
    encounterId: resolved.encounterId,
    warcraftLogsZoneName: resolved.warcraftLogsZoneName,
    warcraftLogsEncounterName: resolved.warcraftLogsEncounterName
  }, rankingsData);

  console.log("[ParseDoctor] Live data normalized");

  return normalized;
}


async function getCharacterCompareFromWarcraftLogs(filters) {
  const characterName = String(filters.characterName || "").trim();
  const serverSlug = normalizeServerSlug(filters.serverSlug || filters.server || "");
  const serverRegion = normalizeServerRegion(filters.serverRegion || filters.region || "US");

  if (!characterName) {
    throw new Error("characterName is required.");
  }

  if (!serverSlug) {
    throw new Error("serverSlug is required. Use the Warcraft Logs server slug, such as faerlina, benediction, or whitemane.");
  }

  const resolved = filters.zoneId && filters.encounterId
    ? {
        zoneId: numberOrNull(filters.zoneId),
        encounterId: numberOrNull(filters.encounterId),
        warcraftLogsZoneName: null,
        warcraftLogsEncounterName: filters.boss
      }
    : await resolveTbcLiveIds(filters);

  const rankingsRaw = await getLiveRankings({
    ...filters,
    zoneId: resolved.zoneId,
    encounterId: resolved.encounterId,
    pageLimit: filters.pageLimit || 1,
    size: filters.size || 100
  });

  const thresholds = normalizeLiveRankings({
    ...filters,
    zoneId: resolved.zoneId,
    encounterId: resolved.encounterId,
    warcraftLogsZoneName: resolved.warcraftLogsZoneName,
    warcraftLogsEncounterName: resolved.warcraftLogsEncounterName
  }, rankingsRaw);

  const lookup = await findCharacterEncounterRanking({
    ...filters,
    characterName,
    serverSlug,
    serverRegion,
    zoneId: resolved.zoneId,
    encounterId: resolved.encounterId
  });

  if (!lookup.row) {
    return {
      ok: false,
      source: "live",
      found: false,
      target: {
        gameVersion: filters.gameVersion || LIVE_GAME_VERSION,
        raid: filters.raid,
        boss: filters.boss,
        className: filters.className,
        spec: filters.spec,
        zoneId: resolved.zoneId,
        encounterId: resolved.encounterId,
        warcraftLogsZoneName: resolved.warcraftLogsZoneName,
        warcraftLogsEncounterName: resolved.warcraftLogsEncounterName
      },
      character: {
        name: characterName,
        serverSlug,
        serverRegion
      },
      thresholds,
      message: lookup.message || "No logged ranking found for this character on this selected encounter/spec.",
      attempts: lookup.attempts || []
    };
  }

  const characterRow = normalizeRankingRow(lookup.row);
  const comparison = buildCharacterComparison({
    characterRow,
    thresholds,
    lookupMode: lookup.mode
  });

  return {
    ok: true,
    source: "live",
    found: true,
    target: {
      gameVersion: filters.gameVersion || LIVE_GAME_VERSION,
      raid: filters.raid,
      boss: filters.boss,
      className: filters.className,
      spec: filters.spec,
      zoneId: resolved.zoneId,
      encounterId: resolved.encounterId,
      warcraftLogsZoneName: resolved.warcraftLogsZoneName,
      warcraftLogsEncounterName: resolved.warcraftLogsEncounterName
    },
    character: {
      name: characterRow.player || characterName,
      requestedName: characterName,
      serverSlug,
      serverRegion,
      spec: filters.spec,
      dps: Math.round(characterRow.dps),
      parse: Number.isFinite(characterRow.parse) ? Math.round(characterRow.parse) : null,
      killTime: formatDuration(characterRow.duration),
      reportCode: characterRow.reportCode,
      fightId: characterRow.fightId,
      reportUrl: buildReportUrl(characterRow.reportCode, characterRow.fightId)
    },
    thresholds,
    comparison,
    lookupMode: lookup.mode,
    attempts: lookup.attempts || []
  };
}

async function findCharacterEncounterRanking(params) {
  const attempts = [];
  const serverSlugVariants = getServerSlugVariants(params.serverSlug);
  const serverRegionVariants = getServerRegionVariants(params.serverRegion);

  for (const serverSlug of serverSlugVariants) {
    for (const serverRegion of serverRegionVariants) {
      const directAttempts = [
        {
          mode: `character-encounter-rankings:${serverSlug}:${serverRegion}`,
          query: `
            query ParseDoctorCharacterEncounterRanking($name: String!, $serverSlug: String!, $serverRegion: String!, $encounterId: Int!) {
              characterData {
                character(name: $name, serverSlug: $serverSlug, serverRegion: $serverRegion) {
                  id
                  name
                  server {
                    name
                    slug
                    region {
                      name
                      slug
                    }
                  }
                  encounterRankings(encounterID: $encounterId, metric: dps)
                }
              }
            }
          `,
          variables: {
            name: params.characterName,
            serverSlug,
            serverRegion,
            encounterId: numberOrNull(params.encounterId)
          },
          extract: (data) => extractCharacterRankingRows(data?.characterData?.character?.encounterRankings)
        },
        {
          mode: `character-zone-rankings:${serverSlug}:${serverRegion}`,
          query: `
            query ParseDoctorCharacterZoneRanking($name: String!, $serverSlug: String!, $serverRegion: String!, $zoneId: Int!) {
              characterData {
                character(name: $name, serverSlug: $serverSlug, serverRegion: $serverRegion) {
                  id
                  name
                  server {
                    name
                    slug
                    region {
                      name
                      slug
                    }
                  }
                  zoneRankings(zoneID: $zoneId, metric: dps)
                }
              }
            }
          `,
          variables: {
            name: params.characterName,
            serverSlug,
            serverRegion,
            zoneId: numberOrNull(params.zoneId)
          },
          extract: (data) => filterRowsForEncounter(extractCharacterRankingRows(data?.characterData?.character?.zoneRankings), params.encounterId, params.spec)
        }
      ];

      for (const attempt of directAttempts) {
        try {
          console.log("[ParseDoctor] Character compare direct lookup", attempt.mode);
          const data = await graphqlRequest(attempt.query, attempt.variables);
          const character = data?.characterData?.character || null;
          const rows = attempt.extract(data);
          attempts.push({
            mode: attempt.mode,
            ok: true,
            characterFound: Boolean(character),
            rows: rows.length,
            serverSlugTried: serverSlug,
            serverRegionTried: serverRegion
          });

          const row = chooseBestCharacterRow(rows, params);

          if (row) {
            return { row, mode: attempt.mode, attempts };
          }
        } catch (error) {
          attempts.push({
            mode: attempt.mode,
            ok: false,
            serverSlugTried: serverSlug,
            serverRegionTried: serverRegion,
            error: error.message,
            graphqlErrors: error.graphqlErrors || null
          });
        }
      }
    }
  }

  const serverLookup = await findCharacterInServerRankings({
    ...params,
    serverSlugVariants,
    serverRegionVariants
  });
  attempts.push(...serverLookup.attempts);

  if (serverLookup.row) {
    return {
      row: serverLookup.row,
      mode: serverLookup.mode,
      attempts
    };
  }

  const globalLookup = await findCharacterInGlobalRankings({
    ...params,
    serverSlugVariants,
    serverRegionVariants
  });
  attempts.push(...globalLookup.attempts);

  if (globalLookup.row) {
    return {
      row: globalLookup.row,
      mode: globalLookup.mode,
      attempts
    };
  }

  return {
    row: null,
    mode: "not-found",
    attempts,
    message: "No logged ranking found for this character on this selected encounter/spec. The app tried direct character lookup, server-filtered rankings, and global leaderboard page matching. Verify the exact Warcraft Logs player name, server, region, selected boss, selected spec, and whether the character appears in ranking-visible public logs."
  };
}

async function findCharacterInServerRankings(params) {
  const attempts = [];
  const pageLimit = Math.max(1, Math.min(Number(params.characterPageLimit || 50), 100));
  const size = Math.max(25, Math.min(Number(params.characterPageSize || 100), 100));
  const serverSlugVariants = params.serverSlugVariants?.length ? params.serverSlugVariants : getServerSlugVariants(params.serverSlug);
  const serverRegionVariants = params.serverRegionVariants?.length ? params.serverRegionVariants : getServerRegionVariants(params.serverRegion);

  for (const serverSlug of serverSlugVariants) {
    for (const serverRegion of serverRegionVariants) {
      for (let page = 1; page <= pageLimit; page += 1) {
        try {
          console.log("[ParseDoctor] Character compare server rankings", { serverSlug, serverRegion, page });
          const data = await getLiveServerRankingsPage({
            encounterId: params.encounterId,
            className: params.className,
            spec: params.spec,
            serverSlug,
            serverRegion,
            page,
            size
          });

          const rows = extractRankingRows(data?.worldData?.encounter?.characterRankings);
          attempts.push({ mode: "server-rankings", serverSlugTried: serverSlug, serverRegionTried: serverRegion, page, ok: true, rows: rows.length });

          const match = rows.find((row) => normalizeComparableName(getFirstValue(row, ["name", "player", "characterName", "character.name"])) === normalizeComparableName(params.characterName));

          if (match) {
            return { row: match, mode: `server-rankings:${serverSlug}:${serverRegion}:page-${page}`, attempts };
          }

          if (!rows.length || rows.length < size) {
            break;
          }
        } catch (error) {
          attempts.push({
            mode: "server-rankings",
            serverSlugTried: serverSlug,
            serverRegionTried: serverRegion,
            page,
            ok: false,
            error: error.message,
            graphqlErrors: error.graphqlErrors || null
          });
          break;
        }
      }
    }
  }

  return { row: null, mode: "server-rankings", attempts };
}


async function findCharacterInGlobalRankings(params) {
  const attempts = [];
  const pageLimit = Math.max(1, Math.min(Number(params.characterPageLimit || 50), 100));
  const size = Math.max(25, Math.min(Number(params.characterPageSize || 100), 100));

  for (let page = 1; page <= pageLimit; page += 1) {
    try {
      console.log("[ParseDoctor] Character compare global rankings", { page });
      const data = await getLiveRankingsPage({
        encounterId: params.encounterId,
        className: params.className,
        spec: params.spec,
        difficulty: params.difficulty,
        partition: params.partition,
        page,
        size
      });

      const rows = extractRankingRows(data?.worldData?.encounter?.characterRankings);
      attempts.push({ mode: "global-rankings", page, ok: true, rows: rows.length });

      const match = rows.find((row) => rankingRowMatchesCharacter(row, params));

      if (match) {
        return { row: match, mode: `global-rankings:page-${page}`, attempts };
      }

      if (!rows.length || rows.length < size) {
        break;
      }
    } catch (error) {
      attempts.push({
        mode: "global-rankings",
        page,
        ok: false,
        error: error.message,
        graphqlErrors: error.graphqlErrors || null
      });
      break;
    }
  }

  return { row: null, mode: "global-rankings", attempts };
}

function rankingRowMatchesCharacter(row, params) {
  const expectedName = normalizeComparableName(params.characterName);
  const rowName = normalizeComparableName(getFirstValue(row, ["name", "player", "characterName", "character.name"]));

  if (!expectedName || rowName !== expectedName) {
    return false;
  }

  const expectedServerValues = getServerSlugVariants(params.serverSlug).map(normalizeComparableName);
  const expectedRegionValues = getServerRegionVariants(params.serverRegion).map(normalizeComparableName);

  const rowServerValues = [
    getFirstValue(row, ["server.slug", "server.name", "serverSlug", "serverName"]),
    normalizeServerSlug(getFirstValue(row, ["server.name", "serverName", "server.slug", "serverSlug"]))
  ].map(normalizeComparableName).filter(Boolean);

  const rowRegionValues = [
    getFirstValue(row, ["server.region.slug", "server.region.name", "region", "serverRegion"])
  ].map(normalizeComparableName).filter(Boolean);

  const serverOk = !expectedServerValues.length || !rowServerValues.length || rowServerValues.some((value) => expectedServerValues.includes(value));
  const regionOk = !expectedRegionValues.length || !rowRegionValues.length || rowRegionValues.some((value) => expectedRegionValues.includes(value));

  return serverOk && regionOk;
}

async function getLiveServerRankingsPage({ encounterId, className, spec, serverSlug, serverRegion, page, size }) {
  const query = `
    query ParseDoctorServerCharacterRankings(
      $encounterId: Int!
      $className: String
      $specName: String
      $serverSlug: String
      $serverRegion: String
      $page: Int
      $size: Int
    ) {
      worldData {
        encounter(id: $encounterId) {
          id
          name
          characterRankings(
            metric: dps
            className: $className
            specName: $specName
            serverSlug: $serverSlug
            serverRegion: $serverRegion
            page: $page
            size: $size
          )
        }
      }
    }
  `;

  return graphqlRequest(query, {
    encounterId: numberOrNull(encounterId),
    className,
    specName: spec,
    serverSlug,
    serverRegion,
    page,
    size
  });
}

function extractCharacterRankingRows(raw) {
  if (!raw) {
    return [];
  }

  if (Array.isArray(raw)) {
    return raw;
  }

  if (Array.isArray(raw.rankings)) {
    return raw.rankings;
  }

  if (Array.isArray(raw.encounters)) {
    return raw.encounters;
  }

  if (Array.isArray(raw.data)) {
    return raw.data;
  }

  if (Array.isArray(raw.entries)) {
    return raw.entries;
  }

  if (Array.isArray(raw.allStars)) {
    return raw.allStars;
  }

  const nested = [];
  for (const value of Object.values(raw)) {
    if (Array.isArray(value)) {
      nested.push(...value);
    } else if (value && typeof value === "object") {
      nested.push(...extractCharacterRankingRows(value));
    }
  }

  return nested;
}

function filterRowsForEncounter(rows, encounterId, spec) {
  const expectedEncounter = String(encounterId || "");
  const expectedSpec = normalizeComparableName(spec);

  return rows.filter((row) => {
    const rowEncounter = String(getFirstValue(row, ["encounterID", "encounterId", "encounter.id", "bossID", "bossId", "id"]) || "");
    const rowSpec = normalizeComparableName(getFirstValue(row, ["spec", "specName", "bestSpec", "characterSpec"]));

    const encounterOk = !expectedEncounter || !rowEncounter || rowEncounter === expectedEncounter;
    const specOk = !expectedSpec || !rowSpec || rowSpec === expectedSpec;

    return encounterOk && specOk;
  });
}

function chooseBestCharacterRow(rows, params) {
  if (!Array.isArray(rows) || !rows.length) {
    return null;
  }

  const expectedName = normalizeComparableName(params.characterName);
  const exactNameRows = rows.filter((row) => {
    const rowName = normalizeComparableName(getFirstValue(row, ["name", "player", "characterName", "character.name"]));
    return !rowName || rowName === expectedName;
  });

  const candidates = exactNameRows.length ? exactNameRows : rows;

  return candidates
    .map((row) => ({ row, normalized: normalizeRankingRow(row) }))
    .filter((entry) => Number.isFinite(entry.normalized.dps) && entry.normalized.dps > 0)
    .sort((a, b) => b.normalized.dps - a.normalized.dps)[0]?.row || null;
}

function buildCharacterComparison({ characterRow, thresholds, lookupMode }) {
  const characterDps = Math.round(characterRow.dps || 0);
  const characterSeconds = parseDurationToSeconds(formatDuration(characterRow.duration));
  const fastestSeconds = parseDurationToSeconds(thresholds.killTimes?.fastestTop);
  const averageSeconds = parseDurationToSeconds(thresholds.killTimes?.averageTop);

  const dpsComparisons = {
    p99: compareDpsTarget(characterDps, thresholds.dpsTargets?.p99, "99 Parse"),
    p100: compareDpsTarget(characterDps, thresholds.dpsTargets?.p100, "100 Parse"),
    safe99: compareDpsTarget(characterDps, thresholds.dpsTargets?.safe99, "Safe 99 Chase")
  };

  return {
    summary: buildComparisonSummary(characterDps, dpsComparisons),
    lookupMode,
    dps: dpsComparisons,
    killSpeed: {
      characterKillTime: formatDuration(characterRow.duration),
      vsTopAverage: compareKillTime(characterSeconds, averageSeconds, "Average Top Kill Time"),
      vsFastestTop: compareKillTime(characterSeconds, fastestSeconds, "Fastest Top Kill Time"),
      recommendedTarget: thresholds.killTimes?.recommended || null
    }
  };
}

function compareDpsTarget(actual, target, label) {
  const numericTarget = Number(target);

  if (!Number.isFinite(actual) || actual <= 0 || !Number.isFinite(numericTarget) || numericTarget <= 0) {
    return { label, target: target || null, actual: actual || null, difference: null, percentDifference: null, status: "unknown" };
  }

  const difference = actual - numericTarget;
  const percentDifference = (difference / numericTarget) * 100;

  return {
    label,
    target: Math.round(numericTarget),
    actual: Math.round(actual),
    difference: Math.round(difference),
    percentDifference: Math.round(percentDifference * 10) / 10,
    status: difference >= 0 ? "above" : "below",
    needed: difference >= 0 ? 0 : Math.abs(Math.round(difference))
  };
}

function compareKillTime(actualSeconds, targetSeconds, label) {
  if (!Number.isFinite(actualSeconds) || actualSeconds <= 0 || !Number.isFinite(targetSeconds) || targetSeconds <= 0) {
    return { label, target: null, actual: null, differenceSeconds: null, status: "unknown" };
  }

  const differenceSeconds = Math.round(actualSeconds - targetSeconds);

  return {
    label,
    target: formatSeconds(targetSeconds),
    actual: formatSeconds(actualSeconds),
    differenceSeconds,
    difference: formatSignedSeconds(differenceSeconds),
    status: differenceSeconds <= 0 ? "faster" : "slower"
  };
}

function buildComparisonSummary(characterDps, dpsComparisons) {
  if (!characterDps) {
    return "No usable DPS value was found for this character ranking.";
  }

  if (dpsComparisons.p100?.status === "above") {
    return "This character met or exceeded the current 100 parse DPS target for this selection.";
  }

  if (dpsComparisons.p99?.status === "above") {
    return "This character met or exceeded the current 99 parse DPS target, but is still below the current 100 parse DPS target.";
  }

  if (dpsComparisons.p99?.needed) {
    return `This character is ${dpsComparisons.p99.needed.toLocaleString()} DPS short of the current 99 parse target.`;
  }

  return "Comparison generated from current live ranking thresholds.";
}

function normalizeServerSlug(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/\s+/g, "-");
}

function normalizeServerRegion(value) {
  return String(value || "US").trim().toLowerCase();
}

function getServerRegionVariants(value) {
  const lower = normalizeServerRegion(value);
  const upper = lower.toUpperCase();
  return uniqueNonEmpty([lower, upper]);
}

function getServerSlugVariants(value) {
  const raw = String(value || "").trim();
  const normalized = normalizeServerSlug(raw);
  const compact = normalized.replace(/-/g, "");
  return uniqueNonEmpty([raw, normalized, compact].map((entry) => String(entry || "").trim().toLowerCase()));
}

function uniqueNonEmpty(values) {
  return [...new Set(values.filter(Boolean))];
}

function normalizeComparableName(value) {
  return String(value || "")
    .normalize("NFKC")
    .trim()
    .toLowerCase();
}

function formatSignedSeconds(seconds) {
  const numeric = Math.round(Number(seconds) || 0);
  const sign = numeric > 0 ? "+" : numeric < 0 ? "-" : "";
  return `${sign}${formatSeconds(Math.abs(numeric))}`;
}

function normalizeLiveRankings(filters, rankingsData) {
  const encounter = rankingsData?.worldData?.encounter || null;
  const rawRankings = encounter?.characterRankings;
  const rankingRows = extractRankingRows(rawRankings);

  if (!rankingRows.length) {
    throw new Error("Warcraft Logs returned no ranking rows for this class/spec/encounter combination.");
  }

  const normalizedRows = rankingRows
    .map(normalizeRankingRow)
    .filter((row) => Number.isFinite(row.dps) && row.dps > 0)
    .sort((a, b) => b.dps - a.dps);

  if (!normalizedRows.length) {
    throw new Error("Warcraft Logs ranking rows did not include usable DPS values.");
  }

  const topLogs = normalizedRows.slice(0, 5).map((row, index) => ({
    player: row.player || `Rank ${index + 1}`,
    spec: filters.spec,
    dps: Math.round(row.dps),
    parse: Math.round(row.parse || (index === 0 ? 100 : 99)),
    killTime: formatDuration(row.duration),
    reportCode: row.reportCode || "unknown",
    fightId: row.fightId || index + 1,
    reportUrl: buildReportUrl(row.reportCode, row.fightId || index + 1)
  }));

  const p95 = getThresholdDps(normalizedRows, 95) || getPercentileFromDpsList(normalizedRows, 0.05);
  const p99 = getThresholdDps(normalizedRows, 99) || getPercentileFromDpsList(normalizedRows, 0.01);
  const p100 = getThresholdDps(normalizedRows, 100) || Math.round(normalizedRows[0].dps);
  const killTimes = calculateKillTimes(topLogs);

  return {
    gameVersion: filters.gameVersion || LIVE_GAME_VERSION,
    raid: filters.raid,
    boss: filters.boss || encounter?.name,
    className: filters.className,
    spec: filters.spec,
    weekStart: getWeekStartISO(),
    weekEnd: getWeekEndISO(),
    source: "live",
    lastUpdated: new Date().toISOString(),
    zoneId: filters.zoneId || null,
    encounterId: filters.encounterId || encounter?.id || null,
    warcraftLogsZoneName: filters.warcraftLogsZoneName || null,
    warcraftLogsEncounterName: filters.warcraftLogsEncounterName || encounter?.name || null,
    sampleSize: normalizedRows.length,
    dpsTargets: {
      p95,
      p99,
      p100,
      safe99: p99 ? Math.ceil(p99 * 1.04) : null
    },
    killTimes,
    topLogs,
    rotationSummary: {
      opener: "Live rotation analysis is not wired yet.",
      cooldowns: "Live cooldown sequencing is not wired yet.",
      priority: "Live priority analysis is not wired yet.",
      notes: "Observed rotation pattern from top logs will be generated after event-level report analysis is added. Current live mode uses Warcraft Logs rankings for DPS, kill times, and report links only.",
      confidence: "estimated"
    }
  };
}

function normalizeRankingRow(row) {
  const reportCode = getFirstValue(row, [
    "reportCode",
    "report.code",
    "reportID",
    "report.id",
    "report"
  ]);

  const fightId = getFirstValue(row, [
    "fightId",
    "fightID",
    "fight.id",
    "report.fightID",
    "report.fightId",
    "report.fightID"
  ]);

  const duration = getFirstValue(row, [
    "duration",
    "fightDuration",
    "killTime",
    "fight.duration"
  ]);

  const dps = Number(getFirstValue(row, [
    "dps",
    "amount",
    "total",
    "score"
  ]) || 0);

  const parse = Number(getFirstValue(row, [
    "parse",
    "rankPercent",
    "percentile",
    "historicalPercent",
    "lockedInPercent",
    "bracketPercent"
  ]) || 0);

  return {
    raw: row,
    player: String(getFirstValue(row, ["player", "name", "characterName", "character.name"]) || "Unknown Player"),
    dps,
    parse,
    duration,
    reportCode: reportCode ? String(reportCode) : "unknown",
    fightId: fightId || null
  };
}

function normalizeZones(zones) {
  return zones.map((zone) => ({
    id: zone.id,
    name: zone.name,
    expansion: zone.expansion
      ? {
          id: zone.expansion.id ?? null,
          name: zone.expansion.name ?? null
        }
      : null
  }));
}

function extractRankingRows(rawRankings) {
  if (!rawRankings) {
    return [];
  }

  if (Array.isArray(rawRankings)) {
    return rawRankings;
  }

  if (Array.isArray(rawRankings.rankings)) {
    return rawRankings.rankings;
  }

  if (Array.isArray(rawRankings.data)) {
    return rawRankings.data;
  }

  if (Array.isArray(rawRankings.entries)) {
    return rawRankings.entries;
  }

  return [];
}

function getThresholdDps(rows, targetParse) {
  const candidates = rows
    .filter((row) => Number.isFinite(row.dps) && row.dps > 0 && Number.isFinite(row.parse) && row.parse >= targetParse)
    .sort((a, b) => a.dps - b.dps);

  if (!candidates.length) {
    return null;
  }

  return Math.round(candidates[0].dps);
}

function getPercentileFromDpsList(rows, topFraction) {
  const values = rows
    .map((row) => row.dps)
    .filter((value) => Number.isFinite(value) && value > 0)
    .sort((a, b) => b - a);

  if (!values.length) {
    return null;
  }

  const index = Math.max(0, Math.min(values.length - 1, Math.floor(values.length * topFraction)));
  return Math.round(values[index]);
}

function calculateKillTimes(topLogs) {
  const seconds = topLogs
    .map((log) => parseDurationToSeconds(log.killTime))
    .filter((value) => Number.isFinite(value) && value > 0);

  if (!seconds.length) {
    return {
      averageTop: null,
      fastestTop: null,
      recommended: null
    };
  }

  const fastest = Math.min(...seconds);
  const average = seconds.reduce((sum, value) => sum + value, 0) / seconds.length;
  const lower = Math.max(1, Math.floor(fastest - 5));
  const upper = Math.ceil(average + 5);

  return {
    averageTop: formatSeconds(average),
    fastestTop: formatSeconds(fastest),
    recommended: `${formatSeconds(lower)} to ${formatSeconds(upper)}`
  };
}

function getFirstValue(source, paths) {
  for (const path of paths) {
    const value = getPathValue(source, path);

    if (value !== undefined && value !== null && value !== "") {
      return value;
    }
  }

  return null;
}

function getPathValue(source, path) {
  if (!source || !path) {
    return undefined;
  }

  return String(path).split(".").reduce((current, key) => {
    if (current === undefined || current === null) {
      return undefined;
    }

    return current[key];
  }, source);
}

function formatDuration(value) {
  if (value === null || value === undefined || value === "") {
    return "Unknown";
  }

  if (typeof value === "string") {
    if (/^\d{1,2}:\d{2}$/.test(value)) {
      return value;
    }

    const numeric = Number(value);
    if (Number.isFinite(numeric)) {
      return formatDuration(numeric);
    }

    return value;
  }

  const numeric = Number(value);

  if (!Number.isFinite(numeric)) {
    return "Unknown";
  }

  const seconds = numeric > 1000 ? numeric / 1000 : numeric;
  return formatSeconds(seconds);
}

function formatSeconds(value) {
  const totalSeconds = Math.max(0, Math.round(Number(value) || 0));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;

  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function parseDurationToSeconds(value) {
  if (!value || value === "Unknown") {
    return null;
  }

  if (typeof value === "number") {
    return value > 1000 ? value / 1000 : value;
  }

  const parts = String(value).split(":").map(Number);

  if (parts.length === 2 && parts.every(Number.isFinite)) {
    return parts[0] * 60 + parts[1];
  }

  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

function buildReportUrl(reportCode, fightId) {
  if (!reportCode || reportCode === "unknown") {
    return `${getBaseUrl()}/reports`;
  }

  return `${getBaseUrl()}/reports/${reportCode}#fight=${fightId || 1}`;
}

function numberOrNull(value) {
  if (value === undefined || value === null || value === "") {
    return null;
  }

  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

function sanitizeRankingParams(params) {
  return {
    zoneId: params.zoneId || null,
    encounterId: params.encounterId || null,
    className: params.className || null,
    spec: params.spec || null,
    metric: params.metric || "dps",
    difficulty: params.difficulty || null,
    partition: params.partition || null
  };
}

function getWeekStartISO() {
  const date = new Date();
  const day = date.getUTCDay();
  const diff = (day + 6) % 7;

  date.setUTCDate(date.getUTCDate() - diff);
  date.setUTCHours(0, 0, 0, 0);

  return date.toISOString().slice(0, 10);
}

function getWeekEndISO() {
  const date = new Date(getWeekStartISO());
  date.setUTCDate(date.getUTCDate() + 6);

  return date.toISOString().slice(0, 10);
}

module.exports = {
  LIVE_GAME_VERSION,
  TBC_LIVE_RAID_MAP,
  BOSS_ALIASES,
  hasWarcraftLogsCredentials,
  getOAuthToken,
  graphqlRequest,
  testWarcraftLogsConnection,
  getLiveZones,
  getLiveEncounters,
  getLiveRankings,
  resolveTbcLiveIds,
  getParseTargetsFromWarcraftLogs,
  getCharacterCompareFromWarcraftLogs,
  normalizeLiveRankings
};
