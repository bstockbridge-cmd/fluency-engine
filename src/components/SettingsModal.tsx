import React from "react";
import { CheckCircle2, Cpu, Volume2, X, AlertTriangle } from "lucide-react";
import { FluencySettings, HealthStatus, TtsProvider } from "../types/fluency";
import { GEMINI_VOICE_OPTIONS, ORPHEUS_VOICE_OPTIONS, TEXT_MODEL_OPTIONS } from "../data/fluencyData";

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  settings: FluencySettings;
  onUpdateSettings: (next: FluencySettings) => void;
  health: HealthStatus | null;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  onClose,
  settings,
  onUpdateSettings,
  health,
}) => {
  if (!open) return null;

  const isGroqOnly = settings.ttsProvider === "groq";
  const isGeminiOnly = settings.ttsProvider === "gemini";

  return (
    <div
      className="fixed inset-0 bg-black/80 backdrop-blur-md z-50 flex items-end md:items-center justify-center md:p-4"
      onClick={onClose}
    >
      <div
        className="bg-neutral-900 md:rounded-3xl rounded-t-3xl border-t md:border border-neutral-800 w-full max-w-xl max-h-[90vh] overflow-y-auto custom-scrollbar p-6 md:p-8 relative shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          className="absolute top-5 right-5 text-neutral-500 hover:text-yellow-400 transition-colors p-2"
          aria-label="Close settings"
        >
          <X className="w-5 h-5" />
        </button>

        <h2 className="text-xl font-bold text-white flex items-center gap-2 mb-1">
          <Volume2 className="w-5 h-5 text-yellow-400" />
          Voice & AI Studio Settings
        </h2>
        <p className="text-xs text-neutral-400 mb-6">
          Preferences are saved automatically and shared across Prosody Lab, Active Gym, and Roleplay.
        </p>

        {/* System Health */}
        {health && (
          <div className="grid grid-cols-2 gap-2.5 mb-6 text-xs">
            <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-3 flex items-center gap-2">
              {health.aiConfigured ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
              )}
              <div>
                <div className="font-semibold text-neutral-200">Groq AI & Whisper</div>
                <div className="text-neutral-500">{health.aiConfigured ? "Connected" : "Missing GROQ_API_KEY"}</div>
              </div>
            </div>
            <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-3 flex items-center gap-2">
              {health.geminiTtsConfigured ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
              )}
              <div>
                <div className="font-semibold text-neutral-200">Gemini 3.8 Neural TTS</div>
                <div className="text-neutral-500">
                  {health.geminiTtsConfigured ? "Connected" : "Fallback to Orpheus"}
                </div>
              </div>
            </div>
          </div>
        )}

        <div className="space-y-5">
          {/* TTS Engine */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-neutral-400 mb-2">
              Voice Engine
            </label>
            <select
              value={settings.ttsProvider}
              onChange={(e) => {
                const nextProvider = e.target.value as TtsProvider;
                if (nextProvider === "groq") {
                  const validA = ORPHEUS_VOICE_OPTIONS.some((v) => v.id === settings.dialogueVoiceA)
                    ? settings.dialogueVoiceA
                    : "troy";
                  const validB = ORPHEUS_VOICE_OPTIONS.some((v) => v.id === settings.dialogueVoiceB)
                    ? settings.dialogueVoiceB
                    : validA === "diana"
                      ? "autumn"
                      : "diana";
                  onUpdateSettings({
                    ...settings,
                    ttsProvider: nextProvider,
                    dialogueVoiceA: validA,
                    dialogueVoiceB: validB,
                  });
                } else {
                  const validA = GEMINI_VOICE_OPTIONS.some((v) => v.id === settings.dialogueVoiceA)
                    ? settings.dialogueVoiceA
                    : "Charon";
                  const validB = GEMINI_VOICE_OPTIONS.some((v) => v.id === settings.dialogueVoiceB)
                    ? settings.dialogueVoiceB
                    : validA === "Aoede"
                      ? "Kore"
                      : "Aoede";
                  onUpdateSettings({
                    ...settings,
                    ttsProvider: nextProvider,
                    dialogueVoiceA: validA,
                    dialogueVoiceB: validB,
                  });
                }
              }}
              className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3.5 py-2.5 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
            >
              <option value="auto">Auto Hybrid (Fast Orpheus + Gemini 3.8 Long/Fallback)</option>
              <option value="gemini">Gemini 3.8 Flash TTS Only (Single-call studio prosody)</option>
              <option value="groq">Groq Orpheus Only (Fast short lines)</option>
            </select>
          </div>

          {/* Primary Coach Voice (dynamically respects provider!) */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-neutral-400 mb-2">
              {isGroqOnly ? "Coach Speaker (Orpheus)" : isGeminiOnly ? "Coach Speaker (Gemini 3.8)" : "Coach Speaker"}
            </label>

            {isGroqOnly ? (
              <select
                value={settings.orpheusVoice}
                onChange={(e) => onUpdateSettings({ ...settings, orpheusVoice: e.target.value })}
                className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3.5 py-2.5 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
              >
                {ORPHEUS_VOICE_OPTIONS.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label}
                  </option>
                ))}
              </select>
            ) : (
              <select
                value={settings.geminiVoice}
                onChange={(e) => onUpdateSettings({ ...settings, geminiVoice: e.target.value })}
                className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3.5 py-2.5 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
              >
                {GEMINI_VOICE_OPTIONS.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Roleplay Two-Voice Pair */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-neutral-400 mb-2">
                Roleplay Partner (Speaker A)
              </label>
              <select
                value={settings.dialogueVoiceA}
                onChange={(e) => onUpdateSettings({ ...settings, dialogueVoiceA: e.target.value })}
                className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3.5 py-2.5 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
              >
                {(isGroqOnly ? ORPHEUS_VOICE_OPTIONS : GEMINI_VOICE_OPTIONS).map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-neutral-400 mb-2">
                Your Target Voice (Speaker B)
              </label>
              <select
                value={settings.dialogueVoiceB}
                onChange={(e) => onUpdateSettings({ ...settings, dialogueVoiceB: e.target.value })}
                className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3.5 py-2.5 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
              >
                {(isGroqOnly ? ORPHEUS_VOICE_OPTIONS : GEMINI_VOICE_OPTIONS).map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Reasoning Model */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-neutral-400 mb-2 flex items-center gap-1.5">
              <Cpu className="w-3.5 h-3.5 text-yellow-400" />
              AI Coaching Model
            </label>
            <select
              value={settings.preferredModel}
              onChange={(e) => onUpdateSettings({ ...settings, preferredModel: e.target.value })}
              className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3.5 py-2.5 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
            >
              {TEXT_MODEL_OPTIONS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-6 pt-4 border-t border-neutral-800 flex justify-end">
          <button
            onClick={onClose}
            className="px-5 py-2.5 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-neutral-950 font-bold text-sm transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
