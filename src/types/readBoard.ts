export type TextAlignOption = "center" | "left" | "right";

export type GeminiVoiceName = "Kore" | "Puck" | "Charon" | "Fenrir" | "Zephyr";

export interface ReadBoardSettings {
  pageColor: string;
  textColor: string;
  fontSize: number;
  fontFamily: string;
  textAlign: TextAlignOption;
  voiceName: GeminiVoiceName;
  elevenLabsVoiceId: string;
}

export interface ColorOption {
  label: string;
  value: string;
}

export interface FontOption {
  label: string;
  value: string;
}

export const TEXT_STORAGE_KEY = "ReadBoard_Text_v1";
export const SETTINGS_STORAGE_KEY = "ReadBoard_Settings_v1";
export const MAX_TEXT_LENGTH = 5000;

export const DEFAULT_SETTINGS: ReadBoardSettings = {
  pageColor: "#000000",
  textColor: "#ffffff",
  fontSize: 42,
  fontFamily: "Arial, sans-serif",
  textAlign: "center",
  voiceName: "Kore",
  elevenLabsVoiceId: "",
};

export const BACKGROUND_COLOR_OPTIONS: ColorOption[] = [
  { label: "Black", value: "#000000" },
  { label: "White", value: "#ffffff" },
  { label: "Navy blue", value: "#101b35" },
  { label: "Dark green", value: "#123b2a" },
  { label: "Burgundy", value: "#5b1721" },
  { label: "Cream", value: "#fff4d6" },
];

export const TEXT_COLOR_OPTIONS: ColorOption[] = [
  { label: "White", value: "#ffffff" },
  { label: "Black", value: "#000000" },
  { label: "Yellow", value: "#ffff00" },
  { label: "Light green", value: "#00ff99" },
  { label: "Cyan", value: "#00d9ff" },
  { label: "Pink", value: "#ffb6c1" },
];

export const FONT_FAMILY_OPTIONS: FontOption[] = [
  { label: "Arial", value: "Arial, sans-serif" },
  { label: "Verdana", value: "Verdana, sans-serif" },
  { label: "Georgia", value: "Georgia, serif" },
  { label: "Trebuchet MS", value: "'Trebuchet MS', sans-serif" },
  { label: "Tahoma", value: "Tahoma, sans-serif" },
  { label: "Noto Naskh Arabic", value: "'Noto Naskh Arabic', Tahoma, sans-serif" },
];

export const VOICE_OPTIONS: { label: string; value: GeminiVoiceName; tone: string }[] = [
  { label: "Kore", value: "Kore", tone: "Clear & balanced" },
  { label: "Puck", value: "Puck", tone: "Warm & lively" },
  { label: "Charon", value: "Charon", tone: "Deep & steady" },
  { label: "Fenrir", value: "Fenrir", tone: "Crisp & expressive" },
  { label: "Zephyr", value: "Zephyr", tone: "Soft & calm" },
];
