import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  BookOpen,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Edit3,
  ExternalLink,
  Heart,
  Image as ImageIcon,
  Loader2,
  Mic,
  Newspaper,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Volume2,
} from "lucide-react";
import {
  FluencySettings,
  PhraseEntry,
  SpectrumResponse,
  WildExtractResponse,
  WildExtractedPhrase,
} from "../types/fluency";
import { QUICK_TRY_EXAMPLES, STARTER_PHRASE_PACK } from "../data/fluencyData";
import { createInitialSrs, isPhraseDue } from "../utils/srs";
import { buildSearchLinks, compressImageToDataUrl } from "../utils/clipboard";
import {
  extractWildPhrases,
  findNewsContext,
  getActiveVoiceForSettings,
  suggestSpectrum,
  synthesizeTts,
} from "../services/api";
import { ProsodyVisualizer } from "./ProsodyVisualizer";

interface PhraseLabTabProps {
  phrases: PhraseEntry[];
  settings: FluencySettings;
  onAddPhrase: (phrase: PhraseEntry) => void;
  onUpdatePhrase: (id: string, patch: Partial<PhraseEntry>) => void;
  onDeletePhrase: (id: string) => void;
  onLoadStarterPack: (items: PhraseEntry[]) => void;
  onNotify: (message: string, type?: "success" | "info" | "error") => void;
}

type LabMode = "upgrade" | "wild";
type BankFilter = "all" | "due" | "professional" | "casual" | "automatic";

const STAGE_BADGE: Record<string, string> = {
  new: "bg-neutral-800 text-neutral-300 border-neutral-700",
  learning: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  reviewing: "bg-sky-500/15 text-sky-300 border-sky-500/30",
  automatic: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
};

export const PhraseLabTab: React.FC<PhraseLabTabProps> = ({
  phrases,
  settings,
  onAddPhrase,
  onUpdatePhrase,
  onDeletePhrase,
  onLoadStarterPack,
  onNotify,
}) => {
  const [labMode, setLabMode] = useState<LabMode>("upgrade");

  // Upgrade mode state
  const [original, setOriginal] = useState("");
  const [showDials, setShowDials] = useState(false);
  const [formality, setFormality] = useState("Professional");
  const [directness, setDirectness] = useState("Neutral");
  const [intent, setIntent] = useState("Explain");
  const [loadingSpectrum, setLoadingSpectrum] = useState(false);
  const [spectrum, setSpectrum] = useState<SpectrumResponse | null>(null);
  const [selectedVariantIdx, setSelectedVariantIdx] = useState(1);
  const [editedTarget, setEditedTarget] = useState("");
  const [anchor, setAnchor] = useState("");
  const spectrumCacheRef = useRef<Record<string, SpectrumResponse>>({});

  // Wild catch mode state
  const [wildImagePreview, setWildImagePreview] = useState<string | null>(null);
  const [wildRawText, setWildRawText] = useState("");
  const [loadingWild, setLoadingWild] = useState(false);
  const [wildResult, setWildResult] = useState<WildExtractResponse | null>(null);
  const [savedWildIndexes, setSavedWildIndexes] = useState<Set<number>>(new Set());

  // Phrase Bank state
  const [searchQuery, setSearchQuery] = useState("");
  const [bankFilter, setBankFilter] = useState<BankFilter>("all");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<{
    original: string;
    target: string;
    anchor: string;
    formality: string;
    directness: string;
  }>({ original: "", target: "", anchor: "", formality: "Professional", directness: "Neutral" });
  const [playingCardId, setPlayingCardId] = useState<string | null>(null);
  const cardAudioRef = useRef<HTMLAudioElement | null>(null);
  const cardAudioUrlRef = useRef<string | null>(null);
  const cardAudioReqIdRef = useRef(0);

  const stopCardAudio = () => {
    cardAudioReqIdRef.current += 1;
    if (cardAudioRef.current) {
      cardAudioRef.current.pause();
      cardAudioRef.current.onended = null;
      cardAudioRef.current.onerror = null;
      cardAudioRef.current = null;
    }
    if (cardAudioUrlRef.current) {
      URL.revokeObjectURL(cardAudioUrlRef.current);
      cardAudioUrlRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setPlayingCardId(null);
  };

  useEffect(() => {
    return () => {
      stopCardAudio();
    };
  }, []);

  const spectrumVariants = Array.isArray(spectrum?.variants) ? spectrum.variants : [];
  const selectedVariant = spectrumVariants[selectedVariantIdx] || spectrumVariants[0] || null;

  const runUpgrade = async (inputPhrase?: string, useCustomDials = showDials) => {
    const query = (inputPhrase ?? original).trim();
    if (!query) return;
    if (inputPhrase !== undefined) setOriginal(inputPhrase);

    const cacheKey = `${query}::${useCustomDials ? `${formality}-${directness}-${intent}` : `auto-${intent}`}`;
    const cached = spectrumCacheRef.current[cacheKey];
    if (cached && Array.isArray(cached.variants) && cached.variants.length > 0) {
      setSpectrum(cached);
      const defaultIdx = useCustomDials ? 0 : Math.min(1, cached.variants.length - 1);
      setSelectedVariantIdx(defaultIdx);
      setEditedTarget(cached.variants[defaultIdx]?.nativeAlternative || "");
      return;
    }

    setLoadingSpectrum(true);
    try {
      const res = await suggestSpectrum({
        original: query,
        formality,
        directness,
        intent,
        focusCustom: useCustomDials,
        model: settings.preferredModel,
      });
      if (!Array.isArray(res?.variants) || res.variants.length === 0) {
        throw new Error("AI returned an incomplete spectrum. Please try again.");
      }
      spectrumCacheRef.current[cacheKey] = res;
      setSpectrum(res);
      const defaultIdx = useCustomDials ? 0 : Math.min(1, res.variants.length - 1);
      setSelectedVariantIdx(defaultIdx);
      setEditedTarget(res.variants[defaultIdx]?.nativeAlternative || "");
    } catch (err: any) {
      onNotify(err?.message || "Could not generate native upgrades.", "error");
    } finally {
      setLoadingSpectrum(false);
    }
  };

  const handleSelectVariant = (idx: number) => {
    setSelectedVariantIdx(idx);
    const v = spectrumVariants[idx];
    if (v) setEditedTarget(v.nativeAlternative);
  };

  const activeSearchLinks = useMemo(() => {
    if (!selectedVariant) return null;
    const trimmedEdited = editedTarget.trim();
    if (trimmedEdited && trimmedEdited !== selectedVariant.nativeAlternative.trim()) {
      return buildSearchLinks(trimmedEdited);
    }
    const fallback = buildSearchLinks(
      selectedVariant.nativeAlternative,
      selectedVariant.coreChunk
    );
    return {
      coreChunk: fallback.coreChunk,
      searchPhrase: fallback.searchPhrase,
      youtubeUrl: selectedVariant.youtubeUrl || fallback.youtubeUrl,
      youglishUrl: selectedVariant.youglishUrl || fallback.youglishUrl,
    };
  }, [selectedVariant, editedTarget]);

  const handleSaveUpgraded = () => {
    if (!original.trim() || !editedTarget.trim() || !selectedVariant) return;
    const links = activeSearchLinks || buildSearchLinks(editedTarget.trim(), selectedVariant.coreChunk);

    const entry: PhraseEntry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      original: original.trim(),
      target: editedTarget.trim(),
      registerLabel: selectedVariant.registerLabel,
      formality: selectedVariant.formality,
      directness: selectedVariant.directness,
      intent: selectedVariant.intent,
      coreChunk: links.coreChunk,
      prosodyMap: selectedVariant.prosodyMap,
      socialSubtext: selectedVariant.socialSubtext,
      notes: selectedVariant.linguisticNotes,
      anchor: anchor.trim(),
      memoryPrompt: spectrum?.memoryPrompt || "",
      contextExamples: selectedVariant.contextExamples || [],
      media: links.youtubeUrl,
      youglishMedia: links.youglishUrl,
      dateAdded: new Date().toLocaleDateString(),
      mastery: 10,
      srs: createInitialSrs(),
    };

    onAddPhrase(entry);
    setAnchor("");
    onNotify("Saved to your Phrase Bank — ready for Active Gym!", "success");
  };

  const handleWildImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file);
      setWildImagePreview(dataUrl);
    } catch (err: any) {
      onNotify(err?.message || "Could not process image", "error");
    } finally {
      e.target.value = "";
    }
  };

  const handleExtractWild = async () => {
    if (!wildImagePreview && !wildRawText.trim()) return;
    setLoadingWild(true);
    setWildResult(null);
    setSavedWildIndexes(new Set());
    try {
      const res = await extractWildPhrases({
        imageDataUrl: wildImagePreview || undefined,
        rawText: wildRawText.trim() || undefined,
        model: settings.preferredModel,
      });
      setWildResult(res);
    } catch (err: any) {
      onNotify(err?.message || "Could not extract phrases.", "error");
    } finally {
      setLoadingWild(false);
    }
  };

  const handleSaveWildPhrase = (item: WildExtractedPhrase, index: number) => {
    const entry: PhraseEntry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      original: item.originalBasic || item.coreChunk,
      target: item.nativeAlternative,
      registerLabel: item.registerLabel,
      formality: item.formality,
      directness: item.directness,
      intent: item.intent,
      coreChunk: item.coreChunk,
      prosodyMap: item.prosodyMap,
      socialSubtext: item.socialSubtext,
      notes: item.linguisticNotes,
      anchor: "",
      memoryPrompt: item.memoryPrompt,
      contextExamples: item.contextExamples || [],
      media: item.youtubeUrl,
      youglishMedia: item.youglishUrl,
      dateAdded: new Date().toLocaleDateString(),
      mastery: 10,
      srs: createInitialSrs(),
    };
    onAddPhrase(entry);
    setSavedWildIndexes((prev) => new Set(prev).add(index));
    onNotify(`Saved "${item.coreChunk}" to Phrase Bank!`, "success");
  };

  const handleQuickHearCard = async (phrase: PhraseEntry) => {
    const wasSame = playingCardId === phrase.id;
    stopCardAudio();
    if (wasSame) return;

    const reqId = ++cardAudioReqIdRef.current;
    setPlayingCardId(phrase.id);
    try {
      const res = await synthesizeTts({
        text: phrase.target,
        voice: getActiveVoiceForSettings(settings),
        provider: settings.ttsProvider,
        audition: phrase.target.length <= 220,
      });
      if (reqId !== cardAudioReqIdRef.current) {
        URL.revokeObjectURL(res.blobUrl);
        return;
      }
      cardAudioUrlRef.current = res.blobUrl;
      const audio = new Audio(res.blobUrl);
      cardAudioRef.current = audio;
      audio.onended = () => {
        stopCardAudio();
      };
      audio.onerror = () => {
        stopCardAudio();
      };
      await audio.play();
    } catch {
      if (reqId !== cardAudioReqIdRef.current) return;
      stopCardAudio();
      if ("speechSynthesis" in window) {
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(phrase.target);
        u.lang = "en-US";
        window.speechSynthesis.speak(u);
      }
    }
  };

  const handleFindNews = async (phrase: PhraseEntry) => {
    onUpdatePhrase(phrase.id, { newsLoading: true });
    try {
      const data = await findNewsContext(phrase.coreChunk || phrase.target);
      onUpdatePhrase(phrase.id, {
        newsLoading: false,
        newsSearched: true,
        newsUrl: data.url,
        newsTitle: data.title,
        googleNewsUrl: data.googleNewsUrl || null,
      });
    } catch {
      onUpdatePhrase(phrase.id, {
        newsLoading: false,
        newsSearched: true,
        newsUrl: null,
        googleNewsUrl: `https://news.google.com/search?q=${encodeURIComponent(phrase.coreChunk || phrase.target)}`,
      });
    }
  };

  const startEditing = (p: PhraseEntry) => {
    setEditingId(p.id);
    setEditDraft({
      original: p.original,
      target: p.target,
      anchor: p.anchor,
      formality: p.formality,
      directness: p.directness,
    });
  };

  const saveEdit = (id: string) => {
    const trimmedTarget = editDraft.target.trim();
    if (!trimmedTarget) return;
    const links = buildSearchLinks(trimmedTarget);
    onUpdatePhrase(id, {
      original: editDraft.original.trim() || trimmedTarget,
      target: trimmedTarget,
      anchor: editDraft.anchor.trim(),
      formality: editDraft.formality,
      directness: editDraft.directness,
      registerLabel: `${editDraft.formality} · ${editDraft.directness}`,
      coreChunk: links.coreChunk,
      media: links.youtubeUrl,
      youglishMedia: links.youglishUrl,
    });
    setEditingId(null);
    onNotify("Phrase updated.", "success");
  };

  const filteredPhrases = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return phrases.filter((p) => {
      if (bankFilter === "due" && !isPhraseDue(p)) return false;
      if (bankFilter === "professional" && p.formality === "Casual") return false;
      if (bankFilter === "casual" && p.formality !== "Casual") return false;
      if (bankFilter === "automatic" && p.srs?.stage !== "automatic") return false;
      if (!q) return true;
      return (
        p.original.toLowerCase().includes(q) ||
        p.target.toLowerCase().includes(q) ||
        p.coreChunk.toLowerCase().includes(q) ||
        p.anchor.toLowerCase().includes(q)
      );
    });
  }, [phrases, searchQuery, bankFilter]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left Studio Column */}
      <div className="lg:col-span-5 min-w-0 bg-neutral-900 rounded-3xl p-5 md:p-6 border border-neutral-800 flex flex-col h-fit shadow-lg shadow-black/20">
        {/* Mode Switcher */}
        <div className="flex bg-neutral-950 p-1 rounded-xl border border-neutral-800 mb-5">
          <button
            type="button"
            onClick={() => setLabMode("upgrade")}
            className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
              labMode === "upgrade"
                ? "bg-yellow-400 text-neutral-950 shadow-sm"
                : "text-neutral-400 hover:text-neutral-200"
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            Upgrade a Thought
          </button>
          <button
            type="button"
            onClick={() => setLabMode("wild")}
            className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
              labMode === "wild"
                ? "bg-yellow-400 text-neutral-950 shadow-sm"
                : "text-neutral-400 hover:text-neutral-200"
            }`}
          >
            <Camera className="w-3.5 h-3.5" />
            Catch in the Wild
          </button>
        </div>

        {labMode === "upgrade" ? (
          <div className="space-y-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runUpgrade();
              }}
              className="space-y-3"
            >
              <label className="block text-xs font-bold uppercase tracking-wider text-neutral-400">
                What do you want to say more naturally?
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={original}
                  onChange={(e) => setOriginal(e.target.value)}
                  placeholder="e.g. I disagree with your timeline."
                  className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3.5 py-2.5 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400 transition-colors"
                />
                <button
                  type="submit"
                  disabled={!original.trim() || loadingSpectrum}
                  className="shrink-0 bg-yellow-400 hover:bg-yellow-300 text-neutral-950 px-4 py-2.5 rounded-xl transition-colors disabled:opacity-50 flex items-center font-bold text-sm shadow-sm"
                >
                  {loadingSpectrum ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <>
                      <Sparkles className="w-3.5 h-3.5 mr-1.5" />
                      Upgrade
                    </>
                  )}
                </button>
              </div>
            </form>

            {/* Quick-Try Examples */}
            {!spectrum && !loadingSpectrum && (
              <div className="space-y-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
                  Quick try:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_TRY_EXAMPLES.map((ex) => (
                    <button
                      key={ex}
                      type="button"
                      onClick={() => void runUpgrade(ex, false)}
                      className="text-xs px-2.5 py-1.5 rounded-lg bg-neutral-950 hover:bg-neutral-800 border border-neutral-800 text-neutral-300 hover:text-yellow-300 transition-colors text-left"
                    >
                      &ldquo;{ex}&rdquo;
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Collapsible Fine-Tune Dials */}
            <div>
              <button
                type="button"
                onClick={() => setShowDials(!showDials)}
                className="text-xs font-bold uppercase tracking-wider text-neutral-500 hover:text-neutral-300 flex items-center gap-1 transition-colors"
              >
                {showDials ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                {showDials ? "Hide Fine-Tune Dials" : "Fine-Tune Social Dials (Optional)"}
              </button>

              {showDials && (
                <div className="mt-3 grid grid-cols-3 gap-2.5 bg-neutral-950 p-3 rounded-2xl border border-neutral-800">
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-neutral-500 mb-1">Setting</label>
                    <select
                      value={formality}
                      onChange={(e) => {
                        setFormality(e.target.value);
                      }}
                      className="w-full bg-neutral-900 border border-neutral-800 rounded-lg px-2 py-1.5 text-xs text-neutral-100 focus:outline-none focus:border-yellow-400"
                    >
                      <option>Formal</option>
                      <option>Professional</option>
                      <option>Casual</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-neutral-500 mb-1">Tone</label>
                    <select
                      value={directness}
                      onChange={(e) => setDirectness(e.target.value)}
                      className="w-full bg-neutral-900 border border-neutral-800 rounded-lg px-2 py-1.5 text-xs text-neutral-100 focus:outline-none focus:border-yellow-400"
                    >
                      <option>Direct</option>
                      <option>Neutral</option>
                      <option>Diplomatic</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-neutral-500 mb-1">Goal</label>
                    <select
                      value={intent}
                      onChange={(e) => setIntent(e.target.value)}
                      className="w-full bg-neutral-900 border border-neutral-800 rounded-lg px-2 py-1.5 text-xs text-neutral-100 focus:outline-none focus:border-yellow-400"
                    >
                      <option>Explain</option>
                      <option>Persuade</option>
                      <option>Push Back</option>
                      <option>Soften</option>
                    </select>
                  </div>
                  {spectrum && original.trim() && (
                    <button
                      type="button"
                      onClick={() => void runUpgrade(original, true)}
                      disabled={loadingSpectrum}
                      className="col-span-3 mt-1 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-yellow-400 text-xs font-bold transition-colors"
                    >
                      Apply Custom Dials to Spectrum
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Pragmatic Register Spectrum Results */}
            {spectrum && selectedVariant && (
              <div className="space-y-4 pt-2 animate-in fade-in duration-200">
                {spectrum.originalDiagnosis && (
                  <div className="bg-neutral-950/80 border border-neutral-800 rounded-xl px-3.5 py-2.5 text-xs text-neutral-300 leading-relaxed">
                    <span className="text-yellow-400 font-bold uppercase tracking-wider mr-1.5">Why upgrade:</span>
                    {spectrum.originalDiagnosis}
                  </div>
                )}

                {/* 3 Register Switcher Tabs */}
                <div className="grid grid-cols-3 gap-1.5">
                  {spectrumVariants.map((v, idx) => {
                    const active = idx === selectedVariantIdx;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => handleSelectVariant(idx)}
                        className={`p-2 rounded-xl border text-left transition-all ${
                          active
                            ? "bg-yellow-400/15 border-yellow-400/60 text-yellow-300"
                            : "bg-neutral-950 border-neutral-800 text-neutral-400 hover:border-neutral-700 hover:text-neutral-200"
                        }`}
                      >
                        <div className="text-[11px] font-bold leading-tight truncate">{v.registerLabel}</div>
                        <div className="text-[10px] opacity-75 mt-0.5 truncate">
                          {v.formality} · {v.directness}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Selected Variant Studio Card */}
                <div className="bg-neutral-950 rounded-2xl p-4 border border-neutral-800 space-y-4">
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-[10px] font-bold uppercase tracking-wider text-yellow-400">
                        Native Alternative ({selectedVariant.registerLabel})
                      </label>
                      <span className="text-[10px] text-neutral-500">Editable</span>
                    </div>
                    <textarea
                      value={editedTarget}
                      onChange={(e) => setEditedTarget(e.target.value)}
                      rows={2}
                      className="w-full bg-neutral-900 border border-neutral-800 rounded-xl px-3 py-2 text-sm md:text-base font-medium text-neutral-100 focus:outline-none focus:border-yellow-400 resize-none"
                    />
                  </div>

                  {selectedVariant.socialSubtext && (
                    <div className="text-xs bg-neutral-900/70 border border-neutral-800/80 rounded-xl px-3 py-2 text-neutral-300">
                      <span className="text-neutral-500 font-bold uppercase tracking-wider mr-1.5">Subtext:</span>
                      {selectedVariant.socialSubtext}
                    </div>
                  )}

                  <ProsodyVisualizer
                    prosodyMap={selectedVariant.prosodyMap}
                    plainText={editedTarget || selectedVariant.nativeAlternative}
                    settings={settings}
                    onNotify={onNotify}
                    compact
                  />

                  {selectedVariant.linguisticNotes && (
                    <p className="text-xs text-neutral-400 leading-relaxed">
                      <strong className="text-neutral-300">Coaching Note:</strong> {selectedVariant.linguisticNotes}
                    </p>
                  )}

                  {(selectedVariant.contextExamples?.length ?? 0) > 0 && (
                    <div className="space-y-1.5 pt-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                        Heard Across Contexts
                      </span>
                      {(selectedVariant.contextExamples || []).map((ex, i) => (
                        <div key={i} className="text-xs bg-neutral-900/50 border border-neutral-800/60 rounded-lg px-2.5 py-1.5 text-neutral-300">
                          <span className="text-yellow-400/90 font-semibold mr-1.5">{ex.setting}:</span>
                          &ldquo;{ex.line}&rdquo;
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Guided Personal Memory Anchor */}
                  <div className="bg-neutral-900/60 border border-neutral-800 rounded-xl p-3 space-y-2">
                    <label className="flex items-start gap-1.5 text-xs font-medium text-neutral-200">
                      <Heart className="w-3.5 h-3.5 text-yellow-400 shrink-0 mt-0.5" />
                      <span>{spectrum.memoryPrompt}</span>
                    </label>
                    <input
                      type="text"
                      value={anchor}
                      onChange={(e) => setAnchor(e.target.value)}
                      placeholder="Jot 1 quick real memory (optional, boosts recall)..."
                      className="w-full bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-2 text-xs text-neutral-100 focus:outline-none focus:border-yellow-400"
                    />
                  </div>

                  {/* External Real-World Discovery Links + Save */}
                  <div className="flex flex-col gap-2">
                    <div className="flex gap-2">
                      <a
                        href={activeSearchLinks?.youglishUrl || selectedVariant.youglishUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={`Search YouGlish for "${activeSearchLinks?.searchPhrase || selectedVariant.coreChunk}"`}
                        className="flex-1 bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-neutral-300 text-xs font-bold py-2 px-3 rounded-xl transition-colors flex items-center justify-center"
                      >
                        <Mic className="w-3.5 h-3.5 mr-1.5 text-yellow-400" />
                        YouGlish
                      </a>
                      <a
                        href={activeSearchLinks?.youtubeUrl || selectedVariant.youtubeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={`Search YouTube for "${activeSearchLinks?.searchPhrase || selectedVariant.coreChunk}"`}
                        className="flex-1 bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-neutral-300 text-xs font-bold py-2 px-3 rounded-xl transition-colors flex items-center justify-center"
                      >
                        <Search className="w-3.5 h-3.5 mr-1.5 text-yellow-400" />
                        YouTube
                      </a>
                    </div>

                    <button
                      type="button"
                      onClick={handleSaveUpgraded}
                      className="w-full bg-yellow-400 hover:bg-yellow-300 text-neutral-950 text-sm font-bold py-2.5 px-4 rounded-xl transition-colors shadow-sm flex items-center justify-center gap-1.5"
                    >
                      <Plus className="w-4 h-4" />
                      Save to Phrase Bank
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        ) : (
          /* Catch in the Wild Mode */
          <div className="space-y-4">
            <p className="text-xs text-neutral-400 leading-relaxed">
              Spotted great English in an email, Slack thread, article, or show? Drop a screenshot or paste text to extract reusable C1/C2 chunks.
            </p>

            <label className="flex flex-col items-center justify-center border-2 border-dashed border-neutral-800 hover:border-yellow-400/50 bg-neutral-950 rounded-2xl p-4 cursor-pointer transition-colors">
              {wildImagePreview ? (
                <div className="w-full space-y-2 text-center">
                  <img
                    src={wildImagePreview}
                    alt="Uploaded snippet"
                    className="max-h-40 mx-auto rounded-xl border border-neutral-800 object-contain"
                  />
                  <span className="text-xs text-yellow-400 font-semibold block">Click to swap image</span>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-1.5 text-center py-2">
                  <ImageIcon className="w-6 h-6 text-yellow-400/80" />
                  <span className="text-xs font-semibold text-neutral-300">Upload Screenshot or Photo</span>
                  <span className="text-[11px] text-neutral-500">Powered by Qwen 3.8 Vision</span>
                </div>
              )}
              <input type="file" accept="image/*" onChange={handleWildImageChange} className="hidden" />
            </label>

            <textarea
              value={wildRawText}
              onChange={(e) => setWildRawText(e.target.value)}
              rows={3}
              placeholder="Or paste an email, Slack message, or article excerpt here..."
              className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3.5 py-2.5 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400 resize-none"
            />

            <button
              type="button"
              onClick={handleExtractWild}
              disabled={loadingWild || (!wildImagePreview && !wildRawText.trim())}
              className="w-full bg-yellow-400 hover:bg-yellow-300 text-neutral-950 font-bold py-2.5 px-4 rounded-xl text-sm transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {loadingWild ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              {loadingWild ? "Extracting Native Chunks..." : "Extract Native Phrases"}
            </button>

            {wildResult && (
              <div className="space-y-3 pt-2">
                <div className="text-xs text-neutral-400 bg-neutral-950 border border-neutral-800 rounded-xl px-3 py-2">
                  {wildResult.sourceSummary}
                </div>
                {(wildResult.phrases || []).map((item, idx) => {
                  const isSaved = savedWildIndexes.has(idx);
                  return (
                    <div key={idx} className="bg-neutral-950 border border-neutral-800 rounded-2xl p-4 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="text-[10px] font-bold uppercase tracking-wider text-yellow-400">
                            {item.registerLabel} · &ldquo;{item.coreChunk}&rdquo;
                          </span>
                          <p className="text-sm font-bold text-neutral-100 mt-0.5">{item.nativeAlternative}</p>
                          {item.originalBasic && (
                            <p className="text-xs text-neutral-500 mt-0.5">
                              Instead of: <span className="line-through">{item.originalBasic}</span>
                            </p>
                          )}
                        </div>
                      </div>
                      <ProsodyVisualizer
                        prosodyMap={item.prosodyMap}
                        plainText={item.nativeAlternative}
                        settings={settings}
                        onNotify={onNotify}
                        compact
                        showShadow={false}
                      />
                      <p className="text-xs text-neutral-400">{item.linguisticNotes}</p>
                      <button
                        type="button"
                        onClick={() => !isSaved && handleSaveWildPhrase(item, idx)}
                        disabled={isSaved}
                        className={`w-full py-2 rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-1.5 ${
                          isSaved
                            ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                            : "bg-neutral-800 hover:bg-neutral-700 text-yellow-400"
                        }`}
                      >
                        {isSaved ? (
                          <>
                            <Check className="w-3.5 h-3.5" /> Saved to Phrase Bank
                          </>
                        ) : (
                          <>
                            <Plus className="w-3.5 h-3.5" /> Save to Phrase Bank
                          </>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Right Column: Living Phrase Bank */}
      <div className="lg:col-span-7 min-w-0 bg-neutral-900 rounded-3xl p-5 md:p-6 border border-neutral-800 shadow-lg shadow-black/20 flex flex-col">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 mb-4">
          <h2 className="text-xl font-bold text-yellow-400 flex items-center gap-2">
            <BookOpen className="w-5 h-5" />
            Living Phrase Bank ({phrases.length})
          </h2>

          {phrases.length > 0 && (
            <div className="relative w-full sm:w-56">
              <Search className="w-3.5 h-3.5 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search phrases..."
                className="w-full bg-neutral-950 border border-neutral-800 rounded-xl pl-8 pr-3 py-1.5 text-xs text-neutral-200 focus:outline-none focus:border-yellow-400"
              />
            </div>
          )}
        </div>

        {phrases.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mb-4">
            {(
              [
                { id: "all", label: "All" },
                { id: "due", label: "Due for Gym" },
                { id: "professional", label: "Professional" },
                { id: "casual", label: "Casual" },
                { id: "automatic", label: "Automatic" },
              ] as Array<{ id: BankFilter; label: string }>
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setBankFilter(f.id)}
                className={`px-3 py-1 rounded-full text-xs font-semibold border transition-colors ${
                  bankFilter === f.id
                    ? "bg-yellow-400 text-neutral-950 border-yellow-400"
                    : "bg-neutral-950 text-neutral-400 border-neutral-800 hover:text-neutral-200"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        )}

        <div className="space-y-3.5 lg:overflow-y-auto lg:max-h-[72vh] lg:pr-1 custom-scrollbar">
          {phrases.length === 0 ? (
            <div className="text-center py-12 px-6 border-2 border-dashed border-neutral-800 rounded-2xl bg-neutral-950/50 space-y-4">
              <Sparkles className="w-10 h-10 text-yellow-400 mx-auto opacity-80" />
              <div className="space-y-1">
                <h3 className="text-base font-bold text-neutral-200">Your Phrase Bank is ready</h3>
                <p className="text-xs text-neutral-400 max-w-md mx-auto leading-relaxed">
                  Upgrade your own phrase on the left, catch idioms from a screenshot, or load our curated 6-phrase C1/C2 Starter Pack to try Active Gym &amp; Roleplay immediately.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onLoadStarterPack(STARTER_PHRASE_PACK)}
                className="inline-flex items-center gap-2 bg-yellow-400 hover:bg-yellow-300 text-neutral-950 font-bold text-xs px-5 py-2.5 rounded-xl transition-colors shadow-sm"
              >
                <Plus className="w-4 h-4" />
                Load 6 C1/C2 Starter Phrases
              </button>
            </div>
          ) : filteredPhrases.length === 0 ? (
            <div className="text-center text-neutral-500 py-10 border border-neutral-800 rounded-2xl text-sm">
              No phrases match your current filter.
            </div>
          ) : (
            filteredPhrases.map((phrase) => {
              const isExpanded = expandedId === phrase.id;
              const isEditing = editingId === phrase.id;
              const due = isPhraseDue(phrase);
              const stage = phrase.srs?.stage || "new";

              return (
                <div
                  key={phrase.id}
                  className="bg-neutral-950 p-4 md:p-5 rounded-2xl border border-neutral-800 hover:border-neutral-700 transition-colors"
                >
                  {isEditing ? (
                    <div className="space-y-3">
                      <div>
                        <label className="block text-[10px] font-bold uppercase text-neutral-500 mb-1">
                          Instead of
                        </label>
                        <input
                          type="text"
                          value={editDraft.original}
                          onChange={(e) => setEditDraft({ ...editDraft, original: e.target.value })}
                          className="w-full bg-neutral-900 border border-neutral-800 rounded-lg px-3 py-2 text-xs text-neutral-200 focus:outline-none focus:border-yellow-400"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold uppercase text-yellow-400 mb-1">
                          Native Alternative
                        </label>
                        <textarea
                          rows={2}
                          value={editDraft.target}
                          onChange={(e) => setEditDraft({ ...editDraft, target: e.target.value })}
                          className="w-full bg-neutral-900 border border-neutral-800 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400 resize-none"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <select
                          value={editDraft.formality}
                          onChange={(e) => setEditDraft({ ...editDraft, formality: e.target.value })}
                          className="bg-neutral-900 border border-neutral-800 rounded-lg px-2.5 py-1.5 text-xs text-neutral-200"
                        >
                          <option>Formal</option>
                          <option>Professional</option>
                          <option>Casual</option>
                        </select>
                        <select
                          value={editDraft.directness}
                          onChange={(e) => setEditDraft({ ...editDraft, directness: e.target.value })}
                          className="bg-neutral-900 border border-neutral-800 rounded-lg px-2.5 py-1.5 text-xs text-neutral-200"
                        >
                          <option>Direct</option>
                          <option>Neutral</option>
                          <option>Diplomatic</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold uppercase text-neutral-500 mb-1">
                          Personal Memory Anchor
                        </label>
                        <input
                          type="text"
                          value={editDraft.anchor}
                          onChange={(e) => setEditDraft({ ...editDraft, anchor: e.target.value })}
                          placeholder="Where would you use this?"
                          className="w-full bg-neutral-900 border border-neutral-800 rounded-lg px-3 py-2 text-xs text-neutral-200 focus:outline-none focus:border-yellow-400"
                        />
                      </div>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="px-3 py-1.5 rounded-lg bg-neutral-800 text-xs text-neutral-300"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => saveEdit(phrase.id)}
                          className="px-3 py-1.5 rounded-lg bg-yellow-400 text-neutral-950 font-bold text-xs"
                        >
                          Save Changes
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      {/* Header Row */}
                      <div className="flex items-center justify-between gap-2 mb-2.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${
                              STAGE_BADGE[stage] || STAGE_BADGE.new
                            }`}
                          >
                            {stage} · {phrase.mastery}%
                          </span>
                          {due && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-yellow-400/15 text-yellow-300 border border-yellow-400/30">
                              Due
                            </span>
                          )}
                          <span className="text-[11px] text-neutral-500">
                            {phrase.formality} · {phrase.directness}
                          </span>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void handleQuickHearCard(phrase)}
                            className={`p-1.5 rounded-lg transition-colors ${
                              playingCardId === phrase.id
                                ? "bg-yellow-400 text-neutral-950"
                                : "text-neutral-400 hover:text-yellow-400 hover:bg-neutral-900"
                            }`}
                            title="Hear Native Audio"
                          >
                            <Volume2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => startEditing(phrase)}
                            className="p-1.5 rounded-lg text-neutral-500 hover:text-neutral-200 hover:bg-neutral-900 transition-colors"
                            title="Edit Phrase"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeletePhrase(phrase.id)}
                            className="p-1.5 rounded-lg text-neutral-600 hover:text-red-400 hover:bg-neutral-900 transition-colors"
                            title="Delete Phrase"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      <p className="text-xs text-neutral-500 line-through decoration-red-500/40 mb-1">
                        {phrase.original}
                      </p>
                      <p className="text-base md:text-lg font-semibold text-neutral-100 leading-snug">
                        {phrase.target}
                      </p>

                      {phrase.anchor && (
                        <p className="text-xs text-neutral-400 mt-2 flex items-start gap-1.5">
                          <Heart className="w-3.5 h-3.5 text-yellow-400/80 shrink-0 mt-0.5" />
                          <span>{phrase.anchor}</span>
                        </p>
                      )}

                      <div className="mt-3 pt-2.5 border-t border-neutral-900 flex flex-wrap items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setExpandedId(isExpanded ? null : phrase.id)}
                          className="text-xs font-semibold text-yellow-400 hover:text-yellow-300 flex items-center gap-1"
                        >
                          {isExpanded ? (
                            <>
                              <ChevronUp className="w-3.5 h-3.5" /> Hide Prosody &amp; Contexts
                            </>
                          ) : (
                            <>
                              <ChevronDown className="w-3.5 h-3.5" /> Prosody, Shadow &amp; Real Examples
                            </>
                          )}
                        </button>

                        <div className="flex items-center gap-3 text-xs">
                          <a
                            href={phrase.youglishMedia}
                            target="_blank"
                            rel="noreferrer"
                            title={`Search YouGlish for "${phrase.coreChunk || phrase.target}"`}
                            className="text-neutral-400 hover:text-yellow-400 inline-flex items-center gap-1"
                          >
                            <ExternalLink className="w-3 h-3" /> YouGlish
                          </a>
                          <a
                            href={phrase.media}
                            target="_blank"
                            rel="noreferrer"
                            title={`Search YouTube for "${phrase.coreChunk || phrase.target}"`}
                            className="text-neutral-400 hover:text-yellow-400 inline-flex items-center gap-1"
                          >
                            <ExternalLink className="w-3 h-3" /> YouTube
                          </a>
                        </div>
                      </div>

                      {isExpanded && (
                        <div className="mt-3 space-y-3 animate-in fade-in duration-150">
                          <ProsodyVisualizer
                            prosodyMap={phrase.prosodyMap || phrase.target}
                            plainText={phrase.target}
                            settings={settings}
                            onNotify={onNotify}
                            compact
                          />

                          {phrase.socialSubtext && (
                            <p className="text-xs text-neutral-300">
                              <strong className="text-neutral-500">Social Subtext:</strong> {phrase.socialSubtext}
                            </p>
                          )}

                          {phrase.notes && (
                            <p className="text-xs text-neutral-400 leading-relaxed">
                              <strong className="text-neutral-300">Notes:</strong> {phrase.notes}
                            </p>
                          )}

                          {phrase.contextExamples?.length > 0 && (
                            <div className="space-y-1.5">
                              {phrase.contextExamples.map((ex, i) => (
                                <div
                                  key={i}
                                  className="text-xs bg-neutral-900 border border-neutral-800 rounded-lg px-2.5 py-1.5 text-neutral-300"
                                >
                                  <span className="text-yellow-400 font-semibold mr-1.5">{ex.setting}:</span>
                                  &ldquo;{ex.line}&rdquo;
                                </div>
                              ))}
                            </div>
                          )}

                          {/* News Context */}
                          {!phrase.newsSearched ? (
                            <button
                              type="button"
                              onClick={() => void handleFindNews(phrase)}
                              disabled={phrase.newsLoading}
                              className="inline-flex items-center text-xs text-neutral-400 hover:text-neutral-200 font-medium disabled:opacity-50"
                            >
                              {phrase.newsLoading ? (
                                <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                              ) : (
                                <Newspaper className="w-3.5 h-3.5 mr-1.5" />
                              )}
                              {phrase.newsLoading ? "Searching news..." : "Find Real News Usage"}
                            </button>
                          ) : phrase.newsUrl ? (
                            <a
                              href={phrase.newsUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center text-xs text-sky-400 hover:text-sky-300 font-medium"
                            >
                              <Newspaper className="w-3.5 h-3.5 mr-1.5" />
                              Read Story: {phrase.newsTitle || "News Article"}
                            </a>
                          ) : phrase.googleNewsUrl ? (
                            <a
                              href={phrase.googleNewsUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center text-xs text-sky-400 hover:text-sky-300 font-medium"
                            >
                              <Newspaper className="w-3.5 h-3.5 mr-1.5" />
                              Search &ldquo;{phrase.coreChunk}&rdquo; in Google News
                            </a>
                          ) : null}
                        </div>
                      )}
                    </>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
