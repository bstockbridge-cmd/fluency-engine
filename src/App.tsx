import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AppTab,
  FluencySettings,
  GeneratedDialogue,
  HealthStatus,
  PhraseEntry,
  SrsRating,
  StudyStats,
  ToastItem,
} from "./types/fluency";
import { boostPhraseFromDeployment, getDuePhrases, reviewPhrase } from "./utils/srs";
import {
  clearStoredPhrases,
  loadPhrases,
  loadSettings,
  loadStats,
  recordStudyActivity,
  savePhrases,
  saveSettings,
} from "./utils/storage";
import { fetchHealth } from "./services/api";
import { Header } from "./components/Header";
import { PhraseLabTab } from "./components/PhraseLabTab";
import { ActiveGymTab } from "./components/ActiveGymTab";
import { SpeechLabTab } from "./components/SpeechLabTab";
import { RoleplayTab } from "./components/RoleplayTab";
import { ExportTab } from "./components/ExportTab";
import { SettingsModal } from "./components/SettingsModal";
import { WhyItWorksModal } from "./components/WhyItWorksModal";
import { ToastStack } from "./components/Toast";

export default function App() {
  const [phrases, setPhrases] = useState<PhraseEntry[]>(() => loadPhrases());
  const [settings, setSettings] = useState<FluencySettings>(() => loadSettings());
  const [stats, setStats] = useState<StudyStats>(() => loadStats());
  const [activeTab, setActiveTab] = useState<AppTab>("lab");
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [latestDialogue, setLatestDialogue] = useState<GeneratedDialogue | null>(null);

  const [showSettings, setShowSettings] = useState(false);
  const [showWhyItWorks, setShowWhyItWorks] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const notify = useCallback((message: string, type: "success" | "info" | "error" = "info") => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    savePhrases(phrases);
  }, [phrases]);

  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  useEffect(() => {
    fetchHealth()
      .then((res) => setHealth(res))
      .catch(() => undefined);
  }, []);

  const dueCount = useMemo(() => getDuePhrases(phrases).length, [phrases]);

  const handleAddPhrase = useCallback((entry: PhraseEntry) => {
    setPhrases((prev) => [entry, ...prev]);
  }, []);

  const handleUpdatePhrase = useCallback((id: string, patch: Partial<PhraseEntry>) => {
    setPhrases((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  }, []);

  const handleDeletePhrase = useCallback(
    (id: string) => {
      setPhrases((prev) => prev.filter((p) => p.id !== id));
      notify("Phrase removed from Phrase Bank.", "info");
    },
    [notify]
  );

  const handleLoadStarterPack = useCallback(
    (items: PhraseEntry[]) => {
      setPhrases((prev) => {
        const existingTargets = new Set(prev.map((p) => p.target.toLowerCase()));
        const fresh = items.filter((i) => !existingTargets.has(i.target.toLowerCase()));
        return [...fresh, ...prev];
      });
      notify("Loaded 6 C1/C2 Starter Phrases — try Active Gym or Roleplay!", "success");
    },
    [notify]
  );

  const handleRatePhrase = useCallback((phraseId: string, rating: SrsRating) => {
    setPhrases((prev) => prev.map((p) => (p.id === phraseId ? reviewPhrase(p, rating) : p)));
    setStats((prev) => recordStudyActivity(prev, "review", 1));
  }, []);

  const handleDeployPhrases = useCallback(
    (deployedIds: string[]) => {
      if (deployedIds.length === 0) return;
      const idSet = new Set(deployedIds);
      setPhrases((prev) =>
        prev.map((p) => (idSet.has(p.id) ? boostPhraseFromDeployment(p) : p))
      );
      setStats((prev) => recordStudyActivity(prev, "deployment", deployedIds.length));
      notify(`Boosted SRS mastery for ${deployedIds.length} deployed phrase(s)!`, "success");
    },
    [notify]
  );

  const handleImportPhrases = useCallback((imported: PhraseEntry[]) => {
    setPhrases(imported);
  }, []);

  const confirmReset = () => {
    setPhrases([]);
    clearStoredPhrases();
    setShowResetConfirm(false);
    notify("Phrase Bank cleared.", "info");
  };

  return (
    <div className="min-h-screen bg-neutral-950 text-neutral-100 font-sans pb-24 lg:pb-10">
      <ToastStack toasts={toasts} onDismiss={dismissToast} />

      <Header
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        dueCount={dueCount}
        stats={stats}
        onOpenSettings={() => setShowSettings(true)}
        onOpenWhyItWorks={() => setShowWhyItWorks(true)}
      />

      <main className="max-w-6xl mx-auto px-4 md:px-8 pt-2">
        {activeTab === "lab" && (
          <PhraseLabTab
            phrases={phrases}
            settings={settings}
            onAddPhrase={handleAddPhrase}
            onUpdatePhrase={handleUpdatePhrase}
            onDeletePhrase={handleDeletePhrase}
            onLoadStarterPack={handleLoadStarterPack}
            onNotify={notify}
          />
        )}

        {activeTab === "gym" && (
          <ActiveGymTab
            phrases={phrases}
            settings={settings}
            onRatePhrase={handleRatePhrase}
            onGoToLab={() => setActiveTab("lab")}
            onNotify={notify}
          />
        )}

        {activeTab === "speech" && (
          <SpeechLabTab
            phrases={phrases}
            settings={settings}
            onAddPhrase={handleAddPhrase}
            onDeployPhrases={handleDeployPhrases}
            onNotify={notify}
          />
        )}

        {activeTab === "roleplay" && (
          <RoleplayTab
            phrases={phrases}
            settings={settings}
            dialogue={latestDialogue}
            onDialogueChange={setLatestDialogue}
            onDeployPhrases={handleDeployPhrases}
            onGoToLab={() => setActiveTab("lab")}
            onNotify={notify}
          />
        )}

        {activeTab === "export" && (
          <ExportTab
            phrases={phrases}
            dialogue={latestDialogue}
            onImportPhrases={handleImportPhrases}
            onRequestReset={() => setShowResetConfirm(true)}
            onNotify={notify}
          />
        )}
      </main>

      {/* Modals */}
      <SettingsModal
        open={showSettings}
        onClose={() => setShowSettings(false)}
        settings={settings}
        onUpdateSettings={setSettings}
        health={health}
      />

      <WhyItWorksModal open={showWhyItWorks} onClose={() => setShowWhyItWorks(false)} />

      {showResetConfirm && (
        <div
          className="fixed inset-0 bg-black/80 backdrop-blur-md z-50 flex items-center justify-center p-4"
          onClick={() => setShowResetConfirm(false)}
        >
          <div
            className="bg-neutral-900 rounded-3xl border border-neutral-800 w-full max-w-md p-6 md:p-8 relative shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-2xl font-bold text-red-500 mb-2">Reset Phrase Bank?</h3>
            <p className="text-neutral-300 text-sm mb-6 leading-relaxed">
              This removes all saved phrases and SRS progress from this browser. Export a JSON backup first if you want to keep them.
            </p>
            <div className="flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                onClick={() => setShowResetConfirm(false)}
                className="flex-1 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 py-3 rounded-xl transition-colors font-medium text-sm"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmReset}
                className="flex-1 bg-red-500 hover:bg-red-600 text-white py-3 rounded-xl transition-colors font-bold text-sm"
              >
                Yes, Delete All
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
