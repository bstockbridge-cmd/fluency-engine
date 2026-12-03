export type AppTab = "lab" | "gym" | "speech" | "roleplay" | "export";

export type TtsProvider = "auto" | "gemini" | "groq";

export type SrsStage = "new" | "learning" | "reviewing" | "automatic";
export type SrsRating = "again" | "hard" | "good" | "easy";
export type DrillMode = "pragmatic-fit" | "context-cloze" | "spoken-recall" | "memory-anchor";

export interface ContextExample {
  setting: string;
  line: string;
}

export interface SrsState {
  stage: SrsStage;
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
  lapses: number;
  nextReviewAt: number;
  lastReviewedAt?: number;
  deployedCount: number;
}

export interface PhraseEntry {
  id: string;
  original: string;
  target: string;
  registerLabel: string;
  formality: string;
  directness: string;
  intent: string;
  coreChunk: string;
  prosodyMap: string;
  socialSubtext: string;
  notes: string;
  anchor: string;
  memoryPrompt: string;
  contextExamples: ContextExample[];
  media: string;
  youglishMedia: string;
  newsUrl?: string | null;
  newsTitle?: string | null;
  googleNewsUrl?: string | null;
  newsSearched?: boolean;
  newsLoading?: boolean;
  dateAdded: string;
  mastery: number;
  srs: SrsState;
}

export interface FluencySettings {
  ttsProvider: TtsProvider;
  orpheusVoice: string;
  geminiVoice: string;
  dialogueVoiceA: string;
  dialogueVoiceB: string;
  preferredModel: string;
}

export interface StudyStats {
  streakDays: number;
  lastStudyDate: string;
  reviewsToday: number;
  totalReviews: number;
  totalDeployments: number;
}

export interface HealthStatus {
  ok: boolean;
  aiConfigured: boolean;
  geminiTtsConfigured: boolean;
  newsConfigured: boolean;
  model: string;
  models: {
    text: string[];
    vision: string;
    stt: string[];
    tts: string;
    ttsFallback: string[];
    voices: string[];
    geminiVoices: string[];
  };
}

export interface ToastItem {
  id: string;
  message: string;
  type: "success" | "info" | "error";
}

export interface RegisterVariant {
  id: string;
  registerLabel: string;
  formality: string;
  directness: string;
  intent: string;
  nativeAlternative: string;
  socialSubtext: string;
  prosodyMap: string;
  linguisticNotes: string;
  contextExamples: ContextExample[];
  coreChunk: string;
  youtubeUrl: string;
  youglishUrl: string;
}

export interface SpectrumResponse {
  originalDiagnosis: string;
  memoryPrompt: string;
  coreChunk: string;
  variants: RegisterVariant[];
  modelUsed: string;
}

export interface WildExtractedPhrase {
  originalBasic: string;
  nativeAlternative: string;
  coreChunk: string;
  registerLabel: string;
  formality: string;
  directness: string;
  intent: string;
  socialSubtext: string;
  prosodyMap: string;
  linguisticNotes: string;
  memoryPrompt: string;
  contextExamples: ContextExample[];
  youtubeUrl: string;
  youglishUrl: string;
}

export interface WildExtractResponse {
  sourceSummary: string;
  phrases: WildExtractedPhrase[];
  modelUsed: string;
}

export interface PragmaticFitOption {
  id: string;
  text: string;
  isBest: boolean;
  toneTag: string;
  feedback: string;
}

export interface PragmaticFitChallenge {
  mode: "pragmatic-fit";
  setting?: string;
  scenario: string;
  theySay?: string;
  promptQuestion: string;
  options: PragmaticFitOption[];
}

export interface ContextClozeChallenge {
  mode: "context-cloze";
  setting: string;
  sentenceWithBlank: string;
  answerChunk: string;
  hint: string;
  fullSentence: string;
}

export type GymChallenge = PragmaticFitChallenge | ContextClozeChallenge;

export interface RecallEvaluation {
  score: number;
  verdict: "nailed" | "close" | "retry";
  naturalnessNote: string;
  pragmaticFitNote: string;
  upgradedEcho: string;
  suggestedRating: SrsRating;
}

export interface CrutchWordItem {
  word: string;
  count: number;
  alternatives: string[];
}

export interface SpeechUpgradeItem {
  original: string;
  upgraded: string;
  explanation: string;
  prosodyMap: string;
  formality: string;
  directness: string;
  coreChunk: string;
  youtubeUrl: string;
  youglishUrl: string;
}

export interface SpeechAnalysisResponse {
  cefrEstimate: string;
  scores: {
    lexicalRange: number;
    pragmaticTone: number;
    naturalFlow: number;
  };
  toneSummary: string;
  deployedTargetIds: string[];
  deploymentNote: string;
  crutchWords: CrutchWordItem[];
  upgrades: SpeechUpgradeItem[];
  modelUsed: string;
}

export interface DialogueTurn {
  speaker: "A" | "B";
  text: string;
  targetUsed?: string;
  deliveryHint?: string;
}

export interface GeneratedDialogue {
  title: string;
  settingBrief: string;
  speakerARole: string;
  speakerBRole: string;
  turns: DialogueTurn[];
  markdownScript: string;
  modelUsed?: string;
}

export interface RoleplayEvaluation {
  score: number;
  usedTargetWell: boolean;
  naturalnessFeedback: string;
  nativePolish: string;
}

export interface TtsAudioResult {
  blobUrl: string;
  provider: string;
  voice: string;
  chunks: number;
  cacheHits: number;
}
