/**
 * AFTERIMAGE — TEMPORAL ASSISTANCE SYSTEM
 * Centralized, authoritative assistance catalog (prices, unlock rules, attempt policy).
 *
 * Single source of truth shared by the browser client, the Netlify Functions handler,
 * and the local Node API server. Prices are keyed by assistance tier so future balance
 * passes never require touching UI or gameplay code.
 */

export const ASSISTANCE_CATALOG = Object.freeze({
  /** Charged once to permanently unlock the written chamber-specific hint. */
  hintPrice: 50,
  /** Charged for the interactive golden Guide Echo demonstration (full price). */
  guidePrice: 150,
  /**
   * When a chamber already owns the 50 GC hint, only this additional amount is charged
   * for the Echo Guide upgrade (naturally equals guidePrice - hintPrice).
   */
  guideUpgradeFromHintPrice: 100,
  /** Charged once to bypass a chamber (marks it bypassed, never completed). */
  bypassPrice: 350,
  /**
   * Genuine unsuccessful attempts required before Temporal Assistance unlocks.
   * Ordinary 60-second loop resets never count — see `evaluateChamberAttempt`.
   */
  attemptsToUnlock: 5,
  /**
   * A fresh full chamber attempt (restart from loop 01) must contain at least one
   * recorded Afterimage and this much accumulated play time to count as genuine.
   * Blocks repeatedly mashing Restart to farm assistance unlocks.
   */
  minAttemptTicksForCredit: 210,
  minAttemptAfterimagesForCredit: 1,
});

export type AssistanceProductId = 'hint' | 'guide' | 'bypass';

export const ASSISTANCE_PRODUCTS: ReadonlyArray<{
  id: AssistanceProductId;
  label: string;
  icon: string;
  blurb: string;
}> = Object.freeze([
  {
    id: 'hint',
    label: 'Temporal Hint',
    icon: 'sparkles',
    blurb: 'A precise chamber-specific pointer toward the mechanic that matters.',
  },
  {
    id: 'guide',
    label: 'Echo Guide',
    icon: 'film',
    blurb: 'A staged golden hologram walkthrough of a verified solution.',
  },
  {
    id: 'bypass',
    label: 'Temporal Bypass',
    icon: 'fast-forward',
    blurb: 'Skip this chamber and unlock the next one. Never counts as a completion.',
  },
]);

export const BYPASS_CONFIRMATION_COPY =
  'Bypass this chamber and unlock the next one? You can return and complete this chamber whenever you want.';

export const BYPASS_CONSEQUENCES: readonly string[] = Object.freeze([
  'This chamber is marked BYPASSED — not completed.',
  'No completion stars, first-clear GlitchCoins, XP, or leaderboard record are awarded.',
  'The next chamber unlocks immediately and campaign progression continues.',
  'You keep permanent access to this chamber and earn full legitimate rewards the moment you genuinely clear it.',
  'Exclusive chapter mastery rewards still require a genuine clear of every required chamber.',
]);

/** Effective additional GlitchCoin price for an assistance purchase, with hint→guide credit. */
export function getAssistancePrice(
  product: AssistanceProductId,
  purchases: { hintOwned: boolean; guideOwned: boolean } = {
    hintOwned: false,
    guideOwned: false,
  }
): number {
  switch (product) {
    case 'hint':
      return ASSISTANCE_CATALOG.hintPrice;
    case 'guide':
      if (purchases.guideOwned) return 0;
      return purchases.hintOwned
        ? ASSISTANCE_CATALOG.guideUpgradeFromHintPrice
        : ASSISTANCE_CATALOG.guidePrice;
    case 'bypass':
      return ASSISTANCE_CATALOG.bypassPrice;
  }
}
