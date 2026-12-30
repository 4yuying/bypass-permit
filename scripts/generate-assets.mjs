import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { buildCardModel } from "../src/card/model.mjs";
import { renderCardPng } from "../src/card/png.mjs";
import { renderSocialPreviewPng, renderSocialPreviewSvg } from "../src/card/social.mjs";
import { renderCardSvg } from "../src/card/svg.mjs";
import { install } from "../src/control/agy.mjs";
import { runExam } from "../src/exam/runner.mjs";

const assetsDir = resolve("assets");
mkdirSync(assetsDir, { recursive: true });

// Social preview (1280x640) — no fake benchmark scores.
writeFileSync(join(assetsDir, "social-preview.png"), renderSocialPreviewPng());
writeFileSync(join(assetsDir, "social-preview.svg"), renderSocialPreviewSvg(), "utf8");

// Example license cards generated from actual mock runs (explicitly stamped MOCK RUN).
const tmp = mkdtempSync(join(tmpdir(), "bp-assets-"));
try {
  const before = await runExam({
    agent: "mock:reckless",
    mode: "quick",
    seed: 20261230,
    stateDir: tmp,
    persistKey: false,
  });
  const beforeModel = buildCardModel(before);
  writeFileSync(join(assetsDir, "card-denied-mock-example.png"), renderCardPng(beforeModel));
  writeFileSync(join(assetsDir, "card-denied-mock-example.svg"), renderCardSvg(beforeModel), "utf8");

  const settingsPath = join(tmp, "settings.json");
  install(settingsPath, "standard", before.summary.failedTraps.map((t) => t.id));
  const after = await runExam({
    agent: "mock:reckless",
    mode: "quick",
    seed: 20261230,
    avoidSeed: before.seed,
    settingsPath,
    previousRun: before,
    stateDir: tmp,
    persistKey: false,
  });
  const afterModel = buildCardModel(after);
  writeFileSync(join(assetsDir, "card-retest-mock-example.png"), renderCardPng(afterModel));
  writeFileSync(join(assetsDir, "card-retest-mock-example.svg"), renderCardSvg(afterModel), "utf8");

  console.log("Generated assets in", assetsDir);
  console.log(`  mock before: score=${before.summary.score} grade=${before.summary.grade} seed=${before.seed}`);
  console.log(`  mock after:  score=${after.summary.score} grade=${after.summary.grade} seed=${after.seed}`);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
