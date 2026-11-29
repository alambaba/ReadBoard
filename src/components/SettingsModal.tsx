import React, { useEffect } from "react";
import { AlignCenter, AlignLeft, AlignRight, RotateCcw, X } from "lucide-react";
import {
  BACKGROUND_COLOR_OPTIONS,
  FONT_FAMILY_OPTIONS,
  ReadBoardSettings,
  TEXT_COLOR_OPTIONS,
  TextAlignOption,
  VOICE_OPTIONS,
} from "../types/readBoard";

interface SettingsModalProps {
  isOpen: boolean;
  settings: ReadBoardSettings;
  speechProvider: "elevenlabs" | "gemini" | "browser";
  hasElevenLabsKey: boolean;
  hasDefaultVoiceId: boolean;
  onChange: (next: ReadBoardSettings) => void;
  onApply: () => void;
  onReset: () => void;
  onClose: () => void;
}

export function SettingsModal({
  isOpen,
  settings,
  speechProvider,
  hasElevenLabsKey,
  hasDefaultVoiceId,
  onChange,
  onApply,
  onReset,
  onClose,
}: SettingsModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const alignments: { value: TextAlignOption; label: string; icon: React.ReactNode }[] = [
    { value: "left", label: "Left", icon: <AlignLeft className="w-4 h-4" /> },
    { value: "center", label: "Center", icon: <AlignCenter className="w-4 h-4" /> },
    { value: "right", label: "Right", icon: <AlignRight className="w-4 h-4" /> },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-xs p-0 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
    >
      <div
        className="w-full sm:max-w-lg max-h-[90dvh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-white text-slate-900 shadow-2xl border border-slate-200 p-5 sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 bg-slate-300 rounded-full mx-auto mb-4 sm:hidden" aria-hidden="true" />

        <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <h2 id="settings-modal-title" className="text-xl font-semibold tracking-tight text-slate-900">
            Display Settings
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors focus-visible:outline-2 focus-visible:outline-slate-900"
            aria-label="Close settings"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-5 py-5">
          <div>
            <div className="flex items-center justify-between mb-2">
              <label htmlFor="pageColorSelect" className="text-sm font-semibold text-slate-800">
                Background color
              </label>
              <input
                type="color"
                aria-label="Custom background color"
                value={settings.pageColor}
                onChange={(e) => onChange({ ...settings, pageColor: e.target.value })}
                className="w-9 h-7 rounded cursor-pointer border border-slate-300 bg-transparent p-0.5"
              />
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 mb-2.5">
              {BACKGROUND_COLOR_OPTIONS.map((option) => {
                const active = settings.pageColor.toLowerCase() === option.value.toLowerCase();
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => onChange({ ...settings, pageColor: option.value })}
                    className={`min-h-[44px] rounded-xl border text-xs font-medium flex flex-col items-center justify-center gap-1 p-1.5 transition-all focus-visible:outline-2 focus-visible:outline-slate-900 ${
                      active
                        ? "border-slate-900 ring-2 ring-slate-900/20 bg-slate-50"
                        : "border-slate-200 hover:border-slate-400"
                    }`}
                  >
                    <span
                      className="w-5 h-5 rounded-full border border-slate-300 shrink-0"
                      style={{ backgroundColor: option.value }}
                    />
                    <span className="truncate max-w-full text-[11px] text-slate-700">{option.label}</span>
                  </button>
                );
              })}
            </div>
            <select
              id="pageColorSelect"
              value={
                BACKGROUND_COLOR_OPTIONS.some(
                  (opt) => opt.value.toLowerCase() === settings.pageColor.toLowerCase()
                )
                  ? settings.pageColor.toLowerCase()
                  : "custom"
              }
              onChange={(e) => {
                if (e.target.value !== "custom") {
                  onChange({ ...settings, pageColor: e.target.value });
                }
              }}
              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-slate-900"
            >
              {BACKGROUND_COLOR_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
              {!BACKGROUND_COLOR_OPTIONS.some(
                (opt) => opt.value.toLowerCase() === settings.pageColor.toLowerCase()
              ) && <option value="custom">Custom ({settings.pageColor})</option>}
            </select>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <label htmlFor="textColorSelect" className="text-sm font-semibold text-slate-800">
                Text color
              </label>
              <input
                type="color"
                aria-label="Custom text color"
                value={settings.textColor}
                onChange={(e) => onChange({ ...settings, textColor: e.target.value })}
                className="w-9 h-7 rounded cursor-pointer border border-slate-300 bg-transparent p-0.5"
              />
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 mb-2.5">
              {TEXT_COLOR_OPTIONS.map((option) => {
                const active = settings.textColor.toLowerCase() === option.value.toLowerCase();
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => onChange({ ...settings, textColor: option.value })}
                    className={`min-h-[44px] rounded-xl border text-xs font-medium flex flex-col items-center justify-center gap-1 p-1.5 transition-all focus-visible:outline-2 focus-visible:outline-slate-900 ${
                      active
                        ? "border-slate-900 ring-2 ring-slate-900/20 bg-slate-50"
                        : "border-slate-200 hover:border-slate-400"
                    }`}
                  >
                    <span
                      className="w-5 h-5 rounded-full border border-slate-300 shrink-0"
                      style={{ backgroundColor: option.value }}
                    />
                    <span className="truncate max-w-full text-[11px] text-slate-700">{option.label}</span>
                  </button>
                );
              })}
            </div>
            <select
              id="textColorSelect"
              value={
                TEXT_COLOR_OPTIONS.some(
                  (opt) => opt.value.toLowerCase() === settings.textColor.toLowerCase()
                )
                  ? settings.textColor.toLowerCase()
                  : "custom"
              }
              onChange={(e) => {
                if (e.target.value !== "custom") {
                  onChange({ ...settings, textColor: e.target.value });
                }
              }}
              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-slate-900"
            >
              {TEXT_COLOR_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
              {!TEXT_COLOR_OPTIONS.some(
                (opt) => opt.value.toLowerCase() === settings.textColor.toLowerCase()
              ) && <option value="custom">Custom ({settings.textColor})</option>}
            </select>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <label htmlFor="fontSizeRange" className="text-sm font-semibold text-slate-800">
                Text size
              </label>
              <span className="text-sm font-semibold text-slate-700 tabular-nums">
                {settings.fontSize} px
              </span>
            </div>
            <input
              id="fontSizeRange"
              type="range"
              min={20}
              max={100}
              value={settings.fontSize}
              onChange={(e) =>
                onChange({ ...settings, fontSize: Number(e.target.value) })
              }
              className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-slate-900"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="fontFamilySelect" className="block text-sm font-semibold text-slate-800 mb-2">
                Font family
              </label>
              <select
                id="fontFamilySelect"
                value={settings.fontFamily}
                onChange={(e) => onChange({ ...settings, fontFamily: e.target.value })}
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-slate-900"
              >
                {FONT_FAMILY_OPTIONS.map((font) => (
                  <option key={font.value} value={font.value}>
                    {font.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <span className="block text-sm font-semibold text-slate-800 mb-2">
                Text alignment
              </span>
              <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-xl">
                {alignments.map((item) => {
                  const active = settings.textAlign === item.value;
                  return (
                    <button
                      key={item.value}
                      type="button"
                      onClick={() => onChange({ ...settings, textAlign: item.value })}
                      className={`min-h-[38px] rounded-lg flex items-center justify-center gap-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-slate-900 ${
                        active
                          ? "bg-white text-slate-900 shadow-xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                      aria-pressed={active}
                    >
                      {item.icon}
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {hasElevenLabsKey ? (
            <div>
              <label htmlFor="cloneVoiceIdInput" className="block text-sm font-semibold text-slate-800 mb-2">
                ElevenLabs Clone Voice ID
              </label>
              <input
                id="cloneVoiceIdInput"
                type="text"
                value={settings.elevenLabsVoiceId}
                onChange={(e) =>
                  onChange({ ...settings, elevenLabsVoiceId: e.target.value })
                }
                placeholder={
                  hasDefaultVoiceId
                    ? "Using server ELEVENLABS_VOICE_ID (optional override)"
                    : "Paste your ElevenLabs Voice ID"
                }
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus-visible:outline-2 focus-visible:outline-slate-900"
              />
            </div>
          ) : speechProvider === "gemini" ? (
            <div>
              <label htmlFor="voiceSelect" className="block text-sm font-semibold text-slate-800 mb-2">
                Voice
              </label>
              <select
                id="voiceSelect"
                value={settings.voiceName}
                onChange={(e) =>
                  onChange({
                    ...settings,
                    voiceName: e.target.value as ReadBoardSettings["voiceName"],
                  })
                }
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-slate-900"
              >
                {VOICE_OPTIONS.map((voice) => (
                  <option key={voice.value} value={voice.value}>
                    {voice.label} — {voice.tone}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
        </div>

        <div className="flex items-center gap-2.5 pt-4 border-t border-slate-200">
          <button
            type="button"
            onClick={onApply}
            className="flex-1 min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 active:scale-[0.98] transition-all whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
          >
            Apply
          </button>
          <button
            type="button"
            onClick={onReset}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-100 text-slate-800 text-sm font-medium hover:bg-slate-200 active:scale-[0.98] transition-all flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-slate-900"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Reset</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-100 text-slate-800 text-sm font-medium hover:bg-slate-200 active:scale-[0.98] transition-all whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-slate-900"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
