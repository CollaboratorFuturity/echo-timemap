// The fonts echoimmersive.eu uses, self-hosted through Fontsource (see main.tsx).
export const FONT_UI = "'Montserrat',sans-serif"; // titles, buttons, chips, labels, inputs
export const FONT_BODY = "'Roboto',sans-serif"; // running text

// The map's theme tokens (THEMES in TimeMap.jsx) that the panel components read.
export interface PanelTheme {
  text: string;
  body: string;
  strong: string;
  muted: string;
  border: string;
  border2: string;
  border3: string;
  barBg: string;
  btnBg: string;
  inputBg: string;
  inputBorder: string;
  popover: string;
  accent: string;
  accentDim: string;
  accentBg: string;
}
