import express from "express";
import http from "http";
import path from "path";
import { createServer as createViteServer } from "vite";
import Groq, { toFile } from "groq-sdk";
import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

const ALLOWED_TEXT_MODELS = [
  "openai/gpt-oss-120b",
  "qwen/qwen3.8-27b",
  "openai/gpt-oss-20b",
] as const;

type GroqTextModelId = (typeof ALLOWED_TEXT_MODELS)[number];

const DEFAULT_TEXT_MODEL: GroqTextModelId = ALLOWED_TEXT_MODELS.includes(
  process.env.GROQ_MODEL as GroqTextModelId
)
  ? (process.env.GROQ_MODEL as GroqTextModelId)
  : "openai/gpt-oss-120b";

const VISION_MODEL = "qwen/qwen3.8-27b";
const STT_PRIMARY_MODEL = "whisper-large-v3-turbo";
const STT_FALLBACK_MODEL = "whisper-large-v3";
const TTS_MODEL = "canopylabs/orpheus-v1-english";
const GEMINI_TTS_MODELS = [
  "gemini-3.8-flash-tts",
  "gemini-3.8-flash-lite-tts",
  "gemini-2.5-flash-preview-tts",
] as const;

const ORPHEUS_VOICES = ["troy", "autumn", "diana", "hannah", "austin", "daniel"] as const;
const GEMINI_VOICES = [
  "Charon",
  "Kore",
  "Aoede",
  "Leda",
  "Puck",
  "Orus",
  "Fenrir",
  "Zephyr",
] as const;

const GEMINI_VOICE_MAP: Record<string, string> = {
  troy: "Charon",
  autumn: "Kore",
  diana: "Aoede",
  hannah: "Leda",
  austin: "Puck",
  daniel: "Orus",
};

function resolveGeminiVoice(voice: unknown): string {
  const raw = String(voice || "").trim();
  const direct = GEMINI_VOICES.find((v) => v.toLowerCase() === raw.toLowerCase());
  if (direct) return direct;
  return GEMINI_VOICE_MAP[raw.toLowerCase()] || "Charon";
}

function resolveOrpheusVoice(voice: unknown): string {
  const raw = String(voice || "").trim().toLowerCase();
  const direct = ORPHEUS_VOICES.find((v) => v === raw);
  if (direct) return direct;
  const reverse = Object.entries(GEMINI_VOICE_MAP).find(([, g]) => g.toLowerCase() === raw);
  if (reverse) return reverse[0];
  if (raw === "fenrir") return "daniel";
  if (raw === "zephyr") return "diana";
  return "troy";
}

function isAiConfigured(): boolean {
  const key = process.env.GROQ_API_KEY?.trim();
  return Boolean(key && key !== "MY_GROQ_API_KEY");
}

function getGroqClient(): Groq | null {
  if (!isAiConfigured()) return null;
  return new Groq({ apiKey: process.env.GROQ_API_KEY!.trim() });
}

function isGeminiConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY?.trim();
  return Boolean(key && key !== "MY_GEMINI_API_KEY");
}

function getGeminiClient(): GoogleGenAI | null {
  if (!isGeminiConfigured()) return null;
  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY!.trim(),
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

function stripThinkTags(text: string): string {
  return text.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
}

function extractJson<T>(rawText: string): T {
  const cleaned = stripThinkTags(rawText)
    .replace(/```json/gi, "")
    .replace(/```/g, "")
    .trim();

  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const firstBracket = cleaned.indexOf("[");
    const firstBrace = cleaned.indexOf("{");
    let start = -1;
    let end = -1;

    if (firstBracket !== -1 && (firstBrace === -1 || firstBracket < firstBrace)) {
      start = firstBracket;
      end = cleaned.lastIndexOf("]");
    } else if (firstBrace !== -1) {
      start = firstBrace;
      end = cleaned.lastIndexOf("}");
    }

    if (start !== -1 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1)) as T;
    }

    throw new Error("Could not extract valid JSON from AI response");
  }
}

function resolveModel(requested?: string): GroqTextModelId {
  if (requested && ALLOWED_TEXT_MODELS.includes(requested as GroqTextModelId)) {
    return requested as GroqTextModelId;
  }
  return DEFAULT_TEXT_MODEL;
}

async function runChatCompletion(params: {
  groq: Groq;
  model?: string;
  messages: Array<{ role: "system" | "user" | "assistant"; content: any }>;
  temperature?: number;
  max_tokens?: number;
}): Promise<{ content: string; modelUsed: string }> {
  const primary = resolveModel(params.model);
  const chain: GroqTextModelId[] = [
    primary,
    ...ALLOWED_TEXT_MODELS.filter((m) => m !== primary),
  ];

  let lastError: any = null;
  for (const candidate of chain) {
    try {
      const response = await params.groq.chat.completions.create({
        model: candidate,
        messages: params.messages,
        temperature: params.temperature ?? 0.7,
        max_tokens: params.max_tokens ?? 4096,
      });
      const content = response.choices[0]?.message?.content || "";
      return { content, modelUsed: candidate };
    } catch (err: any) {
      lastError = err;
      const status = Number(err?.status || 0);
      const isRetryable = status === 429 || status === 404 || status === 503 || status === 502;
      if (!isRetryable) throw err;
      console.log(`Model ${candidate} returned ${status}, trying fallback...`);
    }
  }
  throw lastError || new Error("All Groq text models failed");
}

function handleAiError(res: express.Response, error: any, fallbackMessage: string) {
  console.error(fallbackMessage, error);
  const status = typeof error?.status === "number" ? error.status : 500;
  const message = error?.error?.message || error?.message || fallbackMessage;
  return res.status(status >= 400 && status < 600 ? status : 500).json({ error: message });
}

const GENERIC_SEARCH_CHUNKS = new Set([
  "i think",
  "i feel",
  "i want",
  "i need",
  "i would",
  "i guess",
  "i believe",
  "you are",
  "you're",
  "you should",
  "we need",
  "we should",
  "we can",
  "we could",
  "it is",
  "it's",
  "this is",
  "that is",
  "there is",
  "there's",
  "in my opinion",
  "to be honest",
  "actually i",
  "i wonder if",
  "just wanted to",
]);

function stripPhraseNoise(text: string): string {
  return String(text || "")
    .replace(/["`*‿/]/g, " ")
    .replace(/\[(PAUSE|BREATHE|EMPHASIS|SLOW DOWN|SMILE)\]/gi, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^[.,?!;:]+|[.,?!;:]+$/g, "")
    .trim();
}

function isUsableSearchQuery(candidate: string): boolean {
  const clean = stripPhraseNoise(candidate);
  if (!clean) return false;
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length < 2) return false;
  return !GENERIC_SEARCH_CHUNKS.has(clean.toLowerCase());
}

function extractMeaningfulClauseFallback(fullPhrase: string): string {
  const clean = stripPhraseNoise(fullPhrase);
  if (!clean) return "";
  const stripped = clean
    .replace(
      /^(?:well,?\s+|honestly,?\s+|actually,?\s+|just\s+|i\s+wonder\s+if\s+we\s+might\s+want\s+to\s+|i\s+wonder\s+if\s+we\s+might\s+|i\s+wonder\s+if\s+|i\s+think\s+that\s+|i\s+think\s+|maybe\s+we\s+could\s+|we\s+might\s+want\s+to\s+|let's\s+make\s+sure\s+we're\s+)/i,
      ""
    )
    .trim();
  const base = stripped.split(/\s+/).filter(Boolean).length >= 2 ? stripped : clean;
  const clauses = base.split(/[,;—–]+/).map((s) => s.trim()).filter(Boolean);
  const picked = clauses.find((c) => c.split(/\s+/).length >= 2) || base;
  return picked.split(/\s+/).slice(0, 6).join(" ");
}

export function buildMediaUrls(params: {
  nativePhrase: string;
  coreChunk?: string;
  youglishQuery?: string;
  youtubeQuery?: string;
}): {
  coreChunk: string;
  youtubeUrl: string;
  youglishUrl: string;
} {
  const cleanFull = stripPhraseNoise(params.nativePhrase);
  const fullWords = cleanFull.split(/\s+/).filter(Boolean);

  let finalYouglish = "";
  let finalYoutube = "";

  if (fullWords.length > 0 && fullWords.length <= 6) {
    finalYouglish = cleanFull;
    finalYoutube = cleanFull;
  } else {
    const cleanChunk = isUsableSearchQuery(params.coreChunk || "") ? stripPhraseNoise(params.coreChunk!) : "";
    const cleanYg = isUsableSearchQuery(params.youglishQuery || "") ? stripPhraseNoise(params.youglishQuery!) : "";
    const cleanYt = isUsableSearchQuery(params.youtubeQuery || "") ? stripPhraseNoise(params.youtubeQuery!) : "";
    const fallback = extractMeaningfulClauseFallback(cleanFull);

    finalYouglish = cleanYg || cleanChunk || fallback || cleanFull;
    finalYoutube = cleanYt || cleanChunk || fallback || cleanFull;
  }

  const coreChunk = isUsableSearchQuery(params.coreChunk || "")
    ? stripPhraseNoise(params.coreChunk!)
    : finalYouglish;

  return {
    coreChunk,
    youtubeUrl: `https://www.youtube.com/results?search_query=${encodeURIComponent(`"${finalYoutube}"`)}`,
    youglishUrl: `https://youglish.com/pronounce/${encodeURIComponent(finalYouglish)}/english/us`,
  };
}

// ---------- Orpheus TTS Chunking, Live-Header Rate Pacer, LRU Cache & WAV Concatenation ----------

const ORPHEUS_MAX_RPM = Math.max(1, Number(process.env.GROQ_TTS_RPM) || 8);
const ORPHEUS_MAX_TPM = Math.max(100, Number(process.env.GROQ_TTS_TPM) || 1050);
const ORPHEUS_WINDOW_MS = 61_000;
const ORPHEUS_MAX_WAIT_MS = 22_000;
const ORPHEUS_CACHE_MAX = 250;

const orpheusCache = new Map<string, Buffer>();
const orpheusWindow: Array<{ ts: number; tokens: number }> = [];
let orpheusQueue: Promise<unknown> = Promise.resolve();

let liveRemainingTokens: number | null = null;
let liveRemainingRequests: number | null = null;
let liveResetAtMs = 0;

class OrpheusCooldownError extends Error {
  status = 429;
  retryAfterSec: number;
  constructor(retryAfterSec: number) {
    const mins = Math.floor(retryAfterSec / 60);
    const secs = retryAfterSec % 60;
    const waitLabel = mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
    super(`Groq Orpheus quota reached (ready again in ~${waitLabel}).`);
    this.retryAfterSec = retryAfterSec;
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function estimateOrpheusTokens(text: string): number {
  return Math.ceil(text.length * 0.72) + 25;
}

function parseGroqDurationMs(raw: string | null): number {
  if (!raw) return 0;
  const s = raw.trim().toLowerCase();
  if (/^\d+(\.\d+)?$/.test(s)) return Math.round(Number(s) * 1000);

  let totalMs = 0;
  const minMatch = s.match(/(\d+(?:\.\d+)?)m(?!s)/);
  const secMatch = s.match(/(\d+(?:\.\d+)?)s/);
  const msMatch = s.match(/(\d+(?:\.\d+)?)ms/);
  if (minMatch) totalMs += Number(minMatch[1]) * 60_000;
  if (secMatch) totalMs += Number(secMatch[1]) * 1000;
  if (msMatch) totalMs += Number(msMatch[1]);
  return Math.round(totalMs);
}

function formatReadableWait(ms: number): string {
  const totalSec = Math.max(1, Math.ceil(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return m > 0 ? `${m}m ${s}s` : `${s}s`;
}

function updateLiveRateHeaders(headers: Headers | undefined) {
  if (!headers) return;
  const remTok = headers.get("x-ratelimit-remaining-tokens");
  const remReq = headers.get("x-ratelimit-remaining-requests");
  const resetTok = parseGroqDurationMs(headers.get("x-ratelimit-reset-tokens"));
  const resetReq = parseGroqDurationMs(headers.get("x-ratelimit-reset-requests"));

  if (remTok !== null && !Number.isNaN(Number(remTok))) {
    liveRemainingTokens = Number(remTok);
  }
  if (remReq !== null && !Number.isNaN(Number(remReq))) {
    liveRemainingRequests = Number(remReq);
  }
  const maxReset = Math.max(resetTok, resetReq);
  if (maxReset > 0) {
    liveResetAtMs = Date.now() + maxReset;
  }
}

function enqueueOrpheus<T>(fn: () => Promise<T>): Promise<T> {
  const run = orpheusQueue.then(fn, fn);
  orpheusQueue = run.catch(() => undefined);
  return run;
}

async function waitForOrpheusBudget(tokensNeeded: number): Promise<void> {
  while (true) {
    const now = Date.now();

    if (liveResetAtMs > 0 && now >= liveResetAtMs) {
      liveRemainingTokens = null;
      liveRemainingRequests = null;
      liveResetAtMs = 0;
    }

    if (
      liveResetAtMs > now &&
      ((liveRemainingTokens !== null && liveRemainingTokens < tokensNeeded) ||
        (liveRemainingRequests !== null && liveRemainingRequests <= 0))
    ) {
      const waitMs = liveResetAtMs - now + 250;
      if (waitMs > ORPHEUS_MAX_WAIT_MS) {
        throw new OrpheusCooldownError(Math.ceil(waitMs / 1000));
      }
      await sleep(waitMs);
      continue;
    }

    while (orpheusWindow.length > 0 && now - orpheusWindow[0].ts >= ORPHEUS_WINDOW_MS) {
      orpheusWindow.shift();
    }
    const usedTokens = orpheusWindow.reduce((sum, item) => sum + item.tokens, 0);
    const rpmFull = orpheusWindow.length >= ORPHEUS_MAX_RPM;
    const tpmFull = orpheusWindow.length > 0 && usedTokens + tokensNeeded > ORPHEUS_MAX_TPM;

    if (!rpmFull && !tpmFull) {
      orpheusWindow.push({ ts: now, tokens: tokensNeeded });
      return;
    }

    const oldestTs = orpheusWindow[0]?.ts ?? now;
    const waitMs = Math.max(250, oldestTs + ORPHEUS_WINDOW_MS - now + 150);
    if (waitMs > ORPHEUS_MAX_WAIT_MS) {
      throw new OrpheusCooldownError(Math.ceil(waitMs / 1000));
    }
    await sleep(waitMs);
  }
}

async function synthesizeOrpheusChunkWithRetry(
  groq: Groq,
  voice: string,
  text: string
): Promise<{ buf: Buffer; cacheHit: boolean }> {
  const cacheKey = `${voice}::${text}`;
  const cached = orpheusCache.get(cacheKey);
  if (cached) {
    orpheusCache.delete(cacheKey);
    orpheusCache.set(cacheKey, cached);
    return { buf: cached, cacheHit: true };
  }

  return enqueueOrpheus(async () => {
    const rechecked = orpheusCache.get(cacheKey);
    if (rechecked) {
      orpheusCache.delete(cacheKey);
      orpheusCache.set(cacheKey, rechecked);
      return { buf: rechecked, cacheHit: true };
    }

    const tokensNeeded = estimateOrpheusTokens(text);
    const fallbackDelays = [3000, 8000];

    for (let attempt = 0; attempt <= fallbackDelays.length; attempt++) {
      await waitForOrpheusBudget(tokensNeeded);
      try {
        const audioRes = await groq.audio.speech.create({
          model: TTS_MODEL,
          voice,
          input: text,
          response_format: "wav",
        });
        updateLiveRateHeaders(audioRes.headers);
        const buf = Buffer.from(await audioRes.arrayBuffer());
        orpheusCache.set(cacheKey, buf);
        if (orpheusCache.size > ORPHEUS_CACHE_MAX) {
          const firstKey = orpheusCache.keys().next().value;
          if (firstKey !== undefined) orpheusCache.delete(firstKey);
        }
        return { buf, cacheHit: false };
      } catch (err: any) {
        const status = Number(err?.status || 0);
        if (status === 429) {
          const retryMs = parseGroqDurationMs(err?.headers?.get?.("retry-after"));
          const waitMs = retryMs > 0 ? retryMs + 300 : fallbackDelays[attempt] ?? 30_000;

          if (waitMs > ORPHEUS_MAX_WAIT_MS || attempt >= fallbackDelays.length) {
            liveResetAtMs = Date.now() + waitMs;
            liveRemainingTokens = 0;
            throw new OrpheusCooldownError(Math.ceil(waitMs / 1000));
          }

          console.warn(`Orpheus 429 on chunk; waiting ${formatReadableWait(waitMs)} before retry ${attempt + 1}`);
          await sleep(waitMs);
          continue;
        }
        throw err;
      }
    }

    throw new OrpheusCooldownError(60);
  });
}

interface TtsSegment {
  text: string;
  pauseAfterMs: number;
}

function cleanSpeechTextForOrpheus(rawText: string): string {
  return rawText
    .replace(/‿/g, " ")
    .replace(/\s*\/\s*/g, "... ")
    .replace(/\*\*/g, "")
    .replace(/\[(PAUSE|BREATHE)\]/gi, " ... ")
    .replace(/\[(EMPHASIS|SLOW DOWN|SMILE)\]/gi, " ")
    .replace(/\s+\.\.\.\s+/g, "... ")
    .replace(/\s+/g, " ")
    .trim();
}

function splitTextForOrpheus(rawText: string, maxChars = 195, pauseAfterMs = 70): TtsSegment[] {
  const normalized = cleanSpeechTextForOrpheus(rawText);
  if (!normalized) return [];

  const sentences = normalized.match(/[^.!?]+[.!?]*\s*/g) || [normalized];
  const packed: string[] = [];

  for (const rawSentence of sentences) {
    const sentence = rawSentence.trim();
    if (!sentence) continue;

    if (sentence.length <= maxChars) {
      const prev = packed[packed.length - 1];
      if (prev && prev.length + 1 + sentence.length <= maxChars) {
        packed[packed.length - 1] = `${prev} ${sentence}`;
      } else {
        packed.push(sentence);
      }
    } else {
      const clauses = sentence.split(/(?<=[,;:\u2014])\s+/);
      for (const clause of clauses) {
        if (clause.length <= maxChars) {
          const prev = packed[packed.length - 1];
          if (prev && prev.length + 1 + clause.length <= maxChars) {
            packed[packed.length - 1] = `${prev} ${clause}`;
          } else {
            packed.push(clause);
          }
        } else {
          const words = clause.split(/\s+/);
          let current = "";
          for (const w of words) {
            if (!current) {
              current = w.slice(0, maxChars);
            } else if (current.length + 1 + w.length <= maxChars) {
              current += ` ${w}`;
            } else {
              packed.push(current);
              current = w.slice(0, maxChars);
            }
          }
          if (current) packed.push(current);
        }
      }
    }
  }

  return packed.map((txt) => ({ text: txt, pauseAfterMs }));
}

function parseWavChunks(buf: Buffer): {
  fmtChunk: Buffer;
  dataChunk: Buffer;
  sampleRate: number;
  numChannels: number;
  bitsPerSample: number;
} {
  if (buf.length < 44 || buf.toString("ascii", 0, 4) !== "RIFF" || buf.toString("ascii", 8, 12) !== "WAVE") {
    throw new Error("Invalid WAV audio returned from TTS");
  }

  let offset = 12;
  let fmtChunk: Buffer | null = null;
  let dataChunk: Buffer | null = null;
  let sampleRate = 24000;
  let numChannels = 1;
  let bitsPerSample = 16;

  while (offset + 8 <= buf.length) {
    const id = buf.toString("ascii", offset, offset + 4);
    const size = buf.readUInt32LE(offset + 4);
    const bodyStart = offset + 8;
    const bodyEnd = Math.min(buf.length, bodyStart + size);

    if (id === "fmt ") {
      fmtChunk = buf.subarray(bodyStart, bodyEnd);
      if (fmtChunk.length >= 16) {
        numChannels = fmtChunk.readUInt16LE(2);
        sampleRate = fmtChunk.readUInt32LE(4);
        bitsPerSample = fmtChunk.readUInt16LE(14);
      }
    } else if (id === "data") {
      dataChunk = buf.subarray(bodyStart, bodyEnd);
    }

    offset = bodyStart + size + (size % 2);
  }

  if (!fmtChunk || !dataChunk) {
    throw new Error("Missing fmt/data chunk in WAV response");
  }

  return { fmtChunk, dataChunk, sampleRate, numChannels, bitsPerSample };
}

function buildMergedWav(
  parts: Array<{ buf: Buffer; pauseAfterMs: number }>,
  options: { cleanEachPart?: boolean } = {}
): Buffer {
  if (parts.length === 0) return Buffer.alloc(0);

  const parsed = parts.map((p) => ({
    ...parseWavChunks(p.buf),
    pauseAfterMs: p.pauseAfterMs,
  }));

  const { fmtChunk, sampleRate, numChannels, bitsPerSample } = parsed[0];
  const bytesPerSample = Math.max(1, Math.floor(bitsPerSample / 8));
  const blockAlign = numChannels * bytesPerSample;

  const pcmBuffers: Buffer[] = [];
  for (let i = 0; i < parsed.length; i++) {
    const chunkPcm =
      options.cleanEachPart && bitsPerSample === 16 && numChannels === 1
        ? cleanPcm16LE(parsed[i].dataChunk, sampleRate)
        : parsed[i].dataChunk;
    pcmBuffers.push(chunkPcm);
    if (i < parsed.length - 1 && parsed[i].pauseAfterMs > 0) {
      const frames = Math.round((sampleRate * parsed[i].pauseAfterMs) / 1000);
      pcmBuffers.push(Buffer.alloc(frames * blockAlign));
    }
  }

  const finalPcm = Buffer.concat(pcmBuffers);
  // Apply gentle 20ms fade-out + 60ms silence tail without gap-trimming across inter-turn pauses
  if (bitsPerSample === 16 && numChannels === 1) {
    const totalSamples = Math.floor(finalPcm.length / 2);
    const fadeSamples = Math.min(Math.floor(totalSamples / 2), Math.round(sampleRate * 0.02));
    for (let i = 0; i < fadeSamples; i++) {
      const idx = (totalSamples - fadeSamples + i) * 2;
      const g = 1 - (i + 1) / fadeSamples;
      finalPcm.writeInt16LE(Math.round(finalPcm.readInt16LE(idx) * g), idx);
    }
  }
  const silenceTail = Buffer.alloc(Math.round(sampleRate * 0.06) * blockAlign);
  const paddedPcm = Buffer.concat([finalPcm, silenceTail]);
  const finalPcmLength = paddedPcm.length;

  const header = Buffer.alloc(20 + fmtChunk.length);
  header.write("RIFF", 0, "ascii");
  header.writeUInt32LE(12 + fmtChunk.length + 8 + finalPcmLength, 4);
  header.write("WAVE", 8, "ascii");
  header.write("fmt ", 12, "ascii");
  header.writeUInt32LE(fmtChunk.length, 16);
  fmtChunk.copy(header, 20);

  const dataHeader = Buffer.alloc(8);
  dataHeader.write("data", 0, "ascii");
  dataHeader.writeUInt32LE(finalPcmLength, 4);

  return Buffer.concat([header, dataHeader, paddedPcm]);
}

// ---------- Gemini 3.8 Flash TTS Engine ----------

const GEMINI_TTS_CACHE_MAX = 80;
const geminiTtsCache = new Map<string, { wav: Buffer; modelUsed: string }>();
const GEMINI_COOLDOWN_MS = 65_000;
const geminiModelCooldownUntil = new Map<string, number>();

function orderGeminiModelsByCooldown(models: readonly string[]): string[] {
  const now = Date.now();
  const active: string[] = [];
  const cooling: string[] = [];
  for (const m of models) {
    if ((geminiModelCooldownUntil.get(m) || 0) > now) {
      cooling.push(m);
    } else {
      active.push(m);
    }
  }
  return [...active, ...cooling];
}

function markGeminiModelCooldown(model: string, status: number, msg: string) {
  if (status === 429 || /quota|exhausted|rate/i.test(msg)) {
    geminiModelCooldownUntil.set(model, Date.now() + GEMINI_COOLDOWN_MS);
  }
}

function cleanSpokenLine(text: string): string {
  let cleaned = String(text || "")
    .replace(/‿/g, " ")
    .replace(/\s*\/\s*/g, ", ")
    .replace(/\*\*/g, "")
    .replace(/\[(PAUSE|BREATHE|EMPHASIS|SLOW DOWN|SMILE)\]/gi, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (cleaned && !/[.!?]$/.test(cleaned)) {
    cleaned += ".";
  }
  return cleaned;
}

function extractPcmFromGeminiResponse(response: any): { pcmChunks: Buffer[]; sampleRate: number } {
  const parts = response.candidates?.[0]?.content?.parts || [];
  const pcmChunks: Buffer[] = [];
  let sampleRate = 24000;

  for (const part of parts) {
    if (part.inlineData?.data) {
      const decoded = Buffer.from(part.inlineData.data, "base64");
      if (
        decoded.length >= 44 &&
        decoded.toString("ascii", 0, 4) === "RIFF" &&
        decoded.toString("ascii", 8, 12) === "WAVE"
      ) {
        const parsedWav = parseWavChunks(decoded);
        sampleRate = parsedWav.sampleRate || sampleRate;
        pcmChunks.push(parsedWav.dataChunk);
      } else {
        const rateMatch = String(part.inlineData.mimeType || "").match(/rate=(\d+)/i);
        if (rateMatch) sampleRate = Number(rateMatch[1]) || 24000;
        pcmChunks.push(decoded);
      }
    }
  }

  return { pcmChunks, sampleRate };
}

export function cleanPcm16LE(rawPcm: Buffer, sampleRate = 24000): Buffer {
  const alignedLen = rawPcm.length - (rawPcm.length % 2);
  if (alignedLen < 4) return Buffer.alloc(0);

  const buf = Buffer.allocUnsafe(alignedLen);
  rawPcm.copy(buf, 0, 0, alignedLen);

  const totalSamples = alignedLen / 2;
  const frameSamples = Math.max(1, Math.round(sampleRate * 0.01));
  const scanSamples = Math.min(totalSamples, Math.round(sampleRate * 0.4));
  const scanStartSample = totalSamples - scanSamples;
  const minKeepSamples = Math.max(1, Math.floor(totalSamples * 0.4));

  const frames: Array<{ start: number; end: number; rms: number; zcr: number }> = [];
  for (let start = scanStartSample; start < totalSamples; start += frameSamples) {
    const end = Math.min(totalSamples, start + frameSamples);
    const count = end - start;
    if (count <= 1) continue;
    let sumSq = 0;
    let zc = 0;
    let prev = buf.readInt16LE(start * 2) / 32768;
    sumSq += prev * prev;
    for (let s = start + 1; s < end; s++) {
      const val = buf.readInt16LE(s * 2) / 32768;
      sumSq += val * val;
      if ((val >= 0 && prev < 0) || (val < 0 && prev >= 0)) zc++;
      prev = val;
    }
    frames.push({
      start,
      end,
      rms: Math.sqrt(sumSq / count),
      zcr: zc / (count - 1),
    });
  }

  let trimSample = totalSamples;

  // 1. Detect a quiet gap (>= 20ms) followed by a late EOS static burst in the last 400ms
  for (let i = 0; i <= frames.length - 3; i++) {
    if (frames[i].rms < 0.015 && frames[i + 1].rms < 0.015) {
      const gapStart = frames[i].start;
      let j = i + 2;
      while (j < frames.length && frames[j].rms < 0.015) j++;
      if (j < frames.length) {
        const tailFrames = frames.slice(j);
        const tailDurationMs = ((totalSamples - frames[j].start) / sampleRate) * 1000;
        const maxTailRms = Math.max(...tailFrames.map((f) => f.rms));
        const maxTailZcr = Math.max(...tailFrames.map((f) => f.zcr));
        const isNoiseBurst =
          (maxTailRms > 0.04 && maxTailZcr > 0.24) ||
          (tailDurationMs <= 180 && maxTailRms > 0.35 && maxTailZcr > 0.16);
        if (isNoiseBurst) {
          trimSample = Math.max(minKeepSamples, gapStart);
          break;
        }
      }
    }
  }

  // 2. Strip extreme high-ZCR static spikes right at the final 60ms
  const finalScanStartIdx = Math.max(0, frames.length - 6);
  for (let idx = frames.length - 1; idx >= finalScanStartIdx; idx--) {
    const f = frames[idx];
    if (f.end <= trimSample && f.zcr > 0.4 && f.rms > 0.08) {
      trimSample = Math.max(minKeepSamples, f.start);
    } else if (f.end <= trimSample) {
      break;
    }
  }

  // 3. Apply click-free 10ms fade-in and 30ms fade-out to exact 0
  const fadeInSamples = Math.min(Math.floor(trimSample / 2), Math.round(sampleRate * 0.01));
  for (let i = 0; i < fadeInSamples; i++) {
    const g = i / fadeInSamples;
    buf.writeInt16LE(Math.round(buf.readInt16LE(i * 2) * g), i * 2);
  }

  const fadeOutSamples = Math.min(Math.floor(trimSample / 2), Math.round(sampleRate * 0.03));
  for (let i = 0; i < fadeOutSamples; i++) {
    const sampleIdx = trimSample - fadeOutSamples + i;
    const g = 1 - (i + 1) / fadeOutSamples;
    buf.writeInt16LE(Math.round(buf.readInt16LE(sampleIdx * 2) * g), sampleIdx * 2);
  }

  // 4. Append 60ms of clean digital zero silence
  const silencePad = Buffer.alloc(Math.round(sampleRate * 0.06) * 2);
  return Buffer.concat([buf.subarray(0, trimSample * 2), silencePad]);
}

function pcmToWavBuffer(pcmBuffer: Buffer, sampleRate = 24000): Buffer {
  const cleanedPcm = cleanPcm16LE(pcmBuffer, sampleRate);
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const dataSize = cleanedPcm.length;

  const header = Buffer.alloc(44);
  header.write("RIFF", 0, "ascii");
  header.writeUInt32LE(36 + dataSize, 4);
  header.write("WAVE", 8, "ascii");
  header.write("fmt ", 12, "ascii");
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write("data", 36, "ascii");
  header.writeUInt32LE(dataSize, 40);

  return Buffer.concat([header, cleanedPcm]);
}

async function synthesizeWithGeminiTts(
  text: string,
  voice: string,
  audition = false,
  _speedHint: "normal" | "slow" = "normal",
  preferFullModel = false
): Promise<{ wav: Buffer; cacheHit: boolean; modelUsed: string }> {
  const gemini = getGeminiClient();
  if (!gemini) {
    throw new Error("GEMINI_API_KEY is not configured for Gemini TTS.");
  }

  const geminiVoice = resolveGeminiVoice(voice);
  const spokenScript = cleanSpokenLine(text);

  const preferLite = !preferFullModel && (audition || spokenScript.length <= 220);
  const baseModels = preferLite
    ? [GEMINI_TTS_MODELS[1], GEMINI_TTS_MODELS[0], GEMINI_TTS_MODELS[2]]
    : [...GEMINI_TTS_MODELS];
  const candidateModels = orderGeminiModelsByCooldown(baseModels);

  let lastError: any = null;
  for (const modelCandidate of candidateModels) {
    const cacheKey = `${modelCandidate}::${geminiVoice}::${spokenScript}`;
    const cached = geminiTtsCache.get(cacheKey);
    if (cached) {
      geminiTtsCache.delete(cacheKey);
      geminiTtsCache.set(cacheKey, cached);
      return { wav: cached.wav, cacheHit: true, modelUsed: cached.modelUsed };
    }

    try {
      const response = await gemini.models.generateContent({
        model: modelCandidate,
        contents: [
          {
            role: "user",
            parts: [{ text: spokenScript }],
          },
        ],
        config: {
          responseModalities: ["AUDIO"],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: {
                voiceName: geminiVoice,
              },
            },
          },
        },
      });

      const { pcmChunks, sampleRate } = extractPcmFromGeminiResponse(response);
      if (pcmChunks.length === 0) {
        throw new Error(`Gemini TTS (${modelCandidate}) returned no audio payload.`);
      }

      const wav = pcmToWavBuffer(Buffer.concat(pcmChunks), sampleRate);
      geminiTtsCache.set(cacheKey, { wav, modelUsed: modelCandidate });
      if (geminiTtsCache.size > GEMINI_TTS_CACHE_MAX) {
        const firstKey = geminiTtsCache.keys().next().value;
        if (firstKey !== undefined) geminiTtsCache.delete(firstKey);
      }
      return { wav, cacheHit: false, modelUsed: modelCandidate };
    } catch (err: any) {
      lastError = err;
      const status = Number(err?.status || 0);
      const msg = String(err?.message || "");
      markGeminiModelCooldown(modelCandidate, status, msg);
      const isRetryable =
        status === 400 ||
        status === 404 ||
        status === 429 ||
        status === 503 ||
        /not found|quota|exhausted|unavailable|unsupported/i.test(msg);
      if (!isRetryable) throw err;
      console.log(`Gemini TTS model ${modelCandidate} skipped (${status || msg}), trying next fallback...`);
    }
  }

  throw lastError || new Error("All Gemini TTS models failed.");
}

async function synthesizeMultiSpeakerGeminiDialogue(
  turns: Array<{ speaker: "A" | "B"; text: string }>,
  voiceA: string,
  voiceB: string
): Promise<{ wav: Buffer; cacheHit: boolean; modelUsed: string }> {
  const gemini = getGeminiClient();
  if (!gemini) {
    throw new Error("GEMINI_API_KEY is not configured for Gemini TTS.");
  }

  const gVoiceA = resolveGeminiVoice(voiceA);
  const gVoiceB = resolveGeminiVoice(voiceB);
  const transcript = turns
    .map((t) => `${t.speaker === "A" ? "SpeakerA" : "SpeakerB"}: ${cleanSpokenLine(t.text)}`)
    .filter(Boolean)
    .join("\n");

  const candidateModels = orderGeminiModelsByCooldown([
    GEMINI_TTS_MODELS[0],
    GEMINI_TTS_MODELS[2],
  ]);

  let lastError: any = null;
  for (const modelCandidate of candidateModels) {
    const cacheKey = `multi::${modelCandidate}::${gVoiceA}::${gVoiceB}::${transcript}`;
    const cached = geminiTtsCache.get(cacheKey);
    if (cached) {
      geminiTtsCache.delete(cacheKey);
      geminiTtsCache.set(cacheKey, cached);
      return { wav: cached.wav, cacheHit: true, modelUsed: cached.modelUsed };
    }

    try {
      const response = await gemini.models.generateContent({
        model: modelCandidate,
        contents: [
          {
            role: "user",
            parts: [{ text: transcript }],
          },
        ],
        config: {
          responseModalities: ["AUDIO"],
          speechConfig: {
            multiSpeakerVoiceConfig: {
              speakerVoiceConfigs: [
                {
                  speaker: "SpeakerA",
                  voiceConfig: {
                    prebuiltVoiceConfig: {
                      voiceName: gVoiceA,
                    },
                  },
                },
                {
                  speaker: "SpeakerB",
                  voiceConfig: {
                    prebuiltVoiceConfig: {
                      voiceName: gVoiceB,
                    },
                  },
                },
              ],
            },
          },
        },
      });

      const { pcmChunks, sampleRate } = extractPcmFromGeminiResponse(response);
      if (pcmChunks.length === 0) {
        throw new Error(`Gemini multi-speaker TTS (${modelCandidate}) returned no audio payload.`);
      }

      const wav = pcmToWavBuffer(Buffer.concat(pcmChunks), sampleRate);
      geminiTtsCache.set(cacheKey, { wav, modelUsed: modelCandidate });
      if (geminiTtsCache.size > GEMINI_TTS_CACHE_MAX) {
        const firstKey = geminiTtsCache.keys().next().value;
        if (firstKey !== undefined) geminiTtsCache.delete(firstKey);
      }
      return { wav, cacheHit: false, modelUsed: modelCandidate };
    } catch (err: any) {
      lastError = err;
      const status = Number(err?.status || 0);
      const msg = String(err?.message || "");
      markGeminiModelCooldown(modelCandidate, status, msg);
      const isRetryable =
        status === 400 ||
        status === 404 ||
        status === 429 ||
        status === 503 ||
        /not found|quota|exhausted|unavailable|unsupported/i.test(msg);
      if (!isRetryable) throw err;
      console.log(
        `Gemini multi-speaker TTS (${modelCandidate}) skipped (${status || msg}), trying next fallback...`
      );
    }
  }

  throw lastError || new Error("All Gemini multi-speaker TTS models failed.");
}

function resolveServerBind(): { port: number; host: string } {
  let cliPort: number | undefined;
  let cliHost: string | undefined;
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--port" && args[i + 1]) {
      cliPort = Number(args[++i]);
    } else if (arg.startsWith("--port=")) {
      cliPort = Number(arg.slice("--port=".length));
    } else if (arg === "--host" && args[i + 1]) {
      cliHost = args[++i];
    } else if (arg.startsWith("--host=")) {
      cliHost = arg.slice("--host=".length);
    }
  }

  const envPort = Number(process.env.PORT);
  const port =
    cliPort && Number.isFinite(cliPort) && cliPort > 0
      ? cliPort
      : envPort && Number.isFinite(envPort) && envPort > 0
        ? envPort
        : 3000;
  const host = cliHost && cliHost.trim() ? cliHost.trim() : "0.0.0.0";
  return { port, host };
}

async function startServer() {
  const app = express();
  const { port: PORT, host: HOST } = resolveServerBind();

  app.use(express.json({ limit: "15mb" }));

  // 0. Health & capability catalog
  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      aiConfigured: isAiConfigured(),
      geminiTtsConfigured: isGeminiConfigured(),
      newsConfigured: Boolean(process.env.WORLD_NEWS_API_KEY?.trim()),
      model: DEFAULT_TEXT_MODEL,
      models: {
        text: ALLOWED_TEXT_MODELS,
        vision: VISION_MODEL,
        stt: [STT_PRIMARY_MODEL, STT_FALLBACK_MODEL],
        tts: TTS_MODEL,
        ttsFallback: GEMINI_TTS_MODELS,
        voices: ORPHEUS_VOICES,
        geminiVoices: GEMINI_VOICES,
      },
    });
  });

  // 1. Pragmatic Register Spectrum (3 contrasting native alternatives + prosody + memory prompt)
  async function handleSuggestSpectrum(req: express.Request, res: express.Response) {
    const groq = getGroqClient();
    if (!groq) {
      return res.status(503).json({
        error: "GROQ_API_KEY is not configured on the server.",
      });
    }

    try {
      const {
        original,
        formality = "Professional",
        directness = "Neutral",
        intent = "Explain",
        focusCustom = false,
        model,
      } = req.body;

      if (!original || !String(original).trim()) {
        return res.status(400).json({ error: "Missing original phrase" });
      }

      const registerInstruction = focusCustom
        ? `Create 3 distinct native alternatives:
1. Variant 1 MUST strictly match the user's selected setting: Formality="${formality}", Directness="${directness}", Intent="${intent}". Give it an accurate registerLabel (e.g. "${formality} · ${directness}").
2. Variant 2 MUST show a contrasting polite/tactful register (for elders, teachers, leaders, or formal moments).
3. Variant 3 MUST show a contrasting warm everyday register (for friends, family, or casual chats).`
        : `Create 3 contrasting social-register native alternatives across everyday life, school, and work so the learner can compare how tone changes across relationships:
1. "Polite & Tactful" (Formality: "Formal", Directness: "Diplomatic", Intent: "${intent}") — respectful for teachers, elders, leaders, or delicate moments
2. "Clear & Respectful" (Formality: "Professional", Directness: "Neutral", Intent: "${intent}") — poised for school, teamwork, community, or work
3. "Warm & Everyday" (Formality: "Casual", Directness: "Direct", Intent: "${intent}") — relaxed, authentic with friends and family`;

      const prompt = `You are an elite American English pragmatics, prosody, and C1/C2 fluency coach serving learners of all ages (teens, students, everyday speakers, and working adults).
A learner wants to express this rough or basic thought more naturally:
ORIGINAL PHRASE: "${String(original).trim()}"

${registerInstruction}

Match contextExamples and memoryPrompt naturally to the phrase's real-life domain (do NOT force a corporate/office scenario if the phrase is everyday, social, or school-related).

Return ONLY a raw JSON object (no markdown fences) with:
- "originalDiagnosis": 1 concise plain-English sentence explaining why the original phrase sounds overly blunt, textbook, or non-native.
- "memoryPrompt": 1 warm, specific question asking the learner to connect this phrase to a real moment in their life (e.g., "Think of a time someone suggested a plan you weren't sure about—who were you talking to?").
- "variants": an array of exactly 3 objects, each with:
  - "id": short slug ("v1", "v2", "v3")
  - "registerLabel": concise 2-3 word label
  - "formality": "Formal" | "Professional" | "Casual"
  - "directness": "Direct" | "Neutral" | "Diplomatic"
  - "intent": "Explain" | "Persuade" | "Push Back" | "Soften"
  - "nativeAlternative": natural, spoken C1/C2 American English phrasing
  - "coreChunk": the key 3-6 word reusable expression inside THIS specific variant (NEVER generic sentence starters like "I think" or "we need"). If the full nativeAlternative is 6 words or fewer, use the full nativeAlternative.
  - "youglishQuery": the exact natural phrase to look up on YouGlish for THIS variant (if nativeAlternative is <= 6 words, use the full sentence; if longer, use the complete 3-6 word idiomatic chunk).
  - "youtubeQuery": the exact natural phrase to search on YouTube in quotes to hear native speakers saying THIS expression.
  - "socialSubtext": 1 short sentence describing how a native listener emotionally perceives this phrasing
  - "prosodyMap": the exact nativeAlternative marked up for rhythm: **BOLD** the primary stressed words, use " / " between natural thought-group pauses, and use "‿" between connected-speech links (e.g., "kind‿of").
  - "linguisticNotes": 1-2 crisp sentences explaining the idiom, softener, phrasal verb, or connected speech feature.
  - "contextExamples": array of 2 objects { "setting": string, "line": string } showing how this expression works in 2 different everyday or workplace contexts.`;

      const { content, modelUsed } = await runChatCompletion({
        groq,
        model,
        messages: [
          {
            role: "system",
            content:
              "You are an expert American English pragmatics and prosody coach. Output ONLY valid raw JSON.",
          },
          { role: "user", content: prompt },
        ],
        temperature: 0.7,
      });

      const parsed = extractJson<any>(content);
      const rawVariants = Array.isArray(parsed?.variants) ? parsed.variants : [];

      const variants = rawVariants.slice(0, 3).map((v: any, idx: number) => {
        const nativeAlt = String(v?.nativeAlternative || "").trim();
        const media = buildMediaUrls({
          nativePhrase: nativeAlt,
          coreChunk: String(v?.coreChunk || ""),
          youglishQuery: String(v?.youglishQuery || ""),
          youtubeQuery: String(v?.youtubeQuery || ""),
        });
        return {
          id: String(v?.id || `v${idx + 1}`),
          registerLabel: String(v?.registerLabel || `Option ${idx + 1}`),
          formality: String(v?.formality || formality),
          directness: String(v?.directness || directness),
          intent: String(v?.intent || intent),
          nativeAlternative: nativeAlt,
          socialSubtext: String(v?.socialSubtext || ""),
          prosodyMap: String(v?.prosodyMap || nativeAlt),
          linguisticNotes: String(v?.linguisticNotes || ""),
          contextExamples: Array.isArray(v?.contextExamples)
            ? v.contextExamples.slice(0, 2).map((c: any) => ({
                setting: String(c?.setting || "Real-world context"),
                line: String(c?.line || ""),
              }))
            : [],
          coreChunk: media.coreChunk,
          youtubeUrl: media.youtubeUrl,
          youglishUrl: media.youglishUrl,
        };
      });

      if (variants.length === 0) {
        return res.status(502).json({
          error: "AI returned an incomplete response. Please click Upgrade again.",
        });
      }

      res.json({
        originalDiagnosis: String(parsed?.originalDiagnosis || ""),
        memoryPrompt: String(
          parsed?.memoryPrompt || "When was a real moment you wished you had said this?"
        ),
        coreChunk: variants[0]?.coreChunk || "",
        variants,
        modelUsed,
      });
    } catch (error: any) {
      handleAiError(res, error, "Error generating pragmatic spectrum:");
    }
  }

  app.post("/api/suggest-spectrum", handleSuggestSpectrum);

  // Backwards-compatible single-phrase /api/suggest wrapper
  app.post("/api/suggest", async (req, res) => {
    const groq = getGroqClient();
    if (!groq) {
      return res.status(503).json({ error: "GROQ_API_KEY is not configured on the server." });
    }
    try {
      const { original, formality, directness, intent, model } = req.body;
      if (!original) return res.status(400).json({ error: "Missing original phrase" });

      const prompt = `Transform "${original}" into a natural American English native alternative matching Formality="${formality || "Professional"}", Directness="${directness || "Neutral"}", Intent="${intent || "Explain"}".
Return ONLY raw JSON with keys: "native_alternative", "prosody_map", "linguistic_notes", "youtube_search_query", "youglish_query".`;

      const { content } = await runChatCompletion({
        groq,
        model,
        messages: [
          { role: "system", content: "You are an American English fluency coach. Output raw JSON only." },
          { role: "user", content: prompt },
        ],
        temperature: 0.7,
      });

      res.json(extractJson(content));
    } catch (error: any) {
      handleAiError(res, error, "Error generating suggestion:");
    }
  });

  // 2. Catch in the Wild: Vision (Qwen 3.8 27B) or Raw Text phrase extraction
  app.post("/api/extract-wild-phrases", async (req, res) => {
    const groq = getGroqClient();
    if (!groq) {
      return res.status(503).json({ error: "GROQ_API_KEY is not configured on the server." });
    }

    try {
      const { imageDataUrl, rawText, model } = req.body;
      if (!imageDataUrl && (!rawText || !String(rawText).trim())) {
        return res.status(400).json({ error: "Provide an image or pasted text to extract phrases from." });
      }

      const instruction = `You are a C1/C2 American English fluency coach helping a learner notice high-value natural idioms, collocations, and pragmatic expressions from real-world media (emails, articles, Slack messages, subtitles, or notes).

Extract 3 to 5 of the most useful reusable C1/C2 phrases/chunks from the content.
Return ONLY a raw JSON object (no markdown fences) with:
- "sourceSummary": 1 short sentence describing what the snippet is about.
- "phrases": array of 3-5 objects, each with:
  - "originalBasic": how a B1/B2 learner would say the same idea plainly
  - "nativeAlternative": the natural C1/C2 phrase (extracted or cleanly adapted into a complete reusable spoken sentence)
  - "coreChunk": the 2-5 word core expression
  - "registerLabel": short label (e.g. "Executive Diplomatic", "Idiomatic Peer", "Warm Casual")
  - "formality": "Formal" | "Professional" | "Casual"
  - "directness": "Direct" | "Neutral" | "Diplomatic"
  - "intent": "Explain" | "Persuade" | "Push Back" | "Soften"
  - "socialSubtext": 1 short sentence on when & why native speakers reach for this phrase
  - "prosodyMap": nativeAlternative marked with **STRESS**, " / " pause breaks, and "‿" connected links
  - "linguisticNotes": 1-2 crisp sentences on nuance or usage
  - "memoryPrompt": 1 short personal reflection question so the learner connects it to their own life
  - "contextExamples": array of 2 objects { "setting": string, "line": string }`;

      let rawContent = "";
      let modelUsed = VISION_MODEL;

      if (imageDataUrl) {
        const response = await groq.chat.completions.create({
          model: VISION_MODEL,
          messages: [
            {
              role: "user",
              content: [
                { type: "image_url", image_url: { url: imageDataUrl } },
                { type: "text", text: instruction },
              ],
            },
          ],
          temperature: 0.45,
          max_tokens: 2400,
        });
        rawContent = response.choices[0]?.message?.content || "";
      } else {
        const resChat = await runChatCompletion({
          groq,
          model,
          messages: [
            { role: "system", content: "You are a C1/C2 English fluency coach. Output raw JSON only." },
            { role: "user", content: `${instruction}\n\nSOURCE TEXT:\n"""\n${String(rawText).slice(0, 4000)}\n"""` },
          ],
          temperature: 0.5,
        });
        rawContent = resChat.content;
        modelUsed = resChat.modelUsed;
      }

      const parsed = extractJson<any>(rawContent);
      const rawPhrases = Array.isArray(parsed?.phrases) ? parsed.phrases : [];
      const phrases = rawPhrases.map((p: any) => {
        const nativeAlt = String(p?.nativeAlternative || "").trim();
        const media = buildMediaUrls({
          nativePhrase: nativeAlt,
          coreChunk: String(p?.coreChunk || ""),
        });
        return {
          originalBasic: String(p?.originalBasic || ""),
          nativeAlternative: nativeAlt,
          coreChunk: media.coreChunk,
          registerLabel: String(p?.registerLabel || "Natural C1/C2"),
          formality: String(p?.formality || "Professional"),
          directness: String(p?.directness || "Neutral"),
          intent: String(p?.intent || "Explain"),
          socialSubtext: String(p?.socialSubtext || ""),
          prosodyMap: String(p?.prosodyMap || nativeAlt),
          linguisticNotes: String(p?.linguisticNotes || ""),
          memoryPrompt: String(p?.memoryPrompt || "Where could you use this phrase this week?"),
          contextExamples: Array.isArray(p?.contextExamples)
            ? p.contextExamples.slice(0, 2).map((c: any) => ({
                setting: String(c?.setting || "Real-world context"),
                line: String(c?.line || ""),
              }))
            : [],
          youtubeUrl: media.youtubeUrl,
          youglishUrl: media.youglishUrl,
        };
      });

      res.json({
        sourceSummary: String(parsed?.sourceSummary || "Extracted native expressions"),
        phrases,
        modelUsed,
      });
    } catch (error: any) {
      handleAiError(res, error, "Error extracting wild phrases:");
    }
  });

  // 3. Whisper Large v3 Turbo Speech-to-Text
  app.post("/api/transcribe", async (req, res) => {
    const groq = getGroqClient();
    if (!groq) {
      return res.status(503).json({ error: "GROQ_API_KEY is not configured on the server." });
    }

    try {
      const { audioBase64, mimeType = "audio/webm" } = req.body;
      if (!audioBase64 || typeof audioBase64 !== "string") {
        return res.status(400).json({ error: "Missing audio payload" });
      }

      const cleanedBase64 = audioBase64.includes(",") ? audioBase64.split(",")[1] : audioBase64;
      const buffer = Buffer.from(cleanedBase64, "base64");
      if (buffer.length < 100) {
        return res.status(400).json({ error: "Recording too short. Speak for at least 1–2 seconds." });
      }

      const ext = mimeType.includes("mp4")
        ? "m4a"
        : mimeType.includes("ogg")
          ? "ogg"
          : mimeType.includes("wav")
            ? "wav"
            : "webm";

      const file = await toFile(buffer, `fluency-recording.${ext}`, { type: mimeType });

      let result: any;
      let modelUsed = STT_PRIMARY_MODEL;
      try {
        result = await groq.audio.transcriptions.create({
          file,
          model: STT_PRIMARY_MODEL,
          language: "en",
          prompt: "Include natural spoken words and hesitations like um, uh, like, you know.",
        });
      } catch (err: any) {
        console.warn("Primary Whisper failed, falling back to whisper-large-v3:", err?.message);
        modelUsed = STT_FALLBACK_MODEL;
        const retryFile = await toFile(buffer, `fluency-recording.${ext}`, { type: mimeType });
        result = await groq.audio.transcriptions.create({
          file: retryFile,
          model: STT_FALLBACK_MODEL,
          language: "en",
          prompt: "Include natural spoken words and hesitations like um, uh, like, you know.",
        });
      }

      res.json({ text: (result?.text || "").trim(), modelUsed });
    } catch (error: any) {
      handleAiError(res, error, "Error transcribing audio:");
    }
  });

  // 4. Hybrid Neural TTS (Single Voice)
  app.post("/api/tts", async (req, res) => {
    try {
      const {
        text,
        voice = "troy",
        provider = "auto",
        audition = false,
        speedHint = "normal",
      } = req.body;
      if (!text || typeof text !== "string" || !text.trim()) {
        return res.status(400).json({ error: "Missing text to speak" });
      }

      const safeOrpheusVoice = resolveOrpheusVoice(voice);
      const safeGeminiVoice = resolveGeminiVoice(voice);
      const safeProvider: "auto" | "groq" | "gemini" =
        provider === "groq" || provider === "gemini" ? provider : "auto";
      const safeSpeed: "normal" | "slow" = speedHint === "slow" ? "slow" : "normal";
      const isAudition = Boolean(audition);

      const sendGeminiAudio = async () => {
        const { wav, cacheHit, modelUsed } = await synthesizeWithGeminiTts(
          text,
          safeGeminiVoice,
          isAudition,
          safeSpeed
        );
        res.setHeader("Access-Control-Expose-Headers", "X-TTS-Provider, X-TTS-Voice, X-TTS-Chunks, X-TTS-Cache-Hits");
        res.setHeader("Content-Type", "audio/wav");
        res.setHeader("Content-Length", String(wav.length));
        res.setHeader("X-TTS-Provider", modelUsed);
        res.setHeader("X-TTS-Voice", safeGeminiVoice);
        res.setHeader("X-TTS-Chunks", "1");
        res.setHeader("X-TTS-Cache-Hits", cacheHit ? "1" : "0");
        return res.send(wav);
      };

      if (safeProvider === "gemini") {
        return await sendGeminiAudio();
      }

      // Day-1 improvement: route long text (> 1000 chars) straight to Gemini when configured
      if (safeProvider === "auto" && isGeminiConfigured() && text.length > 1000) {
        return await sendGeminiAudio();
      }

      const groqCoolingDown =
        liveResetAtMs > Date.now() &&
        ((liveRemainingTokens !== null && liveRemainingTokens <= 0) ||
          (liveRemainingRequests !== null && liveRemainingRequests <= 0));

      if (safeProvider === "auto" && groqCoolingDown && isGeminiConfigured()) {
        console.log("Groq Orpheus cooling down; routing straight to Gemini 3.8 TTS.");
        return await sendGeminiAudio();
      }

      const groq = getGroqClient();
      if (groq) {
        try {
          const segments = splitTextForOrpheus(text, 195, 70).slice(0, 28);
          if (segments.length === 0) {
            return res.status(400).json({ error: "No speakable text provided" });
          }

          const wavParts: Array<{ buf: Buffer; pauseAfterMs: number }> = [];
          let cacheHits = 0;

          for (const seg of segments) {
            const { buf, cacheHit } = await synthesizeOrpheusChunkWithRetry(groq, safeOrpheusVoice, seg.text);
            if (cacheHit) cacheHits++;
            wavParts.push({ buf, pauseAfterMs: seg.pauseAfterMs });
          }

          const merged = buildMergedWav(wavParts, { cleanEachPart: true });
          res.setHeader("Access-Control-Expose-Headers", "X-TTS-Provider, X-TTS-Voice, X-TTS-Chunks, X-TTS-Cache-Hits");
          res.setHeader("Content-Type", "audio/wav");
          res.setHeader("Content-Length", String(merged.length));
          res.setHeader("X-TTS-Provider", "groq-orpheus");
          res.setHeader("X-TTS-Voice", safeOrpheusVoice);
          res.setHeader("X-TTS-Chunks", String(segments.length));
          res.setHeader("X-TTS-Cache-Hits", String(cacheHits));
          return res.send(merged);
        } catch (groqErr: any) {
          if (safeProvider === "auto" && isGeminiConfigured()) {
            console.log("Groq Orpheus unavailable; falling back to Gemini TTS:", groqErr?.message);
            return await sendGeminiAudio();
          }
          throw groqErr;
        }
      } else if (safeProvider === "auto" && isGeminiConfigured()) {
        return await sendGeminiAudio();
      }

      return res.status(503).json({
        error: "Neither GROQ_API_KEY nor GEMINI_API_KEY is configured for TTS.",
        fallbackToBrowser: true,
      });
    } catch (error: any) {
      console.error("Hybrid TTS error:", error);
      const status = Number(error?.status || 500);
      const message = error?.error?.message || error?.message || "Neural TTS unavailable";
      return res.status(status >= 400 && status < 600 ? status : 500).json({
        error: message,
        retryAfterSec: typeof error?.retryAfterSec === "number" ? error.retryAfterSec : undefined,
        fallbackToBrowser: true,
      });
    }
  });

  // 5. Two-Voice Dialogue Synthesis (Consistent single provider across all turns so WAV formats match)
  app.post("/api/tts-dialogue", async (req, res) => {
    try {
      const { turns, voiceA = "Charon", voiceB = "Aoede", provider = "auto" } = req.body;
      if (!Array.isArray(turns) || turns.length === 0) {
        return res.status(400).json({ error: "Missing dialogue turns" });
      }

      const cappedTurns = turns
        .slice(0, 16)
        .map((t: any) => ({
          speaker: t?.speaker === "B" ? ("B" as const) : ("A" as const),
          text: String(t?.text || "").trim(),
        }))
        .filter((t) => t.text.length > 0);

      if (cappedTurns.length === 0) {
        return res.status(400).json({ error: "No speakable dialogue turns provided" });
      }

      const safeProvider: "auto" | "groq" | "gemini" =
        provider === "groq" || provider === "gemini" ? provider : "auto";

      // Choose ONE consistent engine for the entire dialogue so sampleRate/channels match cleanly
      const useGemini =
        safeProvider === "gemini" || (safeProvider === "auto" && isGeminiConfigured());

      if (useGemini) {
        if (!isGeminiConfigured()) {
          return res.status(503).json({
            error: "GEMINI_API_KEY is not configured for Gemini Dialogue TTS.",
            fallbackToBrowser: true,
          });
        }
        const gVoiceA = resolveGeminiVoice(voiceA);
        const gVoiceB = resolveGeminiVoice(voiceB);

        try {
          const singleCall = await synthesizeMultiSpeakerGeminiDialogue(
            cappedTurns,
            gVoiceA,
            gVoiceB
          );
          res.setHeader(
            "Access-Control-Expose-Headers",
            "X-TTS-Provider, X-TTS-Voice, X-TTS-Chunks, X-TTS-Cache-Hits, X-TTS-Turns"
          );
          res.setHeader("Content-Type", "audio/wav");
          res.setHeader("Content-Length", String(singleCall.wav.length));
          res.setHeader("X-TTS-Provider", singleCall.modelUsed);
          res.setHeader("X-TTS-Voice", `${gVoiceA} + ${gVoiceB}`);
          res.setHeader("X-TTS-Chunks", "1");
          res.setHeader("X-TTS-Cache-Hits", singleCall.cacheHit ? "1" : "0");
          res.setHeader("X-TTS-Turns", String(cappedTurns.length));
          return res.send(singleCall.wav);
        } catch (multiErr: any) {
          console.log(
            "Multi-speaker Gemini dialogue unavailable, falling back to per-turn synthesis:",
            multiErr?.message
          );
        }

        const wavParts: Array<{ buf: Buffer; pauseAfterMs: number }> = [];
        let cacheHits = 0;
        let modelUsed = GEMINI_TTS_MODELS[0] as string;

        for (const turn of cappedTurns) {
          const speakerVoice = turn.speaker === "A" ? gVoiceA : gVoiceB;
          const result = await synthesizeWithGeminiTts(turn.text, speakerVoice, false, "normal", true);
          if (result.cacheHit) cacheHits++;
          modelUsed = result.modelUsed;
          wavParts.push({ buf: result.wav, pauseAfterMs: 260 });
        }

        const merged = buildMergedWav(wavParts, { cleanEachPart: false });
        res.setHeader(
          "Access-Control-Expose-Headers",
          "X-TTS-Provider, X-TTS-Voice, X-TTS-Chunks, X-TTS-Cache-Hits, X-TTS-Turns"
        );
        res.setHeader("Content-Type", "audio/wav");
        res.setHeader("Content-Length", String(merged.length));
        res.setHeader("X-TTS-Provider", modelUsed);
        res.setHeader("X-TTS-Voice", `${gVoiceA} + ${gVoiceB}`);
        res.setHeader("X-TTS-Chunks", String(cappedTurns.length));
        res.setHeader("X-TTS-Cache-Hits", String(cacheHits));
        res.setHeader("X-TTS-Turns", String(cappedTurns.length));
        return res.send(merged);
      }

      // Groq Orpheus path
      const groq = getGroqClient();
      if (!groq) {
        return res.status(503).json({
          error: "Neither GEMINI_API_KEY nor GROQ_API_KEY is configured for dialogue TTS.",
          fallbackToBrowser: true,
        });
      }

      const oVoiceA = resolveOrpheusVoice(voiceA);
      const oVoiceB = resolveOrpheusVoice(voiceB);
      const wavParts: Array<{ buf: Buffer; pauseAfterMs: number }> = [];
      let cacheHits = 0;
      let totalChunks = 0;

      for (const turn of cappedTurns) {
        const speakerVoice = turn.speaker === "A" ? oVoiceA : oVoiceB;
        const segs = splitTextForOrpheus(turn.text, 195, 70);
        for (let idx = 0; idx < segs.length; idx++) {
          const seg = segs[idx];
          const { buf, cacheHit } = await synthesizeOrpheusChunkWithRetry(groq, speakerVoice, seg.text);
          if (cacheHit) cacheHits++;
          totalChunks++;
          const isLastSegOfTurn = idx === segs.length - 1;
          wavParts.push({ buf, pauseAfterMs: isLastSegOfTurn ? 260 : seg.pauseAfterMs });
        }
      }

      const merged = buildMergedWav(wavParts, { cleanEachPart: true });
      res.setHeader(
        "Access-Control-Expose-Headers",
        "X-TTS-Provider, X-TTS-Voice, X-TTS-Chunks, X-TTS-Cache-Hits, X-TTS-Turns"
      );
      res.setHeader("Content-Type", "audio/wav");
      res.setHeader("Content-Length", String(merged.length));
      res.setHeader("X-TTS-Provider", "groq-orpheus");
      res.setHeader("X-TTS-Voice", `${oVoiceA} + ${oVoiceB}`);
      res.setHeader("X-TTS-Chunks", String(totalChunks));
      res.setHeader("X-TTS-Cache-Hits", String(cacheHits));
      res.setHeader("X-TTS-Turns", String(cappedTurns.length));
      return res.send(merged);
    } catch (error: any) {
      console.error("Dialogue TTS error:", error);
      const status = Number(error?.status || 500);
      return res.status(status >= 400 && status < 600 ? status : 500).json({
        error: error?.message || "Dialogue audio synthesis failed",
        fallbackToBrowser: true,
      });
    }
  });

  // 6. Active Gym Challenge Generator (Pragmatic Fit OR Context Transfer Cloze)
  app.post("/api/gym-challenge", async (req, res) => {
    const groq = getGroqClient();
    if (!groq) {
      return res.status(503).json({ error: "GROQ_API_KEY is not configured on the server." });
    }

    try {
      const { mode = "pragmatic-fit", phrase, model, recentSettings = [] } = req.body;
      if (!phrase || !phrase.target) {
        return res.status(400).json({ error: "Missing phrase data for drill" });
      }

      const recentList = Array.isArray(recentSettings)
        ? recentSettings
            .map((s) => (typeof s === "string" ? s.trim() : ""))
            .filter(Boolean)
            .slice(0, 8)
        : [];
      const avoidLine = recentList.length > 0 ? `Avoid repeating these recent settings: ${recentList.join(", ")}.` : "";

      const originalThought = String(phrase.original || "").trim();
      const targetPhrase = String(phrase.target || "").trim();
      const coreHint = String(phrase.coreChunk || phrase.target || "").trim();
      const intent = String(phrase.intent || "").trim();
      const socialSubtext = String(phrase.socialSubtext || "").trim();
      const notes = String(phrase.notes || "").trim();
      const anchor = String(phrase.anchor || "").trim();
      const registerLabel = String(phrase.registerLabel || "").trim();
      const formality = String(phrase.formality || "Conversational").trim();
      const directness = String(phrase.directness || "Neutral").trim();

      if (mode === "context-cloze") {
        const prompt = `Create ONE fresh, realistic everyday, school, or workplace sentence that fits the exact meaning and social tone of the target phrase below (DIFFERENT from the learner's original wording) and naturally uses its core chunk.

Target Native Phrase: "${targetPhrase}"
Core Chunk to test: "${coreHint}"
${originalThought ? `Original thought: "${originalThought}"` : ""}
${intent ? `Communicative intent: ${intent}` : ""}
${socialSubtext ? `Social nuance: ${socialSubtext}` : ""}
${anchor ? `Learner memory anchor (use only as thematic inspiration if helpful, do not copy verbatim): "${anchor}"` : ""}
Register: ${registerLabel ? `${registerLabel} · ` : ""}${formality}, ${directness}
${avoidLine}

Rules:
- Match the actual topic and domain of the phrase (friends/family hangout, coffee shop, texting, classroom/study group, hobby/errand, or work ONLY if the phrase is clearly work-related).
- NEVER use corporate meeting clichés ("weekly briefing", "quarterly planning meeting", "department meeting") or default names ("Alex", "Jordan", "Sam"). Prefer "I", "you", "we", or natural relationship nouns ("my roommate", "a friend", "our coach", "a classmate"). Strictly gender-neutral (no he/she/him/her/his/hers).
- Replace ONLY the core idiom/expression in that new sentence with "_____" so the learner recalls the pattern from context.

Return ONLY raw JSON:
- "setting": 2-4 word context label matching the domain (e.g. "Weekend Trip Plan", "Roommate Kitchen Chat", "Study Group Debate")
- "sentenceWithBlank": the fresh sentence containing "_____"
- "answerChunk": the exact words that fill the blank (concise 2-6 word chunk)
- "hint": a short 3-6 word semantic hint (do NOT reveal the answer words)
- "fullSentence": the complete sentence with the blank filled in`;

        const { content } = await runChatCompletion({
          groq,
          model,
          messages: [
            { role: "system", content: "You design C1/C2 pattern-transfer cloze drills. Output raw JSON only." },
            { role: "user", content: prompt },
          ],
          temperature: 0.8,
        });

        const parsed = extractJson<any>(content);
        const answerChunk = String(parsed?.answerChunk || coreHint).trim() || coreHint;
        const fullSentence = String(parsed?.fullSentence || targetPhrase).trim() || targetPhrase;
        let sentenceWithBlank = String(parsed?.sentenceWithBlank || "")
          .replace(/_{3,}/g, "_____")
          .trim();

        if (!sentenceWithBlank.includes("_____")) {
          const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
          const chunkCandidates = [answerChunk, coreHint].filter(Boolean);
          let replaced = "";
          for (const cand of chunkCandidates) {
            const re = new RegExp(escapeRegex(cand), "i");
            if (re.test(fullSentence)) {
              replaced = fullSentence.replace(re, "_____");
              break;
            }
          }
          sentenceWithBlank = replaced || sentenceWithBlank || fullSentence;
        }

        return res.json({
          mode: "context-cloze",
          setting: String(parsed?.setting || "Real-World Transfer").trim(),
          sentenceWithBlank,
          answerChunk,
          hint: String(parsed?.hint || "Think of the idiomatic chunk").trim(),
          fullSentence,
        });
      }

      // Default: pragmatic-fit
      const prompt = `Design a vivid, natural Pragmatic Fit micro-drill tailored specifically to the meaning and social nuance of this phrase:

Target Native Phrase: "${targetPhrase}"
Core Chunk: "${coreHint}"
${originalThought ? `Original blunt/literal thought: "${originalThought}"` : ""}
${intent ? `Communicative intent: ${intent}` : ""}
${socialSubtext ? `Social subtext: ${socialSubtext}` : ""}
${notes ? `Coaching note: ${notes}` : ""}
${anchor ? `Learner personal anchor (thematic inspiration only, do not copy verbatim): "${anchor}"` : ""}
Register: ${registerLabel ? `${registerLabel} · ` : ""}${formality} · ${directness}
${avoidLine}

CRITICAL RULES:
1. CONTENT-FIRST MATCHING: Build the situation directly around what the Target Native Phrase actually says and means. Do NOT turn an everyday comment, plan change, story, or observation into a disagreement or generic office announcement unless the phrase itself is specifically about disagreeing.
2. NATURAL DOMAIN VARIETY (NO CLICHÉS): Pick the most fitting real-life setting for THIS phrase (e.g. texting a friend, coffee shop catch-up, family dinner, classroom or study group, roommate chat, hobby/club, travel or store counter — use a workplace setting ONLY if the phrase itself clearly belongs at work). NEVER use "weekly briefing", "quarterly planning meeting", "department meeting", or "cross-departmental initiative" unless the phrase is explicitly about corporate planning.
3. 2ND-PERSON ("YOU") + NO BOILERPLATE NAMES: Write the scenario from the learner's perspective ("You..."). Refer to the other person naturally ("a close friend", "your roommate", "a classmate", "your cousin", "a teammate", "someone in your club") instead of repeating "Alex", "Jordan", or "Sam". Keep everything strictly gender-neutral (no he/she/him/her/his/hers).
4. DIRECT CONVERSATIONAL CUE: Include "theySay" — a realistic 1-sentence line the other person just said or texted TO YOU that sets up your reply (use "" only if you are clearly initiating out of the blue).
5. 3 MEANING-ALIGNED OPTIONS: Every option must directly respond to "theySay" (and the scenario) with the SAME underlying message, differing ONLY in pragmatics & tone:
   - bestOption: Natural C1/C2 reply that fits this exact moment and uses the Target Native Phrase (or cleanly weaves in its exact Core Chunk & register).
   - bluntOption: Same intended message, but noticeably too blunt, literal, abrupt, or awkward (draw on Original thought if provided).
   - stiffOption: Same intended message, but overly stiff, textbook, robotic, or mismatched for the social setting.

Return ONLY raw JSON:
- "setting": 2-5 word evocative setting label (e.g. "Saturday Coffee Catch-Up", "Group Project Chat", "Kitchen Counter Chat")
- "scenario": 1-2 crisp 2nd-person sentences putting "you" in the moment
- "theySay": 1 realistic quote the other person just said/texted to you (without outer quotation marks), or "" if unprompted
- "promptQuestion": concise question matching the phrase's intent (e.g. "How do you let them know warmly?")
- "bestOption": { "text": string, "toneTag": string, "feedback": string }
- "bluntOption": { "text": string, "toneTag": string, "feedback": string }
- "stiffOption": { "text": string, "toneTag": string, "feedback": string }`;

      const { content } = await runChatCompletion({
        groq,
        model,
        messages: [
          {
            role: "system",
            content:
              "You design C1/C2 pragmatic judgment drills anchored in real everyday, school, social, and occasional work moments. Output raw JSON only.",
          },
          { role: "user", content: prompt },
        ],
        temperature: 0.85,
      });

      const parsed = extractJson<any>(content);
      const rawOptions = [
        {
          id: "best",
          text: String(parsed?.bestOption?.text || targetPhrase).trim(),
          isBest: true,
          toneTag: String(parsed?.bestOption?.toneTag || "Natural C1/C2 Fit").trim(),
          feedback: String(
            parsed?.bestOption?.feedback || "Matches the social register smoothly and sounds effortless."
          ).trim(),
        },
        {
          id: "blunt",
          text: String(parsed?.bluntOption?.text || originalThought || targetPhrase).trim(),
          isBest: false,
          toneTag: String(parsed?.bluntOption?.toneTag || "Too Blunt / Literal").trim(),
          feedback: String(
            parsed?.bluntOption?.feedback || "Gets the basic point across, but sounds abrupt or unpolished in the moment."
          ).trim(),
        },
        {
          id: "stiff",
          text: String(
            parsed?.stiffOption?.text || `To be completely transparent regarding this matter: ${originalThought || targetPhrase}`
          ).trim(),
          isBest: false,
          toneTag: String(parsed?.stiffOption?.toneTag || "Overly Stiff").trim(),
          feedback: String(
            parsed?.stiffOption?.feedback || "Feels overly formal or textbook for how people actually talk here."
          ).trim(),
        },
      ];

      // Shuffle deterministically-randomly server side
      for (let i = rawOptions.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [rawOptions[i], rawOptions[j]] = [rawOptions[j], rawOptions[i]];
      }

      return res.json({
        mode: "pragmatic-fit",
        setting: String(parsed?.setting || "Real-Life Moment").trim(),
        scenario: String(
          parsed?.scenario || "You are chatting with someone and want to express this thought naturally in the right tone."
        ).trim(),
        theySay: typeof parsed?.theySay === "string" ? parsed.theySay.trim() : "",
        promptQuestion: String(parsed?.promptQuestion || "Which reply lands best here?").trim(),
        options: rawOptions,
      });
    } catch (error: any) {
      handleAiError(res, error, "Error generating gym challenge:");
    }
  });

  // 7. Active Recall Evaluator (Spoken or Typed production)
  app.post("/api/evaluate-recall", async (req, res) => {
    const groq = getGroqClient();
    if (!groq) {
      return res.status(503).json({ error: "GROQ_API_KEY is not configured on the server." });
    }

    try {
      const {
        targetPhrase,
        originalPhrase,
        coreChunk,
        formality,
        directness,
        learnerResponse,
        scenario,
        model,
      } = req.body;

      if (!targetPhrase || !learnerResponse) {
        return res.status(400).json({ error: "Missing target phrase or learner response" });
      }

      const prompt = `Evaluate a learner's active recall attempt in an American English C1/C2 fluency drill.
Be encouraging and fair: accept natural paraphrases or small variations if they nail the meaning, idiomatic chunk, and social register—do NOT require robotic word-for-word perfection.

Original thought: "${originalPhrase || ""}"
Target expression: "${targetPhrase}"
Core chunk: "${coreChunk || ""}"
Target register: ${formality || "Professional"}, ${directness || "Neutral"}
${scenario ? `Prompt context: "${scenario}"` : ""}
Learner's response: "${learnerResponse}"

Return ONLY raw JSON:
- "score": integer 1-5 (5=nailed naturally, 4=very good/minor variation, 3=understandable but missed chunk or register, 2=awkward/partial, 1=off target)
- "verdict": "nailed" | "close" | "retry"
- "naturalnessNote": 1-2 encouraging, specific sentences evaluating their phrasing
- "pragmaticFitNote": 1 sentence on how well their tone matched ${formality || "the"} / ${directness || "target"} register
- "upgradedEcho": the cleanest natural spoken version for them to echo aloud
- "suggestedRating": "again" | "hard" | "good" | "easy"`;

      const { content } = await runChatCompletion({
        groq,
        model,
        messages: [
          { role: "system", content: "You are a supportive American English fluency coach. Output raw JSON only." },
          { role: "user", content: prompt },
        ],
        temperature: 0.4,
      });

      const parsed = extractJson<any>(content);
      const score = Math.max(1, Math.min(5, Math.round(Number(parsed?.score) || 3)));
      const verdict =
        parsed?.verdict === "nailed" || parsed?.verdict === "close" || parsed?.verdict === "retry"
          ? parsed.verdict
          : score >= 4
            ? "nailed"
            : score === 3
              ? "close"
              : "retry";
      const suggestedRating =
        parsed?.suggestedRating === "again" ||
        parsed?.suggestedRating === "hard" ||
        parsed?.suggestedRating === "good" ||
        parsed?.suggestedRating === "easy"
          ? parsed.suggestedRating
          : score >= 5
            ? "easy"
            : score >= 4
              ? "good"
              : score === 3
                ? "hard"
                : "again";

      res.json({
        score,
        verdict,
        naturalnessNote: String(parsed?.naturalnessNote || ""),
        pragmaticFitNote: String(parsed?.pragmaticFitNote || ""),
        upgradedEcho: String(parsed?.upgradedEcho || targetPhrase),
        suggestedRating,
      });
    } catch (error: any) {
      handleAiError(res, error, "Error evaluating recall:");
    }
  });

  // 8. Mission-Driven Speech Lab Analyzer
  app.post("/api/analyze-speech", async (req, res) => {
    const groq = getGroqClient();
    if (!groq) {
      return res.status(503).json({ error: "GROQ_API_KEY is not configured on the server." });
    }

    try {
      const { transcript, style = "Business Casual", topic, targetPhrases = [], model } = req.body;
      if (!transcript || !String(transcript).trim()) {
        return res.status(400).json({ error: "Missing transcript" });
      }

      const targetsText =
        Array.isArray(targetPhrases) && targetPhrases.length > 0
          ? targetPhrases
              .map(
                (t: any) =>
                  `- id="${t.id}" | target="${t.target}" | coreChunk="${t.coreChunk || ""}"`
              )
              .join("\n")
          : "None assigned";

      const prompt = `You are an elite C1/C2 American English speaking coach analyzing a learner's spontaneous speech transcript.
Target Speaking Style: ${style}
${topic ? `Prompt Topic: "${topic}"` : ""}

Assigned Mission Target Phrases (check if the learner naturally used any of these or clear inflections/paraphrases of their coreChunk):
${targetsText}

Learner Transcript:
"""
${String(transcript).trim()}
"""

Return ONLY a raw JSON object (no markdown fences):
- "cefrEstimate": string like "B2" | "B2+" | "C1" | "C1+" | "C2"
- "scores": { "lexicalRange": integer 1-10, "pragmaticTone": integer 1-10, "naturalFlow": integer 1-10 }
- "toneSummary": 2 concise sentences on how the speaker comes across socially and what would unlock the next fluency tier.
- "deployedTargetIds": array of string IDs from the Assigned Mission Target Phrases that the learner successfully deployed naturally (empty array [] if none).
- "deploymentNote": 1 short sentence acknowledging deployed targets or giving a quick tip on how one could have fit naturally.
- "crutchWords": array of up to 4 overused basic/filler habits detected in the transcript (e.g. "very", "good", "thing", "I think maybe"), each { "word": string, "count": number, "alternatives": string[] (2-3 crisp C1/C2 alternatives) }.
- "upgrades": array of up to 5 specific phrases from the transcript that could be elevated to natural C1/C2 phrasing for a ${style} setting, each with:
  - "original": exact quote from transcript
  - "upgraded": natural C1/C2 phrasing
  - "explanation": 1-2 sentence explanation
  - "prosodyMap": upgraded marked with **STRESS**, " / " pauses, and "‿" links
  - "formality": "Formal" | "Professional" | "Casual"
  - "directness": "Direct" | "Neutral" | "Diplomatic"
  - "coreChunk": 2-5 word core expression for lookup`;

      const { content, modelUsed } = await runChatCompletion({
        groq,
        model,
        messages: [
          { role: "system", content: "You are an expert C1/C2 English speaking coach. Output raw JSON only." },
          { role: "user", content: prompt },
        ],
        temperature: 0.55,
      });

      const parsed = extractJson<any>(content);
      const validIds = new Set(
        Array.isArray(targetPhrases) ? targetPhrases.map((t: any) => String(t.id)) : []
      );

      const deployedTargetIds = Array.isArray(parsed?.deployedTargetIds)
        ? parsed.deployedTargetIds.map(String).filter((id: string) => validIds.has(id))
        : [];

      const upgrades = Array.isArray(parsed?.upgrades)
        ? parsed.upgrades.map((u: any) => {
            const upgraded = String(u?.upgraded || "").trim();
            const media = buildMediaUrls({
              nativePhrase: upgraded,
              coreChunk: String(u?.coreChunk || ""),
            });
            return {
              original: String(u?.original || ""),
              upgraded,
              explanation: String(u?.explanation || ""),
              prosodyMap: String(u?.prosodyMap || upgraded),
              formality: String(u?.formality || "Professional"),
              directness: String(u?.directness || "Neutral"),
              coreChunk: media.coreChunk,
              youtubeUrl: media.youtubeUrl,
              youglishUrl: media.youglishUrl,
            };
          })
        : [];

      res.json({
        cefrEstimate: String(parsed?.cefrEstimate || "B2+"),
        scores: {
          lexicalRange: Math.max(1, Math.min(10, Math.round(Number(parsed?.scores?.lexicalRange) || 7))),
          pragmaticTone: Math.max(1, Math.min(10, Math.round(Number(parsed?.scores?.pragmaticTone) || 7))),
          naturalFlow: Math.max(1, Math.min(10, Math.round(Number(parsed?.scores?.naturalFlow) || 7))),
        },
        toneSummary: String(parsed?.toneSummary || ""),
        deployedTargetIds,
        deploymentNote: String(parsed?.deploymentNote || ""),
        crutchWords: Array.isArray(parsed?.crutchWords)
          ? parsed.crutchWords.slice(0, 4).map((c: any) => ({
              word: String(c?.word || ""),
              count: Math.max(1, Number(c?.count) || 1),
              alternatives: Array.isArray(c?.alternatives) ? c.alternatives.map(String).slice(0, 3) : [],
            }))
          : [],
        upgrades,
        modelUsed,
      });
    } catch (error: any) {
      handleAiError(res, error, "Error analyzing speech:");
    }
  });

  // 9. Dialogue & Roleplay Scene Generator
  async function handleGenerateDialogue(req: express.Request, res: express.Response) {
    const groq = getGroqClient();
    if (!groq) {
      return res.status(503).json({ error: "GROQ_API_KEY is not configured on the server." });
    }

    try {
      const { phrases, situation = "Catching up with an old friend", type = "Everyday", model } = req.body;
      if (!phrases || !Array.isArray(phrases) || phrases.length === 0) {
        return res.status(400).json({ error: "Select at least 1 saved phrase to build a dialogue." });
      }

      const targetItems = phrases.slice(0, 6).map((p: any, i: number) => `${i + 1}. "${p.target}"`).join("\n");
      const isNonCorporate = type === "Everyday" || type === "Casual" || type === "School & Campus";

      const prompt = `Write a vivid, realistic two-person conversation in American English (${type} setting: ${situation}) that weaves ALL of these target phrases smoothly and naturally into the dialogue:
${targetItems}

CRITICAL RULES:
1. GENDER-NEUTRAL ROLES ONLY: Use ONLY gender-neutral names (e.g. Alex, Jordan, Sam, Taylor, Casey, Riley, Morgan, Jamie) and gender-neutral labels (e.g. "Alex (Cousin)", "Sam (Close Friend)", "Jordan (Classmate)", "Taylor (Neighbor)", "Casey (Teammate)", "You"). NEVER use gendered titles (no Aunt, Uncle, Mom, Dad, Mr., Ms., Brother, Sister) and NEVER use gendered pronouns (he, she, him, her, his, hers) when referring to Speaker A or Speaker B, because the audio voices are chosen dynamically.
2. SETTING-APPROPRIATE IDENTITIES: ${
        isNonCorporate
          ? `Because this is an ${type} setting, NEVER give either speaker a corporate job title (NO "Marketing Director", "Software Engineer", "Manager", "VP", etc.). Keep roles grounded in the scene (e.g. "Alex (Cousin)", "You", "Jordan (Classmate)", "Sam (Friend)").`
          : `Keep roles realistic for "${situation}" (e.g. "Alex (Team Lead)", "You (Colleague)").`
      }
3. NATURAL PHRASE WEAVING: Make the conversation flow like real life. If a target phrase leans slightly formal or work-oriented inside a casual scene, frame it naturally (e.g. quoting a text you sent or sharing advice) rather than reciting an out-of-place office memo at dinner.

Make sure Speaker A initiates naturally and Speaker B (the learner's roleplay seat) gets to deliver the majority of the target phrases naturally in response, with 8 to 10 total turns alternating A -> B -> A -> B...

Return ONLY a raw JSON object (no markdown fences):
- "title": short engaging scene title (3-7 words)
- "settingBrief": 1-2 sentences setting the scene & social dynamic
- "speakerARole": gender-neutral role label fitting the scene (e.g. "Alex (Friend)" or "Jordan (Classmate)")
- "speakerBRole": gender-neutral role label for the learner (e.g. "You" or "You (Teammate)")
- "turns": array of 8-10 objects in order, each with:
  - "speaker": "A" | "B"
  - "text": natural spoken dialogue line (1-3 sentences)
  - "targetUsed": exact target phrase string from the list if used in this turn, otherwise ""
  - "deliveryHint": short 2-5 word cue (e.g. "Warm, unhurried", "Playful, relaxed")`;

      const { content, modelUsed } = await runChatCompletion({
        groq,
        model,
        messages: [
          { role: "system", content: "You are an expert American English dialogue writer and pragmatics coach. Output raw JSON only." },
          { role: "user", content: prompt },
        ],
        temperature: 0.72,
      });

      const parsed = extractJson<any>(content);
      const turns = Array.isArray(parsed?.turns)
        ? parsed.turns.map((t: any, idx: number) => ({
            speaker: t?.speaker === "B" ? ("B" as const) : t?.speaker === "A" ? ("A" as const) : idx % 2 === 0 ? ("A" as const) : ("B" as const),
            text: String(t?.text || "").trim(),
            targetUsed: String(t?.targetUsed || "").trim(),
            deliveryHint: String(t?.deliveryHint || "").trim(),
          })).filter((t: any) => t.text.length > 0)
        : [];

      const speakerARole = String(parsed?.speakerARole || "Speaker A");
      const speakerBRole = String(parsed?.speakerBRole || "You (Speaker B)");
      const markdownScript = turns
        .map((t: any) => `**${t.speaker === "A" ? speakerARole : speakerBRole}:** ${t.text}`)
        .join("\n\n");

      res.json({
        title: String(parsed?.title || situation),
        settingBrief: String(parsed?.settingBrief || ""),
        speakerARole,
        speakerBRole,
        turns,
        markdownScript,
        modelUsed,
      });
    } catch (error: any) {
      handleAiError(res, error, "Error generating dialogue:");
    }
  }

  app.post("/api/generate-dialogue", handleGenerateDialogue);
  app.post("/api/generate-script", async (req, res) => {
    // Legacy compatibility wrapper returning { script }
    const groq = getGroqClient();
    if (!groq) return res.status(503).json({ error: "GROQ_API_KEY not configured." });
    try {
      const { phrases, situation, type } = req.body;
      const phraseList = Array.isArray(phrases) ? phrases.map((p: any) => p.target).join(", ") : "";
      const { content } = await runChatCompletion({
        groq,
        messages: [
          { role: "system", content: "You are an expert communications coach." },
          {
            role: "user",
            content: `Write a natural two-person ${type || "Professional"} dialogue for "${situation || "Strategic Planning Session"}" weaving in: [${phraseList}]. Bold the target phrases and put a blank line between speakers.`,
          },
        ],
      });
      res.json({ script: stripThinkTags(content) });
    } catch (error: any) {
      handleAiError(res, error, "Error generating script:");
    }
  });

  // 10. Interactive Roleplay Turn Coach
  app.post("/api/roleplay-coach", async (req, res) => {
    const groq = getGroqClient();
    if (!groq) {
      return res.status(503).json({ error: "GROQ_API_KEY is not configured on the server." });
    }

    try {
      const {
        situation,
        speakerARole,
        speakerBRole,
        previousLineA,
        expectedLineB,
        targetUsed,
        learnerSpokenB,
        model,
      } = req.body;

      if (!learnerSpokenB || !String(learnerSpokenB).trim()) {
        return res.status(400).json({ error: "Missing your spoken/typed response" });
      }

      const prompt = `You are coaching a learner playing "${speakerBRole || "Speaker B"}" in a live roleplay (${situation || "Conversation"}).
${speakerARole || "Speaker A"} just said:
"${previousLineA || ""}"

Reference native line for this turn:
"${expectedLineB || ""}"
${targetUsed ? `Target phrase to practice here: "${targetUsed}"` : ""}

The learner responded:
"${learnerSpokenB}"

Grade their response fairly for conversational flow, register, and naturalness (accepting organic improvisation!).
Return ONLY raw JSON:
- "score": integer 1-10
- "usedTargetWell": boolean (true if they naturally landed the target phrase or an equally C1/C2 equivalent, or if no target was required)
- "naturalnessFeedback": 1-2 crisp, encouraging sentences on how their line sounded to a native ear
- "nativePolish": 1 natural, slightly sharper version they can hear and echo`;

      const { content } = await runChatCompletion({
        groq,
        model,
        messages: [
          { role: "system", content: "You are a warm, sharp C1/C2 conversation coach. Output raw JSON only." },
          { role: "user", content: prompt },
        ],
        temperature: 0.45,
      });

      const parsed = extractJson<any>(content);
      res.json({
        score: Math.max(1, Math.min(10, Math.round(Number(parsed?.score) || 7))),
        usedTargetWell: Boolean(parsed?.usedTargetWell),
        naturalnessFeedback: String(parsed?.naturalnessFeedback || ""),
        nativePolish: String(parsed?.nativePolish || expectedLineB || ""),
      });
    } catch (error: any) {
      handleAiError(res, error, "Error in roleplay coach:");
    }
  });

  // 11. News Context Finder (Resilient fallback when WORLD_NEWS_API_KEY is unset)
  app.post("/api/news", async (req, res) => {
    try {
      const { query } = req.body;
      if (!query) {
        return res.status(400).json({ error: "Missing search query" });
      }

      const googleNewsUrl = `https://news.google.com/search?q=${encodeURIComponent(`"${query}"`)}&hl=en-US&gl=US&ceid=US:en`;
      const apiKey = process.env.WORLD_NEWS_API_KEY?.trim();
      if (!apiKey) {
        return res.json({ url: null, title: null, googleNewsUrl, fallback: true });
      }

      const response = await fetch(
        `https://api.worldnewsapi.com/search-news?text=${encodeURIComponent(query)}&api-key=${apiKey}&number=1`
      );
      if (!response.ok) {
        return res.json({ url: null, title: null, googleNewsUrl, fallback: true });
      }

      const data: any = await response.json();
      if (data?.news?.length > 0) {
        const article = data.news[0];
        return res.json({ title: article.title, url: article.url, googleNewsUrl, fallback: false });
      }
      return res.json({ url: null, title: null, googleNewsUrl, fallback: true });
    } catch (error: any) {
      console.error("Error finding news:", error);
      const query = String(req.body?.query || "");
      return res.json({
        url: null,
        title: null,
        googleNewsUrl: `https://news.google.com/search?q=${encodeURIComponent(query)}&hl=en-US&gl=US&ceid=US:en`,
        fallback: true,
      });
    }
  });

  // Ensure unknown /api/* routes always return JSON 404 rather than Vite/SPA HTML
  app.all("/api/*", (_req, res) => {
    res.status(404).json({ error: "API endpoint not found." });
  });

  const httpServer = http.createServer(app);
  const disableHmr = process.env.DISABLE_HMR === "true" || Boolean(process.env.K_SERVICE);
  let viteServer: Awaited<ReturnType<typeof createViteServer>> | null = null;

  // Vite middleware for development or static dist/ in production
  if (process.env.NODE_ENV !== "production") {
    viteServer = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: disableHmr ? false : { server: httpServer },
        ws: disableHmr ? false : undefined,
        watch: disableHmr ? null : undefined,
      },
      appType: "spa",
    });
    app.use(viteServer.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  httpServer.on("error", (err) => {
    console.error(`HTTP server error on ${HOST}:${PORT}:`, err);
    process.exit(1);
  });

  httpServer.listen(PORT, HOST, () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });

  const shutdown = async () => {
    try {
      if (viteServer) {
        await viteServer.close();
      }
    } catch {
      // ignore close errors on shutdown
    }
    httpServer.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 2000).unref();
  };

  process.once("SIGTERM", shutdown);
  process.once("SIGINT", shutdown);
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
