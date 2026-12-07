import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  User,
  X,
} from 'lucide-react';
import { useAccountStore } from '@/state/useAccountStore';

function GoogleMark() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47a5.53 5.53 0 0 1-2.4 3.63v3.02h3.88c2.27-2.09 3.54-5.17 3.54-8.89Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.88-3.02c-1.07.72-2.45 1.15-4.05 1.15-3.12 0-5.76-2.11-6.7-4.94H1.29v3.11A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.3 14.28A7.2 7.2 0 0 1 4.92 12c0-.79.14-1.56.38-2.28V6.61H1.29A12 12 0 0 0 0 12c0 1.94.46 3.77 1.29 5.39l4.01-3.11Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.78c1.76 0 3.34.61 4.58 1.79l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.29 6.61l4.01 3.11c.94-2.83 3.58-4.94 6.7-4.94Z"
      />
    </svg>
  );
}

export function AuthModal() {
  const open = useAccountStore((s) => s.authModalOpen);
  const tab = useAccountStore((s) => s.authModalTab);
  const inviteToken = useAccountStore((s) => s.inviteToken);
  const config = useAccountStore((s) => s.config);
  const busy = useAccountStore((s) => s.authBusy);
  const storeNotice = useAccountStore((s) => s.authNotice);
  const close = useAccountStore((s) => s.closeAuthModal);
  const setTab = useAccountStore((s) => s.setAuthModalTab);
  const signInWithEmail = useAccountStore((s) => s.signInWithEmail);
  const signUpWithEmail = useAccountStore((s) => s.signUpWithEmail);
  const continueWithGoogle = useAccountStore((s) => s.continueWithGoogle);
  const requestPasswordReset = useAccountStore((s) => s.requestPasswordReset);
  const completePasswordReset = useAccountStore((s) => s.completePasswordReset);

  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [localError, setLocalError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, busy, close]);

  useEffect(() => {
    setLocalError(null);
    setSuccessMsg(null);
  }, [tab, open]);

  if (!open) return null;

  const backendUnavailable = !config.available;
  const displayedNotice = localError ?? storeNotice;

  const handleSignIn = async (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setSuccessMsg(null);
    if (!email.trim() || !password) {
      setLocalError('Please enter your email and password.');
      return;
    }
    const res = await signInWithEmail({ email: email.trim(), password, rememberMe });
    if (res.ok) {
      setPassword('');
    }
  };

  const handleSignUp = async (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setSuccessMsg(null);
    if (displayName.trim().length < 2) {
      setLocalError('Display name must be at least 2 characters.');
      return;
    }
    if (!email.trim()) {
      setLocalError('Please enter a valid email address.');
      return;
    }
    if (password.length < 8) {
      setLocalError('Password must be at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setLocalError('Passwords do not match.');
      return;
    }
    const res = await signUpWithEmail({
      displayName: displayName.trim(),
      email: email.trim(),
      password,
      rememberMe,
    });
    if (res.ok && res.needsConfirmation) {
      setSuccessMsg(
        res.message || 'Account created! Please check your email inbox to confirm your address.'
      );
      setPassword('');
      setConfirmPassword('');
    } else if (res.ok) {
      setPassword('');
      setConfirmPassword('');
    }
  };

  const handleForgot = async (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setSuccessMsg(null);
    if (!email.trim()) {
      setLocalError('Please enter your account email address.');
      return;
    }
    const res = await requestPasswordReset(email.trim());
    if (res.sent) {
      setSuccessMsg(res.message);
    } else {
      setLocalError(res.message);
    }
  };

  const handleRecovery = async (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setSuccessMsg(null);
    if (password.length < 8) {
      setLocalError('New password must be at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setLocalError('Passwords do not match.');
      return;
    }
    const res = await completePasswordReset(password);
    if (res.ok) {
      setSuccessMsg(res.message);
      setPassword('');
      setConfirmPassword('');
    }
  };

  const handleGoogle = async () => {
    setLocalError(null);
    setSuccessMsg(null);
    await continueWithGoogle({ rememberMe });
  };

  return (
    <div
      className="modal-backdrop gw-modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) close();
      }}
      data-testid="auth-modal-backdrop"
    >
      <div
        className="glass-panel gw-auth-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="gw-auth-heading"
        data-testid="auth-modal"
      >
        <button
          type="button"
          className="gw-modal-close"
          onClick={close}
          disabled={busy}
          aria-label="Close sign in dialog"
          data-testid="btn-close-auth-modal"
        >
          <X size={16} />
        </button>

        {/* Required GlitchWorks Account Header */}
        <div className="gw-auth-header">
          <div className="gw-badge gw-badge--lg" aria-hidden="true">
            GW
          </div>
          <h2 id="gw-auth-heading" className="gw-auth-title">
            GLITCHWORKS ACCOUNT
          </h2>
          <p className="gw-auth-tagline mono">ONE ACCOUNT. INFINITE POSSIBILITIES.</p>
          <p className="gw-auth-subtitle">
            Sign in to access your progress, scores and GlitchCoins from any device.
          </p>
        </div>

        {backendUnavailable && (
          <div className="gw-alert gw-alert--info" role="status" data-testid="auth-backend-notice">
            <AlertCircle size={15} />
            <div>
              <strong>Cloud accounts not enabled on this host yet.</strong>{' '}
              {config.statusMessage || (
                <>
                  Enable <strong>Netlify Identity</strong> and <strong>Netlify Database</strong> on
                  your Netlify site (Credit-based plan), or run <code>netlify dev</code> locally.
                  Guest gameplay &amp; local saves remain fully available.
                </>
              )}
            </div>
          </div>
        )}

        {successMsg && (
          <div className="gw-alert gw-alert--success" role="status" data-testid="auth-success">
            <CheckCircle2 size={15} />
            <span>{successMsg}</span>
          </div>
        )}

        {displayedNotice && !successMsg && (
          <div className="gw-alert gw-alert--error" role="alert" data-testid="auth-error">
            <AlertCircle size={15} />
            <span>{displayedNotice}</span>
          </div>
        )}

        {(tab === 'signin' || tab === 'signup') && (
          <>
            {/* Show Google Sign-In prominently whenever enabled in Netlify Identity (uses Netlify's default OAuth app) */}
            {config.googleOAuthEnabled && (
              <>
                <button
                  type="button"
                  className="gw-google-btn"
                  onClick={handleGoogle}
                  disabled={busy}
                  data-testid="btn-auth-google"
                >
                  <GoogleMark />
                  <span>Continue with Google</span>
                </button>

                <div className="gw-divider mono" aria-hidden="true">
                  <span>OR WITH EMAIL</span>
                </div>
              </>
            )}

            {/* Mode Switcher Tabs (Email auth prioritized when external OAuth is not enabled) */}
            <div className="gw-tab-bar" role="tablist" aria-label="Authentication method">
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'signin'}
                className={`gw-tab-btn ${tab === 'signin' ? 'active' : ''}`}
                onClick={() => setTab('signin')}
                data-testid="tab-auth-signin"
              >
                Sign in with email
              </button>
              {!config.disableSignup && (
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === 'signup'}
                  className={`gw-tab-btn ${tab === 'signup' ? 'active' : ''}`}
                  onClick={() => setTab('signup')}
                  data-testid="tab-auth-signup"
                >
                  Create account
                </button>
              )}
            </div>
          </>
        )}

        {tab === 'signin' && (
          <form className="gw-form" onSubmit={handleSignIn} data-testid="form-signin" noValidate>
            <label className="gw-field">
              <span className="gw-field-label">Email</span>
              <div className="gw-input-wrap">
                <Mail size={14} className="gw-input-icon" aria-hidden="true" />
                <input
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={busy}
                  required
                  data-testid="input-auth-email"
                />
              </div>
            </label>

            <label className="gw-field">
              <div className="gw-field-row">
                <span className="gw-field-label">Password</span>
                <button
                  type="button"
                  className="gw-link-btn"
                  onClick={() => setTab('forgot')}
                  data-testid="btn-forgot-password"
                >
                  Forgot password?
                </button>
              </div>
              <div className="gw-input-wrap">
                <Lock size={14} className="gw-input-icon" aria-hidden="true" />
                <input
                  type={showPw ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={busy}
                  required
                  data-testid="input-auth-password"
                />
                <button
                  type="button"
                  className="gw-pw-toggle"
                  onClick={() => setShowPw((v) => !v)}
                  aria-label={showPw ? 'Hide password' : 'Show password'}
                >
                  {showPw ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              </div>
            </label>

            <label className="gw-remember-row">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                disabled={busy}
                data-testid="input-remember-me"
              />
              <span>Remember me on this device</span>
            </label>

            <button
              type="submit"
              className="gw-submit-btn"
              disabled={busy || backendUnavailable}
              data-testid="btn-submit-signin"
            >
              {busy ? <Loader2 size={15} className="gw-spin" /> : null}
              <span>{busy ? 'SIGNING IN...' : 'SIGN IN'}</span>
            </button>
          </form>
        )}

        {tab === 'signup' && (
          <form className="gw-form" onSubmit={handleSignUp} data-testid="form-signup" noValidate>
            <label className="gw-field">
              <span className="gw-field-label">Display Name</span>
              <div className="gw-input-wrap">
                <User size={14} className="gw-input-icon" aria-hidden="true" />
                <input
                  type="text"
                  autoComplete="nickname"
                  placeholder="How you appear on leaderboards"
                  maxLength={32}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  disabled={busy}
                  required
                  data-testid="input-auth-name"
                />
              </div>
            </label>

            <label className="gw-field">
              <span className="gw-field-label">Email</span>
              <div className="gw-input-wrap">
                <Mail size={14} className="gw-input-icon" aria-hidden="true" />
                <input
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={busy}
                  required
                  data-testid="input-auth-email"
                />
              </div>
            </label>

            <label className="gw-field">
              <span className="gw-field-label">Password (8+ characters)</span>
              <div className="gw-input-wrap">
                <Lock size={14} className="gw-input-icon" aria-hidden="true" />
                <input
                  type={showPw ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder="Create a strong password"
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={busy}
                  required
                  data-testid="input-auth-password"
                />
                <button
                  type="button"
                  className="gw-pw-toggle"
                  onClick={() => setShowPw((v) => !v)}
                  aria-label={showPw ? 'Hide password' : 'Show password'}
                >
                  {showPw ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              </div>
            </label>

            <label className="gw-field">
              <span className="gw-field-label">Confirm Password</span>
              <div className="gw-input-wrap">
                <KeyRound size={14} className="gw-input-icon" aria-hidden="true" />
                <input
                  type={showPw ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder="Repeat your password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  disabled={busy}
                  required
                  data-testid="input-auth-confirm"
                />
              </div>
            </label>

            <p className="gw-hint-text">
              Existing local guest progress stays safe — we&apos;ll offer to transfer eligible
              chambers, rewards, and GlitchCoins after signup.
            </p>

            <label className="gw-remember-row">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                disabled={busy}
                data-testid="input-remember-me-signup"
              />
              <span>Remember me on this device</span>
            </label>

            <button
              type="submit"
              className="gw-submit-btn"
              disabled={busy || backendUnavailable}
              data-testid="btn-submit-signup"
            >
              {busy ? <Loader2 size={15} className="gw-spin" /> : null}
              <span>{busy ? 'CREATING ACCOUNT...' : 'CREATE ACCOUNT'}</span>
            </button>
          </form>
        )}

        {tab === 'forgot' && (
          <form className="gw-form" onSubmit={handleForgot} data-testid="form-forgot" noValidate>
            <button
              type="button"
              className="gw-back-link"
              onClick={() => setTab('signin')}
            >
              <ArrowLeft size={13} /> Back to sign in
            </button>
            <p className="gw-hint-text" style={{ marginTop: 4 }}>
              Enter your account email and we&apos;ll send a single-use password reset link valid
              for 30 minutes.
            </p>
            <label className="gw-field">
              <span className="gw-field-label">Account Email</span>
              <div className="gw-input-wrap">
                <Mail size={14} className="gw-input-icon" aria-hidden="true" />
                <input
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={busy}
                  required
                  data-testid="input-forgot-email"
                />
              </div>
            </label>
            <button
              type="submit"
              className="gw-submit-btn"
              disabled={busy || backendUnavailable}
              data-testid="btn-submit-forgot"
            >
              {busy ? <Loader2 size={15} className="gw-spin" /> : null}
              <span>{busy ? 'SENDING...' : 'SEND RESET LINK'}</span>
            </button>
          </form>
        )}

        {tab === 'recovery' && (
          <form className="gw-form" onSubmit={handleRecovery} data-testid="form-recovery" noValidate>
            <p className="gw-hint-text">
              {inviteToken
                ? 'Choose a password to activate your invited GlitchWorks Account.'
                : 'Set a new password for your GlitchWorks Account. Active sessions on other devices will require signing in again.'}
            </p>
            <label className="gw-field">
              <span className="gw-field-label">New Password (8+ characters)</span>
              <div className="gw-input-wrap">
                <Lock size={14} className="gw-input-icon" aria-hidden="true" />
                <input
                  type={showPw ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder="Enter a new password"
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={busy}
                  required
                />
              </div>
            </label>
            <label className="gw-field">
              <span className="gw-field-label">Confirm New Password</span>
              <div className="gw-input-wrap">
                <KeyRound size={14} className="gw-input-icon" aria-hidden="true" />
                <input
                  type={showPw ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder="Repeat new password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  disabled={busy}
                  required
                />
              </div>
            </label>
            <button type="submit" className="gw-submit-btn" disabled={busy}>
              {busy ? <Loader2 size={15} className="gw-spin" /> : null}
              <span>{inviteToken ? 'ACTIVATE ACCOUNT' : 'UPDATE PASSWORD'}</span>
            </button>
          </form>
        )}

        <div className="gw-auth-footer">
          <button
            type="button"
            className="gw-guest-btn"
            onClick={close}
            disabled={busy}
            data-testid="btn-continue-guest"
          >
            Continue as guest
          </button>
          <span className="gw-auth-foot-note">
            One account &amp; universal GlitchCoin wallet across all future GlitchWorks games.
          </span>
        </div>
      </div>
    </div>
  );
}
