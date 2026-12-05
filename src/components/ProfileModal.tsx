import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowUpRight,
  Award,
  Coins,
  History,
  KeyRound,
  Loader2,
  LogOut,
  RefreshCw,
  Settings,
  ShieldCheck,
  Upload,
  User,
  X,
} from 'lucide-react';
import { getRankForXp } from '@/data/cosmetics';
import { CAMPAIGN_LEVELS } from '@/game/levels/campaignLevels';
import { loadGuestBackup } from '@/services/glitchworksClient';
import { computeGuestMigrationPreview, hasMeaningfulGuestProgress } from '@/services/saveMerge';
import { useAccountStore } from '@/state/useAccountStore';
import { useAppStore } from '@/state/useAppStore';
import { PlayerAvatar, SyncStatusBadge } from './SyncStatusBadge';

const AVATAR_SWATCHES = ['#22D3EE', '#67E8F9', '#8B5CF6', '#F472B6', '#34D399', '#FBBF24'];

function formatReason(reason: string): string {
  if (reason.startsWith('first_clear:')) return `First clear · ${reason.slice(12)}`;
  if (reason.startsWith('level_clear:')) return `Chamber clear · ${reason.slice(12)}`;
  if (reason.startsWith('achievement:')) return `Achievement · ${reason.slice(12)}`;
  if (reason.startsWith('purchase:')) return `Unlocked · ${reason.slice(9)}`;
  if (reason.startsWith('terminal:')) return `Archive · ${reason.slice(9)}`;
  if (reason.startsWith('infinite_tier:')) return `Infinite Factory · Tier ${reason.slice(14)}`;
  if (reason === 'guest_migration') return 'Guest progress transfer';
  if (reason.startsWith('migrated_')) return 'Migrated unlock (dedup lock)';
  return reason;
}

function formatSyncTime(ts: number | null): string {
  if (!ts) return 'Not yet synced';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 10) return 'Just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const min = Math.floor(diffSec / 60);
  if (min < 60) return `${min}m ago`;
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function ProfileModal() {
  const open = useAccountStore((s) => s.profileModalOpen);
  const user = useAccountStore((s) => s.user);
  const syncStatus = useAccountStore((s) => s.syncStatus);
  const lastSyncedAt = useAccountStore((s) => s.lastSyncedAt);
  const syncError = useAccountStore((s) => s.syncError);
  const cloudRevision = useAccountStore((s) => s.cloudRevision);
  const pendingCount = useAccountStore((s) => s.pendingCount);
  const ledger = useAccountStore((s) => s.walletLedger);
  const ledgerLoading = useAccountStore((s) => s.ledgerLoading);
  const close = useAccountStore((s) => s.closeProfileModal);
  const syncNow = useAccountStore((s) => s.syncNow);
  const signOut = useAccountStore((s) => s.signOut);
  const updateProfile = useAccountStore((s) => s.updateProfile);
  const changePassword = useAccountStore((s) => s.changePassword);
  const loadWalletLedger = useAccountStore((s) => s.loadWalletLedger);
  const openMigrationManually = useAccountStore((s) => s.openMigrationPromptManually);

  const save = useAppStore((s) => s.save);

  const [tab, setTab] = useState<'overview' | 'settings'>('overview');
  const [nameInput, setNameInput] = useState('');
  const [colorInput, setColorInput] = useState('#22D3EE');
  const [avatarUrlInput, setAvatarUrlInput] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);

  const [curPw, setCurPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [pwBusy, setPwBusy] = useState(false);
  const [pwMsg, setPwMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (open && user) {
      setNameInput(user.displayName);
      setColorInput(user.avatarColor || '#22D3EE');
      setAvatarUrlInput(user.avatarUrl || '');
      setProfileMsg(null);
      setPwMsg(null);
    }
  }, [open, user]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, close]);

  if (!open || !user) return null;

  const rank = getRankForXp(save.xp);
  const completedCount = CAMPAIGN_LEVELS.filter((l) => save.levelProgress[l.id]?.completed).length;
  const totalStars = CAMPAIGN_LEVELS.reduce(
    (sum, l) => sum + (save.levelProgress[l.id]?.stars || 0),
    0
  );
  const achCount = Object.keys(save.unlockedAchievements).length;
  const xpProgress =
    rank.next && rank.next.minXp > rank.current.minXp
      ? Math.min(
          100,
          Math.max(
            0,
            ((save.xp - rank.current.minXp) / (rank.next.minXp - rank.current.minXp)) * 100
          )
        )
      : 100;

  const guestBackup = loadGuestBackup();
  const canOfferGuestTransfer = Boolean(
    guestBackup &&
      hasMeaningfulGuestProgress(guestBackup) &&
      computeGuestMigrationPreview(guestBackup, save).hasEligibleProgress
  );

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileMsg(null);
    const res = await updateProfile({
      displayName: nameInput.trim(),
      avatarColor: colorInput,
      avatarUrl: avatarUrlInput.trim() || null,
    });
    setSavingProfile(false);
    setProfileMsg(res.ok ? 'Profile saved.' : res.message || 'Update failed.');
  };

  const handlePasswordChange = async (e: FormEvent) => {
    e.preventDefault();
    setPwMsg(null);
    if (newPw.length < 8) {
      setPwMsg({ ok: false, text: 'New password must be at least 8 characters.' });
      return;
    }
    setPwBusy(true);
    const res = await changePassword({ currentPassword: curPw, newPassword: newPw });
    setPwBusy(false);
    setPwMsg({ ok: res.ok, text: res.message });
    if (res.ok) {
      setCurPw('');
      setNewPw('');
    }
  };

  return (
    <div
      className="modal-backdrop gw-modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div
        className="glass-panel gw-profile-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="gw-profile-heading"
        data-testid="profile-modal"
      >
        <button
          type="button"
          className="gw-modal-close"
          onClick={close}
          aria-label="Close profile dialog"
        >
          <X size={16} />
        </button>

        {/* Player Profile Header */}
        <div className="gw-profile-head">
          <PlayerAvatar
            displayName={user.displayName}
            avatarUrl={user.avatarUrl}
            avatarColor={user.avatarColor}
            size={54}
          />
          <div className="gw-profile-identity">
            <div className="gw-profile-kicker mono">
              <ShieldCheck size={11} /> GLITCHWORKS ACCOUNT
            </div>
            <h2 id="gw-profile-heading" className="gw-profile-name">
              {user.displayName}
            </h2>
            <div className="gw-profile-email">{user.email}</div>
          </div>
          <SyncStatusBadge status={syncStatus} pendingCount={pendingCount} />
        </div>

        {/* Navigation Tabs */}
        <div className="gw-tab-bar" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'overview'}
            className={`gw-tab-btn ${tab === 'overview' ? 'active' : ''}`}
            onClick={() => {
              setTab('overview');
              void loadWalletLedger();
            }}
            data-testid="tab-profile-overview"
          >
            <User size={13} /> Player Profile
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'settings'}
            className={`gw-tab-btn ${tab === 'settings' ? 'active' : ''}`}
            onClick={() => setTab('settings')}
            data-testid="tab-profile-settings"
          >
            <Settings size={13} /> Account Settings
          </button>
        </div>

        {tab === 'overview' && (
          <div className="gw-profile-body">
            {/* Key Stats: GlitchCoins Balance, Current Rank, Chambers */}
            <div className="gw-stat-cards">
              <div className="gw-stat-card gw-stat-card--gold">
                <div className="gw-stat-card-label mono">
                  <Coins size={12} /> GLITCHCOINS WALLET
                </div>
                <div className="gw-stat-card-val mono" data-testid="profile-wallet-balance">
                  {user.walletBalance.toLocaleString()} GC
                </div>
                <div className="gw-stat-card-sub">Universal across GlitchWorks games</div>
              </div>

              <div className="gw-stat-card">
                <div className="gw-stat-card-label mono">
                  <Award size={12} /> CURRENT RANK
                </div>
                <div className="gw-stat-card-val" style={{ color: rank.current.color }}>
                  {rank.current.name}
                </div>
                <div className="gw-xp-bar">
                  <div className="gw-xp-fill" style={{ width: `${xpProgress}%` }} />
                </div>
                <div className="gw-stat-card-sub mono">
                  {save.xp.toLocaleString()} XP
                  {rank.next ? ` / ${rank.next.minXp.toLocaleString()} XP` : ' · MAX'}
                </div>
              </div>
            </div>

            <div className="gw-mini-metrics mono">
              <span>
                <strong>
                  {completedCount}/{CAMPAIGN_LEVELS.length}
                </strong>{' '}
                CHAMBERS
              </span>
              <span>
                <strong>
                  {totalStars}/{CAMPAIGN_LEVELS.length * 3}
                </strong>{' '}
                STARS
              </span>
              <span>
                <strong>{achCount}</strong> ACHIEVEMENTS
              </span>
              <span>
                <strong>{save.dailyCompletedDates.length}</strong> DAILIES
              </span>
            </div>

            {/* Cloud Sync Status Box */}
            <div className="gw-sync-panel">
              <div>
                <div className="gw-sync-panel-title">Cloud Synchronization</div>
                <div className="gw-sync-panel-meta mono">
                  Last synced: {formatSyncTime(lastSyncedAt)} · Rev #{cloudRevision}
                  {pendingCount > 0 ? ` · ${pendingCount} queued` : ''}
                </div>
                {syncError && <div className="gw-sync-panel-err">{syncError}</div>}
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => void syncNow()}
                disabled={syncStatus === 'syncing' || syncStatus === 'offline'}
                data-testid="btn-sync-now"
              >
                <RefreshCw size={13} className={syncStatus === 'syncing' ? 'gw-spin' : ''} />
                Sync Now
              </button>
            </div>

            {canOfferGuestTransfer && (
              <div className="gw-sync-panel gw-sync-panel--highlight">
                <div>
                  <div className="gw-sync-panel-title">Local Guest Progress Available</div>
                  <div className="gw-sync-panel-meta">
                    Un-transferred chambers or rewards were preserved on this browser.
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={openMigrationManually}
                >
                  <Upload size={13} /> Review Transfer
                </button>
              </div>
            )}

            {/* Server-Controlled GlitchCoin Wallet Ledger */}
            <div className="gw-ledger-section">
              <div className="gw-ledger-head">
                <span className="mono">
                  <History size={12} /> RECENT WALLET ACTIVITY
                </span>
                <span className="mono" style={{ opacity: 0.6 }}>
                  SERVER LEDGER
                </span>
              </div>
              {ledgerLoading ? (
                <div className="gw-ledger-empty">
                  <Loader2 size={14} className="gw-spin" /> Loading transactions...
                </div>
              ) : ledger.filter((t) => t.delta !== 0).length === 0 ? (
                <div className="gw-ledger-empty">
                  No GlitchCoin transactions recorded yet. Complete chambers or achievements to earn
                  coins.
                </div>
              ) : (
                <div className="gw-ledger-list">
                  {ledger
                    .filter((t) => t.delta !== 0)
                    .slice(0, 8)
                    .map((tx) => (
                      <div key={tx.id} className="gw-ledger-row">
                        <div className="gw-ledger-desc">
                          <span>{formatReason(tx.reason)}</span>
                          <span className="gw-ledger-game mono">
                            {tx.gameId.toUpperCase()} · {new Date(tx.createdAt).toLocaleDateString()}
                          </span>
                        </div>
                        <span
                          className={`gw-ledger-delta mono ${tx.delta >= 0 ? 'pos' : 'neg'}`}
                        >
                          {tx.delta >= 0 ? `+${tx.delta}` : tx.delta} GC
                        </span>
                      </div>
                    ))}
                </div>
              )}
            </div>
          </div>
        )}

        {tab === 'settings' && (
          <div className="gw-profile-body">
            <form className="gw-form" onSubmit={handleSaveProfile}>
              <label className="gw-field">
                <span className="gw-field-label">Display Name</span>
                <div className="gw-input-wrap">
                  <User size={14} className="gw-input-icon" />
                  <input
                    type="text"
                    minLength={2}
                    maxLength={32}
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    required
                    data-testid="input-profile-name"
                  />
                </div>
              </label>

              <div className="gw-field">
                <span className="gw-field-label">Avatar Accent Color</span>
                <div className="gw-swatch-row">
                  {AVATAR_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      className={`gw-swatch ${colorInput.toLowerCase() === hex.toLowerCase() ? 'active' : ''}`}
                      style={{ background: hex }}
                      onClick={() => setColorInput(hex)}
                      aria-label={`Select color ${hex}`}
                    />
                  ))}
                </div>
              </div>

              <label className="gw-field">
                <span className="gw-field-label">Avatar Image URL (optional, https://)</span>
                <div className="gw-input-wrap">
                  <ArrowUpRight size={14} className="gw-input-icon" />
                  <input
                    type="url"
                    placeholder="https://..."
                    value={avatarUrlInput}
                    onChange={(e) => setAvatarUrlInput(e.target.value)}
                  />
                </div>
              </label>

              {profileMsg && <div className="gw-inline-note">{profileMsg}</div>}

              <button
                type="submit"
                className="btn btn-primary btn-sm"
                disabled={savingProfile}
                data-testid="btn-save-profile"
              >
                {savingProfile ? 'Saving...' : 'Save Profile'}
              </button>
            </form>

            <div className="gw-divider mono">
              <span>SECURITY &amp; PASSWORD</span>
            </div>

            <form className="gw-form" onSubmit={handlePasswordChange}>
              {user.hasPassword && (
                <label className="gw-field">
                  <span className="gw-field-label">Current Password</span>
                  <div className="gw-input-wrap">
                    <KeyRound size={14} className="gw-input-icon" />
                    <input
                      type="password"
                      autoComplete="current-password"
                      value={curPw}
                      onChange={(e) => setCurPw(e.target.value)}
                      required
                    />
                  </div>
                </label>
              )}
              <label className="gw-field">
                <span className="gw-field-label">
                  {user.hasPassword ? 'New Password (8+ chars)' : 'Set Account Password (8+ chars)'}
                </span>
                <div className="gw-input-wrap">
                  <KeyRound size={14} className="gw-input-icon" />
                  <input
                    type="password"
                    autoComplete="new-password"
                    minLength={8}
                    value={newPw}
                    onChange={(e) => setNewPw(e.target.value)}
                    required
                  />
                </div>
              </label>
              {pwMsg && (
                <div className={`gw-inline-note ${pwMsg.ok ? 'ok' : 'err'}`}>{pwMsg.text}</div>
              )}
              <button type="submit" className="btn btn-secondary btn-sm" disabled={pwBusy}>
                {pwBusy ? 'Updating...' : user.hasPassword ? 'Update Password' : 'Add Password'}
              </button>
            </form>

            <div className="gw-meta-footer mono">
              <span>Account ID: {user.id.slice(0, 14)}…</span>
              <span>Google: {user.googleLinked ? 'Linked' : 'Not linked'}</span>
              <span>Member since {new Date(user.createdAt).toLocaleDateString()}</span>
            </div>
          </div>
        )}

        <div className="gw-profile-foot">
          <button
            type="button"
            className="btn btn-danger btn-sm"
            onClick={() => void signOut()}
            data-testid="btn-sign-out"
          >
            <LogOut size={14} /> Sign Out
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={close}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
