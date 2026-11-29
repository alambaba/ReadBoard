import "dotenv/config";
import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const READ_BOARD_CONFIG = {
  ELEVENLABS_MODEL_ID: process.env.ELEVENLABS_MODEL_ID?.trim() || "eleven_v4",
  ELEVENLABS_FALLBACK_MODEL_ID: "eleven_multilingual_v2",
  ELEVENLABS_OUTPUT_FORMAT: "mp3_44100_128",
  GEMINI_TTS_MODEL: "gemini-3.8-flash-lite-tts",
  MAX_TEXT_LENGTH: 5000,
} as const;

const ALLOWED_GEMINI_VOICES = new Set([
  "Kore",
  "Puck",
  "Charon",
  "Fenrir",
  "Zephyr",
]);

const VOICE_ID_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/;

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    apiVersion: "v1beta",
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

async function requestElevenLabsTts(
  text: string,
  apiKey: string,
  voiceId: string,
  modelId: string
): Promise<{ ok: true; audio: string } | { ok: false; status: number; error: string }> {
  const endpoint =
    `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}` +
    `?output_format=${encodeURIComponent(READ_BOARD_CONFIG.ELEVENLABS_OUTPUT_FORMAT)}`;

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "xi-api-key": apiKey,
    },
    body: JSON.stringify({
      text,
      model_id: modelId,
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    let message = `ElevenLabs could not generate speech. HTTP ${response.status}.`;
    try {
      const errorObject = JSON.parse(errorText) as {
        detail?: { message?: string } | string;
        message?: string;
      };
      if (typeof errorObject?.detail === "string") {
        message = errorObject.detail;
      } else if (errorObject?.detail?.message) {
        message = errorObject.detail.message;
      } else if (errorObject?.message) {
        message = errorObject.message;
      }
    } catch {
      // Keep default HTTP status error message.
    }
    return { ok: false, status: response.status, error: message };
  }

  const arrayBuffer = await response.arrayBuffer();
  const audioBase64 = Buffer.from(arrayBuffer).toString("base64");
  return { ok: true, audio: audioBase64 };
}

async function generateElevenLabsSpeech(
  text: string,
  apiKey: string,
  voiceId: string
): Promise<{ success: true; audio: string; mimeType: string; provider: "elevenlabs" } | { success: false; error: string; status: number }> {
  const primary = await requestElevenLabsTts(
    text,
    apiKey,
    voiceId,
    READ_BOARD_CONFIG.ELEVENLABS_MODEL_ID
  );

  if (primary.ok) {
    return {
      success: true,
      audio: primary.audio,
      mimeType: "audio/mpeg",
      provider: "elevenlabs",
    };
  }

  // If the configured model ID is unavailable on the account, retry once with multilingual v2.
  if (
    READ_BOARD_CONFIG.ELEVENLABS_MODEL_ID !==
      READ_BOARD_CONFIG.ELEVENLABS_FALLBACK_MODEL_ID &&
    (primary.status === 400 || primary.status === 404 || primary.status === 422) &&
    primary.error.toLowerCase().includes("model")
  ) {
    const fallback = await requestElevenLabsTts(
      text,
      apiKey,
      voiceId,
      READ_BOARD_CONFIG.ELEVENLABS_FALLBACK_MODEL_ID
    );
    if (fallback.ok) {
      return {
        success: true,
        audio: fallback.audio,
        mimeType: "audio/mpeg",
        provider: "elevenlabs",
      };
    }
    return { success: false, error: fallback.error, status: fallback.status };
  }

  return { success: false, error: primary.error, status: primary.status };
}

async function generateGeminiSpeech(
  text: string,
  voiceName: string
): Promise<{ success: true; audio: string; mimeType: string; provider: "gemini" } | { success: false; error: string; status: number }> {
  const ai = getGeminiClient();
  if (!ai) {
    return {
      success: false,
      error: "Speech service is not configured on the server.",
      status: 503,
    };
  }

  const safeVoice = ALLOWED_GEMINI_VOICES.has(voiceName) ? voiceName : "Kore";

  const response = await ai.models.generateContent({
    model: READ_BOARD_CONFIG.GEMINI_TTS_MODEL,
    contents: [
      {
        role: "user",
        parts: [
          {
            text,
            speechMetadata: {
              style: "Clear, natural, articulate reading voice",
            },
          },
        ],
      },
    ],
    config: {
      responseModalities: ["AUDIO"],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: safeVoice },
        },
      },
    },
  });

  const base64Audio =
    response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;

  if (!base64Audio) {
    return {
      success: false,
      error: "Voice generation did not return audio data.",
      status: 502,
    };
  }

  return {
    success: true,
    audio: base64Audio,
    mimeType: "audio/wav",
    provider: "gemini",
  };
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: "64kb" }));

  app.get("/api/speech-config", (_req, res) => {
    const hasElevenLabsKey = Boolean(process.env.ELEVENLABS_API_KEY?.trim());
    const hasElevenLabsVoice = Boolean(process.env.ELEVENLABS_VOICE_ID?.trim());
    const hasGeminiKey = Boolean(
      process.env.GEMINI_API_KEY?.trim() &&
        process.env.GEMINI_API_KEY.trim() !== "MY_GEMINI_API_KEY"
    );

    const elevenLabsConfigured = hasElevenLabsKey && hasElevenLabsVoice;
    const provider = hasElevenLabsKey
      ? "elevenlabs"
      : hasGeminiKey
        ? "gemini"
        : "browser";

    res.json({
      provider,
      elevenLabsConfigured,
      hasElevenLabsKey,
      hasDefaultVoiceId: hasElevenLabsVoice,
      geminiConfigured: hasGeminiKey,
      maxTextLength: READ_BOARD_CONFIG.MAX_TEXT_LENGTH,
    });
  });

  app.post("/api/speak", async (req, res) => {
    try {
      const rawText = req.body?.text;
      const text = typeof rawText === "string" ? rawText.trim() : "";

      if (!text) {
        res.status(400).json({
          success: false,
          error: "Please enter some text first.",
        });
        return;
      }

      if (text.length > READ_BOARD_CONFIG.MAX_TEXT_LENGTH) {
        res.status(400).json({
          success: false,
          error: "Please shorten the text before generating speech.",
        });
        return;
      }

      const elevenApiKey = process.env.ELEVENLABS_API_KEY?.trim();
      const customVoiceId =
        typeof req.body?.elevenLabsVoiceId === "string"
          ? req.body.elevenLabsVoiceId.trim()
          : "";
      const envVoiceId = process.env.ELEVENLABS_VOICE_ID?.trim() || "";
      const elevenVoiceId = customVoiceId || envVoiceId;

      if (customVoiceId && !VOICE_ID_PATTERN.test(customVoiceId)) {
        res.status(400).json({
          success: false,
          error: "Invalid ElevenLabs Voice ID format.",
        });
        return;
      }

      if (elevenApiKey && elevenVoiceId) {
        const result = await generateElevenLabsSpeech(
          text,
          elevenApiKey,
          elevenVoiceId
        );
        if (result.success) {
          res.json(result);
          return;
        }
        res.status(result.status).json({
          success: false,
          error: result.error,
        });
        return;
      }

      const requestedVoice =
        typeof req.body?.voiceName === "string" ? req.body.voiceName : "Kore";

      const geminiResult = await generateGeminiSpeech(text, requestedVoice);
      if (geminiResult.success) {
        res.json(geminiResult);
        return;
      }

      res.status(geminiResult.status).json({
        success: false,
        error: geminiResult.error,
        fallbackToBrowser: geminiResult.status === 503,
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Unknown server error";
      console.error("Read Board /api/speak error:", message);
      res.status(500).json({
        success: false,
        error: `Speech generation failed: ${message}`,
      });
    }
  });

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Read Board server running on http://localhost:${PORT}`);
  });
}

startServer();
