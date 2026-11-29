import { useCallback, useEffect, useRef, useState } from "react";
import {
  Loader2,
  Maximize2,
  Minimize2,
  Repeat,
  Share2,
  SlidersHorizontal,
  Square,
  Trash2,
  Volume2,
} from "lucide-react";
import { SettingsModal } from "./components/SettingsModal";
import { ShareFallbackModal } from "./components/ShareFallbackModal";
import {
  DEFAULT_SETTINGS,
  MAX_TEXT_LENGTH,
  ReadBoardSettings,
  SETTINGS_STORAGE_KEY,
  TEXT_STORAGE_KEY,
} from "./types/readBoard";
import { isLightColor } from "./utils/color";

function loadSavedText(): string {
  try {
    return localStorage.getItem(TEXT_STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
}

function loadSavedSettings(): ReadBoardSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<ReadBoardSettings>;
    return {
      pageColor: parsed.pageColor || DEFAULT_SETTINGS.pageColor,
      textColor: parsed.textColor || DEFAULT_SETTINGS.textColor,
      fontSize: Number(parsed.fontSize) || DEFAULT_SETTINGS.fontSize,
      fontFamily: parsed.fontFamily || DEFAULT_SETTINGS.fontFamily,
      textAlign: parsed.textAlign || DEFAULT_SETTINGS.textAlign,
      voiceName: parsed.voiceName || DEFAULT_SETTINGS.voiceName,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export default function App() {
  const [text, setText] = useState<string>(loadSavedText);
  const [settings, setSettings] = useState<ReadBoardSettings>(loadSavedSettings);
  const [savedSettingsSnapshot, setSavedSettingsSnapshot] =
    useState<ReadBoardSettings>(loadSavedSettings);
  const [status, setStatus] = useState<string>("Ready");
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [isSpeaking, setIsSpeaking] = useState<boolean>(false);
  const [isCleanMode, setIsCleanMode] = useState<boolean>(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [isShareFallbackOpen, setIsShareFallbackOpen] = useState<boolean>(false);
  const [speechProvider, setSpeechProvider] = useState<
    "elevenlabs" | "gemini" | "browser"
  >("gemini");

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const lastSpokenTextRef = useRef<string>("");
  const abortControllerRef = useRef<AbortController | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const lightBoard = isLightColor(settings.pageColor);

  useEffect(() => {
    let active = true;
    fetch("/api/speech-config")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { provider?: "elevenlabs" | "gemini" | "browser" } | null) => {
        if (active && data?.provider) {
          setSpeechProvider(data.provider);
        }
      })
      .catch(() => {
        // Ignore network errors on optional capability check.
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(TEXT_STORAGE_KEY, text);
    } catch {
      // App stays usable when storage is unavailable.
    }
  }, [text]);

  useEffect(() => {
    if (!isCleanMode) return;
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsCleanMode(false);
        setStatus("Ready");
      }
    };
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [isCleanMode]);

  const stopVoice = useCallback((silent = false) => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }

    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }

    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }

    setIsGenerating(false);
    setIsSpeaking(false);
    if (!silent) {
      setStatus("Stopped");
    }
  }, []);

  useEffect(() => {
    return () => {
      stopVoice(true);
    };
  }, [stopVoice]);

  const speakWithBrowserFallback = useCallback((trimmedText: string) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      setStatus("Speech is not available in this browser.");
      return;
    }

    const utterance = new SpeechSynthesisUtterance(trimmedText);
    utterance.onstart = () => {
      setIsSpeaking(true);
      setStatus("Speaking with browser voice...");
    };
    utterance.onend = () => {
      setIsSpeaking(false);
      setStatus("Finished");
    };
    utterance.onerror = () => {
      setIsSpeaking(false);
      setStatus("Browser speech failed.");
    };

    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
  }, []);

  const speakText = useCallback(
    async (overrideText?: string) => {
      const targetText = (overrideText ?? text).trim();

      if (!targetText) {
        setStatus("Please type or paste some text first.");
        textareaRef.current?.focus();
        return;
      }

      if (targetText.length > MAX_TEXT_LENGTH) {
        setStatus(`Text must be ${MAX_TEXT_LENGTH} characters or fewer.`);
        return;
      }

      if (isGenerating) {
        setStatus("Please wait for the current speech request.");
        return;
      }

      stopVoice(true);
      lastSpokenTextRef.current = targetText;
      setIsGenerating(true);
      setStatus("Generating voice...");

      const controller = new AbortController();
      abortControllerRef.current = controller;

      try {
        const response = await fetch("/api/speak", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: targetText,
            voiceName: settings.voiceName,
          }),
          signal: controller.signal,
        });

        const result = (await response.json()) as {
          success?: boolean;
          audio?: string;
          mimeType?: string;
          error?: string;
          fallbackToBrowser?: boolean;
        };

        setIsGenerating(false);
        abortControllerRef.current = null;

        if (!response.ok || !result.success || !result.audio) {
          if (result.fallbackToBrowser) {
            speakWithBrowserFallback(targetText);
            return;
          }
          setStatus(result.error || "Voice generation failed.");
          return;
        }

        const audioUrl = `data:${result.mimeType || "audio/mpeg"};base64,${result.audio}`;
        const audio = new Audio(audioUrl);
        audioRef.current = audio;

        audio.onended = () => {
          setIsSpeaking(false);
          setStatus("Finished");
        };

        audio.onerror = () => {
          setIsSpeaking(false);
          setStatus("Could not play the generated audio.");
        };

        await audio.play();
        setIsSpeaking(true);
        setStatus("Speaking...");
      } catch (err) {
        setIsGenerating(false);
        abortControllerRef.current = null;

        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }

        speakWithBrowserFallback(targetText);
      }
    },
    [isGenerating, settings.voiceName, speakWithBrowserFallback, stopVoice, text]
  );

  const repeatText = useCallback(() => {
    const target = lastSpokenTextRef.current || text.trim();
    if (!target) {
      speakText();
      return;
    }
    if (lastSpokenTextRef.current && lastSpokenTextRef.current !== text.trim()) {
      setText(lastSpokenTextRef.current);
    }
    speakText(target);
  }, [speakText, text]);

  const shareText = useCallback(async () => {
    const trimmed = text.trim();
    if (!trimmed) {
      setStatus("Enter some text to share.");
      return;
    }

    try {
      if (navigator.share) {
        await navigator.share({
          title: "Read Board",
          text: trimmed,
        });
        setStatus("Share opened");
        return;
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(trimmed);
        setStatus("Text copied to clipboard");
        return;
      }
      setIsShareFallbackOpen(true);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      setIsShareFallbackOpen(true);
    }
  }, [text]);

  const openSettings = () => {
    setSavedSettingsSnapshot(settings);
    setIsSettingsOpen(true);
  };

  const applySettings = () => {
    setSavedSettingsSnapshot(settings);
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage error.
    }
    setIsSettingsOpen(false);
    setStatus("Settings saved");
  };

  const resetSettings = () => {
    setSettings(DEFAULT_SETTINGS);
    setSavedSettingsSnapshot(DEFAULT_SETTINGS);
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(DEFAULT_SETTINGS));
    } catch {
      // Ignore storage error.
    }
    setStatus("Default settings restored");
  };

  const closeSettings = () => {
    setSettings(savedSettingsSnapshot);
    setIsSettingsOpen(false);
  };

  const toggleCleanMode = () => {
    setIsCleanMode((prev) => {
      const next = !prev;
      setStatus(next ? "Full-screen reading mode" : "Ready");
      return next;
    });
  };

  const trimmedDisplayText = text.trim();

  const surfaceChromeClass = lightBoard
    ? "bg-black/[0.04] border-black/12 text-slate-900"
    : "bg-white/[0.06] border-white/12 text-white";

  const secondaryButtonClass = lightBoard
    ? "bg-white text-slate-900 border-slate-300 hover:bg-slate-100"
    : "bg-white/95 text-slate-900 border-white/20 hover:bg-white";

  const primaryButtonClass = lightBoard
    ? "bg-slate-900 text-white border-slate-900 hover:bg-slate-800"
    : "bg-amber-300 text-slate-950 border-amber-200 hover:bg-amber-200";

  const mutedTextClass = lightBoard ? "text-slate-700" : "text-white/75";

  return (
    <div
      className="min-h-[100dvh] w-full flex flex-col transition-colors duration-150"
      style={{ backgroundColor: settings.pageColor, color: settings.textColor }}
    >
      {!isCleanMode && (
        <header
          className={`h-14 px-4 sm:px-6 flex items-center justify-between gap-8 border-b shrink-0 ${surfaceChromeClass}`}
        >
          <span className="font-display text-lg font-semibold tracking-tight whitespace-nowrap shrink-0">
            Read Board
          </span>

          <button
            type="button"
            onClick={toggleCleanMode}
            className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-semibold flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 ${secondaryButtonClass}`}
            aria-label="Full screen reading mode"
          >
            <Maximize2 className="w-4 h-4" />
            <span>Full Screen</span>
          </button>
        </header>
      )}

      <main
        className={`flex-1 w-full flex items-center justify-center ${
          isCleanMode ? "min-h-[100dvh] px-6 py-10 sm:px-14" : "px-5 py-8 sm:px-10 sm:py-12"
        }`}
      >
        <section
          aria-live="polite"
          dir="auto"
          className="w-full max-w-5xl whitespace-pre-wrap break-words leading-[1.45] transition-[font-size] duration-150"
          style={{
            fontSize: `${settings.fontSize}px`,
            fontFamily: settings.fontFamily,
            textAlign: settings.textAlign,
            color: settings.textColor,
            opacity: trimmedDisplayText ? 1 : 0.48,
            textWrap: "balance",
          }}
        >
          {trimmedDisplayText || "Your text will appear here."}
        </section>
      </main>

      {isCleanMode && (
        <button
          type="button"
          onClick={toggleCleanMode}
          className={`fixed bottom-5 right-5 z-40 min-h-[44px] px-4 py-2 rounded-xl border shadow-lg text-xs font-semibold flex items-center gap-2 backdrop-blur-md transition-all active:scale-[0.98] whitespace-nowrap shrink-0 ${secondaryButtonClass}`}
          aria-label="Exit full screen"
        >
          <Minimize2 className="w-4 h-4" />
          <span>Exit Full Screen</span>
        </button>
      )}

      {!isCleanMode && (
        <footer
          className={`w-full border-t px-4 py-3.5 sm:px-6 sm:py-4 shrink-0 ${surfaceChromeClass}`}
        >
          <div className="max-w-4xl mx-auto w-full">
            <div className="relative">
              <textarea
                ref={textareaRef}
                value={text}
                dir="auto"
                maxLength={MAX_TEXT_LENGTH}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                    e.preventDefault();
                    speakText();
                  }
                }}
                placeholder="Type or paste your message here..."
                aria-label="Message to display and read aloud"
                className="block w-full min-h-[78px] max-h-[200px] resize-y rounded-xl border border-slate-300 bg-white px-4 py-3 pr-12 text-base text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
              {text.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setText("");
                    setStatus("Cleared");
                    textareaRef.current?.focus();
                  }}
                  title="Clear text"
                  aria-label="Clear text"
                  className="absolute top-2 right-2 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 mt-3">
              <button
                type="button"
                onClick={() => speakText()}
                disabled={isGenerating}
                title="Speak"
                aria-label="Speak"
                className={`min-h-[44px] px-3 py-2 rounded-xl border text-sm font-semibold flex items-center justify-center gap-2 transition-transform active:scale-[0.98] disabled:opacity-70 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 ${primaryButtonClass}`}
              >
                {isGenerating ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Volume2 className="w-4 h-4" />
                )}
                <span>Speak</span>
              </button>

              <button
                type="button"
                onClick={() => stopVoice(false)}
                title="Stop"
                aria-label="Stop"
                className={`min-h-[44px] px-3 py-2 rounded-xl border text-sm font-medium flex items-center justify-center gap-2 transition-transform active:scale-[0.98] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 ${secondaryButtonClass}`}
              >
                <Square className="w-4 h-4" />
                <span>Stop</span>
              </button>

              <button
                type="button"
                onClick={repeatText}
                disabled={isGenerating}
                title="Repeat"
                aria-label="Repeat"
                className={`min-h-[44px] px-3 py-2 rounded-xl border text-sm font-medium flex items-center justify-center gap-2 transition-transform active:scale-[0.98] disabled:opacity-70 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 ${secondaryButtonClass}`}
              >
                <Repeat className="w-4 h-4" />
                <span>Repeat</span>
              </button>

              <button
                type="button"
                onClick={shareText}
                title="Share"
                aria-label="Share"
                className={`min-h-[44px] px-3 py-2 rounded-xl border text-sm font-medium flex items-center justify-center gap-2 transition-transform active:scale-[0.98] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 ${secondaryButtonClass}`}
              >
                <Share2 className="w-4 h-4" />
                <span>Share</span>
              </button>

              <button
                type="button"
                onClick={openSettings}
                title="Settings"
                aria-label="Settings"
                className={`min-h-[44px] px-3 py-2 rounded-xl border text-sm font-medium flex items-center justify-center gap-2 transition-transform active:scale-[0.98] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 ${secondaryButtonClass}`}
              >
                <SlidersHorizontal className="w-4 h-4" />
                <span>Settings</span>
              </button>

              <button
                type="button"
                onClick={toggleCleanMode}
                title="Full screen"
                aria-label="Full screen"
                className={`min-h-[44px] px-3 py-2 rounded-xl border text-sm font-medium flex items-center justify-center gap-2 transition-transform active:scale-[0.98] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 ${secondaryButtonClass}`}
              >
                <Maximize2 className="w-4 h-4" />
                <span>Focus</span>
              </button>
            </div>

            <div
              className={`mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs ${mutedTextClass}`}
            >
              <span role="status" aria-live="polite">
                {isSpeaking ? "Speaking..." : status}
              </span>
              <span className="tabular-nums">
                {text.length} / {MAX_TEXT_LENGTH} · {settings.fontSize} px
              </span>
            </div>
          </div>
        </footer>
      )}

      <SettingsModal
        isOpen={isSettingsOpen}
        settings={settings}
        speechProvider={speechProvider}
        onChange={setSettings}
        onApply={applySettings}
        onReset={resetSettings}
        onClose={closeSettings}
      />

      <ShareFallbackModal
        isOpen={isShareFallbackOpen}
        text={text.trim()}
        onClose={() => setIsShareFallbackOpen(false)}
      />
    </div>
  );
}
