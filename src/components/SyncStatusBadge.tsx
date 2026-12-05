import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  CloudOff,
  Loader2,
  User,
} from 'lucide-react';
import type { SyncStatus } from '@/services/glitchworksTypes';

export function getSyncStatusMeta(status: SyncStatus): {
  label: string;
  className: string;
} {
  switch (status) {
    case 'synced':
      return { label: 'Cloud Synced', className: 'sync-badge--synced' };
    case 'syncing':
      return { label: 'Syncing', className: 'sync-badge--syncing' };
    case 'offline':
      return { label: 'Offline', className: 'sync-badge--offline' };
    case 'pending':
      return { label: 'Sync Pending', className: 'sync-badge--pending' };
    case 'failed':
      return { label: 'Sync Failed', className: 'sync-badge--failed' };
    default:
      return { label: 'Local Guest', className: 'sync-badge--guest' };
  }
}

export function SyncStatusBadge({
  status,
  compact = false,
  pendingCount = 0,
}: {
  status: SyncStatus;
  compact?: boolean;
  pendingCount?: number;
}) {
  const meta = getSyncStatusMeta(status);
  const iconSize = compact ? 11 : 13;

  return (
    <span
      className={`sync-badge ${meta.className} ${compact ? 'sync-badge--compact' : ''}`}
      data-testid="sync-status-badge"
      data-sync-status={status}
    >
      {status === 'synced' && <CheckCircle2 size={iconSize} aria-hidden="true" />}
      {status === 'syncing' && <Loader2 size={iconSize} className="gw-spin" aria-hidden="true" />}
      {status === 'offline' && <CloudOff size={iconSize} aria-hidden="true" />}
      {status === 'pending' && <Clock size={iconSize} aria-hidden="true" />}
      {status === 'failed' && <AlertTriangle size={iconSize} aria-hidden="true" />}
      {status === 'guest' && <User size={iconSize} aria-hidden="true" />}
      <span>
        {meta.label}
        {status === 'pending' && pendingCount > 0 ? ` (${pendingCount})` : ''}
      </span>
    </span>
  );
}

export function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'GW';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function PlayerAvatar({
  displayName,
  avatarUrl,
  avatarColor = '#22D3EE',
  size = 24,
}: {
  displayName: string;
  avatarUrl?: string | null;
  avatarColor?: string;
  size?: number;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const showImg = Boolean(avatarUrl && !imgFailed);

  return (
    <span
      className="gw-avatar"
      style={{
        width: size,
        height: size,
        fontSize: Math.max(9, Math.round(size * 0.39)),
        background: showImg ? 'rgba(8, 12, 24, 0.85)' : `${avatarColor}28`,
        borderColor: `${avatarColor}99`,
        color: avatarColor,
      }}
      aria-hidden="true"
    >
      {showImg ? (
        <img
          src={avatarUrl!}
          alt=""
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '50%' }}
        />
      ) : (
        getInitials(displayName)
      )}
    </span>
  );
}
