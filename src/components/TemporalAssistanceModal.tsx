import { useEffect, useMemo } from 'react';
import {
  ArrowRight,
  Coins,
  FastForward,
  Film,
  Lightbulb,
  Lock,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import {
  ASSISTANCE_CATALOG,
  BYPASS_CONFIRMATION_COPY,
  BYPASS_CONSEQUENCES,
  getAssistancePrice,
  type AssistanceProductId,
} from '@/data/assistanceCatalog';
import { getChamberHint } from '@/game/assistance/guideRegistry';
import { useAppStore } from '@/state/useAppStore';
import { useState } from 'react';

/**
 * TEMPORAL ASSISTANCE — premium futuristic assistance popup.
 *
 * Renders four options (Temporal Hint, Echo Guide, Temporal Bypass, Continue Trying) with
 * live GC balance, exact additional costs (including the 50 GC hint→guide credit), an
 * unobtrusive free objective reminder and an accessibility note. Dismissible, re-openable
 * from the pause menu, and never auto-nagging.
 */
export function TemporalAssistanceModal() {
  const open = useAppStore((s) => s.assistanceOpen);
  const close = useAppStore((s) => s.closeAssistance);
  const save = useAppStore((s) => s.save);
  const level = useAppStore((s) => s.activeLevel);
  const buyAssistance = useAppStore((s) => s.buyAssistance);
  const openEchoGuide = useAppStore((s) => s.openEchoGuide);
  const setObjectivesOpen = useAppStore((s) => s.setObjectivesOpen);
  const setPaused = useAppStore((s) => s.setPaused);
  const pushToast = useAppStore((s) => s.pushToast);
  const reducedMotion = useAppStore((s) => s.settings.reducedMotion);

  const [confirmBypass, setConfirmBypass] = useState(false);

  useEffect(() => {
    if (!open) setConfirmBypass(false);
  }, [open]);

  // Esc closes the panel (matches the existing modal stack behaviour).
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        close();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, close]);

  const state = useMemo(() => {
    const assist = save.chamberAssistance?.[level.id] ?? {};
    const progress = save.levelProgress[level.id];
    const attempts = progress?.attempts ?? 0;
    const unlocked = Boolean(progress?.assistanceUnlocked) || attempts >= ASSISTANCE_CATALOG.attemptsToUnlock;
    const hintOwned = Boolean(assist.hintOwned);
    const guideOwned = Boolean(assist.guideOwned);
    const bypassed = Boolean(progress?.bypassed);
    const completed = Boolean(progress?.completed);
    return {
      attempts,
      unlocked,
      attemptsRemaining: Math.max(0, ASSISTANCE_CATALOG.attemptsToUnlock - attempts),
      hintOwned,
      guideOwned,
      bypassed,
      completed,
      hintPrice: getAssistancePrice('hint', { hintOwned, guideOwned }),
      guidePrice: getAssistancePrice('guide', { hintOwned, guideOwned }),
      bypassPrice: getAssistancePrice('bypass', { hintOwned, guideOwned }),
      hintCredit: hintOwned ? ASSISTANCE_CATALOG.hintPrice : 0,
    };
  }, [save, level.id]);

  const hint = getChamberHint(level.id);
  if (!open) return null;

  const canAfford = (cost: number) => save.glitchCoins >= cost;
  const affordable = (cost: number) => (cost === 0 ? true : canAfford(cost));
  const priceLabel = (cost: number, owned: boolean) => {
    if (owned) return 'OWNED';
    if (cost === 0) return 'FREE';
    return `${cost} GC`;
  };

  const handleBuy = (product: AssistanceProductId) => {
    const res = buyAssistance(product, level.id);
    if (res?.ok && product === 'bypass') setConfirmBypass(false);
  };

  const handleGuide = () => {
    if (state.guideOwned) {
      openEchoGuide(level.id);
      return;
    }
    const res = buyAssistance('guide', level.id);
    if (res?.ok) openEchoGuide(level.id);
  };

  const revealObjectiveReminder = () => {
    close();
    setPaused(false);
    setObjectivesOpen(true);
    pushToast({
      kind: 'info',
      title: 'Free Objective Reminder',
      subtitle: level.objective,
    });
  };

  return (
    <div
      className="modal-backdrop assistance-backdrop"
      data-testid="assistance-modal"
      style={{
        backdropFilter: 'blur(14px) saturate(125%)',
        background:
          'radial-gradient(circle at 50% 18%, rgba(139,92,246,0.20), rgba(6,10,20,0.86) 62%)',
      }}
    >
      <div
        className={`glass-panel assistance-card ${reducedMotion ? 'assistance-reduced-motion' : ''}`}
        style={{
          maxWidth: 660,
          width: 'min(94vw, 660px)',
          padding: '26px 26px 20px',
          borderColor: 'rgba(139,92,246,0.55)',
          boxShadow: '0 0 70px rgba(139,92,246,0.28), 0 24px 60px rgba(0,0,0,0.55)',
          maxHeight: '92vh',
          overflowY: 'auto',
        }}
        role="dialog"
        aria-modal="true"
        aria-labelledby="assistance-title"
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            gap: 12,
          }}
        >
          <div>
            <span className="tag" style={{ borderColor: 'rgba(139,92,246,0.6)', color: '#C4B5FD' }}>
              <Sparkles size={12} /> TEMPORAL ASSISTANCE
            </span>
            <h2
              id="assistance-title"
              style={{ margin: '12px 0 6px', fontSize: '1.55rem', letterSpacing: '0.01em' }}
            >
              Even the greatest timeline architects need assistance.
            </h2>
            <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-muted)' }}>
              {level.name} · {level.subtitle}
            </p>
          </div>
          <button
            className="btn btn-ghost btn-icon"
            onClick={close}
            aria-label="Close Temporal Assistance"
            data-testid="assistance-close"
          >
            <X size={18} />
          </button>
        </div>

        <div
          style={{
            display: 'flex',
            gap: 10,
            flexWrap: 'wrap',
            margin: '16px 0 4px',
            alignItems: 'center',
          }}
        >
          <span className="glass-pill" style={{ padding: '6px 12px', fontSize: '0.8rem' }}>
            <Coins size={14} /> {save.glitchCoins} GlitchCoins
          </span>
          <span className="glass-pill" style={{ padding: '6px 12px', fontSize: '0.8rem' }}>
            Attempts: {Math.min(state.attempts, ASSISTANCE_CATALOG.attemptsToUnlock)}/
            {ASSISTANCE_CATALOG.attemptsToUnlock}
          </span>
          {state.bypassed && (
            <span
              className="glass-pill"
              style={{ padding: '6px 12px', fontSize: '0.8rem', color: '#C4B5FD' }}
            >
              <FastForward size={14} /> BYPASSED
            </span>
          )}
          {state.completed && (
            <span
              className="glass-pill"
              style={{ padding: '6px 12px', fontSize: '0.8rem', color: 'var(--emerald)' }}
            >
              <ShieldCheck size={14} /> COMPLETED
            </span>
          )}
        </div>

        {!state.unlocked && !state.completed && (
          <div
            className="glass-pill"
            style={{ padding: '10px 14px', margin: '12px 0', fontSize: '0.82rem', lineHeight: 1.45 }}
            data-testid="assistance-locked-notice"
          >
            <Lock size={14} /> Temporal Assistance unlocks after{' '}
            {ASSISTANCE_CATALOG.attemptsToUnlock} genuine unsuccessful attempts.{' '}
            {state.attemptsRemaining > 0
              ? `${state.attemptsRemaining} more to go — loop resets never count.`
              : ''}
          </div>
        )}

        <div style={{ display: 'grid', gap: 12, marginTop: 16 }}>
          {/* ---- 1. TEMPORAL HINT ---- */}
          <AssistanceOption
            icon={<Lightbulb size={20} />}
            accent="#22D3EE"
            title="Temporal Hint"
            priceLabel={priceLabel(state.hintPrice, state.hintOwned)}
            disabled={!state.unlocked || state.completed}
            owned={state.hintOwned}
            affordable={affordable(state.hintPrice)}
            ariaLabel="Temporal Hint"
            onAction={() => handleBuy('hint')}
            actionLabel={state.hintOwned ? 'Read Hint' : `Unlock · ${state.hintPrice} GC`}
            description="A chamber-specific pointer toward the mechanic you're missing. Yours permanently."
            testId="assistance-option-hint"
          />
          {state.hintOwned && hint && (
            <div
              className="glass-panel"
              data-testid="assistance-hint-text"
              style={{
                padding: '14px 16px',
                borderColor: 'rgba(34,211,238,0.45)',
                fontSize: '0.86rem',
                lineHeight: 1.55,
                marginTop: -4,
              }}
            >
              <strong style={{ color: '#67E8F9' }}>Hint:</strong> {hint.hint}
              <div style={{ marginTop: 8, color: 'var(--text-muted)', fontSize: '0.8rem' }}>
                {hint.followUpHint}
              </div>
              {hint.highlightIds.length > 0 && (
                <div style={{ marginTop: 8, fontSize: '0.75rem', color: '#67E8F9' }}>
                  Highlighted in-world: {hint.highlightIds.join(' · ')}
                </div>
              )}
            </div>
          )}

          {/* ---- 2. ECHO GUIDE ---- */}
          <AssistanceOption
            icon={<Film size={20} />}
            accent="#F5C451"
            title="Echo Guide"
            priceLabel={priceLabel(state.guidePrice, state.guideOwned)}
            disabled={!state.unlocked && !state.guideOwned}
            owned={state.guideOwned}
            affordable={affordable(state.guidePrice)}
            ariaLabel="Echo Guide"
            onAction={handleGuide}
            actionLabel={
              state.guideOwned
                ? 'Watch Guide'
                : `Unlock · ${state.guidePrice} GC${state.hintCredit > 0 ? ' (hint credit applied)' : ''}`
            }
            description="A golden holographic Guide Echo plays a verified solution step by step. Never auto-completes the chamber."
            testId="assistance-option-guide"
            badge={state.hintOwned && !state.guideOwned ? '−50 GC hint credit' : undefined}
          />

          {/* ---- 3. TEMPORAL BYPASS ---- */}
          {!state.bypassed && !state.completed && (
            <AssistanceOption
              icon={<FastForward size={20} />}
              accent="#8B5CF6"
              title="Temporal Bypass"
              priceLabel={priceLabel(state.bypassPrice, state.bypassed)}
              disabled={!state.unlocked}
              owned={state.bypassed}
              affordable={affordable(state.bypassPrice)}
              ariaLabel="Temporal Bypass"
              onAction={() => setConfirmBypass(true)}
              actionLabel={`Bypass Chamber · ${state.bypassPrice} GC`}
              description="Unlock the next chamber immediately. Bypassed chambers are never counted as completed."
              testId="assistance-option-bypass"
            />
          )}

          {/* ---- 4. CONTINUE TRYING ---- */}
          <button
            className="btn btn-secondary"
            data-testid="assistance-option-continue"
            onClick={close}
            style={{ justifyContent: 'center', padding: '12px 16px' }}
          >
            Continue Trying <ArrowRight size={16} />
          </button>
        </div>

        {/* Insufficient balance explanation — never blocks play */}
        {state.unlocked && !canAfford(ASSISTANCE_CATALOG.bypassPrice) && (
          <p
            data-testid="assistance-balance-note"
            style={{ margin: '14px 0 0', fontSize: '0.78rem', color: 'var(--text-muted)' }}
          >
            You have {save.glitchCoins} GC. Hints start at {ASSISTANCE_CATALOG.hintPrice} GC, the
            Echo Guide at {ASSISTANCE_CATALOG.guideUpgradeFromHintPrice}–
            {ASSISTANCE_CATALOG.guidePrice} GC, and a Temporal Bypass at{' '}
            {ASSISTANCE_CATALOG.bypassPrice} GC. GlitchCoins are earned by playing: no real money,
            no ads, no waiting.
          </p>
        )}

        {/* Free accessibility help — always available regardless of balance */}
        <div
          style={{
            marginTop: 18,
            paddingTop: 14,
            borderTop: '1px solid rgba(255,255,255,0.08)',
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
          }}
        >
          <button
            className="btn btn-ghost btn-sm"
            data-testid="assistance-free-objective"
            onClick={revealObjectiveReminder}
            style={{ justifyContent: 'flex-start', textAlign: 'left' }}
          >
            <Lightbulb size={14} /> Free objective reminder — always available, no GlitchCoins
            needed
          </button>
          <p style={{ margin: 0, fontSize: '0.74rem', color: 'var(--text-muted)', lineHeight: 1.5 }}>
            Accessibility: reduced-motion and colour-blind friendly cues are honoured throughout
            this panel and the Echo Guide. Assistance is optional and never required to progress.
          </p>
        </div>
      </div>

      {/* ---- BYPASS CONFIRMATION ---- */}
      {confirmBypass && (
        <div
          className="modal-backdrop"
          data-testid="bypass-confirm-modal"
          style={{ background: 'rgba(4,6,14,0.72)' }}
        >
          <div
            className="glass-panel modal-card"
            style={{ maxWidth: 460, borderColor: 'rgba(139,92,246,0.6)', textAlign: 'center' }}
          >
            <span className="tag" style={{ borderColor: 'rgba(139,92,246,0.6)', color: '#C4B5FD' }}>
              <FastForward size={12} /> TEMPORAL BYPASS
            </span>
            <h3 style={{ margin: '12px 0 10px', fontSize: '1.2rem' }}>{BYPASS_CONFIRMATION_COPY}</h3>
            <ul
              style={{
                textAlign: 'left',
                margin: '0 0 18px',
                paddingLeft: 18,
                fontSize: '0.8rem',
                color: 'var(--text-muted)',
                lineHeight: 1.6,
              }}
            >
              {BYPASS_CONSEQUENCES.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <button
                className="btn btn-primary"
                data-testid="bypass-confirm"
                disabled={!affordable(state.bypassPrice)}
                onClick={() => handleBuy('bypass')}
              >
                <FastForward size={16} /> Confirm Bypass · {state.bypassPrice} GC
              </button>
              <button
                className="btn btn-secondary"
                data-testid="bypass-cancel"
                onClick={() => setConfirmBypass(false)}
              >
                Keep Trying
              </button>
            </div>
            {!affordable(state.bypassPrice) && (
              <p style={{ margin: '12px 0 0', fontSize: '0.78rem', color: 'var(--amber)' }}>
                You need {state.bypassPrice} GC and have {save.glitchCoins}. Earn more by clearing
                chambers, Daily Loops, or achievements.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

interface OptionProps {
  icon: React.ReactNode;
  accent: string;
  title: string;
  description: string;
  priceLabel: string;
  actionLabel: string;
  onAction: () => void;
  disabled: boolean;
  owned: boolean;
  affordable: boolean;
  ariaLabel: string;
  testId: string;
  badge?: string;
}

function AssistanceOption({
  icon,
  accent,
  title,
  description,
  priceLabel,
  actionLabel,
  onAction,
  disabled,
  owned,
  affordable,
  ariaLabel,
  testId,
  badge,
}: OptionProps) {
  return (
    <div
      className="glass-panel"
      data-testid={testId}
      style={{
        padding: '14px 16px',
        borderColor: owned ? 'rgba(52,211,153,0.45)' : `${accent}55`,
        display: 'flex',
        gap: 14,
        alignItems: 'center',
        opacity: disabled && !owned ? 0.55 : 1,
        transition: 'border-color 180ms ease, transform 180ms ease',
      }}
    >
      <div
        style={{
          width: 42,
          height: 42,
          borderRadius: 12,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: accent,
          background: `${accent}1f`,
          border: `1px solid ${accent}55`,
          flexShrink: 0,
        }}
      >
        {icon}
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <strong style={{ fontSize: '0.95rem' }}>{title}</strong>
          <span
            className="tag"
            style={{
              fontSize: '0.66rem',
              padding: '2px 8px',
              borderColor: owned ? 'rgba(52,211,153,0.5)' : `${accent}66`,
              color: owned ? 'var(--emerald)' : accent,
            }}
          >
            {priceLabel}
          </span>
          {badge && (
            <span
              className="tag"
              style={{ fontSize: '0.62rem', padding: '2px 8px', color: '#FDE68A' }}
            >
              {badge}
            </span>
          )}
        </div>
        <p
          style={{
            margin: '4px 0 0',
            fontSize: '0.78rem',
            color: 'var(--text-muted)',
            lineHeight: 1.45,
          }}
        >
          {description}
        </p>
      </div>
      <button
        className={`btn ${owned ? 'btn-secondary' : 'btn-primary'} btn-sm`}
        onClick={onAction}
        disabled={disabled || (!owned && !affordable)}
        aria-label={ariaLabel}
        data-testid={`${testId}-action`}
        style={{ flexShrink: 0, whiteSpace: 'nowrap' }}
      >
        {actionLabel}
      </button>
    </div>
  );
}
