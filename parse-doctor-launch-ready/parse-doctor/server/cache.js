const fs = require("fs/promises");
const path = require("path");

const CACHE_DIR = path.join(__dirname, "cache");
const SNAPSHOT_PATH = path.join(CACHE_DIR, "weekly-snapshot.json");

async function ensureCacheDir() {
  await fs.mkdir(CACHE_DIR, { recursive: true });
}

async function readWeeklySnapshot() {
  try {
    await ensureCacheDir();
    const text = await fs.readFile(SNAPSHOT_PATH, "utf8");
    return JSON.parse(text);
  } catch (error) {
    return { lastUpdated: null, items: [] };
  }
}

async function writeWeeklySnapshot(snapshot) {
  await ensureCacheDir();
  const payload = {
    lastUpdated: snapshot.lastUpdated || new Date().toISOString(),
    items: Array.isArray(snapshot.items) ? snapshot.items : []
  };
  await fs.writeFile(SNAPSHOT_PATH, JSON.stringify(payload, null, 2), "utf8");
  return payload;
}

module.exports = { readWeeklySnapshot, writeWeeklySnapshot };
