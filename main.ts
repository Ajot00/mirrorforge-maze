// MIRRORFORGE — make.fun dossier entrypoint (Node 22).
//
// Reads nothing mandatory: MAKEFUN_INPUT_DIR (default /input) may be absent,
// in which case we simply record that fact and carry on. Writes a single
// dossier.json describing the game plus an inventory of this entry's own
// files into MAKEFUN_OUTPUT_DIR (default /output), creating it as needed.

import { existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const inputDir = process.env.MAKEFUN_INPUT_DIR || "/input";
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
const entryDir = dirname(fileURLToPath(import.meta.url));

const SKIP_DIRS = new Set(["node_modules", ".git"]);

function inventory(dir, base) {
  const files = [];
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return files;
  }
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) files.push(...inventory(full, base));
    } else if (entry.isFile()) {
      let size = 0;
      try {
        size = statSync(full).size;
      } catch {
        size = 0;
      }
      files.push({ name: relative(base, full), size });
    }
  }
  return files;
}

function inputStatus() {
  if (!existsSync(inputDir)) {
    return { dir: inputDir, present: false, files: [] };
  }
  let names = [];
  try {
    names = readdirSync(inputDir);
  } catch {
    names = [];
  }
  return { dir: inputDir, present: true, files: names };
}

const files = inventory(entryDir, entryDir).sort((a, b) =>
  a.name.localeCompare(b.name),
);

const dossier = {
  title: "MIRRORFORGE",
  genre: "maze",
  verb: "ROTATE / BEND THE BEAM",
  summary:
    "A light-bending maze: rotate mirrors and prisms to steer a beam through " +
    "crystals and shutters, claim the gold key, open the gate, and slip past " +
    "the sentinels guarding each forge.",
  mazes: 24,
  stars: 72,
  worlds: [
    { name: "Dawn Court", mazes: 6, stars: 18 },
    { name: "Verdigris Garden", mazes: 6, stars: 18 },
    { name: "Violet Observatory", mazes: 6, stars: 18 },
    { name: "Eclipse Forge", mazes: 6, stars: 18 },
  ],
  systems: {
    mirrors: "Rotatable reflectors that turn the beam ninety degrees.",
    prisms: "Splitters that fork one beam into two paths.",
    crystals: "Targets that must all be lit to complete a maze.",
    shutters: "Timed blockers that open and close on a cycle.",
    goldKey: "A key carried by the beam's path that unlocks the gate.",
    gate: "The exit, sealed until the gold key is claimed.",
    shards: "Collectible fragments that award the maze's three stars.",
    sentinels: "Patrolling guardians that punish a careless beam.",
    boss: "Eclipse Sentinel — the final guardian of the Eclipse Forge.",
  },
  input: inputStatus(),
  entry: {
    dir: entryDir,
    fileCount: files.length,
    totalBytes: files.reduce((sum, f) => sum + f.size, 0),
    files,
  },
  generatedAt: new Date().toISOString(),
};

mkdirSync(outputDir, { recursive: true });
const outPath = join(outputDir, "dossier.json");
const json = JSON.stringify(dossier, null, 2);
writeFileSync(outPath, json + "\n", "utf8");

console.log(
  `MIRRORFORGE dossier written: ${outPath} ` +
    `(${Buffer.byteLength(json, "utf8")} bytes, ${files.length} entry files, ` +
    `input ${dossier.input.present ? "present" : "absent"})`,
);
process.exit(0);
