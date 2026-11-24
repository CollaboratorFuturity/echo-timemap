import type { Ref } from "react";
import { Mark, Moon, Sun } from "./Icons";

/** The header: brand, the collection in numbers, and the actions. */
export default function Header({ sites, institutions, dark, sideOpen, helpOpen, askRef, helpRef, onToggleSide, onToggleTheme, onToggleHelp, onAsk }: {
  sites: number;
  institutions: number;
  dark: boolean;
  sideOpen: boolean;
  helpOpen: boolean;
  askRef: Ref<HTMLButtonElement>;
  helpRef: Ref<HTMLButtonElement>;
  onToggleSide: () => void;
  onToggleTheme: () => void;
  onToggleHelp: () => void;
  onAsk: () => void;
}) {
  return (
    <header className="hdr">
      <div className="hbrand">
        <button className="sidebtn" type="button" onClick={onToggleSide} aria-controls="tm-side" aria-expanded={sideOpen} aria-label={sideOpen ? "Hide the side menu" : "Show the side menu"}>
          <i /><i /><i />
        </button>
        <div className="logo">
          <Mark />
          <div>
            <h1><span className="sr">5D </span>TimeMap</h1>
            <small>Immersive ECHO · Creative Europe</small>
          </div>
        </div>
      </div>
      <div className="hdata">
        <span className="hlab">The collection</span>
        <div className="stats">
          <div className="st"><b>{sites}</b><span>sites</span></div>
          <div className="st"><b>{institutions}</b><span>institutions</span></div>
          <div className="st"><span>real coordinates</span></div>
        </div>
      </div>
      <div className="hact">
        <button className="iconbtn" type="button" onClick={onToggleTheme} aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}>
          {dark ? <Sun /> : <Moon />}
        </button>
        <button className="iconbtn" type="button" ref={helpRef} onClick={onToggleHelp} aria-expanded={helpOpen} aria-label="How to read this map">?</button>
        <button className="btn go" type="button" ref={askRef} onClick={onAsk} aria-haspopup="dialog">Ask for a journey</button>
      </div>
    </header>
  );
}
