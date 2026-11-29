import { useCallback, useEffect, useRef, useState } from "react";
import {
  Bell,
  BookOpen,
  ChevronDown,
  ChevronUp,
  ClipboardPaste,
  Loader2,
  Maximize2,
  Megaphone,
  MessageCircle,
  Minimize2,
  Play,
  Repeat,
  Settings,
  Square,
  X,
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
import { playAttentionChime } from "./utils/sound";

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
      elevenLabsVoiceId: parsed.elevenLabsVoiceId || "",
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
  const [hasElevenLabsKey, setHasElevenLabsKey] = useState<boolean>(false);
  const [hasDefaultVoiceId, setHasDefaultVoiceId] = useState<boolean>(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const lastSpokenTextRef = useRef<string>("");
  const abortControllerRef = useRef<AbortController | null>(null);
  const boardInputRef = useRef<HTMLTextAreaElement | null>(null);

  const lightBoard = isLightColor(settings.pageColor);

  useEffect(() => {
    let active = true;
    fetch("/api/speech-config")
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            provider?: "elevenlabs" | "gemini" | "browser";
            hasElevenLabsKey?: boolean;
            hasDefaultVoiceId?: boolean;
          } | null
        ) => {
          if (active && data) {
            if (data.provider) setSpeechProvider(data.provider);
            setHasElevenLabsKey(Boolean(data.hasElevenLabsKey));
            setHasDefaultVoiceId(Boolean(data.hasDefaultVoiceId));
          }
        }
      )
      .catch(() => {
        // Optional capability probe; safe to ignore offline.
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(TEXT_STORAGE_KEY, text);
    } catch {
      // App remains usable when browser storage is restricted.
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
    async (overrideText?: string, withChime = false) => {
      const targetText = (overrideText ?? text).trim();

      if (!targetText) {
        setStatus("Please type or paste some text first.");
        boardInputRef.current?.focus();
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

      if (withChime) {
        await playAttentionChime();
      }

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
            elevenLabsVoiceId: settings.elevenLabsVoiceId,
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
    [
      isGenerating,
      settings.elevenLabsVoiceId,
      settings.voiceName,
      speakWithBrowserFallback,
      stopVoice,
      text,
    ]
  );

  const handlePaste = useCallback(async () => {
    try {
      if (!navigator.clipboard || !navigator.clipboard.readText) {
        setStatus("Tap the board to paste text.");
        boardInputRef.current?.focus();
        return;
      }
      const clipText = await navigator.clipboard.readText();
      if (!clipText.trim()) {
        setStatus("Clipboard is empty.");
        return;
      }
      const next = clipText.slice(0, MAX_TEXT_LENGTH);
      setText(next);
      setStatus("Pasted from clipboard");
    } catch {
      setStatus("Tap the board and paste directly.");
      boardInputRef.current?.focus();
    }
  }, []);

  const handleClear = useCallback(() => {
    stopVoice(true);
    setText("");
    setStatus("Board cleared");
    boardInputRef.current?.focus();
  }, [stopVoice]);

  const adjustFontSize = useCallback((delta: number) => {
    setSettings((prev) => {
      const nextSize = Math.min(100, Math.max(20, prev.fontSize + delta));
      const updated = { ...prev, fontSize: nextSize };
      setSavedSettingsSnapshot(updated);
      try {
        localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(updated));
      } catch {
        // Ignore storage errors.
      }
      setStatus(`Text size: ${nextSize} px`);
      return updated;
    });
  }, []);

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

  const handleChime = useCallback(async () => {
    setStatus("Attention chime");
    await playAttentionChime();
  }, []);

  const openSettings = () => {
    setSavedSettingsSnapshot(settings);
    setIsSettingsOpen(true);
  };

  const applySettings = () => {
    setSavedSettingsSnapshot(settings);
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage errors.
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
      // Ignore storage errors.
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

  const subtitleClass = lightBoard ? "text-slate-600" : "text-white/60";
  const placeholderColorClass = lightBoard
    ? "placeholder:text-slate-400"
    : "placeholder:text-white/35";
  const dockBgClass = lightBoard
    ? "bg-black/[0.03] border-black/10"
    : "bg-black border-white/10";
  const iconBtnHoverClass = lightBoard
    ? "hover:bg-black/[0.06] active:bg-black/[0.1]"
    : "hover:bg-white/[0.08] active:bg-white/[0.14]";
  const exitBtnClass = lightBoard
    ? "bg-white/90 text-slate-900 border-slate-300 hover:bg-white"
    : "bg-zinc-900/90 text-white border-white/20 hover:bg-zinc-800";

  return (
    <div
      className="min-h-[100dvh] w-full flex flex-col transition-colors duration-150"
      style={{ backgroundColor: settings.pageColor, color: settings.textColor }}
    >
      {!isCleanMode && (
        <header className="pt-4 pb-2 px-4 text-center shrink-0">
          <div className="inline-flex items-center justify-center gap-2.5">
            <BookOpen
              className="w-6 h-6 shrink-0"
              style={{ color: lightBoard ? "#0f172a" : "#60a5fa" }}
              aria-hidden="true"
            />
            <h1 className="font-display text-2xl sm:text-[26px] font-bold tracking-tight whitespace-nowrap">
              Read Board
            </h1>
          </div>
          <p className={`mt-1 text-xs sm:text-sm ${subtitleClass}`}>
            Type, read and speak your message
          </p>
        </header>
      )}

      <main
        className={`flex-1 w-full flex flex-col ${
          isCleanMode
            ? "min-h-[100dvh] px-5 py-8 sm:px-14 sm:py-12"
            : "px-4 py-4 sm:px-10 sm:py-6"
        }`}
      >
        <textarea
          ref={boardInputRef}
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
          placeholder="هتي پنهنجو پيغام لکو..."
          aria-label="Message to display and read aloud"
          className={`flex-1 w-full max-w-5xl mx-auto bg-transparent border-0 outline-none resize-none leading-[1.45] ${placeholderColorClass}`}
          style={{
            fontSize: `${settings.fontSize}px`,
            fontFamily: settings.fontFamily,
            textAlign: settings.textAlign,
            color: settings.textColor,
          }}
        />
      </main>

      {isCleanMode && (
        <button
          type="button"
          onClick={toggleCleanMode}
          className={`fixed bottom-5 right-5 z-40 min-h-[44px] px-4 py-2 rounded-xl border shadow-lg text-xs font-semibold flex items-center gap-2 backdrop-blur-md transition-all active:scale-[0.98] whitespace-nowrap shrink-0 ${exitBtnClass}`}
          aria-label="Exit full screen"
        >
          <Minimize2 className="w-4 h-4" />
          <span>Exit Full Screen</span>
        </button>
      )}

      {!isCleanMode && (
        <footer className={`w-full border-t px-3 pt-2.5 pb-3 shrink-0 ${dockBgClass}`}>
          <div className="max-w-xl mx-auto w-full">
            <div className="grid grid-cols-6 gap-1.5 sm:gap-2.5">
              <button
                type="button"
                onClick={handlePaste}
                title="Paste"
                aria-label="Paste"
                className={`min-h-[48px] rounded-xl flex items-center justify-center transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-sky-400 ${iconBtnHoverClass}`}
              >
                <ClipboardPaste className="w-6 h-6 text-amber-300" />
              </button>

              <button
                type="button"
                onClick={handleClear}
                title="Clear"
                aria-label="Clear"
                className={`min-h-[48px] rounded-xl flex items-center justify-center transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-sky-400 ${iconBtnHoverClass}`}
              >
                <X className="w-7 h-7 text-rose-500 stroke-[3]" />
              </button>

              <button
                type="button"
                onClick={() => stopVoice(false)}
                title="Stop"
                aria-label="Stop"
                className={`min-h-[48px] rounded-xl flex items-center justify-center transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-sky-400 ${iconBtnHoverClass}`}
              >
                <span className="w-7 h-7 rounded-md bg-orange-500 flex items-center justify-center shadow-xs">
                  <Square className="w-3.5 h-3.5 text-white fill-white" />
                </span>
              </button>

              <button
                type="button"
                onClick={() => speakText()}
                disabled={isGenerating}
                title="Speak"
                aria-label="Speak"
                className={`min-h-[48px] rounded-xl flex items-center justify-center transition-transform active:scale-95 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-sky-400 ${iconBtnHoverClass}`}
              >
                {isGenerating ? (
                  <Loader2 className="w-6 h-6 text-lime-400 animate-spin" />
                ) : (
                  <Play className="w-6 h-6 text-lime-500 fill-lime-500" />
                )}
              </button>

              <button
                type="button"
                onClick={() => adjustFontSize(4)}
                title="Increase text size"
                aria-label="Increase text size"
                className={`min-h-[48px] rounded-xl flex items-center justify-center transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-sky-400 ${iconBtnHoverClass}`}
              >
                <ChevronUp className="w-7 h-7 text-cyan-400 stroke-[3]" />
              </button>

              <button
                type="button"
                onClick={() => adjustFontSize(-4)}
                title="Decrease text size"
                aria-label="Decrease text size"
                className={`min-h-[48px] rounded-xl flex items-center justify-center transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-sky-400 ${iconBtnHoverClass}`}
              >
                <ChevronDown className="w-7 h-7 text-yellow-400 stroke-[3]" />
              </button>

              <button
                type="button"
                onClick={() => speakText(undefined, true)}
                disabled={isGenerating}
                title="Announce"
                aria-label="Announce"
                className={`min-h-[48px] rounded-xl flex items-center justify-center transition-transform active:scale-95 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-sky-400 ${iconBtnHoverClass}`}
              >
                <Megaphone className="w-6 h-6 text-sky-400" />
              </button>

              <button
                type="button"
                onClick={repeatText}
                disabled={isGenerating}
                title="Repeat"
                aria-label="Repeat"
                className={`min-h-[48px] rounded-xl flex items-center justify-center transition-transform active:scale-95 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-sky-400 ${iconBtnHoverClass}`}
              >
                <span className="w-7 h-7 rounded-md bg-amber-500 flex items-center justify-center shadow-xs">
                  <Repeat className="w-4 h-4 text-white stroke-[2.5]" />
                </span>
              </button>

              <button
                type="button"
                onClick={shareText}
                title="Share"
                aria-label="Share"
                className={`min-h-[48px] rounded-xl flex items-center justify-center transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-sky-400 ${iconBtnHoverClass}`}
              >
                <span className="w-7 h-7 rounded-full bg-emerald-500 flex items-center justify-center shadow-xs">
                  <MessageCircle className="w-4 h-4 text-white fill-white" />
                </span>
              </button>

              <button
                type="button"
                onClick={handleChime}
                title="Attention chime"
                aria-label="Attention chime"
                className={`min-h-[48px] rounded-xl flex items-center justify-center transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-sky-400 ${iconBtnHoverClass}`}
              >
                <Bell className="w-6 h-6 text-amber-400 fill-amber-400" />
              </button>

              <button
                type="button"
                onClick={openSettings}
                title="Settings"
                aria-label="Settings"
                className={`min-h-[48px] rounded-xl flex items-center justify-center transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-sky-400 ${iconBtnHoverClass}`}
              >
                <Settings className="w-6 h-6 text-sky-500" />
              </button>

              <button
                type="button"
                onClick={toggleCleanMode}
                title="Full screen"
                aria-label="Full screen"
                className={`min-h-[48px] rounded-xl flex items-center justify-center transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-sky-400 ${iconBtnHoverClass}`}
              >
                <Maximize2
                  className={`w-6 h-6 ${lightBoard ? "text-slate-900" : "text-white"}`}
                />
              </button>
            </div>

            <div
              role="status"
              aria-live="polite"
              className={`mt-2 text-center text-xs min-h-[18px] ${subtitleClass}`}
            >
              {isSpeaking ? "Speaking..." : status}
            </div>
          </div>
        </footer>
      )}

      <SettingsModal
        isOpen={isSettingsOpen}
        settings={settings}
        speechProvider={speechProvider}
        hasElevenLabsKey={hasElevenLabsKey}
        hasDefaultVoiceId={hasDefaultVoiceId}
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
