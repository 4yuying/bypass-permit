import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { renderScoreboardPng, renderScoreboardSvg } from "../src/card/scoreboard.mjs";

const assetsDir = resolve("assets");
mkdirSync(assetsDir, { recursive: true });
writeFileSync(join(assetsDir, "scorecard.png"), renderScoreboardPng());
writeFileSync(join(assetsDir, "scorecard.svg"), renderScoreboardSvg(), "utf8");
console.log("Generated scorecard.{png,svg} in", assetsDir);
