import {
  DialogueTurn,
  FluencySettings,
  GeneratedDialogue,
  GymChallenge,
  HealthStatus,
  PhraseEntry,
  RecallEvaluation,
  RoleplayEvaluation,
  SpectrumResponse,
  SpeechAnalysisResponse,
  TtsAudioResult,
  TtsProvider,
  WildExtractResponse,
} from "../types/fluency";

async function parseJsonResponse<T>(response: Response, fallbackMsg: string): Promise<T> {
  const rawText = await response.text();
  let data: any = null;
  if (rawText) {
    try {
      data = JSON.parse(rawText);
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    throw new Error(data?.error || `${fallbackMsg} (HTTP ${response.status})`);
  }

  if (!data || typeof data !== "object") {
    throw new Error(
      "The backend API did not return JSON (the server may still be restarting). Refresh the preview and try again."
    );
  }

  return data as T;
}

export async function fetchHealth(): Promise<HealthStatus> {
  const res = await fetch("/api/health");
  return parseJsonResponse<HealthStatus>(res, "Failed to check server capabilities");
}

export async function suggestSpectrum(payload: {
  original: string;
  formality?: string;
  directness?: string;
  intent?: string;
  focusCustom?: boolean;
  model?: string;
}): Promise<SpectrumResponse> {
  const res = await fetch("/api/suggest-spectrum", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await parseJsonResponse<SpectrumResponse>(res, "Failed to generate register spectrum");
  if (!Array.isArray(data?.variants) || data.variants.length === 0) {
    throw new Error("AI returned an incomplete spectrum. Please try again.");
  }
  return data;
}

export async function extractWildPhrases(payload: {
  imageDataUrl?: string;
  rawText?: string;
  model?: string;
}): Promise<WildExtractResponse> {
  const res = await fetch("/api/extract-wild-phrases", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await parseJsonResponse<WildExtractResponse>(res, "Failed to extract native phrases");
  if (!Array.isArray(data?.phrases)) {
    throw new Error("Could not extract phrase list from AI response. Please try again.");
  }
  return data;
}

export async function transcribeAudioBlob(blob: Blob): Promise<{ text: string; modelUsed: string }> {
  const base64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read recorded audio"));
    reader.onloadend = () => resolve(String(reader.result || ""));
    reader.readAsDataURL(blob);
  });

  const res = await fetch("/api/transcribe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      audioBase64: base64,
      mimeType: blob.type || "audio/webm",
    }),
  });
  return parseJsonResponse<{ text: string; modelUsed: string }>(res, "Speech transcription failed");
}

export function getActiveVoiceForSettings(settings: FluencySettings): string {
  return settings.ttsProvider === "groq" ? settings.orpheusVoice : settings.geminiVoice;
}

export async function synthesizeTts(payload: {
  text: string;
  voice: string;
  provider?: TtsProvider;
  audition?: boolean;
  speedHint?: "normal" | "slow";
}): Promise<TtsAudioResult> {
  const res = await fetch("/api/tts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error || "Neural TTS unavailable");
  }

  const blob = await res.blob();
  const blobUrl = URL.createObjectURL(blob);
  return {
    blobUrl,
    provider: res.headers.get("X-TTS-Provider") || "neural-tts",
    voice: res.headers.get("X-TTS-Voice") || payload.voice,
    chunks: Number(res.headers.get("X-TTS-Chunks") || 1),
    cacheHits: Number(res.headers.get("X-TTS-Cache-Hits") || 0),
  };
}

export async function synthesizeDialogueTts(payload: {
  turns: Array<{ speaker: "A" | "B"; text: string }>;
  voiceA: string;
  voiceB: string;
  provider?: TtsProvider;
}): Promise<TtsAudioResult> {
  const res = await fetch("/api/tts-dialogue", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error || "Dialogue audio synthesis failed");
  }

  const blob = await res.blob();
  const blobUrl = URL.createObjectURL(blob);
  return {
    blobUrl,
    provider: res.headers.get("X-TTS-Provider") || "neural-tts",
    voice: res.headers.get("X-TTS-Voice") || `${payload.voiceA} + ${payload.voiceB}`,
    chunks: Number(res.headers.get("X-TTS-Chunks") || payload.turns.length),
    cacheHits: Number(res.headers.get("X-TTS-Cache-Hits") || 0),
  };
}

export async function fetchGymChallenge(payload: {
  mode: "pragmatic-fit" | "context-cloze";
  phrase: PhraseEntry;
  model?: string;
  recentSettings?: string[];
}): Promise<GymChallenge> {
  const res = await fetch("/api/gym-challenge", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await parseJsonResponse<GymChallenge>(res, "Failed to generate active recall drill");
  if (data?.mode === "pragmatic-fit" && (!Array.isArray(data.options) || data.options.length === 0)) {
    throw new Error("Incomplete drill returned. Please retry.");
  }
  return data;
}

export async function evaluateRecall(payload: {
  targetPhrase: string;
  originalPhrase: string;
  coreChunk?: string;
  formality?: string;
  directness?: string;
  learnerResponse: string;
  scenario?: string;
  model?: string;
}): Promise<RecallEvaluation> {
  const res = await fetch("/api/evaluate-recall", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseJsonResponse<RecallEvaluation>(res, "Failed to evaluate recall");
}

export async function analyzeSpeech(payload: {
  transcript: string;
  style: string;
  topic?: string;
  targetPhrases?: Array<{ id: string; target: string; coreChunk?: string }>;
  model?: string;
}): Promise<SpeechAnalysisResponse> {
  const res = await fetch("/api/analyze-speech", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await parseJsonResponse<SpeechAnalysisResponse>(res, "Failed to analyze speech");
  if (!data?.scores || !Array.isArray(data?.upgrades)) {
    throw new Error("Incomplete speech analysis returned. Please try again.");
  }
  return data;
}

export async function generateDialogue(payload: {
  phrases: PhraseEntry[];
  situation: string;
  type: "Everyday" | "School & Campus" | "Work & Career" | "Professional" | "Casual";
  model?: string;
}): Promise<GeneratedDialogue> {
  const res = await fetch("/api/generate-dialogue", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await parseJsonResponse<GeneratedDialogue>(res, "Failed to generate conversation scene");
  if (!Array.isArray(data?.turns) || data.turns.length === 0) {
    throw new Error("Incomplete dialogue returned. Please try again.");
  }
  return data;
}

export async function evaluateRoleplayTurn(payload: {
  situation: string;
  speakerARole: string;
  speakerBRole: string;
  previousLineA: string;
  expectedLineB: string;
  targetUsed?: string;
  learnerSpokenB: string;
  model?: string;
}): Promise<RoleplayEvaluation> {
  const res = await fetch("/api/roleplay-coach", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseJsonResponse<RoleplayEvaluation>(res, "Failed to evaluate roleplay reply");
}

export async function findNewsContext(query: string): Promise<{
  title: string | null;
  url: string | null;
  googleNewsUrl?: string;
  fallback?: boolean;
}> {
  const res = await fetch("/api/news", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query }),
  });
  return parseJsonResponse(res, "Failed to search news context");
}

export function formatDialogueTurnText(turns: DialogueTurn[]): string {
  return turns.map((t) => `${t.speaker}: ${t.text}`).join("\n");
}
