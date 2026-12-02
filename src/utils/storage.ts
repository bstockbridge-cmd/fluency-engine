import { FluencySettings, PhraseEntry, StudyStats } from "../types/fluency";
import { createInitialSrs } from "./srs";

const PHRASES_KEY = "fluencyEngine.v2.phrases";
const LEGACY_PHRASES_KEY = "kaiHsinPhrases";
const SETTINGS_KEY = "fluencyEngine.v2.settings";
const STATS_KEY = "fluencyEngine.v2.stats";

export const DEFAULT_SETTINGS: FluencySettings = {
  ttsProvider: "auto",
  orpheusVoice: "troy",
  geminiVoice: "Charon",
  dialogueVoiceA: "Charon",
  dialogueVoiceB: "Aoede",
  preferredModel: "openai/gpt-oss-120b",
};

export const DEFAULT_STATS: StudyStats = {
  streakDays: 0,
  lastStudyDate: "",
  reviewsToday: 0,
  totalReviews: 0,
  totalDeployments: 0,
};

function todayIsoDate(now = Date.now()): string {
  const local = new Date(now - new Date(now).getTimezoneOffset() * 60_000);
  return local.toISOString().split("T")[0];
}

function yesterdayIsoDate(now = Date.now()): string {
  return todayIsoDate(now - 24 * 60 * 60 * 1000);
}

function deriveCoreChunkFallback(target: string): string {
  const clean = String(target || "")
    .replace(/[*_`‿/]/g, " ")
    .replace(/[.,?!]/g, "")
    .trim();
  const words = clean.split(/\s+/).filter(Boolean);
  return words.slice(0, 5).join(" ");
}

function extractProsodyFromLegacyNotes(notes: string): { prosodyMap: string; cleanNotes: string } {
  if (!notes) return { prosodyMap: "", cleanNotes: "" };
  const prosodyMatch = notes.match(/Prosody:\s*([^\n]+)/i);
  const prosodyMap = prosodyMatch ? prosodyMatch[1].trim() : "";
  const cleanNotes = notes
    .replace(/Prosody:\s*[^\n]+/i, "")
    .replace(/^Notes:\s*/i, "")
    .trim();
  return { prosodyMap, cleanNotes };
}

export function normalizePhraseEntry(raw: any): PhraseEntry | null {
  if (!raw || typeof raw !== "object") return null;
  const target = String(raw.target || "").trim();
  const original = String(raw.original || "").trim();
  if (!target && !original) return null;

  const { prosodyMap: legacyProsody, cleanNotes } = extractProsodyFromLegacyNotes(String(raw.notes || ""));
  const coreChunk = String(raw.coreChunk || "").trim() || deriveCoreChunkFallback(target || original);
  const srs = raw.srs && typeof raw.srs === "object"
    ? {
        stage: raw.srs.stage || "new",
        easeFactor: Number(raw.srs.easeFactor) || 2.5,
        intervalDays: Number(raw.srs.intervalDays) || 0,
        repetitions: Number(raw.srs.repetitions) || 0,
        lapses: Number(raw.srs.lapses) || 0,
        nextReviewAt: Number(raw.srs.nextReviewAt) || 0,
        lastReviewedAt: raw.srs.lastReviewedAt ? Number(raw.srs.lastReviewedAt) : undefined,
        deployedCount: Number(raw.srs.deployedCount) || 0,
      }
    : createInitialSrs(0);

  return {
    id: String(raw.id || `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`),
    original: original || target,
    target: target || original,
    registerLabel: String(raw.registerLabel || `${raw.formality || "Professional"} · ${raw.directness || "Neutral"}`),
    formality: String(raw.formality || "Professional"),
    directness: String(raw.directness || "Neutral"),
    intent: String(raw.intent || "Explain"),
    coreChunk,
    prosodyMap: String(raw.prosodyMap || legacyProsody || target || original),
    socialSubtext: String(raw.socialSubtext || ""),
    notes: cleanNotes || String(raw.notes || ""),
    anchor: String(raw.anchor || ""),
    memoryPrompt: String(raw.memoryPrompt || "When was a real moment you wished you had said this?"),
    contextExamples: Array.isArray(raw.contextExamples)
      ? raw.contextExamples
          .filter((c: any) => c && c.line)
          .map((c: any) => ({ setting: String(c.setting || "Context"), line: String(c.line) }))
      : [],
    media:
      String(raw.media || "") ||
      `https://www.youtube.com/results?search_query=${encodeURIComponent(`"${coreChunk}" English phrase`)}`,
    youglishMedia:
      String(raw.youglishMedia || "") ||
      `https://youglish.com/pronounce/${encodeURIComponent(coreChunk)}/english/us`,
    newsUrl: raw.newsUrl ?? null,
    newsTitle: raw.newsTitle ?? null,
    googleNewsUrl: raw.googleNewsUrl ?? null,
    newsSearched: Boolean(raw.newsSearched),
    dateAdded: String(raw.dateAdded || new Date().toLocaleDateString()),
    mastery: typeof raw.mastery === "number" ? Math.max(0, Math.min(100, raw.mastery)) : 10,
    srs,
  };
}

export function loadPhrases(): PhraseEntry[] {
  try {
    const v2 = localStorage.getItem(PHRASES_KEY);
    if (v2) {
      const parsed = JSON.parse(v2);
      if (Array.isArray(parsed)) {
        return parsed.map(normalizePhraseEntry).filter((p): p is PhraseEntry => p !== null);
      }
    }

    // Automatic v1 migration from kaiHsinPhrases
    const legacy = localStorage.getItem(LEGACY_PHRASES_KEY);
    if (legacy) {
      const parsedLegacy = JSON.parse(legacy);
      if (Array.isArray(parsedLegacy)) {
        const migrated = parsedLegacy
          .map(normalizePhraseEntry)
          .filter((p): p is PhraseEntry => p !== null);
        savePhrases(migrated);
        return migrated;
      }
    }
  } catch (err) {
    console.error("Failed to load phrases from storage:", err);
  }
  return [];
}

export function savePhrases(phrases: PhraseEntry[]): void {
  try {
    localStorage.setItem(PHRASES_KEY, JSON.stringify(phrases));
  } catch (err) {
    console.error("Failed to save phrases:", err);
  }
}

export function clearStoredPhrases(): void {
  try {
    localStorage.removeItem(PHRASES_KEY);
    localStorage.removeItem(LEGACY_PHRASES_KEY);
  } catch (err) {
    console.error("Failed to clear phrases:", err);
  }
}

export function loadSettings(): FluencySettings {
  try {
    const saved = localStorage.getItem(SETTINGS_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      return { ...DEFAULT_SETTINGS, ...parsed };
    }
  } catch (err) {
    console.error("Failed to load settings:", err);
  }
  return DEFAULT_SETTINGS;
}

export function saveSettings(settings: FluencySettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch (err) {
    console.error("Failed to save settings:", err);
  }
}

export function loadStats(): StudyStats {
  try {
    const saved = localStorage.getItem(STATS_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      const today = todayIsoDate();
      const yesterday = yesterdayIsoDate();
      const isSameDay = parsed.lastStudyDate === today;
      const isStreakAlive = isSameDay || parsed.lastStudyDate === yesterday;
      return {
        streakDays: isStreakAlive ? Number(parsed.streakDays) || 0 : 0,
        lastStudyDate: String(parsed.lastStudyDate || ""),
        reviewsToday: isSameDay ? Number(parsed.reviewsToday) || 0 : 0,
        totalReviews: Number(parsed.totalReviews) || 0,
        totalDeployments: Number(parsed.totalDeployments) || 0,
      };
    }
  } catch (err) {
    console.error("Failed to load stats:", err);
  }
  return DEFAULT_STATS;
}

export function saveStats(stats: StudyStats): void {
  try {
    localStorage.setItem(STATS_KEY, JSON.stringify(stats));
  } catch (err) {
    console.error("Failed to save stats:", err);
  }
}

export function recordStudyActivity(
  stats: StudyStats,
  type: "review" | "deployment",
  count = 1
): StudyStats {
  const today = todayIsoDate();
  const yesterday = yesterdayIsoDate();

  let streakDays = stats.streakDays;
  let reviewsToday = stats.lastStudyDate === today ? stats.reviewsToday : 0;

  if (stats.lastStudyDate !== today) {
    if (stats.lastStudyDate === yesterday) {
      streakDays = Math.max(1, streakDays + 1);
    } else {
      streakDays = 1;
    }
  }

  const next: StudyStats = {
    streakDays,
    lastStudyDate: today,
    reviewsToday: type === "review" ? reviewsToday + count : reviewsToday,
    totalReviews: type === "review" ? stats.totalReviews + count : stats.totalReviews,
    totalDeployments: type === "deployment" ? stats.totalDeployments + count : stats.totalDeployments,
  };
  saveStats(next);
  return next;
}

export function parseImportedPhrases(jsonString: string): PhraseEntry[] {
  const parsed = JSON.parse(jsonString);
  const rawList = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === "object" && Array.isArray(parsed.phrases)
      ? parsed.phrases
      : null;

  if (!rawList) {
    throw new Error("Invalid backup file. Expected a Fluency Engine JSON export or array of phrases.");
  }

  return rawList.map(normalizePhraseEntry).filter((p): p is PhraseEntry => p !== null);
}
