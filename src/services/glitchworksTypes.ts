import type { GameMode, LocalLeaderboardEntry, SaveData } from '@/game/core/types';

/**
 * Unique identifier for AFTERIMAGE inside the universal GlitchWorks Account platform.
 * Future GlitchWorks titles reuse the same player profile and GlitchCoin wallet while
 * storing isolated per-game saves and leaderboards under their own gameId.
 */
export const GLITCHWORKS_GAME_ID = 'afterimage';

export type SyncStatus =
  | 'guest'
  | 'synced'
  | 'syncing'
  | 'offline'
  | 'pending'
  | 'failed';

export type AuthModalTab = 'signin' | 'signup' | 'forgot' | 'recovery';

export interface GlitchWorksUser {
  id: string;
  email: string;
  displayName: string;
  avatarUrl: string | null;
  avatarColor: string;
  hasPassword: boolean;
  googleLinked: boolean;
  walletBalance: number;
  createdAt: number;
  updatedAt: number;
}

export interface AuthCallbackEvent {
  type: 'oauth' | 'confirmation' | 'recovery' | 'invite' | 'email_change';
  token?: string;
  email?: string;
}

export interface AuthBackendConfig {
  provider: 'netlify' | 'api' | 'none';
  available: boolean;
  databaseConfigured?: boolean;
  identityConfigured?: boolean;
  emailAuthEnabled: boolean;
  googleOAuthEnabled: boolean;
  passwordResetEmailEnabled: boolean;
  disableSignup?: boolean;
  autoconfirm?: boolean;
  statusMessage?: string;
  gameId: string;
}

export interface SessionPayload {
  authenticated: boolean;
  user: GlitchWorksUser | null;
  save: SaveData | null;
  revision: number;
  updatedAt?: number;
  needsEmailConfirmation?: boolean;
  message?: string;
}

export interface WalletTransaction {
  id: string;
  gameId: string;
  delta: number;
  balanceAfter: number;
  reason: string;
  refId: string | null;
  createdAt: number;
}

export interface RewardRequest {
  kind: 'level_clear' | 'achievement' | 'terminal' | 'infinite_tier';
  refId: string;
  idempotencyKey: string;
  stars?: number;
  noConflicts?: boolean;
  tier?: number;
}

export interface RewardResult {
  duplicate: boolean;
  granted: number;
  walletBalance: number;
  transactionId?: string;
}

export interface PurchaseResult {
  ok: boolean;
  alreadyOwned?: boolean;
  code?: 'INSUFFICIENT_FUNDS' | 'UNKNOWN_ITEM' | 'ERROR';
  pricePaid?: number;
  walletBalance: number;
  save?: SaveData;
  revision?: number;
  error?: string;
}

export interface SaveSyncResult {
  gameId: string;
  save: SaveData;
  revision: number;
  walletBalance: number;
  merged: boolean;
  updatedAt: number;
}

export interface GuestMigrationPreview {
  hasEligibleProgress: boolean;
  migrationKey: string;
  newChambers: number;
  totalGuestChambers: number;
  newStars: number;
  newAchievements: number;
  newCosmetics: number;
  newDailyDates: number;
  guestDeclaredCoins: number;
  estimatedEligibleCoins: number;
  alreadyCoveredItems: number;
}

export interface GuestMigrationResult {
  alreadyMigrated: boolean;
  coinsGranted: number;
  chambersMerged: number;
  achievementsMerged: number;
  cosmeticsMerged: number;
  walletBalance: number;
  save: SaveData;
  revision: number;
}

export interface GlobalLeaderboardEntry {
  rank: number;
  id: string;
  userId: string;
  displayName: string;
  avatarUrl: string | null;
  avatarColor: string;
  levelId: string;
  levelName: string;
  mode: GameMode;
  timelinesUsed: number;
  timeSeconds: number;
  stars: number;
  noConflicts: boolean;
  score?: number;
  dateKey?: string;
  recordedAt: number;
  isCurrentUser: boolean;
}

export type PendingSyncOp =
  | {
      id: string;
      userId: string;
      type: 'reward';
      payload: RewardRequest;
      createdAt: number;
    }
  | {
      id: string;
      userId: string;
      type: 'leaderboard';
      payload: LocalLeaderboardEntry;
      createdAt: number;
    }
  | {
      id: string;
      userId: string;
      type: 'save';
      createdAt: number;
    };

export interface CloudAccountProvider {
  readonly kind: 'netlify' | 'api';
  processAuthCallback?(): Promise<AuthCallbackEvent | null>;
  getConfig(): Promise<AuthBackendConfig>;
  getSession(gameId?: string): Promise<SessionPayload>;
  signUpWithEmail(input: {
    email: string;
    password: string;
    displayName: string;
  }): Promise<SessionPayload>;
  signInWithEmail(input: { email: string; password: string }): Promise<SessionPayload>;
  startGoogleSignIn(): Promise<{ redirected: boolean; message?: string }>;
  signOut(): Promise<void>;
  requestPasswordReset(email: string): Promise<{
    sent: boolean;
    emailDeliveryConfigured: boolean;
    message: string;
  }>;
  completePasswordReset(input: {
    token?: string;
    inviteToken?: string;
    newPassword: string;
  }): Promise<{ message: string }>;
  updateProfile(patch: {
    displayName?: string;
    avatarColor?: string;
    avatarUrl?: string | null;
  }): Promise<GlitchWorksUser>;
  changePassword(input: { currentPassword: string; newPassword: string }): Promise<{ message: string }>;
  getWalletLedger(limit?: number): Promise<{ walletBalance: number; transactions: WalletTransaction[] }>;
  claimReward(req: RewardRequest, gameId?: string): Promise<RewardResult>;
  purchaseCosmetic(itemId: string, equip?: boolean, gameId?: string): Promise<PurchaseResult>;
  fetchSave(gameId?: string): Promise<SaveSyncResult>;
  syncSave(save: SaveData, baseRevision: number, gameId?: string): Promise<SaveSyncResult>;
  migrateGuestProgress(
    guestSave: SaveData,
    cloudSave: SaveData,
    migrationKey: string,
    gameId?: string
  ): Promise<GuestMigrationResult>;
  submitLeaderboardScore(entry: LocalLeaderboardEntry, gameId?: string): Promise<void>;
  getGlobalLeaderboard(query: {
    gameId?: string;
    levelId?: string;
    mode?: string;
    scope?: 'global' | 'personal';
    limit?: number;
  }): Promise<GlobalLeaderboardEntry[]>;
  subscribeAuthChanges?(cb: (event: 'SIGNED_IN' | 'SIGNED_OUT' | 'PASSWORD_RECOVERY') => void): () => void;
}
