import { DrillMode, PhraseEntry, SrsRating, SrsStage, SrsState } from "../types/fluency";

const DAY_MS = 24 * 60 * 60 * 1000;

export function createInitialSrs(now = Date.now()): SrsState {
  return {
    stage: "new",
    easeFactor: 2.5,
    intervalDays: 0,
    repetitions: 0,
    lapses: 0,
    nextReviewAt: now,
    deployedCount: 0,
  };
}

function deriveStage(repetitions: number, intervalDays: number, deployedCount: number): SrsStage {
  if (repetitions === 0 && deployedCount === 0) return "new";
  if (intervalDays >= 21 || (deployedCount >= 2 && intervalDays >= 10)) return "automatic";
  if (intervalDays >= 4 || deployedCount >= 1) return "reviewing";
  return "learning";
}

function deriveMastery(srs: SrsState): number {
  const repScore = Math.min(45, srs.repetitions * 12);
  const intervalScore = Math.min(35, Math.round((Math.min(srs.intervalDays, 30) / 30) * 35));
  const deployBonus = Math.min(20, srs.deployedCount * 10);
  const raw = repScore + intervalScore + deployBonus;
  if (srs.stage === "new" && raw < 10) return 10;
  return Math.max(5, Math.min(100, raw));
}

export function computeNextSrsState(current: SrsState, rating: SrsRating, now = Date.now()): SrsState {
  let { easeFactor, intervalDays, repetitions, lapses, deployedCount } = current;

  if (rating === "again") {
    repetitions = 0;
    lapses += 1;
    intervalDays = 0.25; // 6 hours
    easeFactor = Math.max(1.3, easeFactor - 0.2);
  } else if (rating === "hard") {
    if (repetitions === 0) {
      intervalDays = 1;
    } else {
      intervalDays = Math.max(1, Math.round(intervalDays * 1.2));
    }
    repetitions += 1;
    easeFactor = Math.max(1.3, easeFactor - 0.12);
  } else if (rating === "good") {
    if (repetitions === 0) {
      intervalDays = 1;
    } else if (repetitions === 1) {
      intervalDays = 4;
    } else {
      intervalDays = Math.max(4, Math.round(intervalDays * easeFactor));
    }
    repetitions += 1;
  } else {
    // easy
    if (repetitions === 0) {
      intervalDays = 3;
    } else if (repetitions === 1) {
      intervalDays = 7;
    } else {
      intervalDays = Math.max(7, Math.round(intervalDays * easeFactor * 1.3));
    }
    repetitions += 1;
    easeFactor = Math.min(3.0, easeFactor + 0.15);
  }

  const stage = deriveStage(repetitions, intervalDays, deployedCount);
  return {
    stage,
    easeFactor: Number(easeFactor.toFixed(2)),
    intervalDays,
    repetitions,
    lapses,
    nextReviewAt: now + Math.round(intervalDays * DAY_MS),
    lastReviewedAt: now,
    deployedCount,
  };
}

export function reviewPhrase(phrase: PhraseEntry, rating: SrsRating, now = Date.now()): PhraseEntry {
  const nextSrs = computeNextSrsState(phrase.srs || createInitialSrs(now), rating, now);
  return {
    ...phrase,
    srs: nextSrs,
    mastery: deriveMastery(nextSrs),
  };
}

export function boostPhraseFromDeployment(phrase: PhraseEntry, now = Date.now()): PhraseEntry {
  const base = phrase.srs || createInitialSrs(now);
  const nextDeployed = (base.deployedCount || 0) + 1;
  const nextInterval = Math.max(base.intervalDays || 1, 6);
  const nextReps = Math.max(base.repetitions + 1, 2);
  const nextSrs: SrsState = {
    ...base,
    deployedCount: nextDeployed,
    repetitions: nextReps,
    intervalDays: nextInterval,
    stage: deriveStage(nextReps, nextInterval, nextDeployed),
    lastReviewedAt: now,
    nextReviewAt: now + nextInterval * DAY_MS,
  };
  return {
    ...phrase,
    srs: nextSrs,
    mastery: deriveMastery(nextSrs),
  };
}

export function isPhraseDue(phrase: PhraseEntry, now = Date.now()): boolean {
  if (!phrase.srs) return true;
  return phrase.srs.nextReviewAt <= now;
}

export function getDuePhrases(phrases: PhraseEntry[], now = Date.now()): PhraseEntry[] {
  return phrases
    .filter((p) => isPhraseDue(p, now))
    .sort((a, b) => (a.srs?.nextReviewAt || 0) - (b.srs?.nextReviewAt || 0));
}

export function getRecommendedDrillMode(phrase: PhraseEntry): DrillMode {
  const stage = phrase.srs?.stage || "new";
  if (stage === "new") return "pragmatic-fit";
  if (stage === "learning") return "context-cloze";
  if (stage === "reviewing") {
    return phrase.anchor && phrase.anchor.trim().length > 4 ? "memory-anchor" : "spoken-recall";
  }
  return "spoken-recall";
}

export function formatIntervalLabel(days: number): string {
  if (days < 1) {
    const hours = Math.max(1, Math.round(days * 24));
    return `${hours}h`;
  }
  if (days >= 30) {
    return `${Math.round(days / 30)}mo`;
  }
  return `${Math.round(days)}d`;
}

export function getNextIntervalPreview(phrase: PhraseEntry, rating: SrsRating): string {
  const preview = computeNextSrsState(phrase.srs || createInitialSrs(), rating);
  return formatIntervalLabel(preview.intervalDays);
}

export function computeOverallReadiness(phrases: PhraseEntry[]): {
  score: number;
  counts: Record<SrsStage, number>;
} {
  const counts: Record<SrsStage, number> = {
    new: 0,
    learning: 0,
    reviewing: 0,
    automatic: 0,
  };
  if (phrases.length === 0) return { score: 0, counts };

  let total = 0;
  for (const p of phrases) {
    const stage = p.srs?.stage || "new";
    counts[stage] += 1;
    total += p.mastery || 0;
  }

  return {
    score: Math.round(total / phrases.length),
    counts,
  };
}
