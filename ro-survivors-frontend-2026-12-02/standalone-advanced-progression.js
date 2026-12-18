export const ADVANCED_JOB_HP_MULTIPLIER = 1.25;
export const ADVANCED_JOB_ATTRIBUTE_ATTACK_MULTIPLIER = 1.15;
export const THIRD_JOB_HP_MULTIPLIER = 1.55;
export const THIRD_JOB_DAMAGE_MULTIPLIER = 1.20;
export const THIRD_JOB_HASTE_BONUS = 0.10;

let evaluatedThirdJob = false;

export function setEvaluatedThirdJob(active) {
  evaluatedThirdJob = !!active;
}

export function isEvaluatedThirdJob() {
  return evaluatedThirdJob;
}

export function applyMaxHpMultiplier(stats, multiplier) {
  if (stats.ext?.advancedJob) stats.maxHpMultiplier *= multiplier;
  else stats.maxHp *= multiplier;
}

export function applyAdvancedJobHp(stats, vitMultiplier) {
  const isThird = !!(stats.ext?.thirdJob || evaluatedThirdJob);
  const hpMult = isThird ? THIRD_JOB_HP_MULTIPLIER : ADVANCED_JOB_HP_MULTIPLIER;
  const flatHp = stats.maxHp - stats.baseMaxHp;
  const baseHp = Math.floor(stats.baseMaxHp * vitMultiplier * hpMult);
  stats.maxHp = (baseHp + flatHp) * (1 + stats.maxHpPct) * stats.maxHpMultiplier;
  if (isThird && !stats.ext?.thirdJobApplied) {
    if (stats.ext) stats.ext.thirdJobApplied = true;
    stats.damageMult = (stats.damageMult ?? 1) * THIRD_JOB_DAMAGE_MULTIPLIER;
    stats.haste = (stats.haste ?? 0) + THIRD_JOB_HASTE_BONUS;
  }
}
