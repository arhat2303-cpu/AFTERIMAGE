import type { LocalLeaderboardEntry, SaveData } from '@/game/core/types';
import type { RewardRequest } from './glitchworksTypes';

export interface CloudSyncHooks {
  isSignedIn: () => boolean;
  onSaveChanged: (save: SaveData) => void;
  onRewardEarned: (reward: RewardRequest) => void;
  onLeaderboardRecorded: (entry: LocalLeaderboardEntry) => void;
  onPurchaseCosmetic: (itemId: string) => Promise<boolean>;
}

let activeHooks: CloudSyncHooks | null = null;

export function registerCloudSyncHooks(hooks: CloudSyncHooks | null): void {
  activeHooks = hooks;
}

export function getCloudSyncHooks(): CloudSyncHooks | null {
  return activeHooks;
}
