import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import Groq from "groq-sdk";
import dotenv from "dotenv";

dotenv.config();

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // API routes
  app.post("/api/suggest", async (req, res) => {
    try {
      const { original, formality, directness, intent } = req.body;
      if (!original) {
        return res.status(400).json({ error: "Missing original phrase" });
      }

      const systemPrompt = "You are an expert AI communication coach specializing in American English fluency, advanced prosody, and workplace pragmatics. Your job is to take a user's rough, basic, or overly blunt phrase and transform it into a highly effective 'Native Alternative' based on specific situational constraints.\n\nOutput ONLY valid JSON. Do not include markdown code block backticks (`json ... `) in your final response—just the raw JSON object.";
      const text = `ORIGINAL PHRASE: "${original}"
FORMALITY: ${formality || 'Neutral'}
DIRECTNESS: ${directness || 'Direct'}
INTENT: ${intent || 'Collaborating'}

CRITICAL INSTRUCTION: Ensure the phrasing distinctly and heavily reflects the specific combination of Formality, Directness, and Intent. Tailor the vocabulary, sentence structure, and tone explicitly to these settings so that changing the settings produces a noticeably different sentence.

Your task is to output a clean JSON object with the following fields:
- native_alternative: A highly natural, grammatically flawless phrase that matches the selected Formality, Directness, and Intent perfectly.
- prosody_map: The native phrase rewritten with markdown formatting to guide pronunciation. Bold the words that receive primary sentence stress, and use forward slashes ( / ) to indicate natural pause boundaries (thought groups).
- linguistic_notes: A brief, plain-English explanation (max 2 sentences) pointing out any phrasal verbs, connected speech links, or cultural nuances used in the phrase.
- youtube_search_query: A precise search query (e.g., specific keywords or exact phrase in quotes) that will help the user find examples of real people saying this phrase or type of phrase on YouTube.
- youglish_query: The exact word or short phrase string to drop directly into YouGlish for pronunciation practice.`;

      const response = await groq.chat.completions.create({
        model: "openai/gpt-oss-120b",
        temperature: 0.7,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: text }
        ],
        response_format: { type: "json_object" },
      });

      const responseText = response.choices[0]?.message?.content || "{}";
      let suggestion = {};
      try {
        suggestion = JSON.parse(responseText);
      } catch (e) {
        console.error("JSON parse error from Groq:", responseText);
        return res.status(500).json({ error: "Failed to parse suggestion from AI" });
      }
      
      res.json(suggestion);
    } catch (error: any) {
      console.error("Error generating suggestions:", error);
      const isRateLimit = error?.status === 429 || error?.message?.includes("quota") || error?.status === 503;
      res.status(isRateLimit ? 429 : 500).json({ error: isRateLimit ? "Rate limit exceeded. Please try again later." : "Internal server error" });
    }
  });

  app.post("/api/media", async (req, res) => {
    try {
      const { target } = req.body;
      if (!target) {
        return res.status(400).json({ error: "Missing target phrase" });
      }

      const systemPrompt = "You are a helpful assistant. Output JSON only.";
      const text = `Analyze the target phrase: "${target}".
1. Provide a short, hypothetical or common real-world context where someone might use this phrase. Keep it to 1-2 sentences.
2. Extract ONLY the core idiom or main part of the phrase, removing any surrounding contextual words, pronouns, or filler words that would produce false results in a search engine. (For example, for "I think we managed to reach a consensus", the core phrase is "reach a consensus").

Return a JSON object with two keys: "context" (string) and "corePhrase" (string).`;

      const response = await groq.chat.completions.create({
        model: "openai/gpt-oss-120b",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: text }
        ],
        response_format: { type: "json_object" },
      });

      const responseText = response.choices[0]?.message?.content || "{}";
      
      let mediaData: any = {};
      try {
        mediaData = JSON.parse(responseText);
      } catch (e) {
        console.error("JSON parse error from Groq:", responseText);
        return res.status(500).json({ error: "Failed to parse media search from AI" });
      }
      
      const searchPhrase = mediaData.corePhrase || target;

      // Construct reliable search URLs instead of hallucinated direct video links
      mediaData.youtubeUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(searchPhrase)}`;
      // Clean punctuation for YouGlish
      const cleanTarget = searchPhrase.replace(/[.,?!]/g, '').trim();
      mediaData.youglishUrl = `https://youglish.com/pronounce/${encodeURIComponent(cleanTarget)}/english`;

      res.json(mediaData);
    } catch (error: any) {
      console.error("Error finding media example:", error);
      const isRateLimit = error?.status === 429 || error?.message?.includes("quota") || error?.status === 503;
      res.status(isRateLimit ? 429 : 500).json({ error: isRateLimit ? "Rate limit exceeded. Please try again later." : "Internal server error" });
    }
  });

  app.post("/api/analyze-speech", async (req, res) => {
    try {
      const { transcript, style } = req.body;
      if (!transcript) {
        return res.status(400).json({ error: "Missing transcript" });
      }

      const targetStyle = style || "Casual";
      const systemPrompt = "You are an expert English teacher. Output JSON only.";
      const text = `Analyze the following transcript from an English learner. Identify up to 5 non-native, passive, or slightly unnatural phrases they used that could be upgraded to advanced vocabulary suitable for a ${targetStyle} context.
Transcript: "${transcript}"

Return a JSON object with an "analysis" key containing an array of objects. Each object must have: "original" (string), "upgraded" (string), "explanation" (string).`;

      const response = await groq.chat.completions.create({
        model: "openai/gpt-oss-120b",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: text }
        ],
        response_format: { type: "json_object" },
      });

      const responseText = response.choices[0]?.message?.content || "{}";
      let analysis = [];
      try {
        const parsed = JSON.parse(responseText);
        analysis = parsed.analysis || [];
      } catch (e) {
        console.error("JSON parse error from Groq:", responseText);
        return res.status(500).json({ error: "Failed to parse analysis from AI" });
      }
      
      res.json(analysis);
    } catch (error: any) {
      console.error("Error analyzing speech:", error);
      const isRateLimit = error?.status === 429 || error?.message?.includes("quota") || error?.status === 503;
      res.status(isRateLimit ? 429 : 500).json({ error: isRateLimit ? "Rate limit exceeded. Please try again later." : "Internal server error" });
    }
  });

  app.post("/api/generate-script", async (req, res) => {
    try {
      const { phrases, situation, type } = req.body;
      if (!phrases || !Array.isArray(phrases) || phrases.length === 0) {
        return res.status(400).json({ error: "Missing phrases for script generation" });
      }

      const phraseList = phrases.map((p: any) => p.target).join(", ");
      const contextType = type || "Professional";
      const specificSituation = situation || "Strategic Planning Session";
      
      const systemPrompt = "You are an expert communications coach.";
      const text = `Write a highly polished, natural conversation script between two people that flawlessly weaves in the following advanced English phrases:
[${phraseList}]

The conversation type is: ${contextType}
The specific situation/context is: ${specificSituation}

The script should sound like a genuine, appropriate dialogue for this context.
Make sure the integration of the phrases feels completely natural and native.
Return the final generated conversation script. Ensure you use Markdown for formatting (bolding the target phrases used).
CRITICAL: Format the script clearly with speaker names (e.g., **Speaker A:** or **Speaker B:**) and place a blank line between each speaker's line so it renders properly as separate paragraphs in Markdown.`;

      const response = await groq.chat.completions.create({
        model: "openai/gpt-oss-120b",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: text }
        ]
      });

      res.json({ script: response.choices[0]?.message?.content || "" });
    } catch (error: any) {
      console.error("Error generating script:", error);
      const isRateLimit = error?.status === 429 || error?.message?.includes("quota") || error?.status === 503;
      res.status(isRateLimit ? 429 : 500).json({ error: isRateLimit ? "Rate limit exceeded. Please try again later." : "Internal server error" });
    }
  });

  app.post("/api/news", async (req, res) => {
    try {
      const { query } = req.body;
      if (!query) {
        return res.status(400).json({ error: "Missing search query" });
      }
      
      const apiKey = process.env.WORLD_NEWS_API_KEY;
      if (!apiKey) {
        return res.status(500).json({ error: "World News API key not configured" });
      }

      const response = await fetch(`https://api.worldnewsapi.com/search-news?text=${encodeURIComponent(query)}&api-key=${apiKey}&number=1`);
      
      if (!response.ok) {
        throw new Error(`News API failed with status ${response.status}`);
      }

      const data = await response.json();
      
      if (data && data.news && data.news.length > 0) {
        const article = data.news[0];
        return res.json({ title: article.title, url: article.url });
      } else {
        return res.json({ url: null });
      }
    } catch (error: any) {
      console.error("Error finding news:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    // Support Express v4 syntax
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
