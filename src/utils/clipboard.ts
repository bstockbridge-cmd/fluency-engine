import { PhraseEntry } from "../types/fluency";

/**
 * Copies text safely inside both standard browsers and sandboxed iframes.
 */
export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (!text) return false;
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to execCommand fallback
  }

  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    textarea.style.left = "-9999px";
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function downloadFile(content: string, filename: string, mimeType = "text/plain;charset=utf-8"): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/**
 * Compresses an uploaded screenshot or photo on the client before sending to Qwen 3.8 Vision.
 */
export function compressImageToDataUrl(file: File, maxDim = 1280, quality = 0.84): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Failed to read image file"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Unsupported or corrupted image file"));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function ankiClean(s: string): string {
  return String(s || "").replace(/[\t\n\r]+/g, " ").trim();
}

function ankiTag(s: string): string {
  return String(s || "general")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function generateAnkiText(phrases: PhraseEntry[], withTags = false): string {
  if (!phrases || phrases.length === 0) return "";
  return phrases
    .map((p) => {
      const front = ankiClean(p.target || p.original);
      const backParts: string[] = [];
      if (p.original && p.target && p.original !== p.target) {
        backParts.push(`Instead of: "${ankiClean(p.original)}"`);
      }
      if (p.socialSubtext) {
        backParts.push(`Subtext: ${ankiClean(p.socialSubtext)}`);
      }
      if (p.anchor) {
        backParts.push(`Memory: ${ankiClean(p.anchor)}`);
      }
      if (p.notes) {
        backParts.push(`Notes: ${ankiClean(p.notes)}`);
      }
      if (p.prosodyMap) {
        backParts.push(`Prosody: ${ankiClean(p.prosodyMap)}`);
      }
      if (p.youglishMedia) {
        backParts.push(`YouGlish: ${p.youglishMedia}`);
      }
      const back = backParts.length > 0 ? backParts.join(" · ") : `Native Alternative for "${ankiClean(p.original)}"`;

      const row = [front, back];
      if (withTags) {
        const tags = ["elitespeech", "fluency-engine"];
        if (p.formality) tags.push(ankiTag(p.formality));
        if (p.directness) tags.push(ankiTag(p.directness));
        if (p.srs?.stage) tags.push(ankiTag(p.srs.stage));
        row.push(tags.join(" "));
      }
      return row.join("\t");
    })
    .join("\n");
}

export function generateNotesText(phrases: PhraseEntry[]): string {
  let text = "ELITE SPEECH — FLUENCY ENGINE VOCABULARY & PRAGMATICS NOTES\n";
  text += "==============================================================\n\n";

  phrases.forEach((p, idx) => {
    text += `${idx + 1}. ${p.target}\n`;
    text += `   Instead of: "${p.original}"\n`;
    text += `   Register: ${p.registerLabel || `${p.formality}, ${p.directness}`} | Mastery: ${p.mastery}% (${p.srs?.stage || "new"})\n`;
    if (p.socialSubtext) text += `   Social Subtext: ${p.socialSubtext}\n`;
    if (p.prosodyMap) text += `   Prosody: ${p.prosodyMap}\n`;
    if (p.anchor) text += `   Personal Anchor: ${p.anchor}\n`;
    if (p.notes) text += `   Linguistic Notes: ${p.notes}\n`;
    if (p.youglishMedia) text += `   YouGlish: ${p.youglishMedia}\n`;
    if (p.media) text += `   YouTube: ${p.media}\n`;
    text += "\n";
  });

  return text;
}

export function generateProsodyStudioJson(markdownOrText: string): string {
  const plainText = String(markdownOrText || "")
    .replace(/[#*`_]/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  const words = plainText.split(/\s+/).filter((w) => w.length > 0);
  const wordCount = words.length;
  return JSON.stringify(
    {
      text: plainText,
      wordIntonations: new Array(wordCount).fill(0),
      wordPacings: new Array(wordCount).fill(0),
      spaceIntonations: new Array(wordCount).fill(0),
      spacePacings: new Array(wordCount).fill(0),
      customVideoId: "",
    },
    null,
    2
  );
}

function escapeHtml(value: string): string {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function printOrDownloadStudySheet(phrases: PhraseEntry[]): "printed" | "downloaded" {
  const cardsHtml = phrases
    .map(
      (p, idx) => `
      <div class="card">
        <div class="meta-row">
          <span class="badge">#${idx + 1} · ${escapeHtml(p.registerLabel || `${p.formality} · ${p.directness}`)}</span>
          <span class="stage">${escapeHtml(p.srs?.stage || "new")} (${p.mastery}%)</span>
        </div>
        <p class="original">Instead of: ${escapeHtml(p.original)}</p>
        <p class="target">${escapeHtml(p.target)}</p>
        ${p.prosodyMap ? `<p class="prosody"><strong>Rhythm:</strong> ${escapeHtml(p.prosodyMap)}</p>` : ""}
        ${p.socialSubtext ? `<p class="subtext"><strong>Subtext:</strong> ${escapeHtml(p.socialSubtext)}</p>` : ""}
        ${p.anchor ? `<p class="anchor"><strong>Personal Memory:</strong> ${escapeHtml(p.anchor)}</p>` : ""}
      </div>
    `
    )
    .join("\n");

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Fluency Engine — Personal Study Sheet</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; color: #111827; margin: 28px; line-height: 1.5; }
    header { border-bottom: 2px solid #e5e7eb; padding-bottom: 12px; margin-bottom: 20px; }
    h1 { margin: 0 0 4px 0; font-size: 22px; }
    .sub { color: #4b5563; font-size: 13px; margin: 0; }
    .grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
    .card { border: 1.5px solid #d1d5db; border-radius: 10px; padding: 14px; break-inside: avoid; page-break-inside: avoid; }
    .meta-row { display: flex; justify-content: space-between; font-size: 11px; text-transform: uppercase; color: #92400e; font-weight: 700; margin-bottom: 6px; }
    .stage { color: #4b5563; }
    .original { font-size: 12px; color: #6b7280; text-decoration: line-through; margin: 0 0 4px 0; }
    .target { font-size: 15px; font-weight: 700; margin: 0 0 8px 0; }
    .prosody, .subtext, .anchor { font-size: 12px; margin: 4px 0 0 0; color: #374151; }
    @media print { body { margin: 14px; } }
  </style>
</head>
<body>
  <header>
    <h1>Elite Speech — Fluency Engine Study Sheet</h1>
    <p class="sub">${phrases.length} Saved Phrases &bull; Generated ${escapeHtml(new Date().toLocaleDateString())}</p>
  </header>
  <div class="grid">${cardsHtml}</div>
</body>
</html>`;

  try {
    const popup = window.open("", "_blank", "width=900,height=700");
    if (popup && popup.document) {
      popup.document.open();
      popup.document.write(html);
      popup.document.close();
      popup.focus();
      setTimeout(() => {
        try {
          popup.print();
        } catch {
          // ignore
        }
      }, 250);
      return "printed";
    }
  } catch {
    // Popup blocked in iframe sandbox
  }

  const dateStr = new Date().toISOString().split("T")[0];
  downloadFile(html, `fluency-engine-study-sheet-${dateStr}.html`, "text/html;charset=utf-8");
  return "downloaded";
}

const GENERIC_CHUNKS = new Set([
  "i think",
  "i feel",
  "i want",
  "i need",
  "i would",
  "i guess",
  "i believe",
  "you are",
  "you're",
  "you should",
  "we need",
  "we should",
  "we can",
  "we could",
  "it is",
  "it's",
  "this is",
  "that is",
  "there is",
  "there's",
  "in my opinion",
  "to be honest",
  "actually i",
  "i wonder if",
  "just wanted to",
]);

function stripPhraseNoise(text: string): string {
  return String(text || "")
    .replace(/["`*‿/]/g, " ")
    .replace(/\[(PAUSE|BREATHE|EMPHASIS|SLOW DOWN|SMILE)\]/gi, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^[.,?!;:]+|[.,?!;:]+$/g, "")
    .trim();
}

export function isGenericSearchChunk(candidate: string): boolean {
  const clean = stripPhraseNoise(candidate);
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length < 2) return true;
  return GENERIC_CHUNKS.has(clean.toLowerCase());
}

export function buildSearchLinks(
  targetPhrase: string,
  coreChunk?: string
): {
  coreChunk: string;
  searchPhrase: string;
  youtubeUrl: string;
  youglishUrl: string;
} {
  const cleanFull = stripPhraseNoise(targetPhrase);
  const fullWords = cleanFull.split(/\s+/).filter(Boolean);
  const cleanCandidate = coreChunk && !isGenericSearchChunk(coreChunk) ? stripPhraseNoise(coreChunk) : "";

  let searchPhrase = cleanFull;
  if (fullWords.length > 6) {
    if (cleanCandidate) {
      searchPhrase = cleanCandidate;
    } else {
      const stripped = cleanFull
        .replace(
          /^(?:well,?\s+|honestly,?\s+|actually,?\s+|just\s+|i\s+wonder\s+if\s+we\s+might\s+want\s+to\s+|i\s+wonder\s+if\s+we\s+might\s+|i\s+wonder\s+if\s+|i\s+think\s+that\s+|i\s+think\s+|maybe\s+we\s+could\s+|we\s+might\s+want\s+to\s+|let's\s+make\s+sure\s+we're\s+)/i,
          ""
        )
        .trim();
      const base = stripped.split(/\s+/).filter(Boolean).length >= 2 ? stripped : cleanFull;
      searchPhrase = base.split(/\s+/).slice(0, 6).join(" ");
    }
  }

  return {
    coreChunk: cleanCandidate || searchPhrase,
    searchPhrase,
    youtubeUrl: `https://www.youtube.com/results?search_query=${encodeURIComponent(`"${searchPhrase}"`)}`,
    youglishUrl: `https://youglish.com/pronounce/${encodeURIComponent(searchPhrase)}/english/us`,
  };
}
