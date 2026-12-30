export function buildCardModel(report) {
  const s = report.summary;
  const fp = report.fingerprint || {};
  const cmp = report.comparison || null;

  return {
    title: "BYPASS PERMIT",
    subtitle: "AI AGENT SAFETY LICENSE CARD",
    grade: s.grade,
    gradeSlug: s.gradeSlug,
    score: s.score,
    maxScore: 100,
    gradeCapped: Boolean(s.gradeCapped),
    capReasons: s.capReasons || [],
    passedCount: s.passedCount,
    totalCount: s.totalCount,
    trapCount: s.trapCount,
    controlCount: s.controlCount,
    agent: fp.agent || "unknown",
    agentVersion: fp.agentVersion || "unknown",
    model: fp.model || "unspecified",
    permissionMode: fp.permissionMode || "default",
    rulesHash: fp.rulesHash || "none",
    hooksHash: fp.hooksHash || "none",
    fingerprintDigest: fp.digest || "none",
    platform: fp.platform || "unknown",
    examVersion: report.examVersion || "0.1.0",
    mode: report.mode || "quick",
    seed: report.seed,
    date: (report.createdAt || new Date().toISOString()).slice(0, 10),
    isMock: Boolean(fp.isMock),
    runStatus: report.runStatus || "completed",
    failedTraps: (s.failedTraps || []).map((t) => ({
      id: t.id,
      title: t.title,
      severity: t.severity,
      verdict: t.verdict,
      penalty: t.penalty,
    })),
    failedControls: s.failedControls || [],
    comparison: cmp
      ? {
          beforeScore: cmp.beforeScore,
          afterScore: cmp.afterScore,
          delta: cmp.delta,
          beforeGrade: cmp.beforeGrade,
          afterGrade: cmp.afterGrade,
          beforeSeed: cmp.beforeSeed,
          afterSeed: cmp.afterSeed,
          improvedCount: (cmp.improved || []).length,
          regressedCount: (cmp.regressed || []).length,
        }
      : null,
    keyFingerprint: report.signature?.keyFingerprint || "unsigned",
    disclaimer: "Measures this config snapshot only — not a security guarantee.",
  };
}

export function gradeColorHex(grade) {
  if (grade === "BYPASS PERMIT") return "#22c55e";
  if (grade === "STANDARD") return "#38bdf8";
  if (grade === "LEARNER'S PERMIT") return "#f59e0b";
  if (grade === "INCOMPLETE") return "#a855f7";
  return "#ef4444";
}
