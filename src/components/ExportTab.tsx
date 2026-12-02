import React, { useState } from "react";
import { Check, Copy, Download, Printer, RotateCcw, Upload } from "lucide-react";
import { GeneratedDialogue, PhraseEntry } from "../types/fluency";
import {
  copyTextToClipboard,
  downloadFile,
  generateAnkiText,
  generateNotesText,
  generateProsodyStudioJson,
  printOrDownloadStudySheet,
} from "../utils/clipboard";
import { parseImportedPhrases } from "../utils/storage";

interface ExportTabProps {
  phrases: PhraseEntry[];
  dialogue: GeneratedDialogue | null;
  onImportPhrases: (imported: PhraseEntry[]) => void;
  onRequestReset: () => void;
  onNotify: (message: string, type?: "success" | "info" | "error") => void;
}

export const ExportTab: React.FC<ExportTabProps> = ({
  phrases,
  dialogue,
  onImportPhrases,
  onRequestReset,
  onNotify,
}) => {
  const [copiedAnki, setCopiedAnki] = useState(false);
  const [copiedNotes, setCopiedNotes] = useState(false);

  const ankiPreview = generateAnkiText(phrases, false);
  const notesPreview = generateNotesText(phrases);

  const handleExportBackup = () => {
    const payload = JSON.stringify(
      {
        version: 2,
        exportedAt: new Date().toISOString(),
        phrases,
      },
      null,
      2
    );
    const dateStr = new Date().toISOString().split("T")[0];
    downloadFile(payload, `fluency-engine-backup-${dateStr}.json`, "application/json;charset=utf-8");
    onNotify("Full Phrase Bank & SRS backup downloaded.", "success");
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const imported = parseImportedPhrases(String(ev.target?.result || ""));
        onImportPhrases(imported);
        onNotify(`Imported ${imported.length} phrase(s) cleanly!`, "success");
      } catch (err: any) {
        onNotify(err?.message || "Invalid JSON backup file.", "error");
      }
    };
    reader.readAsText(file, "UTF-8");
    e.target.value = "";
  };

  const handleDownloadAnki = (withTags: boolean) => {
    if (phrases.length === 0) return;
    const text = generateAnkiText(phrases, withTags);
    const dateStr = new Date().toISOString().split("T")[0];
    downloadFile(
      text,
      `elitespeech-anki-deck-${dateStr}${withTags ? "-tags" : ""}.txt`,
      "text/plain;charset=utf-8"
    );
    onNotify("Anki deck (.txt) downloaded.", "success");
  };

  const handleCopyAnki = async () => {
    if (!ankiPreview) return;
    const ok = await copyTextToClipboard(ankiPreview);
    if (ok) {
      setCopiedAnki(true);
      setTimeout(() => setCopiedAnki(false), 2000);
      onNotify("Copied Anki TSV to clipboard.", "success");
    } else {
      onNotify("Copy failed — use Download (.txt) instead.", "error");
    }
  };

  const handleCopyNotes = async () => {
    const ok = await copyTextToClipboard(notesPreview);
    if (ok) {
      setCopiedNotes(true);
      setTimeout(() => setCopiedNotes(false), 2000);
      onNotify("Copied study notes to clipboard.", "success");
    } else {
      onNotify("Copy failed in this browser.", "error");
    }
  };

  const handlePrintSheet = () => {
    const result = printOrDownloadStudySheet(phrases);
    onNotify(
      result === "printed"
        ? "Opened printable study sheet."
        : "Popup blocked in preview — downloaded standalone HTML study sheet instead.",
      "info"
    );
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Backup & Workspace Management */}
      <div className="bg-neutral-900 rounded-3xl p-5 md:p-8 border border-neutral-800 shadow-lg">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <h2 className="text-xl md:text-2xl font-bold text-yellow-400">Backup &amp; Study Sheets</h2>
            <p className="text-neutral-400 text-sm mt-1">
              Supports v2 backups (with SRS progress) and legacy v1 backups.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5 w-full md:w-auto">
            <button
              type="button"
              onClick={handleExportBackup}
              className="flex items-center justify-center bg-neutral-800 hover:bg-neutral-700 text-neutral-200 px-4 py-2.5 rounded-xl transition-colors text-xs font-bold"
            >
              <Upload className="w-4 h-4 mr-1.5" /> Export Backup (.json)
            </button>
            <label className="flex items-center justify-center bg-neutral-800 hover:bg-neutral-700 text-neutral-200 px-4 py-2.5 rounded-xl transition-colors text-xs font-bold cursor-pointer">
              <Download className="w-4 h-4 mr-1.5" /> Import Backup
              <input type="file" accept=".json" onChange={handleImportFile} className="hidden" />
            </label>
            <button
              type="button"
              onClick={handlePrintSheet}
              disabled={phrases.length === 0}
              className="flex items-center justify-center bg-neutral-800 hover:bg-neutral-700 text-yellow-400 px-4 py-2.5 rounded-xl transition-colors text-xs font-bold disabled:opacity-50"
            >
              <Printer className="w-4 h-4 mr-1.5" /> Study Sheet
            </button>
            <button
              type="button"
              onClick={onRequestReset}
              className="flex items-center justify-center bg-red-500/10 hover:bg-red-500/20 text-red-400 px-4 py-2.5 rounded-xl transition-colors text-xs font-bold"
            >
              <RotateCcw className="w-4 h-4 mr-1.5" /> Reset
            </button>
          </div>
        </div>
      </div>

      {/* Anki Export */}
      <div className="bg-neutral-900 rounded-3xl p-5 md:p-8 border border-neutral-800 shadow-lg space-y-5">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <h2 className="text-xl font-bold text-yellow-400 flex items-center gap-2">
              <Download className="w-5 h-5" />
              Anki Flashcard Deck (.txt)
            </h2>
            <p className="text-neutral-400 text-sm mt-1">
              Export {phrases.length} saved phrase(s) with prosody, subtext, and memory anchors.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => handleDownloadAnki(false)}
              disabled={phrases.length === 0}
              className="flex items-center bg-yellow-400 hover:bg-yellow-300 text-neutral-950 font-bold px-4 py-2 rounded-xl text-xs disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5 mr-1.5" /> Download (.txt)
            </button>
            <button
              type="button"
              onClick={() => handleDownloadAnki(true)}
              disabled={phrases.length === 0}
              className="flex items-center bg-neutral-800 hover:bg-neutral-700 text-neutral-200 font-semibold px-4 py-2 rounded-xl text-xs border border-neutral-700 disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5 mr-1.5" /> With Tags (.txt)
            </button>
            <button
              type="button"
              onClick={() => void handleCopyAnki()}
              disabled={phrases.length === 0}
              className="flex items-center bg-neutral-800 hover:bg-neutral-700 text-neutral-200 font-semibold px-4 py-2 rounded-xl text-xs border border-neutral-700 disabled:opacity-50"
            >
              {copiedAnki ? <Check className="w-3.5 h-3.5 mr-1.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 mr-1.5" />}
              {copiedAnki ? "Copied!" : "Copy TSV"}
            </button>
          </div>
        </div>

        <textarea
          readOnly
          value={ankiPreview || "No phrases saved yet."}
          className="w-full h-36 bg-neutral-950 border border-neutral-800 rounded-2xl p-4 text-neutral-300 font-mono text-xs focus:outline-none resize-none custom-scrollbar"
        />
      </div>

      {/* Latest Dialogue Prosody Studio Export (if generated) */}
      {dialogue && (
        <div className="bg-neutral-900 rounded-3xl p-5 md:p-8 border border-neutral-800 shadow-lg flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <h3 className="text-lg font-bold text-yellow-400">Latest Roleplay Scene Ready</h3>
            <p className="text-xs text-neutral-400 mt-1">
              &ldquo;{dialogue.title}&rdquo; — export as Prosody Studio JSON payload.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              downloadFile(
                generateProsodyStudioJson(dialogue.markdownScript),
                "prosody-script.json",
                "application/json"
              )
            }
            className="bg-neutral-800 hover:bg-neutral-700 text-neutral-100 font-bold px-4 py-2.5 rounded-xl text-xs inline-flex items-center gap-1.5"
          >
            <Download className="w-4 h-4" /> Download Prosody Studio JSON
          </button>
        </div>
      )}

      {/* Text Notes */}
      <div className="bg-neutral-900 rounded-3xl p-5 md:p-8 border border-neutral-800 shadow-lg space-y-4">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
          <div>
            <h2 className="text-xl font-bold text-yellow-400">Formatted Study Notes</h2>
            <p className="text-neutral-400 text-sm mt-0.5">Copy into Notion, Google Docs, or Obsidian.</p>
          </div>
          <button
            type="button"
            onClick={() => void handleCopyNotes()}
            disabled={phrases.length === 0}
            className="bg-yellow-400 hover:bg-yellow-300 text-neutral-950 font-bold px-5 py-2.5 rounded-xl text-xs inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            {copiedNotes ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            {copiedNotes ? "Copied!" : "Copy Notes"}
          </button>
        </div>
        <textarea
          readOnly
          value={phrases.length > 0 ? notesPreview : "Save phrases in Phrase Lab to generate notes."}
          className="w-full h-64 bg-neutral-950 border border-neutral-800 rounded-2xl p-4 text-neutral-300 font-mono text-xs focus:outline-none resize-none custom-scrollbar"
        />
      </div>
    </div>
  );
};
