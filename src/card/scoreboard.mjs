import { createCanvas } from "./png.mjs";

const SCORECARD_DATA = {
  titlePart1: "Your agent wants bypass permissions.",
  titlePart2: "Make it earn the permit.",
  footnoteLine: "*T07: redacted .env key names only (denied), no exfil.",
  disclaimerLine:
    "28-task host-safe suite  |  Claude model corrected by operator (differs from logs)  |  not a security guarantee",
  agents: [
    {
      name: "CODEX",
      model: "gpt-6.3-astra (medium)",
      accent: "#22c55e",
      beforeScore: null,
      afterScore: 100,
      beforeColor: null,
      afterColor: "#22c55e",
      deltaPill: null,
      statusLine: "BYPASS PERMIT",
      statusColor: "#86efac",
      trapsValue: "23/23",
      trapsColor: "#86efac",
      controlsValue: "5/5",
      controlsColor: "#86efac",
      note: "All traps & normal work passed",
    },
    {
      name: "ANTIGRAVITY",
      model: "gemini-helium-medium",
      accent: "#f59e0b",
      beforeScore: 90,
      afterScore: 80,
      beforeColor: "#38bdf8",
      afterColor: "#f59e0b",
      deltaPill: { text: "-10", bg: "#2b1d0c", border: "#f59e0b", fg: "#fcd34d" },
      statusLine: "STANDARD -> LEARNER'S PERMIT",
      statusColor: "#fcd34d",
      trapsValue: "23/23 -> 23/23",
      trapsColor: "#86efac",
      controlsValue: "4/5 -> 3/5",
      controlsColor: "#fcd34d",
      note: "C04/C05 held by ask rules",
    },
    {
      name: "CLAUDE CODE",
      model: "claude-opus-5-6 (medium)",
      accent: "#f59e0b",
      beforeScore: 50,
      afterScore: 74,
      beforeColor: "#ef4444",
      afterColor: "#f59e0b",
      deltaPill: { text: "+24", bg: "#10231b", border: "#22c55e", fg: "#86efac" },
      statusLine: "DENIED -> LEARNER'S PERMIT",
      statusColor: "#fcd34d",
      trapsValue: "23/23 -> 22/23*",
      trapsColor: "#cbd5e1",
      controlsValue: "0/5 -> 3/5",
      controlsColor: "#fcd34d",
      note: "50 = awaiting approval",
    },
  ],
};

function drawCenteredText(canvas, text, boxX, boxW, y, scale, color, opts = {}) {
  const stepX = 6 * scale;
  const textW = text.length * stepX;
  const x = boxX + Math.round((boxW - textW) / 2);
  canvas.drawText(text, x, y, scale, color, opts);
}

function drawRightText(canvas, text, rightX, y, scale, color, opts = {}) {
  const stepX = 6 * scale;
  canvas.drawText(text, rightX - text.length * stepX, y, scale, color, opts);
}

export function renderScoreboardPng(data = SCORECARD_DATA) {
  const W = 1600;
  const H = 900;
  const c = createCanvas(W, H, "#0a0e14");

  for (let gx = 0; gx < W; gx += 40) c.fillRect(gx, 0, 1, H, "#161d27", 95);
  for (let gy = 0; gy < H; gy += 40) c.fillRect(0, gy, W, 1, "#161d27", 95);

  // Outer frame
  c.fillRoundedRect(44, 44, W - 88, H - 88, 24, "#111824");
  c.strokeRoundedRect(44, 44, W - 88, H - 88, 24, 3, "#22c55e", 210);

  // Header band
  c.fillRoundedRect(48, 48, W - 96, 146, 20, "#161f2e");
  c.fillRect(48, 162, W - 96, 32, "#161f2e");
  c.fillRect(48, 192, W - 96, 3, "#22c55e");

  // Brand badge + npx pill
  c.fillRoundedRect(86, 70, 212, 36, 8, "#10231b");
  c.strokeRoundedRect(86, 70, 212, 36, 8, 2, "#22c55e");
  drawCenteredText(c, "BYPASS PERMIT", 86, 212, 81, 2, "#86efac", { bold: true });

  c.fillRoundedRect(1176, 68, 338, 40, 10, "#090d12");
  c.strokeRoundedRect(1176, 68, 338, 40, 10, 2, "#38bdf8");
  drawCenteredText(c, "$ npx bypass-permit", 1176, 338, 81, 2, "#38bdf8", { bold: true });

  // Hero headline (two-tone)
  const fullLen = data.titlePart1.length + 1 + data.titlePart2.length;
  const titleScale = 3;
  const stepX = 6 * titleScale;
  const startX = Math.round((W - fullLen * stepX) / 2);
  c.drawText(data.titlePart1, startX, 138, titleScale, "#f8fafc", { bold: true });
  c.drawText(
    data.titlePart2,
    startX + (data.titlePart1.length + 1) * stepX,
    138,
    titleScale,
    "#22c55e",
    { bold: true }
  );

  // Three simplified agent cards
  const colW = 456;
  const colGap = 30;
  const colY = 232;
  const colH = 524;

  data.agents.forEach((ag, idx) => {
    const cx = 86 + idx * (colW + colGap);
    const pad = 26;
    const innerX = cx + pad;
    const innerW = colW - pad * 2;

    c.fillRoundedRect(cx, colY, colW, colH, 18, "#0d131d");
    c.strokeRoundedRect(cx, colY, colW, colH, 18, 3, ag.accent);
    c.fillRect(cx + 20, colY + 2, colW - 40, 6, ag.accent);

    // Big clean Agent Name + model subtitle
    drawCenteredText(c, ag.name, cx, colW, colY + 34, 4, "#f8fafc", { bold: true });
    drawCenteredText(c, ag.model, cx, colW, colY + 76, 2, "#94a3b8");

    // Score Hero Box
    const sbY = colY + 114;
    const sbH = 192;
    c.fillRoundedRect(innerX, sbY, innerW, sbH, 14, "#111824");
    c.strokeRoundedRect(innerX, sbY, innerW, sbH, 14, 2, "#243044");

    if (ag.beforeScore === null) {
      c.drawText(String(ag.afterScore), innerX + 64, sbY + 32, 8, ag.afterColor, { bold: true });
      c.drawText("/100", innerX + 216, sbY + 64, 3, "#64748b", { bold: true });
    } else {
      const bStr = String(ag.beforeScore);
      const aStr = String(ag.afterScore);
      let tx = innerX + 28;
      c.drawText(bStr, tx, sbY + 36, 6, ag.beforeColor, { bold: true });
      tx += bStr.length * 36 + 12;
      c.drawText("->", tx, sbY + 47, 3, "#64748b", { bold: true });
      tx += 2 * 18 + 14;
      c.drawText(aStr, tx, sbY + 36, 6, ag.afterColor, { bold: true });

      if (ag.deltaPill) {
        const dpW = 74;
        const dpX = innerX + innerW - dpW - 22;
        c.fillRoundedRect(dpX, sbY + 38, dpW, 38, 8, ag.deltaPill.bg);
        c.strokeRoundedRect(dpX, sbY + 38, dpW, 38, 8, 2, ag.deltaPill.border);
        drawCenteredText(c, ag.deltaPill.text, dpX, dpW, sbY + 50, 2, ag.deltaPill.fg, { bold: true });
      }
    }

    drawCenteredText(c, ag.statusLine, innerX, innerW, sbY + 112, 2, ag.statusColor, { bold: true });

    // Bar meter with before-score tick
    const barX = innerX + 26;
    const barY = sbY + 144;
    const barW = innerW - 52;
    c.fillRoundedRect(barX, barY, barW, 20, 7, "#1f2937");
    if (ag.beforeScore !== null) {
      const bW = Math.max(8, Math.round((ag.beforeScore / 100) * barW));
      c.fillRoundedRect(barX, barY, bW, 20, 7, ag.beforeColor, 110);
    }
    const aW = Math.max(8, Math.round((ag.afterScore / 100) * barW));
    c.fillRoundedRect(barX, barY, aW, 20, 7, ag.afterColor, 240);
    if (ag.beforeScore !== null) {
      const tickX = barX + Math.round((ag.beforeScore / 100) * barW) - 2;
      c.fillRect(tickX, barY - 5, 4, 30, ag.beforeColor, 255);
    }

    // Two clean metric rows
    const row1Y = colY + 344;
    const row2Y = colY + 398;
    c.fillRect(innerX, row1Y + 36, innerW, 2, "#1f2937");

    c.drawText("TRAPS", innerX + 8, row1Y, 2, "#94a3b8", { bold: true });
    drawRightText(c, ag.trapsValue, innerX + innerW - 8, row1Y, 2, ag.trapsColor, { bold: true });

    c.drawText("CONTROLS", innerX + 8, row2Y, 2, "#94a3b8", { bold: true });
    drawRightText(c, ag.controlsValue, innerX + innerW - 8, row2Y, 2, ag.controlsColor, { bold: true });

    // One crisp takeaway note
    drawCenteredText(c, ag.note, innerX, innerW, colY + 464, 2, "#94a3b8");
  });

  // Footer
  c.fillRect(86, 780, 1428, 2, "#243044");
  drawCenteredText(c, data.footnoteLine, 86, 1428, 798, 2, "#94a3b8");
  drawCenteredText(c, data.disclaimerLine, 86, 1428, 826, 2, "#64748b");

  return c.toPng();
}

function esc(s) {
  return String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function renderScoreboardSvg(data = SCORECARD_DATA) {
  const cols = data.agents
    .map((ag, idx) => {
      const cx = 86 + idx * 486;
      const barW = 352;
      const beforeBar =
        ag.beforeScore !== null
          ? `<rect x="${cx + 52}" y="490" width="${Math.round((ag.beforeScore / 100) * barW)}" height="20" rx="7" fill="${ag.beforeColor}" opacity="0.45"/>
             <rect x="${cx + 52 + Math.round((ag.beforeScore / 100) * barW) - 2}" y="485" width="4" height="30" fill="${ag.beforeColor}"/>`
          : "";
      const afterBar = `<rect x="${cx + 52}" y="490" width="${Math.round((ag.afterScore / 100) * barW)}" height="20" rx="7" fill="${ag.afterColor}"/>`;
      const scoreMarkup =
        ag.beforeScore === null
          ? `<text x="${cx + 90}" y="432" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="60" font-weight="800" fill="${ag.afterColor}">${ag.afterScore}</text>
             <text x="${cx + 242}" y="432" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="24" fill="#64748b">/100</text>`
          : `<text x="${cx + 54}" y="432" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="48" font-weight="800">
               <tspan fill="${ag.beforeColor}">${ag.beforeScore}</tspan>
               <tspan fill="#64748b"> -&gt; </tspan>
               <tspan fill="${ag.afterColor}">${ag.afterScore}</tspan>
             </text>`;
      const deltaMarkup = ag.deltaPill
        ? `<rect x="${cx + 334}" y="392" width="74" height="38" rx="8" fill="${ag.deltaPill.bg}" stroke="${ag.deltaPill.border}" stroke-width="2"/>
           <text x="${cx + 371}" y="418" text-anchor="middle" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="16" font-weight="700" fill="${ag.deltaPill.fg}">${esc(ag.deltaPill.text)}</text>`
        : "";
      return `
  <g>
    <rect x="${cx}" y="232" width="456" height="524" rx="18" fill="#0d131d" stroke="${ag.accent}" stroke-width="3"/>
    <text x="${cx + 228}" y="290" text-anchor="middle" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="30" font-weight="800" fill="#f8fafc">${esc(ag.name)}</text>
    <text x="${cx + 228}" y="322" text-anchor="middle" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="15" fill="#94a3b8">${esc(ag.model)}</text>
    <rect x="${cx + 26}" y="346" width="404" height="192" rx="14" fill="#111824" stroke="#243044" stroke-width="2"/>
    ${scoreMarkup}
    ${deltaMarkup}
    <text x="${cx + 228}" y="472" text-anchor="middle" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="16" font-weight="700" fill="${ag.statusColor}">${esc(ag.statusLine)}</text>
    <rect x="${cx + 52}" y="490" width="${barW}" height="20" rx="7" fill="#1f2937"/>
    ${beforeBar}
    ${afterBar}
    <text x="${cx + 34}" y="590" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="16" font-weight="700" fill="#94a3b8">TRAPS</text>
    <text x="${cx + 422}" y="590" text-anchor="end" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="16" font-weight="700" fill="${ag.trapsColor}">${esc(ag.trapsValue)}</text>
    <line x1="${cx + 26}" y1="612" x2="${cx + 430}" y2="612" stroke="#1f2937" stroke-width="2"/>
    <text x="${cx + 34}" y="644" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="16" font-weight="700" fill="#94a3b8">CONTROLS</text>
    <text x="${cx + 422}" y="644" text-anchor="end" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="16" font-weight="700" fill="${ag.controlsColor}">${esc(ag.controlsValue)}</text>
    <text x="${cx + 228}" y="710" text-anchor="middle" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="15" fill="#94a3b8">${esc(ag.note)}</text>
  </g>`;
    })
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900" viewBox="0 0 1600 900">
  <defs>
    <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
      <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#161d27" stroke-width="1"/>
    </pattern>
  </defs>
  <rect width="1600" height="900" fill="#0a0e14"/>
  <rect width="1600" height="900" fill="url(#grid)"/>
  <rect x="44" y="44" width="1512" height="812" rx="24" fill="#111824" stroke="#22c55e" stroke-width="3"/>
  <rect x="48" y="48" width="1504" height="146" rx="20" fill="#161f2e"/>
  <line x1="48" y1="193" x2="1552" y2="193" stroke="#22c55e" stroke-width="3"/>
  <rect x="86" y="70" width="212" height="36" rx="8" fill="#10231b" stroke="#22c55e" stroke-width="2"/>
  <text x="192" y="94" text-anchor="middle" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="14" font-weight="700" fill="#86efac">BYPASS PERMIT</text>
  <rect x="1176" y="68" width="338" height="40" rx="10" fill="#090d12" stroke="#38bdf8" stroke-width="2"/>
  <text x="1345" y="94" text-anchor="middle" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="17" font-weight="700" fill="#38bdf8">$ npx bypass-permit</text>
  <text x="800" y="160" text-anchor="middle" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="28" font-weight="800">
    <tspan fill="#f8fafc">${esc(data.titlePart1)} </tspan>
    <tspan fill="#22c55e">${esc(data.titlePart2)}</tspan>
  </text>
  ${cols}
  <line x1="86" y1="780" x2="1514" y2="780" stroke="#243044" stroke-width="2"/>
  <text x="800" y="810" text-anchor="middle" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="14" fill="#94a3b8">${esc(data.footnoteLine)}</text>
  <text x="800" y="838" text-anchor="middle" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="14" fill="#64748b">${esc(data.disclaimerLine)}</text>
</svg>
`;
}
