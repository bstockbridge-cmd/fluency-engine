import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Check,
  Download,
  Eye,
  EyeOff,
  Loader2,
  Mic,
  Play,
  Sparkles,
  Square,
  Users,
  Volume2,
} from "lucide-react";
import {
  FluencySettings,
  GeneratedDialogue,
  PhraseEntry,
  RoleplayEvaluation,
  TtsAudioResult,
} from "../types/fluency";
import { CASUAL_SITUATIONS, PROFESSIONAL_SITUATIONS, SCHOOL_SITUATIONS } from "../data/fluencyData";
import { downloadFile, generateProsodyStudioJson } from "../utils/clipboard";
import {
  evaluateRoleplayTurn,
  generateDialogue,
  synthesizeDialogueTts,
  synthesizeTts,
} from "../services/api";
import { useVoiceRecorder } from "../hooks/useVoiceRecorder";
import { ProsodyVisualizer } from "./ProsodyVisualizer";

interface RoleplayTabProps {
  phrases: PhraseEntry[];
  settings: FluencySettings;
  dialogue: GeneratedDialogue | null;
  onDialogueChange: (dialogue: GeneratedDialogue | null) => void;
  onDeployPhrases: (deployedIds: string[]) => void;
  onGoToLab: () => void;
  onNotify: (message: string, type?: "success" | "info" | "error") => void;
}

export const RoleplayTab: React.FC<RoleplayTabProps> = ({
  phrases,
  settings,
  dialogue,
  onDialogueChange,
  onDeployPhrases,
  onGoToLab,
  onNotify,
}) => {
  const [conversationType, setConversationType] = useState<"Everyday" | "School & Campus" | "Work & Career">("Everyday");
  const [situation, setSituation] = useState<string>(CASUAL_SITUATIONS[0]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [generating, setGenerating] = useState(false);

  // Audio playback state for full dialogue
  const [mode, setMode] = useState<"listen" | "interactive">("listen");
  const [synthesizingAudio, setSynthesizingAudio] = useState(false);
  const [dialogueAudio, setDialogueAudio] = useState<TtsAudioResult | null>(null);
  const [isPlayingFull, setIsPlayingFull] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);
  const fullAudioRef = useRef<HTMLAudioElement | null>(null);

  // Interactive Roleplay state
  const [turnIndex, setTurnIndex] = useState(0);
  const [showScriptHint, setShowScriptHint] = useState(true);
  const [learnerReply, setLearnerReply] = useState("");
  const [gradingTurn, setGradingTurn] = useState(false);
  const [turnEval, setTurnEval] = useState<RoleplayEvaluation | null>(null);
  const [playingTurnA, setPlayingTurnA] = useState(false);
  const turnAudioRef = useRef<HTMLAudioElement | null>(null);
  const turnAudioUrlRef = useRef<string | null>(null);
  const turnAudioReqIdRef = useRef(0);

  const stopTurnAudio = () => {
    turnAudioReqIdRef.current += 1;
    if (turnAudioRef.current) {
      turnAudioRef.current.pause();
      turnAudioRef.current.onended = null;
      turnAudioRef.current.onerror = null;
      turnAudioRef.current = null;
    }
    if (turnAudioUrlRef.current) {
      URL.revokeObjectURL(turnAudioUrlRef.current);
      turnAudioUrlRef.current = null;
    }
    setPlayingTurnA(false);
  };

  const stopAllSceneAudio = () => {
    if (fullAudioRef.current) {
      fullAudioRef.current.pause();
    }
    setIsPlayingFull(false);
    stopTurnAudio();
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  };

  // Pre-select up to 4 phrases by default when phrases exist and none selected
  useEffect(() => {
    if (phrases.length > 0 && selectedIds.size === 0) {
      setSelectedIds(new Set(phrases.slice(0, 4).map((p) => p.id)));
    }
  }, [phrases, selectedIds.size]);

  useEffect(() => {
    if (fullAudioRef.current) {
      fullAudioRef.current.pause();
      fullAudioRef.current = null;
    }
    setIsPlayingFull(false);
    setDialogueAudio((prev) => {
      if (prev?.blobUrl) URL.revokeObjectURL(prev.blobUrl);
      return null;
    });
  }, [settings.ttsProvider, settings.dialogueVoiceA, settings.dialogueVoiceB]);

  useEffect(() => {
    return () => {
      if (fullAudioRef.current) fullAudioRef.current.pause();
      stopTurnAudio();
      if (dialogueAudio?.blobUrl) URL.revokeObjectURL(dialogueAudio.blobUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const roleplayPairs = useMemo(() => {
    if (!dialogue || !Array.isArray(dialogue.turns)) return [];
    const pairs: Array<{
      lineA: string;
      expectedB: string;
      targetUsed?: string;
      deliveryHint?: string;
    }> = [];
    for (let i = 0; i < dialogue.turns.length; i++) {
      const t = dialogue.turns[i];
      if (t.speaker === "B") {
        const prevA = i > 0 && dialogue.turns[i - 1].speaker === "A" ? dialogue.turns[i - 1].text : "";
        pairs.push({
          lineA: prevA,
          expectedB: t.text,
          targetUsed: t.targetUsed,
          deliveryHint: t.deliveryHint,
        });
      }
    }
    return pairs;
  }, [dialogue]);

  const currentPair = roleplayPairs[turnIndex] || null;

  const recorder = useVoiceRecorder({
    onTranscribed: (text) => {
      setLearnerReply(text);
    },
    onError: (msg) => onNotify(msg, "error"),
  });

  const togglePhraseSelection = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else if (next.size < 6) next.add(id);
      else onNotify("Select up to 6 phrases per scene for the cleanest dialogue.", "info");
      return next;
    });
  };

  const handleBuildDialogue = async () => {
    const activeList = phrases.filter((p) => selectedIds.has(p.id));
    const chosen = activeList.length > 0 ? activeList : phrases.slice(0, 4);
    if (chosen.length === 0) return;

    if (fullAudioRef.current) fullAudioRef.current.pause();
    if (dialogueAudio?.blobUrl) URL.revokeObjectURL(dialogueAudio.blobUrl);
    setDialogueAudio(null);
    setIsPlayingFull(false);
    setTurnIndex(0);
    setTurnEval(null);
    setLearnerReply("");

    setGenerating(true);
    try {
      const res = await generateDialogue({
        phrases: chosen,
        situation,
        type: conversationType,
        model: settings.preferredModel,
      });
      onDialogueChange(res);
    } catch (err: any) {
      onNotify(err?.message || "Failed to generate conversation scene.", "error");
    } finally {
      setGenerating(false);
    }
  };

  const handleSynthesizeDialogueAudio = async () => {
    if (!dialogue) return;
    if (dialogueAudio) {
      if (isPlayingFull && fullAudioRef.current) {
        fullAudioRef.current.pause();
        setIsPlayingFull(false);
      } else if (fullAudioRef.current) {
        fullAudioRef.current.playbackRate = playbackSpeed;
        await fullAudioRef.current.play();
        setIsPlayingFull(true);
      }
      return;
    }

    setSynthesizingAudio(true);
    try {
      const res = await synthesizeDialogueTts({
        turns: dialogue.turns.map((t) => ({ speaker: t.speaker, text: t.text })),
        voiceA: settings.dialogueVoiceA,
        voiceB: settings.dialogueVoiceB,
        provider: settings.ttsProvider,
      });
      setDialogueAudio(res);
      const audio = new Audio(res.blobUrl);
      audio.playbackRate = playbackSpeed;
      if ("preservesPitch" in audio) {
        (audio as any).preservesPitch = true;
      }
      fullAudioRef.current = audio;
      audio.onended = () => setIsPlayingFull(false);
      audio.onerror = () => setIsPlayingFull(false);
      await audio.play();
      setIsPlayingFull(true);
    } catch (err: any) {
      onNotify(err?.message || "Could not synthesize two-voice dialogue audio.", "error");
    } finally {
      setSynthesizingAudio(false);
    }
  };

  const handleSpeedChange = (speed: number) => {
    setPlaybackSpeed(speed);
    if (fullAudioRef.current) {
      fullAudioRef.current.playbackRate = speed;
    }
  };

  const handlePlayPartnerA = async () => {
    if (!currentPair?.lineA) return;
    const wasPlaying = playingTurnA;
    stopTurnAudio();
    if (wasPlaying) return;

    const reqId = ++turnAudioReqIdRef.current;
    setPlayingTurnA(true);
    try {
      const res = await synthesizeTts({
        text: currentPair.lineA,
        voice: settings.dialogueVoiceA,
        provider: settings.ttsProvider,
        audition: currentPair.lineA.length <= 220,
      });
      if (reqId !== turnAudioReqIdRef.current) {
        URL.revokeObjectURL(res.blobUrl);
        return;
      }
      turnAudioUrlRef.current = res.blobUrl;
      const audio = new Audio(res.blobUrl);
      turnAudioRef.current = audio;
      audio.onended = () => {
        stopTurnAudio();
      };
      audio.onerror = () => {
        stopTurnAudio();
      };
      await audio.play();
    } catch {
      if (reqId !== turnAudioReqIdRef.current) return;
      stopTurnAudio();
      if ("speechSynthesis" in window) {
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(currentPair.lineA);
        u.lang = "en-US";
        window.speechSynthesis.speak(u);
      }
    }
  };

  const handleCheckRoleplayTurn = async () => {
    if (!dialogue || !currentPair || !learnerReply.trim()) return;
    setGradingTurn(true);
    try {
      const res = await evaluateRoleplayTurn({
        situation,
        speakerARole: dialogue.speakerARole,
        speakerBRole: dialogue.speakerBRole,
        previousLineA: currentPair.lineA,
        expectedLineB: currentPair.expectedB,
        targetUsed: currentPair.targetUsed,
        learnerSpokenB: learnerReply.trim(),
        model: settings.preferredModel,
      });
      setTurnEval(res);
      if (res.usedTargetWell && currentPair.targetUsed) {
        const matched = phrases.find(
          (p) =>
            p.target.toLowerCase().includes(currentPair.targetUsed!.toLowerCase()) ||
            currentPair.targetUsed!.toLowerCase().includes(p.coreChunk.toLowerCase())
        );
        if (matched) {
          onDeployPhrases([matched.id]);
        }
      }
    } catch (err: any) {
      onNotify(err?.message || "Could not evaluate your reply.", "error");
    } finally {
      setGradingTurn(false);
    }
  };

  if (phrases.length === 0) {
    return (
      <div className="max-w-3xl mx-auto bg-neutral-900 rounded-3xl p-10 md:p-12 border border-neutral-800 text-center shadow-lg space-y-4">
        <Users className="w-12 h-12 text-yellow-400/70 mx-auto" />
        <h2 className="text-xl font-bold text-neutral-200">Build your Phrase Bank first</h2>
        <p className="text-sm text-neutral-400 max-w-md mx-auto">
          Add a few phrases (or load our 6-phrase Starter Pack in Phrase Lab) to generate realistic two-voice conversations and live roleplay.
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

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Scene Generator Controls */}
      <div className="bg-neutral-900 rounded-3xl p-5 md:p-6 border border-neutral-800 shadow-lg space-y-4">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <h2 className="text-xl font-bold text-yellow-400 flex items-center gap-2">
              <Users className="w-5 h-5" />
              Dialogue &amp; Live Roleplay Studio
            </h2>
            <p className="text-neutral-400 text-sm mt-1">
              Hear your target phrases in a two-voice conversation, then step into Speaker B&apos;s seat.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5 w-full md:w-auto">
            <select
              value={conversationType}
              onChange={(e) => {
                const next = e.target.value as "Everyday" | "School & Campus" | "Work & Career";
                setConversationType(next);
                setSituation(
                  next === "Everyday"
                    ? CASUAL_SITUATIONS[0]
                    : next === "School & Campus"
                      ? SCHOOL_SITUATIONS[0]
                      : PROFESSIONAL_SITUATIONS[0]
                );
              }}
              className="bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2.5 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
            >
              <option value="Everyday">Everyday &amp; Social</option>
              <option value="School & Campus">School &amp; Campus</option>
              <option value="Work & Career">Work &amp; Career</option>
            </select>

            <select
              value={situation}
              onChange={(e) => setSituation(e.target.value)}
              className="bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2.5 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
            >
              {(conversationType === "Everyday"
                ? CASUAL_SITUATIONS
                : conversationType === "School & Campus"
                  ? SCHOOL_SITUATIONS
                  : PROFESSIONAL_SITUATIONS
              ).map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => void handleBuildDialogue()}
              disabled={generating}
              className="bg-yellow-400 hover:bg-yellow-300 text-neutral-950 font-bold px-5 py-2.5 rounded-xl text-sm transition-colors disabled:opacity-50 flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              {generating ? "Writing Scene..." : "Build Scene"}
            </button>
          </div>
        </div>

        {/* Selectable Phrase Chips */}
        <div className="space-y-1.5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-500">
            Phrases to weave into the scene ({selectedIds.size} selected):
          </span>
          <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto custom-scrollbar pr-1">
            {phrases.map((p) => {
              const active = selectedIds.has(p.id);
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => togglePhraseSelection(p.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs border transition-colors ${
                    active
                      ? "bg-yellow-400/15 border-yellow-400/50 text-yellow-300 font-semibold"
                      : "bg-neutral-950 border-neutral-800 text-neutral-400 hover:text-neutral-200"
                  }`}
                >
                  {active && <Check className="w-3 h-3" />}
                  {p.coreChunk || p.target.slice(0, 32)}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Generated Scene Workspace */}
      {dialogue && (
        <div className="bg-neutral-900 rounded-3xl p-5 md:p-6 border border-neutral-800 shadow-lg space-y-5 animate-in fade-in duration-200">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-neutral-800 pb-4">
            <div>
              <h3 className="text-lg font-bold text-white">{dialogue.title}</h3>
              <p className="text-xs text-neutral-400 mt-1">{dialogue.settingBrief}</p>
            </div>

            <div className="flex bg-neutral-950 p-1 rounded-xl border border-neutral-800 shrink-0">
              <button
                type="button"
                onClick={() => {
                  stopAllSceneAudio();
                  setMode("listen");
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                  mode === "listen" ? "bg-yellow-400 text-neutral-950" : "text-neutral-400 hover:text-neutral-200"
                }`}
              >
                Listen &amp; Shadow
              </button>
              <button
                type="button"
                onClick={() => {
                  stopAllSceneAudio();
                  setMode("interactive");
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                  mode === "interactive" ? "bg-yellow-400 text-neutral-950" : "text-neutral-400 hover:text-neutral-200"
                }`}
              >
                Play as Speaker B
              </button>
            </div>
          </div>

          {mode === "listen" ? (
            <div className="space-y-4">
              {/* Two-Voice Audio Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-3 bg-neutral-950 border border-neutral-800 rounded-2xl p-3.5">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleSynthesizeDialogueAudio()}
                    disabled={synthesizingAudio}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-neutral-950 text-xs font-bold transition-colors disabled:opacity-50"
                  >
                    {synthesizingAudio ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : isPlayingFull ? (
                      <Square className="w-3.5 h-3.5" />
                    ) : (
                      <Play className="w-3.5 h-3.5" />
                    )}
                    {synthesizingAudio
                      ? "Synthesizing Two Voices..."
                      : isPlayingFull
                        ? "Pause Scene"
                        : dialogueAudio
                          ? "Play Scene"
                          : "Generate Two-Voice Audio"}
                  </button>

                  {dialogueAudio && (
                    <div className="flex items-center gap-1 bg-neutral-900 rounded-xl p-1 border border-neutral-800">
                      {[0.85, 1, 1.15].map((spd) => (
                        <button
                          key={spd}
                          type="button"
                          onClick={() => handleSpeedChange(spd)}
                          className={`px-2 py-1 rounded-lg text-[11px] font-bold ${
                            playbackSpeed === spd ? "bg-yellow-400 text-neutral-950" : "text-neutral-400"
                          }`}
                        >
                          {spd}x
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {dialogueAudio && (
                    <>
                      <span className="text-[11px] text-neutral-400 px-2 py-1 rounded-lg bg-neutral-900 border border-neutral-800">
                        {dialogueAudio.provider.includes("gemini") ? "Gemini 3.8" : "Orpheus"} · {dialogueAudio.voice}
                      </span>
                      <a
                        href={dialogueAudio.blobUrl}
                        download="fluency-dialogue.wav"
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-xs text-neutral-200 font-semibold"
                      >
                        <Download className="w-3.5 h-3.5" /> .wav
                      </a>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      downloadFile(
                        generateProsodyStudioJson(dialogue.markdownScript),
                        "prosody-script.json",
                        "application/json"
                      )
                    }
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-xs text-neutral-300 font-medium"
                  >
                    <Download className="w-3.5 h-3.5" /> Prosody JSON
                  </button>
                </div>
              </div>

              {/* Chat-Bubble Transcript */}
              <div className="space-y-3">
                {dialogue.turns.map((turn, idx) => {
                  const isB = turn.speaker === "B";
                  return (
                    <div
                      key={idx}
                      className={`flex flex-col ${isB ? "items-end" : "items-start"}`}
                    >
                      <div
                        className={`max-w-[90%] md:max-w-[82%] rounded-2xl p-4 border ${
                          isB
                            ? "bg-yellow-400/10 border-yellow-400/30 text-neutral-100"
                            : "bg-neutral-950 border-neutral-800 text-neutral-200"
                        }`}
                      >
                        <div className="flex flex-wrap items-center gap-2 mb-1.5">
                          <span className={`text-[11px] font-bold uppercase tracking-wider ${isB ? "text-yellow-400" : "text-neutral-400"}`}>
                            {isB ? dialogue.speakerBRole : dialogue.speakerARole}
                          </span>
                          {turn.deliveryHint && (
                            <span className="text-[10px] text-neutral-500 italic">({turn.deliveryHint})</span>
                          )}
                          {turn.targetUsed && (
                            <span className="px-2 py-0.5 rounded-full bg-yellow-400/20 text-yellow-300 text-[10px] font-bold">
                              Target: {turn.targetUsed}
                            </span>
                          )}
                        </div>
                        <p className="text-sm md:text-base leading-relaxed">{turn.text}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            /* Interactive Roleplay Mode */
            currentPair && (
              <div className="space-y-5">
                <div className="flex items-center justify-between text-xs text-neutral-400">
                  <span>
                    Turn {turnIndex + 1} of {roleplayPairs.length} · Playing as{" "}
                    <strong className="text-yellow-400">{dialogue.speakerBRole}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowScriptHint(!showScriptHint)}
                    className="inline-flex items-center gap-1 text-neutral-300 hover:text-yellow-400"
                  >
                    {showScriptHint ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    {showScriptHint ? "Hide Reference Line (Improvise)" : "Show Reference Hint"}
                  </button>
                </div>

                {/* Partner A Line */}
                <div className="bg-neutral-950 border border-neutral-800 rounded-2xl p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-400">
                      {dialogue.speakerARole} says:
                    </span>
                    <button
                      type="button"
                      onClick={() => void handlePlayPartnerA()}
                      disabled={playingTurnA}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-yellow-400 text-xs font-bold"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      {playingTurnA ? "Speaking..." : "Hear Partner"}
                    </button>
                  </div>
                  <p className="text-base text-neutral-100 leading-relaxed">
                    {currentPair.lineA || "(You open the conversation!)"}
                  </p>
                </div>

                {/* Reference Hint / Target */}
                {(showScriptHint || currentPair.targetUsed) && (
                  <div className="bg-yellow-400/5 border border-yellow-400/25 rounded-2xl p-4 space-y-1.5">
                    {currentPair.targetUsed && (
                      <div className="text-xs font-bold text-yellow-400">
                        Try weaving in: &ldquo;{currentPair.targetUsed}&rdquo;
                      </div>
                    )}
                    {showScriptHint && (
                      <p className="text-xs text-neutral-300">
                        <strong className="text-neutral-500">Suggested line:</strong> {currentPair.expectedB}
                      </p>
                    )}
                  </div>
                )}

                {/* Learner Response Area */}
                <div className="space-y-3">
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <button
                      type="button"
                      onClick={recorder.toggleRecording}
                      disabled={recorder.isTranscribing}
                      className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold ${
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
                        ? `Stop (${recorder.elapsedSeconds}s)`
                        : recorder.isTranscribing
                          ? "Transcribing..."
                          : "Speak Your Line"}
                    </button>

                    <input
                      type="text"
                      value={learnerReply}
                      onChange={(e) => setLearnerReply(e.target.value)}
                      placeholder="Speak or type your reply as Speaker B..."
                      className="flex-1 bg-neutral-950 border border-neutral-800 rounded-xl px-4 py-2.5 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
                    />

                    <button
                      type="button"
                      onClick={() => void handleCheckRoleplayTurn()}
                      disabled={!learnerReply.trim() || gradingTurn}
                      className="px-5 py-2.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-yellow-400 text-xs font-bold disabled:opacity-50"
                    >
                      {gradingTurn ? "Coaching..." : "Get Feedback"}
                    </button>
                  </div>
                </div>

                {/* Roleplay Turn Evaluation */}
                {turnEval && (
                  <div className="space-y-3 animate-in fade-in duration-150">
                    <div className="bg-neutral-950 border border-neutral-800 rounded-2xl p-4 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold uppercase tracking-wider text-yellow-400">
                          Turn Score: {turnEval.score}/10
                        </span>
                        {turnEval.usedTargetWell && (
                          <span className="text-xs font-bold text-emerald-400">Natural Target Delivery!</span>
                        )}
                      </div>
                      <p className="text-sm text-neutral-200">{turnEval.naturalnessFeedback}</p>
                    </div>
                    <ProsodyVisualizer
                      prosodyMap={turnEval.nativePolish}
                      plainText={turnEval.nativePolish}
                      settings={settings}
                      onNotify={onNotify}
                      compact
                    />
                  </div>
                )}

                <div className="flex justify-between items-center pt-2 border-t border-neutral-800">
                  <button
                    type="button"
                    onClick={() => {
                      stopTurnAudio();
                      setTurnIndex((prev) => Math.max(0, prev - 1));
                      setTurnEval(null);
                      setLearnerReply("");
                    }}
                    disabled={turnIndex === 0}
                    className="px-3.5 py-2 rounded-xl bg-neutral-950 border border-neutral-800 text-xs text-neutral-300 disabled:opacity-40"
                  >
                    Previous Turn
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      stopTurnAudio();
                      setTurnIndex((prev) => (prev + 1) % roleplayPairs.length);
                      setTurnEval(null);
                      setLearnerReply("");
                    }}
                    className="px-4 py-2 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-neutral-950 font-bold text-xs inline-flex items-center gap-1.5"
                  >
                    {turnIndex + 1 < roleplayPairs.length ? "Next Turn" : "Restart Roleplay"}
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )
          )}
        </div>
      )}
    </div>
  );
};
