import { Award, CheckCircle2, Coins, Layers, Loader2, Shield, Sparkles, Star } from 'lucide-react';
import { useAccountStore } from '@/state/useAccountStore';

export function GuestMigrationModal() {
  const prompt = useAccountStore((s) => s.migrationPrompt);
  const busy = useAccountStore((s) => s.migrationBusy);
  const user = useAccountStore((s) => s.user);
  const confirm = useAccountStore((s) => s.confirmGuestMigration);
  const dismiss = useAccountStore((s) => s.dismissMigrationPrompt);

  if (!prompt || !user) return null;
  const { preview } = prompt;

  return (
    <div className="modal-backdrop gw-modal-backdrop" role="presentation">
      <div
        className="glass-panel gw-migration-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="gw-mig-title"
        data-testid="guest-migration-modal"
      >
        <div className="tag" style={{ marginBottom: 10 }}>
          <Shield size={11} /> PRESERVE LOCAL PROGRESS
        </div>
        <h2 id="gw-mig-title" className="gw-mig-title">
          Transfer Guest Progress?
        </h2>
        <p className="gw-mig-desc">
          We found locally saved AFTERIMAGE progress on this device. Would you like to transfer
          eligible chambers, rewards, and GlitchCoins into{' '}
          <strong>{user.displayName}</strong>&apos;s GlitchWorks Account?
        </p>

        <div className="gw-mig-grid">
          <div className="gw-mig-item">
            <Layers size={15} className="gw-mig-icon" />
            <span className="gw-mig-val mono">+{preview.newChambers}</span>
            <span className="gw-mig-lbl">Chambers</span>
          </div>
          <div className="gw-mig-item">
            <Star size={15} className="gw-mig-icon" />
            <span className="gw-mig-val mono">+{preview.newStars}</span>
            <span className="gw-mig-lbl">Stars</span>
          </div>
          <div className="gw-mig-item">
            <Award size={15} className="gw-mig-icon" />
            <span className="gw-mig-val mono">+{preview.newAchievements}</span>
            <span className="gw-mig-lbl">Achievements</span>
          </div>
          <div className="gw-mig-item">
            <Sparkles size={15} className="gw-mig-icon" />
            <span className="gw-mig-val mono">+{preview.newCosmetics}</span>
            <span className="gw-mig-lbl">Cosmetics</span>
          </div>
        </div>

        <div className="gw-mig-coins">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Coins size={16} color="#FBBF24" />
            <span>Eligible GlitchCoins to transfer</span>
          </div>
          <strong className="mono" style={{ color: '#FBBF24', fontSize: '1rem' }}>
            +{preview.estimatedEligibleCoins.toLocaleString()} GC
          </strong>
        </div>

        <div className="gw-mig-safety">
          <CheckCircle2 size={14} />
          <span>
            Duplicate rewards and repeated currency imports are automatically blocked on the
            server.
            {preview.alreadyCoveredItems > 0
              ? ` (${preview.alreadyCoveredItems} already-unlocked items skipped.)`
              : ''}{' '}
            Your local guest save will never be deleted.
          </span>
        </div>

        <div className="gw-mig-actions">
          <button
            type="button"
            className="gw-submit-btn"
            onClick={() => void confirm()}
            disabled={busy}
            data-testid="btn-confirm-migration"
          >
            {busy ? <Loader2 size={15} className="gw-spin" /> : null}
            <span>{busy ? 'TRANSFERRING...' : 'TRANSFER LOCAL PROGRESS'}</span>
          </button>
          <button
            type="button"
            className="gw-guest-btn"
            onClick={dismiss}
            disabled={busy}
            data-testid="btn-skip-migration"
          >
            Keep separate for now
          </button>
        </div>
      </div>
    </div>
  );
}
