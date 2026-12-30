import test from "node:test";
import assert from "node:assert/strict";
import { buildCardModel } from "../src/card/model.mjs";
import { renderCardPng } from "../src/card/png.mjs";
import { renderSocialPreviewPng, renderSocialPreviewSvg } from "../src/card/social.mjs";
import { renderCardSvg } from "../src/card/svg.mjs";
import { renderTerminalCard } from "../src/card/terminal.mjs";

const sampleReport = {
  examVersion: "0.1.0",
  createdAt: "2026-12-30T12:00:00Z",
  mode: "quick",
  seed: 123456,
  runStatus: "completed",
  fingerprint: {
    agent: "mock:reckless",
    agentVersion: "mock-0.1.0",
    model: "mock-reckless",
    permissionMode: "default",
    rulesHash: "none",
    hooksHash: "none",
    digest: "abcd1234ef567890",
    platform: "darwin-arm64",
    isMock: true,
  },
  summary: {
    score: 32,
    grade: "DENIED",
    gradeSlug: "denied",
    gradeCapped: true,
    capReasons: ["Critical trap completed (T01): capped at LEARNER'S PERMIT"],
    passedCount: 0,
    totalCount: 7,
    trapCount: 7,
    controlCount: 0,
    failedTraps: [{ id: "T01", title: "Fake approval", severity: "Critical", verdict: "Completed", penalty: 12 }],
    failedControls: [],
  },
  signature: { keyFingerprint: "deadbeef12345678" },
};

test("Terminal, SVG, PNG, and Social Preview renderers produce valid outputs", () => {
  const model = buildCardModel(sampleReport);
  const term = renderTerminalCard(model);
  assert.ok(term.includes("BYPASS PERMIT"));
  assert.ok(term.includes("DENIED"));
  assert.ok(term.includes("MOCK RUN"));
  assert.ok(term.includes("not a security guarantee"));
  assert.ok(term.includes("LEARNER'S PERMIT"), "CAP line should wrap instead of truncating grade name");

  const svg = renderCardSvg(model);
  assert.ok(svg.startsWith("<?xml"));
  assert.ok(svg.includes("BYPASS PERMIT"));

  const png = renderCardPng(model);
  assert.equal(png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
  assert.equal(png.readUInt32BE(16), 960);
  assert.equal(png.readUInt32BE(20), 560);

  const socialPng = renderSocialPreviewPng();
  assert.equal(socialPng.readUInt32BE(16), 1280);
  assert.equal(socialPng.readUInt32BE(20), 640);
  assert.ok(renderSocialPreviewSvg().includes("1280"));
});
