import type { FixtureFile, PresetScenario } from "./types";
import { brokenLinks } from "./fixtures/broken-links";
import { accessibility } from "./fixtures/accessibility";
import { apiResilience } from "./fixtures/api-resilience";

export const PRESETS: PresetScenario[] = [brokenLinks, accessibility, apiResilience];

export function getPreset(id: string): PresetScenario | undefined {
  return PRESETS.find((p) => p.id === id);
}

/** The fixture with the deterministic patch applied (unchanged files carried over). */
export function applyPatch(base: FixtureFile[], patch: FixtureFile[]): FixtureFile[] {
  const byPath = new Map(base.map((f) => [f.path, f.content]));
  for (const f of patch) byPath.set(f.path, f.content);
  return [...byPath.entries()].map(([path, content]) => ({ path, content }));
}

/** Public, client-safe summary (no file bodies). */
export function presetSummaries() {
  return PRESETS.map(({ id, title, emoji, tagline, category, priority, backlogItems }) => ({
    id,
    title,
    emoji,
    tagline,
    category,
    priority,
    backlogItems,
  }));
}
