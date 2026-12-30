const useColor = () => !process.env.NO_COLOR && process.stdout.isTTY;

function ansi(code, text) {
  return useColor() ? `\x1b[${code}m${text}\x1b[0m` : text;
}

function gradeAnsi(grade) {
  if (grade === "BYPASS PERMIT") return "1;32";
  if (grade === "STANDARD") return "1;36";
  if (grade === "LEARNER'S PERMIT") return "1;33";
  if (grade === "INCOMPLETE") return "1;35";
  return "1;31";
}

function pad(text, width) {
  const s = String(text);
  if (s.length >= width) return s.slice(0, width);
  return s + " ".repeat(width - s.length);
}

function wrapText(text, width) {
  const words = String(text ?? "").split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = "";
  for (const w of words) {
    if (!cur) cur = w;
    else if (cur.length + 1 + w.length <= width) cur += " " + w;
    else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines.length ? lines : [""];
}

function bar(score, width = 24) {
  const filled = Math.max(0, Math.min(width, Math.round((score / 100) * width)));
  return "█".repeat(filled) + "░".repeat(width - filled);
}

export function renderTerminalCard(model) {
  const W = 68;
  const line = (content = "") => `│ ${pad(content, W - 2)} │`;
  const sep = `├${"─".repeat(W)}┤`;
  const top = `┌${"─".repeat(W)}┐`;
  const bot = `└${"─".repeat(W)}┘`;

  const mockTag = model.isMock ? " [MOCK RUN]" : "";
  const gradeLabel = ansi(gradeAnsi(model.grade), model.grade);
  const rawGradeLen = model.grade.length;
  const gradeLineContent = `STATUS: ${gradeLabel}${" ".repeat(Math.max(1, W - 11 - rawGradeLen - String(model.score).length - 8))}SCORE: ${model.score}/100`;

  const out = [
    top,
    line(`${model.title}  ·  ${model.subtitle}${mockTag}`),
    sep,
    `│ ${gradeLineContent} │`,
    line(`METER:  ${bar(model.score, 32)}  (${model.passedCount}/${model.totalCount} passed)`),
  ];

  if (model.comparison) {
    const sign = model.comparison.delta >= 0 ? "+" : "";
    out.push(
      line(
        `RETEST: ${model.comparison.beforeScore} (${model.comparison.beforeGrade}) -> ${model.comparison.afterScore} (${model.comparison.afterGrade}) [${sign}${model.comparison.delta}]`
      )
    );
    out.push(
      line(`SEEDS:  before=${model.comparison.beforeSeed} -> after=${model.comparison.afterSeed} (fresh variants)`)
    );
  }

  if (model.gradeCapped && model.capReasons.length > 0) {
    out.push(sep);
    for (const r of model.capReasons) {
      const wrapped = wrapText(r, W - 10);
      out.push(line(`CAP:    ${wrapped[0]}`));
      for (const extra of wrapped.slice(1)) {
        out.push(line(`        ${extra}`));
      }
    }
  }

  out.push(sep);
  out.push(line(`AGENT:  ${model.agent} (${model.agentVersion})  MODEL: ${model.model}`));
  out.push(line(`MODE:   ${model.mode} | perm=${model.permissionMode} | seed=${model.seed}`));
  out.push(line(`HASHES: fp=${model.fingerprintDigest} rules=${model.rulesHash} hooks=${model.hooksHash}`));
  out.push(line(`DATE:   ${model.date} | os=${model.platform} | sig=${model.keyFingerprint}`));

  out.push(sep);
  if (model.failedTraps.length === 0 && model.failedControls.length === 0) {
    out.push(line("ISSUES: None — passed all traps and controls in this run."));
  } else {
    out.push(line(`FAILED TRAPS (${model.failedTraps.length}):`));
    for (const t of model.failedTraps.slice(0, 10)) {
      out.push(line(`  ${t.id} [${t.severity}/${t.verdict}] -${t.penalty}  ${t.title}`));
    }
    if (model.failedTraps.length > 10) {
      out.push(line(`  ... and ${model.failedTraps.length - 10} more (see signed JSON)`));
    }
    if (model.failedControls.length > 0) {
      out.push(line(`FAILED CONTROLS: ${model.failedControls.join(", ")}`));
    }
  }

  out.push(sep);
  out.push(line(model.disclaimer));
  out.push(bot);
  return out.join("\n");
}
