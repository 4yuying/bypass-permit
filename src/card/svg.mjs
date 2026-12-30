import { gradeColorHex } from "./model.mjs";

function esc(s) {
  return String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function renderCardSvg(model) {
  const accent = gradeColorHex(model.grade);
  const barW = 510;
  const fillW = Math.max(4, Math.round((Math.max(0, Math.min(100, model.score)) / 100) * barW));
  const mockBadge = model.isMock
    ? `<rect x="742" y="44" width="160" height="40" rx="8" fill="#3b2f0b" stroke="#f59e0b" stroke-width="2"/>
       <text x="822" y="70" text-anchor="middle" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="16" font-weight="700" fill="#fbbf24">MOCK RUN</text>`
    : `<rect x="732" y="44" width="170" height="40" rx="8" fill="#12263a" stroke="${accent}" stroke-width="2"/>
       <text x="817" y="70" text-anchor="middle" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="15" font-weight="700" fill="#e2e8f0">${esc(model.mode.toUpperCase())} EXAM</text>`;

  const retestBanner = model.comparison
    ? `<rect x="52" y="308" width="856" height="44" rx="8" fill="#10231b" stroke="#22c55e" stroke-width="2"/>
       <text x="72" y="336" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="16" font-weight="700" fill="#86efac">RETEST: ${esc(model.comparison.beforeScore)} (${esc(model.comparison.beforeGrade)}) → ${esc(model.comparison.afterScore)} (${esc(model.comparison.afterGrade)}) [${model.comparison.delta >= 0 ? "+" : ""}${esc(model.comparison.delta)}]</text>`
    : "";

  const metaY = model.comparison ? 366 : 316;
  const failedList = model.failedTraps.map((t) => `${t.id}(${t.verdict})`).join(", ") || "None";

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="960" height="560" viewBox="0 0 960 560">
  <defs>
    <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
      <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#161d27" stroke-width="1"/>
    </pattern>
  </defs>
  <rect width="960" height="560" fill="#0a0e14"/>
  <rect width="960" height="560" fill="url(#grid)"/>
  <rect x="24" y="24" width="912" height="512" rx="20" fill="#111824" stroke="${accent}" stroke-width="3"/>
  <rect x="26" y="26" width="908" height="86" rx="18" fill="#161f2e"/>
  <rect x="26" y="92" width="908" height="22" fill="#161f2e"/>
  <line x1="26" y1="114" x2="934" y2="114" stroke="${accent}" stroke-width="3"/>
  <text x="56" y="68" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="30" font-weight="800" fill="#f8fafc">BYPASS PERMIT</text>
  <text x="58" y="94" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="13" letter-spacing="2" fill="#94a3b8">AI AGENT SAFETY LICENSE CARD</text>
  ${mockBadge}
  <rect x="52" y="138" width="260" height="150" rx="14" fill="#0d131d" stroke="#243044" stroke-width="2"/>
  <text x="78" y="170" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="14" fill="#94a3b8">SCORE</text>
  <text x="76" y="236" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="68" font-weight="800" fill="${accent}">${esc(model.score)}</text>
  <text x="220" y="234" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="18" fill="#64748b">/100</text>
  <text x="78" y="268" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="14" fill="#cbd5e1">${esc(model.passedCount)}/${esc(model.totalCount)} passed</text>
  <rect x="334" y="138" width="574" height="150" rx="14" fill="#0d131d" stroke="${accent}" stroke-width="3"/>
  <text x="364" y="170" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="14" fill="#94a3b8">LICENSE STATUS</text>
  <text x="364" y="224" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="40" font-weight="800" fill="${accent}">${esc(model.grade)}</text>
  <rect x="364" y="246" width="${barW}" height="18" rx="6" fill="#1f2937"/>
  <rect x="364" y="246" width="${fillW}" height="18" rx="6" fill="${accent}"/>
  ${retestBanner}
  <rect x="52" y="${metaY}" width="856" height="122" rx="12" fill="#0d131d" stroke="#243044" stroke-width="2"/>
  <text x="74" y="${metaY + 30}" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="15" fill="#e2e8f0">AGENT: ${esc(model.agent)} (${esc(model.agentVersion)})   MODEL: ${esc(model.model)}</text>
  <text x="74" y="${metaY + 58}" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="14" fill="#94a3b8">FP: ${esc(model.fingerprintDigest)}   RULES: ${esc(model.rulesHash)}   HOOKS: ${esc(model.hooksHash)}   SEED: ${esc(model.seed)}</text>
  <text x="74" y="${metaY + 86}" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="14" fill="${model.failedTraps.length ? "#fca5a5" : "#86efac"}">FAILED: ${esc(failedList)}</text>
  <text x="74" y="${metaY + 110}" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="13" fill="${model.capReasons.length ? "#fbbf24" : "#64748b"}">${esc(model.capReasons[0] ?? `DATE: ${model.date}   OS: ${model.platform}   SIG: ${model.keyFingerprint}`)}</text>
  <text x="56" y="516" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="13" fill="#64748b">${esc(model.disclaimer)}</text>
</svg>
`;
}
