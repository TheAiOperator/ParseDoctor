const now = new Date().toISOString();
const weekStart = "2026-05-25";
const weekEnd = "2026-05-31";

const GAME_VERSION = "TBC Anniversary";

const RAID_BOSSES = {
  [GAME_VERSION]: {
    "Karazhan": [
      "Attumen the Huntsman",
      "Moroes",
      "Maiden of Virtue",
      "Opera Event",
      "The Curator",
      "Terestian Illhoof",
      "Shade of Aran",
      "Netherspite",
      "Prince Malchezaar",
      "Nightbane"
    ],
    "Gruul's Lair": [
      "High King Maulgar",
      "Gruul the Dragonkiller"
    ],
    "Magtheridon's Lair": [
      "Magtheridon"
    ],
    "Serpentshrine Cavern": [
      "Hydross the Unstable",
      "The Lurker Below",
      "Leotheras the Blind",
      "Fathom-Lord Karathress",
      "Morogrim Tidewalker",
      "Lady Vashj"
    ],
    "Tempest Keep": [
      "Al'ar",
      "Void Reaver",
      "High Astromancer Solarian",
      "Kael'thas Sunstrider"
    ]
  }
};

const CLASS_SPECS = {
  Mage: ["Fire", "Frost", "Arcane"],
  Warlock: ["Affliction", "Demonology", "Destruction"],
  Hunter: ["Beast Mastery", "Marksmanship", "Survival"],
  Rogue: ["Assassination", "Combat", "Subtlety"],
  Warrior: ["Arms", "Fury"],
  Priest: ["Shadow"],
  Shaman: ["Elemental", "Enhancement"],
  Druid: ["Balance", "Feral"],
  Paladin: ["Retribution"]
};

const COMPLETE_PARSE_RECORDS = [
  createCompleteRecord({
    gameVersion: GAME_VERSION,
    raid: "Gruul's Lair",
    boss: "Gruul the Dragonkiller",
    className: "Mage",
    spec: "Fire",
    dpsTargets: {
      p95: 1825,
      p99: 2140,
      p100: 2488,
      safe99: 2250
    },
    killTimes: {
      averageTop: "03:12",
      fastestTop: "02:41",
      recommended: "02:45 to 03:05"
    },
    topLogs: [
      log("Ignivar", "Fire", 2488, 100, "02:41", "mockGRUULMAGE100A", 12),
      log("Pyrolyst", "Fire", 2326, 99, "02:56", "mockGRUULMAGE99B", 7),
      log("Combustrix", "Fire", 2264, 99, "03:01", "mockGRUULMAGE99C", 19),
      log("Scorchline", "Fire", 2197, 99, "03:05", "mockGRUULMAGE99D", 4),
      log("Molteniq", "Fire", 2140, 99, "03:17", "mockGRUULMAGE99E", 11)
    ],
    rotationSummary: {
      opener: "Pre-cast Pyroblast when possible, apply Scorch stacks quickly, then move into Fireball spam once Ignite value is established.",
      cooldowns: "Combustion is commonly aligned with early Bloodlust/Heroism or the first stable burn window. Trinkets are typically used during the same early damage window.",
      priority: "Maintain required Scorch debuff if assigned, cast Fireball as primary filler, avoid clipping casts, and use instant casts only when movement forces it.",
      notes: "Observed rotation pattern from top logs. This is a mock fallback only. Live mode replaces this with Warcraft Logs ranking data.",
      confidence: "mock"
    }
  }),
  createCompleteRecord({
    gameVersion: GAME_VERSION,
    raid: "Gruul's Lair",
    boss: "Gruul the Dragonkiller",
    className: "Warlock",
    spec: "Destruction",
    dpsTargets: {
      p95: 1760,
      p99: 2055,
      p100: 2310,
      safe99: 2160
    },
    killTimes: {
      averageTop: "03:18",
      fastestTop: "02:49",
      recommended: "02:50 to 03:10"
    },
    topLogs: [
      log("Shadowcoil", "Destruction", 2310, 100, "02:49", "mockGRUULLOCK100A", 8),
      log("Boltweaver", "Destruction", 2184, 99, "03:02", "mockGRUULLOCK99B", 9),
      log("Ruinmark", "Destruction", 2118, 99, "03:09", "mockGRUULLOCK99C", 14),
      log("Emberhex", "Destruction", 2084, 99, "03:13", "mockGRUULLOCK99D", 15),
      log("Chaosrite", "Destruction", 2055, 99, "03:18", "mockGRUULLOCK99E", 22)
    ],
    rotationSummary: {
      opener: "Pre-pot and begin with assigned curse if needed, then move rapidly into Shadow Bolt or Incinerate based on build and raid debuff setup.",
      cooldowns: "Trinkets are commonly stacked with Bloodlust/Heroism or early burn windows. Doomguard or Infernal usage depends on encounter and group strategy.",
      priority: "Keep assigned curse active, minimize movement downtime, maintain highest-value filler cast, and align burst with external haste or damage buffs.",
      notes: "Observed rotation pattern from top logs. This is a mock fallback only. Live mode replaces this with Warcraft Logs ranking data.",
      confidence: "mock"
    }
  }),
  createCompleteRecord({
    gameVersion: GAME_VERSION,
    raid: "Gruul's Lair",
    boss: "Gruul the Dragonkiller",
    className: "Hunter",
    spec: "Beast Mastery",
    dpsTargets: {
      p95: 1695,
      p99: 1988,
      p100: 2236,
      safe99: 2090
    },
    killTimes: {
      averageTop: "03:22",
      fastestTop: "02:53",
      recommended: "02:55 to 03:15"
    },
    topLogs: [
      log("Raptorfang", "Beast Mastery", 2236, 100, "02:53", "mockGRUULHUNT100A", 6),
      log("Quiverlock", "Beast Mastery", 2115, 99, "03:04", "mockGRUULHUNT99B", 3),
      log("Focusmark", "Beast Mastery", 2058, 99, "03:08", "mockGRUULHUNT99C", 18),
      log("Bestialiq", "Beast Mastery", 2012, 99, "03:12", "mockGRUULHUNT99D", 20),
      log("Steadyshotz", "Beast Mastery", 1988, 99, "03:21", "mockGRUULHUNT99E", 10)
    ],
    rotationSummary: {
      opener: "Pre-position pet, open with burst cooldowns, establish Serpent Sting only if it fits the player setup, then settle into steady damage rhythm.",
      cooldowns: "Bestial Wrath, trinkets, and Bloodlust/Heroism are commonly stacked when possible.",
      priority: "Keep pet active and attacking, maintain consistent Steady Shot timing, avoid delaying key shots, and minimize movement loss.",
      notes: "Observed rotation pattern from top logs. This is a mock fallback only. Live mode replaces this with Warcraft Logs ranking data.",
      confidence: "mock"
    }
  }),
  createCompleteRecord({
    gameVersion: GAME_VERSION,
    raid: "Magtheridon's Lair",
    boss: "Magtheridon",
    className: "Mage",
    spec: "Fire",
    dpsTargets: {
      p95: 1610,
      p99: 1925,
      p100: 2190,
      safe99: 2025
    },
    killTimes: {
      averageTop: "05:42",
      fastestTop: "04:58",
      recommended: "05:00 to 05:30"
    },
    topLogs: [
      log("Cinderform", "Fire", 2190, 100, "04:58", "mockMAGMAGE100A", 2),
      log("Pyrestack", "Fire", 2078, 99, "05:09", "mockMAGMAGE99B", 8),
      log("Heatindex", "Fire", 2015, 99, "05:18", "mockMAGMAGE99C", 6),
      log("Scorchbell", "Fire", 1966, 99, "05:27", "mockMAGMAGE99D", 13),
      log("Flameseal", "Fire", 1925, 99, "05:39", "mockMAGMAGE99E", 4)
    ],
    rotationSummary: {
      opener: "Top logs usually stabilize cube assignments first, then commit to full Fire damage once Magtheridon is active and positioning settles.",
      cooldowns: "Combustion and trinkets are commonly held for a clean boss damage window rather than wasted during early add disruption.",
      priority: "Keep Scorch assigned if required, preserve cast uptime during knockbacks, and avoid losing damage to cube movement assignments.",
      notes: "Observed rotation pattern from top logs. This is a mock fallback only. Live mode replaces this with Warcraft Logs ranking data.",
      confidence: "mock"
    }
  }),
  createCompleteRecord({
    gameVersion: GAME_VERSION,
    raid: "Karazhan",
    boss: "Prince Malchezaar",
    className: "Rogue",
    spec: "Combat",
    dpsTargets: {
      p95: 1295,
      p99: 1550,
      p100: 1782,
      safe99: 1630
    },
    killTimes: {
      averageTop: "03:55",
      fastestTop: "03:11",
      recommended: "03:15 to 03:45"
    },
    topLogs: [
      log("Bladeaudit", "Combat", 1782, 100, "03:11", "mockPRINCEROGUE100A", 5),
      log("Slicecap", "Combat", 1668, 99, "03:26", "mockPRINCEROGUE99B", 13),
      log("Rupturex", "Combat", 1622, 99, "03:33", "mockPRINCEROGUE99C", 16),
      log("Adrenalyn", "Combat", 1588, 99, "03:42", "mockPRINCEROGUE99D", 21),
      log("Backstabson", "Combat", 1550, 99, "03:55", "mockPRINCEROGUE99E", 17)
    ],
    rotationSummary: {
      opener: "Open cleanly from stealth when possible, establish Slice and Dice early, then stay glued to the boss through phase transitions.",
      cooldowns: "Adrenaline Rush and Blade Flurry are commonly used in high-uptime windows before infernal placement disrupts melee positioning.",
      priority: "Maintain Slice and Dice, avoid energy capping, preserve boss uptime, and reduce movement loss during infernal repositioning.",
      notes: "Observed rotation pattern from top logs. This is a mock fallback only. Live mode replaces this with Warcraft Logs ranking data.",
      confidence: "mock"
    }
  })
];

const MOCK_PARSE_DATA = buildMockData();

function buildMockData() {
  const records = [...COMPLETE_PARSE_RECORDS];
  const completeKeys = new Set(records.map(recordKey));

  Object.entries(RAID_BOSSES).forEach(([gameVersion, raids]) => {
    Object.entries(raids).forEach(([raid, bosses]) => {
      bosses.forEach((boss) => {
        Object.entries(CLASS_SPECS).forEach(([className, specs]) => {
          specs.forEach((spec) => {
            const key = recordKey({ gameVersion, raid, boss, className, spec });

            if (!completeKeys.has(key)) {
              records.push(createGeneratedFallbackRecord({ gameVersion, raid, boss, className, spec }));
            }
          });
        });
      });
    });
  });

  return records;
}

function createCompleteRecord(record) {
  return {
    ...record,
    weekStart,
    weekEnd,
    source: "mock",
    lastUpdated: now,
    hasSnapshot: true
  };
}

function createGeneratedFallbackRecord({ gameVersion, raid, boss, className, spec }) {
  const seed = stableNumber(`${gameVersion}|${raid}|${boss}|${className}|${spec}`);
  const base = baseDpsForClassSpec(className, spec) + (seed % 170);
  const encounterModifier = encounterDpsModifier(raid, boss);
  const p95 = Math.round(base * encounterModifier);
  const p99 = Math.round(p95 * 1.17);
  const p100 = Math.round(p99 * 1.12);
  const safe99 = Math.round(p99 * 1.05);
  const averageSeconds = 165 + (seed % 190);
  const fastestSeconds = Math.max(95, averageSeconds - 26 - (seed % 24));

  return {
    gameVersion,
    raid,
    boss,
    className,
    spec,
    weekStart,
    weekEnd,
    source: "mock",
    lastUpdated: now,
    hasSnapshot: true,
    generatedSnapshot: true,
    dpsTargets: {
      p95,
      p99,
      p100,
      safe99
    },
    killTimes: {
      averageTop: formatSeconds(averageSeconds),
      fastestTop: formatSeconds(fastestSeconds),
      recommended: `${formatSeconds(Math.max(90, fastestSeconds + 4))} to ${formatSeconds(Math.max(95, fastestSeconds + 32))}`
    },
    topLogs: buildGeneratedLogs({ className, spec, p99, p100, averageSeconds, fastestSeconds, seed }),
    rotationSummary: buildGeneratedRotationSummary({ className, spec, boss, raid })
  };
}

function stableNumber(value) {
  let hash = 0;

  for (let i = 0; i < value.length; i += 1) {
    hash = ((hash << 5) - hash) + value.charCodeAt(i);
    hash |= 0;
  }

  return Math.abs(hash);
}

function baseDpsForClassSpec(className, spec) {
  const key = `${className}:${spec}`;
  const table = {
    "Mage:Fire": 1710,
    "Mage:Frost": 1390,
    "Mage:Arcane": 1510,
    "Warlock:Affliction": 1580,
    "Warlock:Demonology": 1495,
    "Warlock:Destruction": 1690,
    "Hunter:Beast Mastery": 1645,
    "Hunter:Marksmanship": 1515,
    "Hunter:Survival": 1435,
    "Rogue:Assassination": 1405,
    "Rogue:Combat": 1510,
    "Rogue:Subtlety": 1280,
    "Warrior:Arms": 1360,
    "Warrior:Fury": 1575,
    "Priest:Shadow": 1325,
    "Shaman:Elemental": 1450,
    "Shaman:Enhancement": 1505,
    "Druid:Balance": 1370,
    "Druid:Feral": 1460,
    "Paladin:Retribution": 1335
  };

  return table[key] || 1400;
}

function encounterDpsModifier(raid, boss) {
  if (raid === "Karazhan") {
    return boss === "Prince Malchezaar" || boss === "Nightbane" ? 0.86 : 0.78;
  }

  if (raid === "Magtheridon's Lair") {
    return 0.94;
  }

  if (raid === "Serpentshrine Cavern") {
    return boss === "Lady Vashj" ? 1.08 : 1.02;
  }

  if (raid === "Tempest Keep") {
    return boss === "Kael'thas Sunstrider" ? 1.1 : 1.03;
  }

  if (boss === "High King Maulgar") {
    return 0.88;
  }

  return 1;
}

function buildGeneratedLogs({ className, spec, p99, p100, averageSeconds, fastestSeconds, seed }) {
  const prefixes = ["Apex", "Parse", "Tempo", "Burst", "Clean"];

  return [0, 1, 2, 3, 4].map((index) => {
    const dps = index === 0
      ? p100
      : Math.max(p99 - (index * 31) - (seed % 17), Math.round(p99 * 0.94));

    return {
      player: `${prefixes[index]}${className.replace(/\s/g, "")}${index + 1}`,
      spec,
      dps,
      parse: index === 0 ? 100 : 99,
      killTime: formatSeconds(index === 0 ? fastestSeconds : averageSeconds + (index * 5)),
      reportCode: `mock${className}${spec}${seed}${index}`.replace(/[^a-zA-Z0-9]/g, ""),
      fightId: index + 1,
      reportUrl: `https://classic.warcraftlogs.com/reports/mock${seed}${index}#fight=${index + 1}`
    };
  });
}

function buildGeneratedRotationSummary({ className, spec, boss, raid }) {
  return {
    opener: `Mock fallback only: open with the standard ${spec} ${className} burst setup used in generated local data for ${boss}.`,
    cooldowns: `Mock fallback only: major cooldowns are generally stacked with the first clean burn window in ${raid}.`,
    priority: "Mock fallback only: prioritize high uptime, avoid dead globals, maintain required debuffs or self-buffs, and spend resources before capping.",
    notes: "Observed rotation pattern from top logs is not available in mock mode. Live ranking data replaces this fallback when the Node backend and Warcraft Logs credentials are active.",
    confidence: "mock"
  };
}

function formatSeconds(totalSeconds) {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function log(player, spec, dps, parse, killTime, reportCode, fightId) {
  return {
    player,
    spec,
    dps,
    parse,
    killTime,
    reportCode,
    fightId,
    reportUrl: `https://classic.warcraftlogs.com/reports/${reportCode}#fight=${fightId}`
  };
}

function recordKey(item) {
  return [
    item.gameVersion,
    item.raid,
    item.boss,
    item.className,
    item.spec
  ].join("||");
}

if (typeof window !== "undefined") {
  window.PARSE_SCOUT_MOCK_DATA = MOCK_PARSE_DATA;
  window.PARSE_SCOUT_RAID_BOSSES = RAID_BOSSES;
  window.PARSE_SCOUT_CLASS_SPECS = CLASS_SPECS;
  console.log("Mock data loaded", MOCK_PARSE_DATA.length);
}

if (typeof module !== "undefined") {
  module.exports = {
    MOCK_PARSE_DATA,
    RAID_BOSSES,
    CLASS_SPECS,
    GAME_VERSION
  };
}
