import { ASSISTANCE_CATALOG } from '@/data/assistanceCatalog';
import { CHAMBER_HINTS, CHAMBER_SOLUTIONS, type ChamberHintEntry } from '@/data/guideSolutions';
import {
  setGuideSupportLookup,
  type GuideSupportLookup,
} from '@/game/assistance/assistanceEngine';
import { buildGuideDemonstration, type GuideDemonstrationData } from '@/game/assistance/solutionPlanner';
import { getCampaignLevelById } from '@/game/levels/campaignLevels';

/**
 * AFTERIMAGE — ECHO GUIDE SOLUTION REGISTRY
 *
 * The single published source of truth for "which chamber ships a verified guide".
 * Only chambers with BOTH a written Temporal Hint and an executable solution plan are
 * purchasable. Demonstrations are built lazily (and cached) from the plan, which is
 * itself re-verified at build/test time by `tests/unit/temporalAssistance.test.ts`.
 */

export const VERIFIED_GUIDE_LEVEL_IDS: string[] = Object.keys(CHAMBER_SOLUTIONS).filter(
  (levelId) => Boolean(CHAMBER_HINTS[levelId]) && Boolean(getCampaignLevelById(levelId))
);

const verifiedSet = new Set(VERIFIED_GUIDE_LEVEL_IDS);

export function hasVerifiedGuide(levelId: string): boolean {
  return verifiedSet.has(levelId);
}

// Publish the verified set to the pure assistance engine (used for entitlement gating).
setGuideSupportLookup(hasVerifiedGuide satisfies GuideSupportLookup);

const demoCache = new Map<string, GuideDemonstrationData>();
const failed = new Map<string, string>();

/**
 * Returns the cached, verified demonstration for a chamber.
 * Returns null (and records the reason) if the chamber has no verified solution — the UI
 * then refuses to sell or open the Echo Guide for that chamber.
 */
export function getGuideDemonstration(levelId: string): GuideDemonstrationData | null {
  if (!hasVerifiedGuide(levelId)) return null;
  const cached = demoCache.get(levelId);
  if (cached) return cached;
  if (failed.has(levelId)) return null;
  const level = getCampaignLevelById(levelId);
  if (!level) return null;
  try {
    const demo = buildGuideDemonstration(level, CHAMBER_SOLUTIONS[levelId]);
    demoCache.set(levelId, demo);
    return demo;
  } catch (err) {
    failed.set(levelId, err instanceof Error ? err.message : String(err));
    return null;
  }
}

export function getChamberHint(levelId: string): ChamberHintEntry | null {
  return CHAMBER_HINTS[levelId] ?? null;
}

export interface GuideCatalogEntry {
  levelId: string;
  name: string;
  subtitle: string;
  hint: string;
  followUpHint: string;
  highlightIds: string[];
  stages: number;
  timelinesUsed: number;
  durationTicks: number;
  /** Prices are always derived from the centralized catalog, never hardcoded per chamber. */
  prices: { hint: number; guide: number; guideUpgrade: number; bypass: number };
}

export function listVerifiedGuides(): GuideCatalogEntry[] {
  const out: GuideCatalogEntry[] = [];
  for (const levelId of VERIFIED_GUIDE_LEVEL_IDS) {
    const level = getCampaignLevelById(levelId);
    const hint = CHAMBER_HINTS[levelId];
    const demo = getGuideDemonstration(levelId);
    if (!level || !hint || !demo) continue;
    out.push({
      levelId,
      name: level.name,
      subtitle: level.subtitle,
      hint: hint.hint,
      followUpHint: hint.followUpHint,
      highlightIds: [...hint.highlightIds],
      stages: demo.stages.length,
      timelinesUsed: demo.timelinesUsed,
      durationTicks: demo.durationTicks,
      prices: {
        hint: ASSISTANCE_CATALOG.hintPrice,
        guide: ASSISTANCE_CATALOG.guidePrice,
        guideUpgrade: ASSISTANCE_CATALOG.guideUpgradeFromHintPrice,
        bypass: ASSISTANCE_CATALOG.bypassPrice,
      },
    });
  }
  return out;
}

/** Test-only: drops the caches so a fresh verification pass can rebuild everything. */
export function resetGuideRegistryCache(): void {
  demoCache.clear();
  failed.clear();
}
