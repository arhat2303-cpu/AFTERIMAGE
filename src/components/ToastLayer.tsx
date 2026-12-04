import { AlertTriangle, Award, Info, Sparkles } from 'lucide-react';
import { useAppStore } from '@/state/useAppStore';

export function ToastLayer() {
  const toasts = useAppStore((s) => s.toasts);
  const aura = useAppStore((s) => s.auraSubtitle);
  const screen = useAppStore((s) => s.screen);
  const timelineOpen = useAppStore((s) => s.timelineEditorOpen);

  return (
    <>
      <div className="toast-stack" aria-live="polite">
        {toasts.map((t) => (
          <div
            key={t.id}
            className="toast-item"
            style={{
              borderColor:
                t.kind === 'achievement'
                  ? 'var(--gold)'
                  : t.kind === 'warning'
                    ? 'var(--danger)'
                    : t.kind === 'reward'
                      ? 'var(--emerald)'
                      : 'var(--cyan)',
            }}
          >
            {t.kind === 'achievement' ? (
              <Award size={18} color="var(--gold)" />
            ) : t.kind === 'warning' ? (
              <AlertTriangle size={18} color="var(--danger)" />
            ) : t.kind === 'reward' ? (
              <Sparkles size={18} color="var(--emerald)" />
            ) : (
              <Info size={18} color="var(--cyan)" />
            )}
            <div>
              <div style={{ fontSize: '0.82rem', fontWeight: 700 }}>{t.title}</div>
              {t.subtitle && (
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{t.subtitle}</div>
              )}
            </div>
          </div>
        ))}
      </div>

      {aura && screen === 'play' && !timelineOpen && (
        <div className="aura-subtitle" role="status" aria-live="polite">
          <div
            className="mono"
            style={{
              fontSize: '0.68rem',
              letterSpacing: '0.2em',
              color: 'var(--cyan)',
              marginBottom: 3,
            }}
          >
            {aura.speaker} // TRANSMISSION
          </div>
          <div style={{ fontSize: '0.92rem', lineHeight: 1.4 }}>{aura.text}</div>
        </div>
      )}
    </>
  );
}
