"use client";

import { useCallback, useEffect, useState } from "react";
import { GlassIcon, MoonOutlineIcon, SunIcon } from "./icons";

export type ThemePref = "dark" | "light" | "system";
export type Appearance = { theme: ThemePref; glass: boolean };

const THEME_KEY = "slumberops.theme";
const GLASS_KEY = "slumberops.glass";
const EVENT = "slumberops:appearance";

/**
 * Runs before first paint (inlined in <head>) so the page never flashes the wrong theme.
 * `?theme=light|dark&glass=1` in the URL wins once, which also makes screenshots reproducible.
 */
export const APPEARANCE_INIT = `(function(){try{var q=new URLSearchParams(location.search),t=q.get("theme")||localStorage.getItem("${THEME_KEY}")||"dark",g=q.get("glass")||localStorage.getItem("${GLASS_KEY}")||"0";if(t==="system")t=matchMedia("(prefers-color-scheme: light)").matches?"light":"dark";var d=document.documentElement;d.dataset.theme=t;d.dataset.glass=(g==="1"||g==="on")?"on":"off";}catch(e){}})();`;

function resolve(theme: ThemePref) {
  if (theme !== "system") return theme;
  return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

function apply(a: Appearance) {
  const d = document.documentElement;
  d.dataset.theme = resolve(a.theme);
  d.dataset.glass = a.glass ? "on" : "off";
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", d.dataset.theme === "light" ? "#f4f5fa" : "#0f1526");
}

function read(): Appearance {
  try {
    const q = new URLSearchParams(window.location.search);
    const theme = (q.get("theme") ?? localStorage.getItem(THEME_KEY) ?? "dark") as ThemePref;
    const g = q.get("glass") ?? localStorage.getItem(GLASS_KEY) ?? "0";
    return { theme: ["dark", "light", "system"].includes(theme) ? theme : "dark", glass: g === "1" || g === "on" };
  } catch {
    return { theme: "dark", glass: false };
  }
}

export function useAppearance() {
  const [appearance, setState] = useState<Appearance>({ theme: "dark", glass: false });
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sync with what the head script applied
    setState(read());
    const onChange = (e: Event) => setState((e as CustomEvent<Appearance>).detail);
    window.addEventListener(EVENT, onChange);
    const mq = window.matchMedia("(prefers-color-scheme: light)");
    const onSystem = () => read().theme === "system" && apply(read());
    mq.addEventListener("change", onSystem);
    return () => {
      window.removeEventListener(EVENT, onChange);
      mq.removeEventListener("change", onSystem);
    };
  }, []);
  const update = useCallback((patch: Partial<Appearance>) => {
    const next = { ...read(), ...patch };
    try {
      localStorage.setItem(THEME_KEY, next.theme);
      localStorage.setItem(GLASS_KEY, next.glass ? "1" : "0");
    } catch {
      /* storage blocked: still apply for this page */
    }
    apply(next);
    window.dispatchEvent(new CustomEvent(EVENT, { detail: next }));
  }, []);
  return { appearance, update };
}

/** Compact header controls: theme toggle + glass toggle, both real buttons with pressed state. */
export function AppearanceToggle() {
  const { appearance, update } = useAppearance();
  const isLight = appearance.theme === "light" || (appearance.theme === "system" && typeof window !== "undefined" && resolve("system") === "light");
  return (
    <div className="flex items-center gap-1">
      <button
        type="button"
        onClick={() => update({ theme: isLight ? "dark" : "light" })}
        className="btn-ghost px-2"
        aria-label={isLight ? "Switch to dark mode" : "Switch to light mode"}
        title={isLight ? "Dark mode" : "Light mode"}
      >
        {isLight ? <MoonOutlineIcon width={17} height={17} /> : <SunIcon width={17} height={17} />}
      </button>
      <button
        type="button"
        onClick={() => update({ glass: !appearance.glass })}
        aria-pressed={appearance.glass}
        className={`btn-ghost px-2 ${appearance.glass ? "text-accent" : ""}`}
        aria-label="Liquid glass style"
        title={appearance.glass ? "Turn off liquid glass" : "Turn on liquid glass"}
      >
        <GlassIcon width={17} height={17} />
      </button>
    </div>
  );
}
