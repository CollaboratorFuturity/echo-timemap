export type Theme = "light" | "dark";

// Written only when the visitor uses the toggle. The earlier "tm-theme" key was written on
// every visit, so a "light" stored there says nothing about what the visitor chose.
const KEY = "tm-theme-choice";

/** The visitor's choice, else dark. */
export function storedTheme(): Theme {
  try {
    return localStorage.getItem(KEY) === "light" ? "light" : "dark";
  } catch {
    return "dark"; // storage unavailable
  }
}

export function storeTheme(theme: Theme): void {
  try { localStorage.setItem(KEY, theme); } catch { /* storage unavailable */ }
}
