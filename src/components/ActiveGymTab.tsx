import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Brain,
  CheckCircle2,
  Heart,
  Loader2,
  MapPin,
  MessageSquare,
  Mic,
  RefreshCw,
  Sparkles,
  XCircle,
} from "lucide-react";
import {
  DrillMode,
  FluencySettings,
  GymChallenge,
  PhraseEntry,
  RecallEvaluation,
  SrsRating,
} from "../types/fluency";
import {
  computeOverallReadiness,
  getDuePhrases,
  getNextIntervalPreview,
  getRecommendedDrillMode,
} from "../utils/srs";
import { evaluateRecall, fetchGymChallenge } from "../services/api";
import { useVoiceRecorder } from "../hooks/useVoiceRecorder";
import { ProsodyVisualizer } from "./ProsodyVisualizer";

interface ActiveGymTabProps {
  phrases: PhraseEntry[];
  settings: FluencySettings;
  onRatePhrase: (phraseId: string, rating: SrsRating) => void;
  onGoToLab: () => void;
  onNotify: (message: string, type?: "success" | "info" | "error") => void;
}

type ModeChoice = "auto" | DrillMode;

const MODE_LABELS: Record<DrillMode, string> = {
  "pragmatic-fit": "Pragmatic Fit",
  "context-cloze": "Context Transfer Cloze",
  "spoken-recall": "Spoken Flash-Recall",
  "memory-anchor": "Personal Memory Recall",
};

export const ActiveGymTab: React.FC<ActiveGymTabProps> = ({
  phrases,
  settings,
  onRatePhrase,
  onGoToLab,
  onNotify,
}) => {
  const [practiceAll, setPracticeAll] = useState(false);
  const [modeChoice, setModeChoice] = useState<ModeChoice>("auto");
  const [sessionIndex, setSessionIndex] = useState(0);

  // Drill state
  const [loadingChallenge, setLoadingChallenge] = useState(false);
  const [challenge, setChallenge] = useState<GymChallenge | null>(null);
  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(null);

  // Cloze state
  const [clozeInput, setClozeInput] = useState("");
  const [showClozeHint, setShowClozeHint] = useState(false);
  const [clozeChecked, setClozeChecked] = useState(false);

  // Spoken / Memory recall state
  const [recallInput, setRecallInput] = useState("");
  const [evaluatingRecall, setEvaluatingRecall] = useState(false);
  const [recallEval, setRecallEval] = useState<RecallEvaluation | null>(null);
  const [revealedAnswer, setRevealedAnswer] = useState(false);

  const recentSettingsRef = useRef<string[]>([]);
  const [refreshNonce, setRefreshNonce] = useState(0);
  const handleNewScenario = () => setRefreshNonce((n) => n + 1);

  const dueQueue = useMemo(() => getDuePhrases(phrases), [phrases]);
  const activeQueue = practiceAll || dueQueue.length === 0 ? phrases : dueQueue;
  const currentPhrase = activeQueue.length > 0 ? activeQueue[sessionIndex % activeQueue.length] : null;
  const readiness = useMemo(() => computeOverallReadiness(phrases), [phrases]);

  const effectiveMode: DrillMode = useMemo(() => {
    if (!currentPhrase) return "pragmatic-fit";
    if (modeChoice !== "auto") return modeChoice;
    return getRecommendedDrillMode(currentPhrase);
  }, [currentPhrase, modeChoice]);

  const recorder = useVoiceRecorder({
    onTranscribed: (text) => {
      setRecallInput(text);
      if (currentPhrase) {
        void runEvaluateRecall(text);
      }
    },
    onError: (msg) => onNotify(msg, "error"),
  });

  // Reset and fetch challenge when phrase or mode changes
  useEffect(() => {
    setChallenge(null);
    setSelectedOptionId(null);
    setClozeInput("");
    setShowClozeHint(false);
    setClozeChecked(false);
    setRecallInput("");
    setRecallEval(null);
    setRevealedAnswer(false);
    recorder.clearRecording();

    if (!currentPhrase) return;
    if (effectiveMode === "pragmatic-fit" || effectiveMode === "context-cloze") {
      let cancelled = false;
      setLoadingChallenge(true);
      fetchGymChallenge({
        mode: effectiveMode,
        phrase: currentPhrase,
        model: settings.preferredModel,
        recentSettings: recentSettingsRef.current,
      })
        .then((res) => {
          if (cancelled) return;
          setChallenge(res);
          const nextSetting = res.setting?.trim();
          if (nextSetting) {
            const filtered = recentSettingsRef.current.filter(
              (s) => s.toLowerCase() !== nextSetting.toLowerCase()
            );
            recentSettingsRef.current = [...filtered, nextSetting].slice(-6);
          }
        })
        .catch((err) => {
          if (!cancelled) {
            onNotify(err?.message || "Could not load drill — switched to Flash-Recall.", "info");
          }
        })
        .finally(() => {
          if (!cancelled) setLoadingChallenge(false);
        });
      return () => {
        cancelled = true;
      };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentPhrase?.id, effectiveMode, refreshNonce]);

  const runEvaluateRecall = async (textOverride?: string) => {
    if (!currentPhrase) return;
    const responseText = (textOverride ?? recallInput).trim();
    if (!responseText) return;

    setEvaluatingRecall(true);
    try {
      const res = await evaluateRecall({
        targetPhrase: currentPhrase.target,
        originalPhrase: currentPhrase.original,
        coreChunk: currentPhrase.coreChunk,
        formality: currentPhrase.formality,
        directness: currentPhrase.directness,
        learnerResponse: responseText,
        scenario: effectiveMode === "memory-anchor" ? currentPhrase.anchor || currentPhrase.memoryPrompt : undefined,
        model: settings.preferredModel,
      });
      setRecallEval(res);
      setRevealedAnswer(true);
    } catch (err: any) {
      onNotify(err?.message || "Could not grade recall.", "error");
    } finally {
      setEvaluatingRecall(false);
    }
  };

  const handleChooseSrsRating = (rating: SrsRating) => {
    if (!currentPhrase) return;
    const cardStaysInQueue = practiceAll || dueQueue.length === 0 || rating === "again";
    onRatePhrase(currentPhrase.id, rating);
    if (cardStaysInQueue) {
      setSessionIndex((prev) => prev + 1);
    }
  };

  const recommendedRating: SrsRating | null = useMemo(() => {
    if (recallEval?.suggestedRating) return recallEval.suggestedRating;
    if (effectiveMode === "pragmatic-fit" && challenge?.mode === "pragmatic-fit" && selectedOptionId) {
      const picked = challenge.options.find((o) => o.id === selectedOptionId);
      return picked?.isBest ? "good" : "again";
    }
    if (effectiveMode === "context-cloze" && challenge?.mode === "context-cloze" && clozeChecked) {
      const cleanGuess = clozeInput.trim().toLowerCase();
      const cleanAns = challenge.answerChunk.trim().toLowerCase();
      return cleanGuess && (cleanAns.includes(cleanGuess) || cleanGuess.includes(cleanAns)) ? "good" : "hard";
    }
    return null;
  }, [recallEval, effectiveMode, challenge, selectedOptionId, clozeChecked, clozeInput]);

  if (phrases.length === 0) {
    return (
      <div className="max-w-3xl mx-auto bg-neutral-900 rounded-3xl p-10 md:p-12 border border-neutral-800 text-center shadow-lg shadow-black/20 space-y-4">
        <Brain className="w-12 h-12 text-yellow-400/70 mx-auto" />
        <h2 className="text-xl font-bold text-neutral-200">Your Active Gym is empty</h2>
        <p className="text-sm text-neutral-400 max-w-md mx-auto">
          Add a few phrases (or load our 6-phrase Starter Pack in Phrase Lab) to unlock spaced repetition and speaking recall drills.
        </p>
        <button
          onClick={onGoToLab}
          className="inline-flex items-center gap-2 bg-yellow-400 hover:bg-yellow-300 text-neutral-950 font-bold text-sm px-5 py-2.5 rounded-xl transition-colors"
        >
          Go to Phrase Lab <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    );
  }

  // Caught-up celebration if all due cards are finished and user hasn't clicked Practice All
  if (dueQueue.length === 0 && !practiceAll) {
    return (
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="bg-neutral-900 rounded-3xl p-8 md:p-12 border border-neutral-800 text-center shadow-lg space-y-5">
          <CheckCircle2 className="w-14 h-14 text-emerald-400 mx-auto" />
          <div className="space-y-2">
            <h2 className="text-2xl font-bold text-white">All Caught Up for Today!</h2>
            <p className="text-sm text-neutral-400 max-w-md mx-auto">
              You have reviewed every due phrase. Your spaced-repetition queue will bring phrases back right before they fade.
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <button
              onClick={() => setPracticeAll(true)}
              className="bg-yellow-400 hover:bg-yellow-300 text-neutral-950 font-bold text-sm px-5 py-2.5 rounded-xl transition-colors"
            >
              Free-Practice All ({phrases.length})
            </button>
            <button
              onClick={onGoToLab}
              className="bg-neutral-800 hover:bg-neutral-700 text-neutral-200 font-semibold text-sm px-5 py-2.5 rounded-xl transition-colors"
            >
              Add More Phrases
            </button>
          </div>
        </div>
      </div>
    );
  }

  const showRatingBar =
    (effectiveMode === "pragmatic-fit" && selectedOptionId !== null) ||
    (effectiveMode === "context-cloze" && clozeChecked) ||
    ((effectiveMode === "spoken-recall" || effectiveMode === "memory-anchor") && revealedAnswer);

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      {/* Top Progress & Mode Selector Bar */}
      <div className="bg-neutral-900 rounded-3xl p-4 md:p-5 border border-neutral-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="px-3 py-1.5 rounded-xl bg-neutral-950 border border-neutral-800 text-xs font-bold text-yellow-400">
            {dueQueue.length > 0 ? `${dueQueue.length} Due Today` : `Free Practice (${phrases.length})`}
          </div>
          <div className="text-xs text-neutral-400 flex items-center gap-2">
            <span>Readiness: <strong className="text-neutral-100">{readiness.score}%</strong></span>
            <span className="text-neutral-700">|</span>
            <span className="text-emerald-400">{readiness.counts.automatic} Automatic</span>
            <span className="text-sky-400">{readiness.counts.reviewing} Reviewing</span>
            <span className="text-amber-400">{readiness.counts.learning + readiness.counts.new} Learning</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <label className="text-[11px] uppercase font-bold text-neutral-500">Drill:</label>
          <select
            value={modeChoice}
            onChange={(e) => setModeChoice(e.target.value as ModeChoice)}
            className="bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-1.5 text-xs text-neutral-200 focus:outline-none focus:border-yellow-400"
          >
            <option value="auto">Auto (Smart Escalation)</option>
            <option value="pragmatic-fit">Pragmatic Fit</option>
            <option value="context-cloze">Context Transfer Cloze</option>
            <option value="spoken-recall">Spoken Flash-Recall</option>
            <option value="memory-anchor">Personal Memory Recall</option>
          </select>
        </div>
      </div>

      {/* Main Drill Card */}
      {currentPhrase && (
        <div className="bg-neutral-900 rounded-3xl p-6 md:p-8 border border-neutral-800 shadow-lg shadow-black/20 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-neutral-950 border border-neutral-800 text-xs font-bold uppercase tracking-wider text-yellow-400">
              <Sparkles className="w-3.5 h-3.5" />
              {MODE_LABELS[effectiveMode]}
            </span>
            <span className="text-xs text-neutral-500">
              {currentPhrase.formality} · {currentPhrase.directness} · Mastery {currentPhrase.mastery}%
            </span>
          </div>

          {/* Drill 1: Pragmatic Fit */}
          {effectiveMode === "pragmatic-fit" && (
            <div className="space-y-5">
              {loadingChallenge ? (
                <div className="py-12 flex flex-col items-center gap-3 text-neutral-400 text-sm">
                  <Loader2 className="w-6 h-6 animate-spin text-yellow-400" />
                  Crafting a realistic scenario tailored to this phrase...
                </div>
              ) : challenge?.mode === "pragmatic-fit" ? (
                <>
                  <div className="bg-neutral-950 border border-neutral-800 rounded-2xl p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-yellow-400">
                        <MapPin className="w-3 h-3" />
                        {challenge.setting || "Real-World Moment"}
                      </span>
                      <button
                        type="button"
                        onClick={handleNewScenario}
                        className="inline-flex items-center gap-1 text-xs text-neutral-400 hover:text-yellow-400 transition-colors"
                      >
                        <RefreshCw className="w-3 h-3" /> New scenario
                      </button>
                    </div>
                    <p className="text-base md:text-lg text-neutral-100 leading-relaxed">{challenge.scenario}</p>
                    {challenge.theySay && (
                      <div className="flex items-start gap-2.5 bg-neutral-900/90 border border-neutral-800 rounded-xl p-3.5">
                        <MessageSquare className="w-4 h-4 text-yellow-400 shrink-0 mt-0.5" />
                        <div className="text-sm md:text-base text-neutral-200 leading-snug">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 block mb-0.5">
                            They say
                          </span>
                          &ldquo;{challenge.theySay}&rdquo;
                        </div>
                      </div>
                    )}
                    <p className="text-xs text-yellow-400 font-semibold pt-0.5">{challenge.promptQuestion}</p>
                  </div>

                  <div className="space-y-2.5">
                    {(Array.isArray(challenge.options) ? challenge.options : []).map((opt) => {
                      const picked = selectedOptionId === opt.id;
                      const answered = selectedOptionId !== null;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          disabled={answered}
                          onClick={() => setSelectedOptionId(opt.id)}
                          className={`w-full text-left p-4 rounded-2xl border transition-all ${
                            !answered
                              ? "bg-neutral-950 hover:bg-neutral-800/70 border-neutral-800 hover:border-yellow-400/50"
                              : opt.isBest
                                ? "bg-emerald-500/10 border-emerald-500/50"
                                : picked
                                  ? "bg-red-500/10 border-red-500/40"
                                  : "bg-neutral-950/60 border-neutral-800/70 opacity-75"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <p className="text-sm md:text-base text-neutral-100 font-medium">{opt.text}</p>
                            {answered && (
                              opt.isBest ? (
                                <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                              ) : picked ? (
                                <XCircle className="w-5 h-5 text-red-400 shrink-0" />
                              ) : null
                            )}
                          </div>
                          {answered && (
                            <div className="mt-2 text-xs text-neutral-300 space-y-1">
                              <span className="inline-block px-2 py-0.5 rounded bg-neutral-900 border border-neutral-800 text-[10px] font-bold uppercase text-yellow-400 mr-2">
                                {opt.toneTag}
                              </span>
                              <span>{opt.feedback}</span>
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {selectedOptionId && (() => {
                    const bestOpt = challenge.options.find((o) => o.isBest);
                    const playbackText = bestOpt?.text || currentPhrase.target;
                    const matchesTarget =
                      playbackText.trim().toLowerCase() === currentPhrase.target.trim().toLowerCase();
                    return (
                      <div className="space-y-2.5">
                        {!matchesTarget && (
                          <div className="text-xs text-neutral-400 px-1">
                            Phrase Bank Target:{" "}
                            <span className="text-neutral-200 font-medium">&ldquo;{currentPhrase.target}&rdquo;</span>
                          </div>
                        )}
                        <ProsodyVisualizer
                          prosodyMap={matchesTarget ? currentPhrase.prosodyMap || playbackText : playbackText}
                          plainText={playbackText}
                          settings={settings}
                          onNotify={onNotify}
                          compact
                        />
                      </div>
                    );
                  })()}
                </>
              ) : (
                <div className="text-center py-8 space-y-3">
                  <p className="text-sm text-neutral-400">Could not load scenario. Try generating a fresh one or switch modes.</p>
                  <div className="flex flex-wrap justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={handleNewScenario}
                      className="px-4 py-2 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <RefreshCw className="w-3.5 h-3.5" /> Try Again
                    </button>
                    <button
                      type="button"
                      onClick={() => setModeChoice("spoken-recall")}
                      className="px-4 py-2 rounded-xl bg-yellow-400 text-neutral-950 text-xs font-bold"
                    >
                      Switch to Spoken Recall
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Drill 2: Context Transfer Cloze */}
          {effectiveMode === "context-cloze" && (
            <div className="space-y-5">
              {loadingChallenge ? (
                <div className="py-12 flex flex-col items-center gap-3 text-neutral-400 text-sm">
                  <Loader2 className="w-6 h-6 animate-spin text-yellow-400" />
                  Creating a brand-new context transfer sentence...
                </div>
              ) : challenge?.mode === "context-cloze" ? (
                <>
                  <div className="bg-neutral-950 border border-neutral-800 rounded-2xl p-5 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-yellow-400">
                        New Context: {challenge.setting}
                      </span>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={handleNewScenario}
                          className="inline-flex items-center gap-1 text-xs text-neutral-400 hover:text-yellow-400 transition-colors"
                        >
                          <RefreshCw className="w-3 h-3" /> New context
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowClozeHint(!showClozeHint)}
                          className="text-xs text-neutral-400 hover:text-yellow-400 underline"
                        >
                          {showClozeHint ? "Hide Hint" : "Need a hint?"}
                        </button>
                      </div>
                    </div>
                    <p className="text-lg md:text-2xl text-neutral-100 font-medium leading-relaxed pt-1">
                      {challenge.sentenceWithBlank}
                    </p>
                    {showClozeHint && (
                      <p className="text-xs text-amber-300/90 pt-1">Hint: {challenge.hint}</p>
                    )}
                  </div>

                  {!clozeChecked ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        setClozeChecked(true);
                      }}
                      className="flex flex-col sm:flex-row gap-2.5"
                    >
                      <input
                        type="text"
                        value={clozeInput}
                        onChange={(e) => setClozeInput(e.target.value)}
                        placeholder="Type the missing native chunk..."
                        className="flex-1 bg-neutral-950 border border-neutral-800 rounded-xl px-4 py-3 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
                      />
                      <button
                        type="submit"
                        className="bg-yellow-400 hover:bg-yellow-300 text-neutral-950 font-bold px-6 py-3 rounded-xl text-sm transition-colors"
                      >
                        Check Answer
                      </button>
                    </form>
                  ) : (
                    <div className="space-y-4">
                      <div className="bg-neutral-950 border border-neutral-800 rounded-2xl p-4 space-y-2">
                        <div className="text-xs uppercase font-bold tracking-wider text-emerald-400">
                          Target Chunk: &ldquo;{challenge.answerChunk}&rdquo;
                        </div>
                        <p className="text-sm text-neutral-200">{challenge.fullSentence}</p>
                        {clozeInput.trim() && (
                          <p className="text-xs text-neutral-400">Your guess: &ldquo;{clozeInput}&rdquo;</p>
                        )}
                      </div>
                      <ProsodyVisualizer
                        prosodyMap={challenge.fullSentence}
                        plainText={challenge.fullSentence}
                        settings={settings}
                        onNotify={onNotify}
                        compact
                      />
                    </div>
                  )}
                </>
              ) : (
                <div className="text-center py-8 space-y-3">
                  <p className="text-sm text-neutral-400">Could not load context cloze. Try again or switch modes.</p>
                  <div className="flex flex-wrap justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={handleNewScenario}
                      className="px-4 py-2 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <RefreshCw className="w-3.5 h-3.5" /> Try Again
                    </button>
                    <button
                      type="button"
                      onClick={() => setModeChoice("spoken-recall")}
                      className="px-4 py-2 rounded-xl bg-yellow-400 text-neutral-950 text-xs font-bold"
                    >
                      Switch to Spoken Recall
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Drill 3 & 4: Spoken Flash-Recall OR Personal Memory Recall */}
          {(effectiveMode === "spoken-recall" || effectiveMode === "memory-anchor") && (
            <div className="space-y-5">
              <div className="bg-neutral-950 border border-neutral-800 rounded-2xl p-6 text-center space-y-3">
                {effectiveMode === "memory-anchor" ? (
                  <>
                    <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-yellow-400">
                      <Heart className="w-3.5 h-3.5" /> Personal Memory Trigger
                    </div>
                    <p className="text-lg md:text-2xl font-medium text-neutral-100 leading-snug max-w-xl mx-auto">
                      {currentPhrase.anchor
                        ? `"${currentPhrase.anchor}"`
                        : currentPhrase.memoryPrompt || `How would you naturally say: "${currentPhrase.original}"?`}
                    </p>
                    <p className="text-xs text-neutral-500">
                      Register: {currentPhrase.formality} · {currentPhrase.directness} ({currentPhrase.intent})
                    </p>
                  </>
                ) : (
                  <>
                    <span className="text-xs font-semibold text-neutral-500 uppercase tracking-wider block">
                      Say this naturally ({currentPhrase.formality} · {currentPhrase.directness})
                    </span>
                    <p className="text-xl md:text-3xl font-medium text-neutral-100 leading-snug">
                      &ldquo;{currentPhrase.original}&rdquo;
                    </p>
                  </>
                )}
              </div>

              {!revealedAnswer && (
                <div className="space-y-3">
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <button
                      type="button"
                      onClick={recorder.toggleRecording}
                      disabled={recorder.isTranscribing || evaluatingRecall}
                      className={`flex items-center justify-center gap-2 px-5 py-3 rounded-xl font-bold text-sm transition-colors ${
                        recorder.isRecording
                          ? "bg-red-500 text-white"
                          : "bg-yellow-400 hover:bg-yellow-300 text-neutral-950"
                      }`}
                    >
                      {recorder.isTranscribing || evaluatingRecall ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Mic className={`w-4 h-4 ${recorder.isRecording ? "animate-pulse" : ""}`} />
                      )}
                      {recorder.isRecording
                        ? `Stop & Grade (${recorder.elapsedSeconds}s)`
                        : recorder.isTranscribing
                          ? "Transcribing..."
                          : evaluatingRecall
                            ? "Grading..."
                            : "Speak Answer"}
                    </button>

                    <input
                      type="text"
                      value={recallInput}
                      onChange={(e) => setRecallInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && recallInput.trim()) {
                          e.preventDefault();
                          void runEvaluateRecall();
                        }
                      }}
                      placeholder="Or type your native recall and press Enter..."
                      className="flex-1 bg-neutral-950 border border-neutral-800 rounded-xl px-4 py-3 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
                    />

                    {recallInput.trim() && (
                      <button
                        type="button"
                        onClick={() => void runEvaluateRecall()}
                        disabled={evaluatingRecall}
                        className="px-4 py-3 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-yellow-400 text-sm font-bold"
                      >
                        Check
                      </button>
                    )}
                  </div>

                  <div className="text-center pt-1">
                    <button
                      type="button"
                      onClick={() => setRevealedAnswer(true)}
                      className="text-xs text-neutral-400 hover:text-yellow-400 underline"
                    >
                      Just reveal the native phrase
                    </button>
                  </div>
                </div>
              )}

              {revealedAnswer && (
                <div className="space-y-4 animate-in fade-in duration-200">
                  {recallEval && (
                    <div
                      className={`rounded-2xl p-4 border space-y-1.5 ${
                        recallEval.verdict === "nailed"
                          ? "bg-emerald-500/10 border-emerald-500/40"
                          : recallEval.verdict === "close"
                            ? "bg-amber-500/10 border-amber-500/40"
                            : "bg-neutral-950 border-neutral-800"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold uppercase tracking-wider text-yellow-400">
                          Coach Feedback · {recallEval.score}/5
                        </span>
                        <span className="text-xs font-semibold text-neutral-300 capitalize">
                          {recallEval.verdict}
                        </span>
                      </div>
                      <p className="text-sm text-neutral-200">{recallEval.naturalnessNote}</p>
                      {recallEval.pragmaticFitNote && (
                        <p className="text-xs text-neutral-400">{recallEval.pragmaticFitNote}</p>
                      )}
                    </div>
                  )}

                  <div className="bg-neutral-950 border border-neutral-800 rounded-2xl p-4 space-y-3">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-yellow-400">
                      Target Native Expression
                    </div>
                    <p className="text-xl md:text-2xl font-bold text-white">{currentPhrase.target}</p>
                    <ProsodyVisualizer
                      prosodyMap={currentPhrase.prosodyMap || currentPhrase.target}
                      plainText={currentPhrase.target}
                      settings={settings}
                      onNotify={onNotify}
                      compact
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 4-Button SM-2 Spaced Repetition Rating Bar */}
          {showRatingBar && (
            <div className="pt-4 border-t border-neutral-800 space-y-2.5 animate-in fade-in duration-200">
              <div className="flex items-center justify-between text-xs text-neutral-400">
                <span>How automatic did that feel?</span>
                {recommendedRating && (
                  <span className="text-yellow-400 font-semibold">
                    Suggested: {recommendedRating.toUpperCase()}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-4 gap-2">
                {(
                  [
                    { id: "again", label: "Again", sub: "Soon", cls: "hover:border-red-500/60 hover:text-red-300" },
                    { id: "hard", label: "Hard", sub: "Tricky", cls: "hover:border-amber-500/60 hover:text-amber-300" },
                    { id: "good", label: "Good", sub: "Solid", cls: "hover:border-sky-500/60 hover:text-sky-300" },
                    { id: "easy", label: "Easy", sub: "Natural", cls: "hover:border-emerald-500/60 hover:text-emerald-300" },
                  ] as Array<{ id: SrsRating; label: string; sub: string; cls: string }>
                ).map((btn) => {
                  const isRec = recommendedRating === btn.id;
                  const nextInterval = getNextIntervalPreview(currentPhrase, btn.id);
                  return (
                    <button
                      key={btn.id}
                      type="button"
                      onClick={() => handleChooseSrsRating(btn.id)}
                      className={`p-3 rounded-2xl border text-center transition-all ${
                        isRec
                          ? "bg-yellow-400/15 border-yellow-400 text-yellow-300 shadow-sm"
                          : `bg-neutral-950 border-neutral-800 text-neutral-200 ${btn.cls}`
                      }`}
                    >
                      <div className="text-sm font-bold">{btn.label}</div>
                      <div className="text-[11px] text-neutral-400 mt-0.5">{nextInterval}</div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Skip Card Option */}
          {!showRatingBar && (
            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setSessionIndex((prev) => prev + 1)}
                className="text-xs text-neutral-500 hover:text-neutral-300 inline-flex items-center gap-1"
              >
                <RefreshCw className="w-3 h-3" /> Skip to next card
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
