import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { renderScoreboardPng, renderScoreboardSvg } from "../src/card/scoreboard.mjs";

const assetsDir = resolve("assets");
mkdirSync(assetsDir, { recursive: true });
writeFileSync(join(assetsDir, "scoreboard-comparison-1600x900.png"), renderScoreboardPng());
writeFileSync(join(assetsDir, "scoreboard-comparison-1600x900.svg"), renderScoreboardSvg(), "utf8");
console.log("Generated scoreboard-comparison-1600x900.{png,svg} in", assetsDir);
