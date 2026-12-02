import React, { useEffect, useRef, useState } from "react";
import { Loader2, Mic, Play, Square, Volume2, RefreshCw } from "lucide-react";
import { FluencySettings, TtsAudioResult } from "../types/fluency";
import { getActiveVoiceForSettings, synthesizeTts } from "../services/api";
import { useVoiceRecorder } from "../hooks/useVoiceRecorder";

interface ProsodyVisualizerProps {
  prosodyMap: string;
  plainText: string;
  settings: FluencySettings;
  onNotify: (message: string, type?: "success" | "info" | "error") => void;
  compact?: boolean;
  showShadow?: boolean;
}

function renderProsodyTokens(prosodyMap: string) {
  const source = prosodyMap || "";
  const chunks = source.split(/(\s*\/\s*|\*\*[^*]+\*\*|‿)/g).filter(Boolean);

  return chunks.map((token, idx) => {
    if (/^\s*\/\s*$/.test(token)) {
      return (
        <span
          key={idx}
          title="Natural thought-group pause"
          className="inline-flex items-center justify-center mx-1.5 px-1.5 py-0.5 rounded bg-neutral-800/90 text-yellow-500/80 text-[11px] font-mono select-none border border-neutral-700/70"
        >
          /
        </span>
      );
    }
    if (token === "‿") {
      return (
        <span
          key={idx}
          title="Connected speech link"
          className="text-yellow-500/85 font-bold mx-0.5 select-none"
        >
          ‿
        </span>
      );
    }
    if (token.startsWith("**") && token.endsWith("**") && token.length > 4) {
      const inner = token.slice(2, -2);
      return (
        <span
          key={idx}
          className="inline-block px-1.5 py-0.5 mx-0.5 rounded-md bg-yellow-400/15 text-yellow-300 border border-yellow-400/30 font-bold tracking-wide"
        >
          {inner}
        </span>
      );
    }
    return <span key={idx}>{token}</span>;
  });
}

export const ProsodyVisualizer: React.FC<ProsodyVisualizerProps> = ({
  prosodyMap,
  plainText,
  settings,
  onNotify,
  compact = false,
  showShadow = true,
}) => {
  const [loadingMode, setLoadingMode] = useState<"normal" | "slow" | null>(null);
  const [playingMode, setPlayingMode] = useState<"normal" | "slow" | "compare" | null>(null);
  const [shadowTranscript, setShadowTranscript] = useState<string | null>(null);
  const [audioCache, setAudioCache] = useState<Partial<Record<"normal" | "slow", TtsAudioResult>>>({});
  const [lastMeta, setLastMeta] = useState<{ provider: string; voice: string } | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const compareAbortRef = useRef(false);
  const cacheRef = useRef(audioCache);
  cacheRef.current = audioCache;

  const stopAudio = () => {
    compareAbortRef.current = true;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setPlayingMode(null);
  };

  useEffect(() => {
    // Reset cached audio when the underlying text or voice settings change
    stopAudio();
    Object.values(cacheRef.current).forEach((item) => {
      if (item?.blobUrl) URL.revokeObjectURL(item.blobUrl);
    });
    setAudioCache({});
    setLastMeta(null);
    setShadowTranscript(null);
  }, [plainText, settings.ttsProvider, settings.orpheusVoice, settings.geminiVoice]);

  useEffect(() => {
    return () => {
      stopAudio();
      Object.values(cacheRef.current).forEach((item) => {
        if (item?.blobUrl) URL.revokeObjectURL(item.blobUrl);
      });
    };
  }, []);

  const recorder = useVoiceRecorder({
    onTranscribed: (text) => {
      setShadowTranscript(text);
    },
    onError: (msg) => {
      onNotify(msg, "error");
    },
  });

  const playUrl = (url: string, rate = 1, activeMode: "normal" | "slow" | "compare" = "normal"): Promise<void> => {
    return new Promise((resolve) => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.onended = null;
        audioRef.current.onerror = null;
        audioRef.current = null;
      }
      const audio = new Audio(url);
      audio.playbackRate = rate;
      if ("preservesPitch" in audio) {
        (audio as any).preservesPitch = true;
      }
      if ("webkitPreservesPitch" in audio) {
        (audio as any).webkitPreservesPitch = true;
      }
      audioRef.current = audio;
      setPlayingMode(activeMode);
      audio.onended = () => {
        if (activeMode !== "compare") setPlayingMode(null);
        resolve();
      };
      audio.onerror = () => {
        if (activeMode !== "compare") setPlayingMode(null);
        resolve();
      };
      audio.play().catch(() => {
        if (activeMode !== "compare") setPlayingMode(null);
        resolve();
      });
    });
  };

  const speakBrowserFallback = (text: string, rate = 1) => {
    if (!("speechSynthesis" in window)) {
      onNotify("Audio playback is unavailable in this browser.", "error");
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = "en-US";
    utter.rate = rate;
    window.speechSynthesis.speak(utter);
  };

  const handlePlayNeural = async (mode: "normal" | "slow") => {
    if (!plainText.trim()) return;
    if (playingMode === mode) {
      stopAudio();
      return;
    }
    stopAudio();

    const playbackRate = mode === "slow" ? 0.8 : 1;
    const existing = audioCache.normal || audioCache.slow;
    if (existing) {
      setLastMeta({ provider: existing.provider, voice: existing.voice });
      await playUrl(existing.blobUrl, playbackRate, mode);
      return;
    }

    setLoadingMode(mode);
    try {
      const voice = getActiveVoiceForSettings(settings);
      const res = await synthesizeTts({
        text: plainText,
        voice,
        provider: settings.ttsProvider,
        audition: plainText.length <= 220,
        speedHint: "normal",
      });
      setAudioCache((prev) => ({ ...prev, normal: res }));
      setLastMeta({ provider: res.provider, voice: res.voice });
      await playUrl(res.blobUrl, playbackRate, mode);
    } catch (err: any) {
      onNotify(`${err?.message || "Neural voice unavailable"} — using browser voice fallback.`, "info");
      speakBrowserFallback(plainText, mode === "slow" ? 0.8 : 1);
    } finally {
      setLoadingMode(null);
    }
  };

  const handleCompare = async () => {
    if (!recorder.recordedAudioUrl) return;
    if (playingMode === "compare") {
      stopAudio();
      return;
    }
    stopAudio();
    compareAbortRef.current = false;
    setPlayingMode("compare");

    try {
      let nativeUrl = audioCache.normal?.blobUrl;
      if (!nativeUrl) {
        const voice = getActiveVoiceForSettings(settings);
        const res = await synthesizeTts({
          text: plainText,
          voice,
          provider: settings.ttsProvider,
          audition: plainText.length <= 220,
          speedHint: "normal",
        });
        if (compareAbortRef.current) {
          URL.revokeObjectURL(res.blobUrl);
          return;
        }
        setAudioCache((prev) => ({ ...prev, normal: res }));
        setLastMeta({ provider: res.provider, voice: res.voice });
        nativeUrl = res.blobUrl;
      }

      if (nativeUrl && !compareAbortRef.current) {
        await playUrl(nativeUrl, 1, "compare");
      }
      if (compareAbortRef.current) return;
      await new Promise((r) => setTimeout(r, 350));
      if (compareAbortRef.current) return;
      if (recorder.recordedAudioUrl) {
        await playUrl(recorder.recordedAudioUrl, 1, "compare");
      }
    } catch {
      if (!compareAbortRef.current && recorder.recordedAudioUrl) {
        await playUrl(recorder.recordedAudioUrl, 1, "compare");
      }
    } finally {
      setPlayingMode(null);
    }
  };

  return (
    <div className={`bg-neutral-950/90 border border-neutral-800 rounded-2xl ${compact ? "p-3.5" : "p-4"} space-y-3`}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">
          Rhythm & Stress Map
        </span>
        {lastMeta && (
          <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-neutral-900 border border-neutral-800 text-neutral-400">
            {lastMeta.provider.includes("gemini-2.5")
              ? "Gemini 2.5 TTS"
              : lastMeta.provider.includes("gemini")
                ? "Gemini 3.8 TTS"
                : "Groq Orpheus"}{" "}
            · {lastMeta.voice}
          </span>
        )}
      </div>

      <p className={`${compact ? "text-sm" : "text-base"} text-neutral-200 leading-relaxed`}>
        {renderProsodyTokens(prosodyMap || plainText)}
      </p>

      <div className="flex flex-wrap items-center gap-2 pt-1">
        <button
          type="button"
          onClick={() => handlePlayNeural("normal")}
          disabled={loadingMode !== null}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-neutral-950 text-xs font-bold transition-colors disabled:opacity-50 shadow-sm"
        >
          {loadingMode === "normal" ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : playingMode === "normal" ? (
            <Square className="w-3.5 h-3.5" />
          ) : (
            <Volume2 className="w-3.5 h-3.5" />
          )}
          {playingMode === "normal" ? "Stop" : "Listen"}
        </button>

        <button
          type="button"
          onClick={() => handlePlayNeural("slow")}
          disabled={loadingMode !== null}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-neutral-200 text-xs font-semibold transition-colors disabled:opacity-50"
          title="Slower, crisp articulation for shadowing"
        >
          {loadingMode === "slow" ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : playingMode === "slow" ? (
            <Square className="w-3 h-3 text-yellow-400" />
          ) : (
            <Play className="w-3 h-3 text-yellow-400" />
          )}
          {playingMode === "slow" ? "Stop" : "0.8x Slow"}
        </button>

        {showShadow && (
          <button
            type="button"
            onClick={recorder.toggleRecording}
            disabled={recorder.isTranscribing}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors ${
              recorder.isRecording
                ? "bg-red-500/20 border-red-500/50 text-red-300"
                : "bg-neutral-900 hover:bg-neutral-800 border-neutral-700 text-neutral-200"
            }`}
          >
            {recorder.isTranscribing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-yellow-400" />
            ) : (
              <Mic className={`w-3.5 h-3.5 ${recorder.isRecording ? "text-red-400 animate-pulse" : "text-yellow-400"}`} />
            )}
            {recorder.isRecording
              ? `Stop (${recorder.elapsedSeconds}s)`
              : recorder.isTranscribing
                ? "Listening..."
                : "Shadow It"}
          </button>
        )}

        {showShadow && recorder.recordedAudioUrl && (
          <button
            type="button"
            onClick={handleCompare}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300 text-xs font-semibold transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${playingMode === "compare" ? "animate-spin" : ""}`} />
            {playingMode === "compare" ? "Stop Compare" : "Compare: Native → You"}
          </button>
        )}
      </div>

      {shadowTranscript && (
        <div className="text-xs bg-neutral-900/90 border border-neutral-800 rounded-xl px-3 py-2 text-neutral-300">
          <span className="text-neutral-500 font-semibold uppercase tracking-wider mr-2">Heard:</span>
          &ldquo;{shadowTranscript}&rdquo;
        </div>
      )}
    </div>
  );
};
