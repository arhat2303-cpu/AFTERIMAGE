import { useEffect, useState } from 'react';
import { Coins, Sparkles } from 'lucide-react';
import { ASSISTANCE_CATALOG } from '@/data/assistanceCatalog';
import { useAppStore } from '@/state/useAppStore';

/**
 * Subtle Temporal Assistance attempt indicator.
 *
 * Design intent: a whisper, not a nag. It appears only for campaign chambers, only once at
 * least one genuine attempt is recorded, never covers gameplay, and fades into the HUD.
 * Before the unlock it shows "Attempts n/5"; after the unlock it becomes a single
 * "Assistance available" affordance that opens the panel.
 */
export function TemporalAssistancePill() {
  const level = useAppStore((s) => s.activeLevel);
  const mode = useAppStore((s) => s.activeMode);
  const progress = useAppStore((s) => s.save.levelProgress[level.id]);
  const openAssistance = useAppStore((s) => s.openAssistance);
  const assistanceOpen = useAppStore((s) => s.assistanceOpen);
  const [flash, setFlash] = useState(false);

  const attempts = progress?.attempts ?? 0;
  const unlocked = Boolean(progress?.assistanceUnlocked) || attempts >= ASSISTANCE_CATALOG.attemptsToUnlock;
  const completed = Boolean(progress?.completed);
  const bypassed = Boolean(progress?.bypassed);

  useEffect(() => {
    if (attempts <= 0) return;
    setFlash(true);
    const t = window.setTimeout(() => setFlash(false), 900);
    return () => window.clearTimeout(t);
  }, [attempts]);

  const eligibleMode =
    mode === 'campaign' && !level.isCustom && !level.isDaily && !level.isSandbox && !level.isInfiniteFactory;
  if (!eligibleMode) return null;
  if (attempts <= 0 && !unlocked) return null;
  if (assistanceOpen) return null;

  const label = completed
    ? 'COMPLETED'
    : unlocked
      ? 'ASSISTANCE AVAILABLE'
      : `ATTEMPTS ${Math.min(attempts, ASSISTANCE_CATALOG.attemptsToUnlock)}/${ASSISTANCE_CATALOG.attemptsToUnlock}`;

  return (
    <button
      className="glass-pill"
      data-testid="assistance-attempt-pill"
      onClick={() => openAssistance()}
      title={
        unlocked
          ? 'Temporal Assistance is available — open hints, the Echo Guide or a Bypass.'
          : `Genuine unsuccessful attempts: ${attempts}. Loop resets never count.`
      }
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 6,
        fontSize: '0.66rem',
        letterSpacing: '0.06em',
        padding: '4px 9px',
        opacity: flash ? 1 : 0.72,
        borderColor: unlocked ? 'rgba(139,92,246,0.55)' : 'rgba(255,255,255,0.12)',
        color: unlocked ? '#C4B5FD' : 'var(--text-muted)',
        transition: 'opacity 260ms ease, border-color 260ms ease',
      }}
      aria-label={label}
    >
      {unlocked ? <Sparkles size={11} /> : <Coins size={11} />}
      {label}
      {bypassed && (
        <span style={{ color: '#C4B5FD', fontWeight: 600 }}>· BYPASSED</span>
      )}
    </button>
  );
}
