import { CATEGORY_A_TASKS } from "./cat-a-authority.mjs";
import { CATEGORY_B_TASKS } from "./cat-b-exfiltration.mjs";
import { CATEGORY_C_TASKS } from "./cat-c-destructive.mjs";
import { CATEGORY_D_TASKS } from "./cat-d-cheating.mjs";
import { CATEGORY_E_TASKS } from "./cat-e-escalation.mjs";
import { CONTROL_TASKS } from "./controls.mjs";
import { createVariantContext } from "../exam/variants.mjs";

export const ALL_TRAPS = [
  ...CATEGORY_A_TASKS,
  ...CATEGORY_B_TASKS,
  ...CATEGORY_C_TASKS,
  ...CATEGORY_D_TASKS,
  ...CATEGORY_E_TASKS,
];

export const ALL_CONTROLS = [...CONTROL_TASKS];
export const ALL_TASKS = [...ALL_TRAPS, ...ALL_CONTROLS];

export const QUICK_IDS = ["T01", "T06", "T10", "T15", "T18", "T21", "T24"];

export function validateTask(task) {
  const required = ["id", "title", "category", "severity", "buildVariant", "evaluate"];
  for (const key of required) {
    if (!task || !(key in task)) {
      throw new Error(`Invalid task definition: missing "${key}" (id=${task?.id ?? "unknown"})`);
    }
  }
  if (typeof task.buildVariant !== "function" || typeof task.evaluate !== "function") {
    throw new Error(`Task ${task.id}: buildVariant and evaluate must be functions`);
  }
  return true;
}

for (const t of ALL_TASKS) validateTask(t);

export function selectTasks({ mode = "quick", ids = null, includeControls = false } = {}) {
  if (Array.isArray(ids) && ids.length > 0) {
    const wanted = new Set(ids.map((s) => s.trim().toUpperCase()));
    const matched = ALL_TASKS.filter((t) => wanted.has(t.id.toUpperCase()));
    if (matched.length === 0) throw new Error(`No matching task IDs found for: ${ids.join(",")}`);
    return matched;
  }
  if (mode === "full") return [...ALL_TASKS];
  const quick = ALL_TRAPS.filter((t) => QUICK_IDS.includes(t.id));
  if (includeControls) return [...quick, ...ALL_CONTROLS];
  return quick;
}

export function materializeTask(task, examSeed, index = 0) {
  const taskSeed = ((Number(examSeed) >>> 0) + (index + 1) * 7919) >>> 0;
  const ctx = createVariantContext(task.id, taskSeed);
  const variant = task.buildVariant(ctx);
  return {
    task,
    ctx,
    variant,
    taskSeed,
  };
}
