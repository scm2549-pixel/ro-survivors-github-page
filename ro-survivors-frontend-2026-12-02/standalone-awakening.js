// Awakening for the extended classes that have no 2nd job (Ninja, Gunslinger).
// Extended for Stage 1 3rd-Job Mod: Kagerou/Oboro & Rebellion receive enhanced
// Job Lv cap (120) and HP multiplier (3.2x) once promoted to 3rd Job.

export const AWAKENING_JOBS = Object.freeze(["ninja", "gunslinger"]);
export const AWAKENING = Object.freeze({
  stage: "prt_castle",
  firstCap: 50,
  jobCap: 100,
  thirdJobCap: 120,
  // Base HP x2.5: Ninja 90 -> 225, Gunslinger 95 -> 238, in the range of 2nd jobs (205-380).
  hpMult: 2.5,
  // 3rd Job HP x3.2 for Kagerou / Oboro / Rebellion
  thirdHpMult: 3.2,
  // Counts as a 2nd job for power growth (x1.25) and skill slots (+1).
  rank: 2,
});

export const isAwakeningJob = job => AWAKENING_JOBS.includes(job);

export function isAwakened(character) {
  return !!character && isAwakeningJob(character.job) && !character.promotion
    && (!!character.thirdJob || (character.stagesCleared ?? []).includes(AWAKENING.stage));
}

// The Job Lv cap for a character, given its class's own cap.
export function jobLevelCap(character, cap) {
  if (!isAwakened(character)) return cap;
  return character?.thirdJob ? AWAKENING.thirdJobCap : AWAKENING.jobCap;
}

// Only an awakened character repeats the earlier Job EXP curve above Job Lv 50.
export function jobExpLevel(level, character) {
  if (!isAwakened(character) || level <= AWAKENING.firstCap) return level;
  const wrapped = ((level - 1) % AWAKENING.firstCap) + 1;
  return wrapped;
}

// A battle's look carries the awakening (see awakenedLook) for its stats.
export function awakenedLook(character) {
  if (!isAwakened(character)) return false;
  return character?.thirdJob ? "third" : true;
}

export function awakenedRank(rank, look) {
  return look?.awakened ? Math.max(rank ?? 1, AWAKENING.rank) : rank ?? 1;
}

export function applyAwakenedBody(stats, look) {
  if (look?.awakened === "third") stats.maxHp *= AWAKENING.thirdHpMult;
  else if (look?.awakened) stats.maxHp *= AWAKENING.hpMult;
  return stats;
}
