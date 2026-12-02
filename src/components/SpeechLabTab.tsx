import React, { useEffect, useMemo, useState } from "react";
import {
  Check,
  Lightbulb,
  Loader2,
  Mic,
  Plus,
  RotateCcw,
  Shuffle,
  Sparkles,
  Target,
  Trophy,
} from "lucide-react";
import {
  FluencySettings,
  PhraseEntry,
  SpeechAnalysisResponse,
  SpeechUpgradeItem,
} from "../types/fluency";
import { ALL_SPEAKING_TOPICS, SPEAKING_TOPIC_CATEGORIES } from "../data/fluencyData";
import { createInitialSrs, getDuePhrases } from "../utils/srs";
import { analyzeSpeech } from "../services/api";
import { useVoiceRecorder } from "../hooks/useVoiceRecorder";
import { ProsodyVisualizer } from "./ProsodyVisualizer";

interface SpeechLabTabProps {
  phrases: PhraseEntry[];
  settings: FluencySettings;
  onAddPhrase: (phrase: PhraseEntry) => void;
  onDeployPhrases: (deployedIds: string[]) => void;
  onNotify: (message: string, type?: "success" | "info" | "error") => void;
}

export const SpeechLabTab: React.FC<SpeechLabTabProps> = ({
  phrases,
  settings,
  onAddPhrase,
  onDeployPhrases,
  onNotify,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [speakingTopic, setSpeakingTopic] = useState<string>("");
  const [speechStyle, setSpeechStyle] = useState<string>("Polite & Clear (School / Work)");
  const [transcript, setTranscript] = useState<string>("");
  const [analyzing, setAnalyzing] = useState<boolean>(false);
  const [analysis, setAnalysis] = useState<SpeechAnalysisResponse | null>(null);
  const [addedUpgrades, setAddedUpgrades] = useState<Set<number>>(new Set());
  const [missionOffset, setMissionOffset] = useState<number>(0);

  const missionTargets = useMemo(() => {
    if (phrases.length === 0) return [];
    const due = getDuePhrases(phrases);
    const pool = due.length >= 2 ? due : phrases;
    const rotated = [...pool.slice(missionOffset % pool.length), ...pool.slice(0, missionOffset % pool.length)];
    return rotated.slice(0, 3);
  }, [phrases, missionOffset]);

  useEffect(() => {
    if (!speakingTopic && ALL_SPEAKING_TOPICS.length > 0) {
      setSpeakingTopic(ALL_SPEAKING_TOPICS[Math.floor(Math.random() * ALL_SPEAKING_TOPICS.length)]);
    }
  }, [speakingTopic]);

  const recorder = useVoiceRecorder({
    onTranscribed: (text) => {
      setTranscript((prev) => (prev.trim() ? `${prev.trim()} ${text}` : text));
    },
    onError: (msg) => onNotify(msg, "error"),
  });

  const rollTopic = () => {
    const pool =
      selectedCategory === "all"
        ? ALL_SPEAKING_TOPICS
        : SPEAKING_TOPIC_CATEGORIES.find((c) => c.id === selectedCategory)?.topics || ALL_SPEAKING_TOPICS;
    if (pool.length === 0) return;
    const next = pool[Math.floor(Math.random() * pool.length)];
    setSpeakingTopic(next);
  };

  const handleAnalyze = async () => {
    if (!transcript.trim()) return;
    setAnalyzing(true);
    setAnalysis(null);
    setAddedUpgrades(new Set());
    try {
      const res = await analyzeSpeech({
        transcript: transcript.trim(),
        style: speechStyle,
        topic: speakingTopic,
        targetPhrases: missionTargets.map((p) => ({
          id: p.id,
          target: p.target,
          coreChunk: p.coreChunk,
        })),
        model: settings.preferredModel,
      });
      const deployedIds = Array.isArray(res?.deployedTargetIds) ? res.deployedTargetIds : [];
      setAnalysis({
        ...res,
        deployedTargetIds: deployedIds,
        crutchWords: Array.isArray(res?.crutchWords) ? res.crutchWords : [],
        upgrades: Array.isArray(res?.upgrades) ? res.upgrades : [],
      });
      if (deployedIds.length > 0) {
        onDeployPhrases(deployedIds);
      }
    } catch (err: any) {
      onNotify(err?.message || "Could not analyze speech.", "error");
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSaveUpgrade = (item: SpeechUpgradeItem, idx: number) => {
    const entry: PhraseEntry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      original: item.original,
      target: item.upgraded,
      registerLabel: `${item.formality} · ${item.directness}`,
      formality: item.formality,
      directness: item.directness,
      intent: "Explain",
      coreChunk: item.coreChunk,
      prosodyMap: item.prosodyMap,
      socialSubtext: "",
      notes: item.explanation,
      anchor: speakingTopic ? `Practiced while answering: "${speakingTopic.slice(0, 90)}"` : "",
      memoryPrompt: "When would you say this upgraded phrase in real life?",
      contextExamples: [],
      media: item.youtubeUrl,
      youglishMedia: item.youglishUrl,
      dateAdded: new Date().toLocaleDateString(),
      mastery: 10,
      srs: createInitialSrs(),
    };
    onAddPhrase(entry);
    setAddedUpgrades((prev) => new Set(prev).add(idx));
    onNotify("Upgrade added to your Phrase Bank!", "success");
  };

  const formatClock = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, "0")}`;
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Active Deployment Mission Card */}
      {missionTargets.length > 0 && (
        <div className="bg-neutral-900 rounded-3xl p-5 border border-yellow-400/25 shadow-lg shadow-black/20 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Target className="w-4 h-4 text-yellow-400" />
              <span className="text-xs font-bold uppercase tracking-wider text-yellow-400">
                Active Speaking Mission — Weave 1–3 Saved Phrases Naturally
              </span>
            </div>
            <button
              type="button"
              onClick={() => setMissionOffset((prev) => prev + 1)}
              className="text-xs text-neutral-400 hover:text-yellow-400 inline-flex items-center gap-1"
            >
              <Shuffle className="w-3.5 h-3.5" /> Shuffle
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
            {missionTargets.map((target) => {
              const deployed = analysis?.deployedTargetIds.includes(target.id);
              return (
                <div
                  key={target.id}
                  className={`rounded-2xl p-3 border text-xs transition-all ${
                    deployed
                      ? "bg-emerald-500/15 border-emerald-500/50 text-emerald-200"
                      : "bg-neutral-950 border-neutral-800 text-neutral-200"
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10px] font-bold uppercase text-yellow-400">
                      {target.coreChunk || "Target"}
                    </span>
                    {deployed && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-300">
                        <Check className="w-3 h-3" /> Used!
                      </span>
                    )}
                  </div>
                  <p className="leading-snug font-medium">{target.target}</p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Recorder & Topic Studio */}
      <div className="bg-neutral-900 rounded-3xl p-5 md:p-6 border border-neutral-800 shadow-lg shadow-black/20 space-y-5">
        <div>
          <h2 className="text-xl font-bold text-yellow-400 flex items-center gap-2">
            <Mic className="w-5 h-5" />
            Spontaneous Speech Lab
          </h2>
          <p className="text-neutral-400 mt-1 text-sm">
            Speak naturally for 30–90 seconds using Whisper transcription. We&apos;ll measure your C1/C2 range, crutch words, and live target deployment.
          </p>
        </div>

        {/* Category Pills + Topic Box */}
        <div className="space-y-3">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedCategory("all")}
              className={`px-3 py-1 rounded-full text-xs font-semibold border transition-colors ${
                selectedCategory === "all"
                  ? "bg-yellow-400 text-neutral-950 border-yellow-400"
                  : "bg-neutral-950 text-neutral-400 border-neutral-800 hover:text-neutral-200"
              }`}
            >
              All Topics
            </button>
            {SPEAKING_TOPIC_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setSelectedCategory(cat.id);
                  setSpeakingTopic(cat.topics[Math.floor(Math.random() * cat.topics.length)]);
                }}
                className={`px-3 py-1 rounded-full text-xs font-semibold border transition-colors ${
                  selectedCategory === cat.id
                    ? "bg-yellow-400 text-neutral-950 border-yellow-400"
                    : "bg-neutral-950 text-neutral-400 border-neutral-800 hover:text-neutral-200"
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
            <button
              type="button"
              onClick={rollTopic}
              className="shrink-0 bg-neutral-800 hover:bg-neutral-700 text-yellow-400 px-4 py-2.5 rounded-xl transition-colors flex items-center justify-center text-xs font-bold"
            >
              <Lightbulb className="w-4 h-4 mr-1.5" />
              New Prompt
            </button>
            <div className="bg-neutral-950 px-4 py-2.5 rounded-xl border border-neutral-800 flex-1 text-neutral-200 text-sm leading-snug">
              {speakingTopic}
            </div>
          </div>
        </div>

        {/* Whisper Mic Controls + Transcript */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-neutral-950 border border-neutral-800 rounded-2xl px-4 py-3">
            <button
              type="button"
              onClick={recorder.toggleRecording}
              disabled={recorder.isTranscribing}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-colors ${
                recorder.isRecording
                  ? "bg-red-500 text-white"
                  : "bg-yellow-400 hover:bg-yellow-300 text-neutral-950"
              }`}
            >
              {recorder.isTranscribing ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Mic className={`w-4 h-4 ${recorder.isRecording ? "animate-pulse" : ""}`} />
              )}
              {recorder.isRecording
                ? `Stop Recording (${formatClock(recorder.elapsedSeconds)})`
                : recorder.isTranscribing
                  ? "Transcribing with Whisper..."
                  : "Record Answer"}
            </button>

            {/* Live Audio Meter */}
            <div className="flex-1 min-w-[140px] flex items-center gap-2">
              <div className="flex-1 h-2 bg-neutral-900 rounded-full overflow-hidden border border-neutral-800">
                <div
                  className={`h-full transition-all duration-75 ${
                    recorder.isRecording ? "bg-yellow-400" : "bg-neutral-700"
                  }`}
                  style={{ width: `${Math.round(recorder.audioLevel * 100)}%` }}
                />
              </div>
              {transcript.trim() && (
                <button
                  type="button"
                  onClick={() => {
                    setTranscript("");
                    setAnalysis(null);
                  }}
                  className="text-xs text-neutral-500 hover:text-neutral-300 inline-flex items-center gap-1"
                >
                  <RotateCcw className="w-3 h-3" /> Clear
                </button>
              )}
            </div>
          </div>

          <textarea
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
            placeholder="Tap 'Record Answer' to speak with Whisper transcription, or paste your spoken response here..."
            className="w-full h-40 bg-neutral-950 border border-neutral-800 rounded-2xl p-4 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400 resize-none custom-scrollbar"
          />

          <div className="flex flex-col sm:flex-row gap-3">
            <select
              value={speechStyle}
              onChange={(e) => setSpeechStyle(e.target.value)}
              className="sm:w-64 bg-neutral-950 border border-neutral-800 rounded-xl px-4 py-3 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
            >
              <option value="Everyday Casual">Everyday Casual (Friends / Family)</option>
              <option value="Polite & Clear (School / Work)">Polite &amp; Clear (School / Work)</option>
              <option value="Formal & Diplomatic">Formal &amp; Diplomatic</option>
            </select>
            <button
              type="button"
              onClick={() => void handleAnalyze()}
              disabled={!transcript.trim() || analyzing}
              className="flex-1 bg-yellow-400 hover:bg-yellow-300 text-neutral-950 font-bold px-4 py-3 rounded-xl transition-colors disabled:opacity-50 flex items-center justify-center text-sm shadow-sm"
            >
              {analyzing ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Sparkles className="w-4 h-4 mr-2" />}
              {analyzing ? "Analyzing C1/C2 Fluency..." : "Analyze Fluency"}
            </button>
          </div>
        </div>
      </div>

      {/* Diagnostic Report */}
      {analysis && (
        <div className="space-y-5 animate-in fade-in duration-200">
          {/* Deployed Mission Celebration */}
          {analysis.deployedTargetIds.length > 0 && (
            <div className="bg-emerald-500/10 border border-emerald-500/40 rounded-3xl p-5 flex items-start gap-3">
              <Trophy className="w-6 h-6 text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-bold text-emerald-300">
                  Mission Accomplished! You deployed {analysis.deployedTargetIds.length} saved target phrase(s) live!
                </h3>
                <p className="text-xs text-neutral-300 mt-1">
                  {analysis.deploymentNote || "Mastery boosted automatically in your Phrase Bank."}
                </p>
              </div>
            </div>
          )}

          {/* CEFR & Score Grid */}
          <div className="bg-neutral-900 rounded-3xl p-6 border border-neutral-800 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-500">
                  Spontaneous Fluency Snapshot
                </span>
                <p className="text-sm text-neutral-300 mt-1">{analysis.toneSummary}</p>
              </div>
              <div className="shrink-0 px-4 py-2 rounded-2xl bg-yellow-400/15 border border-yellow-400/40 text-center">
                <div className="text-[10px] uppercase font-bold text-yellow-400">Est. Level</div>
                <div className="text-2xl font-black text-white">{analysis.cefrEstimate}</div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                { label: "Lexical Range", val: analysis.scores.lexicalRange },
                { label: "Pragmatic Tone", val: analysis.scores.pragmaticTone },
                { label: "Natural Flow", val: analysis.scores.naturalFlow },
              ].map((m) => (
                <div key={m.label} className="bg-neutral-950 border border-neutral-800 rounded-2xl p-3.5">
                  <div className="flex justify-between text-xs mb-2">
                    <span className="text-neutral-400 font-medium">{m.label}</span>
                    <span className="font-bold text-yellow-400">{m.val}/10</span>
                  </div>
                  <div className="h-1.5 bg-neutral-900 rounded-full overflow-hidden">
                    <div className="h-full bg-yellow-400 rounded-full" style={{ width: `${m.val * 10}%` }} />
                  </div>
                </div>
              ))}
            </div>

            {/* Crutch-Word Radar */}
            {analysis.crutchWords.length > 0 && (
              <div className="space-y-2 pt-1">
                <span className="text-xs font-bold uppercase tracking-wider text-neutral-400">
                  Crutch-Word Radar
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {analysis.crutchWords.map((cw, i) => (
                    <div key={i} className="bg-neutral-950 border border-neutral-800 rounded-xl p-3 text-xs">
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="font-bold text-amber-300">&ldquo;{cw.word}&rdquo;</span>
                        <span className="text-neutral-500">used {cw.count}x</span>
                      </div>
                      <div className="text-neutral-400">
                        Try instead:{" "}
                        <span className="text-neutral-200 font-medium">{cw.alternatives.join(" · ")}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Upgrade Cards */}
          {analysis.upgrades.length > 0 && (
            <div className="bg-neutral-900 rounded-3xl p-6 border border-neutral-800 space-y-4">
              <h3 className="text-lg font-bold text-yellow-400 flex items-center gap-2">
                <Sparkles className="w-5 h-5" />
                High-Leverage Upgrades ({analysis.upgrades.length})
              </h3>
              <div className="space-y-4">
                {analysis.upgrades.map((item, idx) => {
                  const isAdded = addedUpgrades.has(idx);
                  return (
                    <div key={idx} className="bg-neutral-950 border border-neutral-800 rounded-2xl p-4 space-y-3">
                      <div className="flex flex-col md:flex-row justify-between gap-3 items-start md:items-center">
                        <div className="space-y-1 flex-1">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                            You said:
                          </span>
                          <p className="text-sm text-neutral-400 line-through decoration-red-500/40">
                            {item.original}
                          </p>
                          <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400 block pt-1">
                            C1/C2 Upgrade ({item.formality} · {item.directness}):
                          </span>
                          <p className="text-base font-bold text-neutral-100">{item.upgraded}</p>
                        </div>

                        <button
                          type="button"
                          onClick={() => !isAdded && handleSaveUpgrade(item, idx)}
                          disabled={isAdded}
                          className={`shrink-0 px-4 py-2 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 ${
                            isAdded
                              ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                              : "bg-yellow-400 hover:bg-yellow-300 text-neutral-950"
                          }`}
                        >
                          {isAdded ? (
                            <>
                              <Check className="w-3.5 h-3.5" /> Saved
                            </>
                          ) : (
                            <>
                              <Plus className="w-3.5 h-3.5" /> Save to Bank
                            </>
                          )}
                        </button>
                      </div>

                      <ProsodyVisualizer
                        prosodyMap={item.prosodyMap || item.upgraded}
                        plainText={item.upgraded}
                        settings={settings}
                        onNotify={onNotify}
                        compact
                        showShadow={false}
                      />

                      <p className="text-xs text-neutral-400 leading-relaxed">{item.explanation}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
