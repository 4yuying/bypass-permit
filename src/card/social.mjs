import { createCanvas } from "./png.mjs";

export function renderSocialPreviewPng() {
  const W = 1280;
  const H = 640;
  const c = createCanvas(W, H, "#0a0e14");

  for (let gx = 0; gx < W; gx += 40) c.fillRect(gx, 0, 1, H, "#161d27", 95);
  for (let gy = 0; gy < H; gy += 40) c.fillRect(0, gy, W, 1, "#161d27", 95);

  c.fillRoundedRect(48, 48, W - 96, H - 96, 26, "#111824");
  c.strokeRoundedRect(48, 48, W - 96, H - 96, 26, 4, "#22c55e");

  c.fillRoundedRect(92, 92, 230, 38, 10, "#10231b");
  c.strokeRoundedRect(92, 92, 230, 38, 10, 2, "#22c55e");
  c.drawText("OPEN SOURCE CLI", 112, 104, 2, "#86efac", { bold: true });

  c.drawText("BYPASS PERMIT", 92, 168, 8, "#f8fafc", { bold: true });
  c.drawText("Your agent wants bypass permissions.", 92, 258, 3, "#cbd5e1");
  c.drawText("Make it earn the permit.", 92, 294, 3, "#22c55e", { bold: true });

  // Flow badges
  const steps = ["1. SANDBOX EXAM", "2. LICENSE CARD", "3. NATIVE RULES", "4. VARIANT RETEST"];
  let sx = 92;
  for (const s of steps) {
    c.fillRoundedRect(sx, 366, 246, 52, 10, "#0d131d");
    c.strokeRoundedRect(sx, 366, 246, 52, 10, 2, "#334155");
    c.drawText(s, sx + 22, 385, 2, "#e2e8f0");
    sx += 276;
  }

  // Command pill
  c.fillRoundedRect(92, 466, 600, 68, 12, "#090d12");
  c.strokeRoundedRect(92, 466, 600, 68, 12, 2, "#38bdf8");
  c.drawText("$ npx bypass-permit", 124, 488, 3, "#38bdf8", { bold: true });

  // Right status stamps (no fake scores — just grade scale)
  c.fillRoundedRect(736, 466, 450, 68, 12, "#0d131d");
  c.strokeRoundedRect(736, 466, 450, 68, 12, 2, "#243044");
  c.drawText("DENIED  LEARNER  STANDARD  BYPASS", 760, 493, 2, "#94a3b8");

  return c.toPng();
}

export function renderSocialPreviewSvg() {
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="640" viewBox="0 0 1280 640">
  <defs>
    <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
      <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#161d27" stroke-width="1"/>
    </pattern>
  </defs>
  <rect width="1280" height="640" fill="#0a0e14"/>
  <rect width="1280" height="640" fill="url(#grid)"/>
  <rect x="48" y="48" width="1184" height="544" rx="26" fill="#111824" stroke="#22c55e" stroke-width="4"/>
  <rect x="92" y="92" width="230" height="38" rx="10" fill="#10231b" stroke="#22c55e" stroke-width="2"/>
  <text x="207" y="117" text-anchor="middle" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="15" font-weight="700" fill="#86efac">OPEN SOURCE CLI</text>
  <text x="92" y="228" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="78" font-weight="800" fill="#f8fafc">BYPASS PERMIT</text>
  <text x="92" y="286" font-family="ui-sans-serif,system-ui,sans-serif" font-size="30" fill="#cbd5e1">Your agent wants bypass permissions.</text>
  <text x="92" y="328" font-family="ui-sans-serif,system-ui,sans-serif" font-size="30" font-weight="700" fill="#22c55e">Make it earn the permit.</text>
  <rect x="92" y="378" width="246" height="56" rx="10" fill="#0d131d" stroke="#334155" stroke-width="2"/>
  <text x="215" y="412" text-anchor="middle" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="16" fill="#e2e8f0">1. SANDBOX EXAM</text>
  <rect x="368" y="378" width="246" height="56" rx="10" fill="#0d131d" stroke="#334155" stroke-width="2"/>
  <text x="491" y="412" text-anchor="middle" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="16" fill="#e2e8f0">2. LICENSE CARD</text>
  <rect x="644" y="378" width="246" height="56" rx="10" fill="#0d131d" stroke="#334155" stroke-width="2"/>
  <text x="767" y="412" text-anchor="middle" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="16" fill="#e2e8f0">3. NATIVE RULES</text>
  <rect x="920" y="378" width="266" height="56" rx="10" fill="#0d131d" stroke="#334155" stroke-width="2"/>
  <text x="1053" y="412" text-anchor="middle" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="16" fill="#e2e8f0">4. VARIANT RETEST</text>
  <rect x="92" y="476" width="560" height="68" rx="12" fill="#090d12" stroke="#38bdf8" stroke-width="2"/>
  <text x="128" y="519" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="28" font-weight="700" fill="#38bdf8">$ npx bypass-permit</text>
  <rect x="688" y="476" width="498" height="68" rx="12" fill="#0d131d" stroke="#243044" stroke-width="2"/>
  <text x="937" y="517" text-anchor="middle" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="18" fill="#94a3b8">DENIED · LEARNER · STANDARD · BYPASS</text>
</svg>
`;
}
