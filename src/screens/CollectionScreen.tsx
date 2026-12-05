import { useState } from 'react';
import { ArrowLeft, Check, Coins, Lock } from 'lucide-react';
import { CharacterPreview3D } from '@/components/CharacterPreview3D';
import { SyncStatusBadge } from '@/components/SyncStatusBadge';
import {
  COSMETIC_ITEMS,
  getCosmeticById,
  type CosmeticCategory,
} from '@/data/cosmetics';
import { useAccountStore } from '@/state/useAccountStore';
import { useAppStore } from '@/state/useAppStore';

const TABS: Array<{ id: CosmeticCategory; label: string }> = [
  { id: 'skin', label: 'Robot Skins (12)' },
  { id: 'afterimagePalette', label: 'Afterimage Colours' },
  { id: 'trail', label: 'Temporal Trails' },
  { id: 'resetEffect', label: 'Reset Waves' },
  { id: 'materialize', label: 'Materialization' },
  { id: 'badge', label: 'Badges' },
  { id: 'title', label: 'Titles' },
];

export function CollectionScreen() {
  const [tab, setTab] = useState<CosmeticCategory>('skin');
  const save = useAppStore((s) => s.save);
  const setScreen = useAppStore((s) => s.setScreen);
  const buyCosmetic = useAppStore((s) => s.buyCosmetic);
  const equipCosmetic = useAppStore((s) => s.equipCosmetic);
  const accountUser = useAccountStore((s) => s.user);
  const syncStatus = useAccountStore((s) => s.syncStatus);

  const [previewSkinId, setPreviewSkinId] = useState(save.equipped.skinId);
  const [previewGhostColor, setPreviewGhostColor] = useState(
    getCosmeticById(save.equipped.afterimagePaletteId).paletteColors?.[0] ?? '#8B5CF6'
  );

  const items = COSMETIC_ITEMS.filter((c) => c.category === tab);
  const isEquipped = (id: string) => Object.values(save.equipped).includes(id);

  return (
    <div className="subscreen" data-testid="collection-screen">
      <header className="subscreen-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button className="btn btn-secondary btn-sm" onClick={() => setScreen('menu')}>
            <ArrowLeft size={15} /> Back
          </button>
          <div>
            <h1 className="subscreen-title">Character Collection &amp; Shop</h1>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-dim)' }}>
              Fixed GlitchCoin prices · 100% earned via gameplay · Zero loot boxes or real-money purchases
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          {accountUser && <SyncStatusBadge status={syncStatus} compact />}
          <div className="coin-badge mono">
            <Coins size={15} /> {(accountUser ? accountUser.walletBalance : save.glitchCoins).toLocaleString()}
          </div>
        </div>
      </header>

      <div className="subscreen-body">
        <div
          className="content-max"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))',
            gap: 24,
            alignItems: 'start',
          }}
        >
          {/* Rotatable 3D Robot Preview Card */}
          <div className="glass-panel" style={{ padding: 20, position: 'sticky', top: 0 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <span className="tag">LIVE 3D PREVIEW</span>
              <span style={{ fontSize: '0.76rem', color: 'var(--lavender)' }}>
                {getCosmeticById(previewSkinId).name} + Echo
              </span>
            </div>
            <CharacterPreview3D
              skinId={previewSkinId}
              afterimageColor={previewGhostColor}
              showGhostPair
            />
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 12, fontSize: '0.76rem' }}>
              <div style={{ padding: 9, borderRadius: 10, background: 'rgba(244,247,251,0.05)' }}>
                <div style={{ color: 'var(--text-dim)', fontSize: '0.66rem' }}>EQUIPPED CHASSIS</div>
                <strong>{getCosmeticById(save.equipped.skinId).name}</strong>
              </div>
              <div style={{ padding: 9, borderRadius: 10, background: 'rgba(244,247,251,0.05)' }}>
                <div style={{ color: 'var(--text-dim)', fontSize: '0.66rem' }}>ECHO PALETTE</div>
                <strong>{getCosmeticById(save.equipped.afterimagePaletteId).name}</strong>
              </div>
              <div style={{ padding: 9, borderRadius: 10, background: 'rgba(244,247,251,0.05)' }}>
                <div style={{ color: 'var(--text-dim)', fontSize: '0.66rem' }}>TRAIL</div>
                <strong>{getCosmeticById(save.equipped.trailId).name}</strong>
              </div>
              <div style={{ padding: 9, borderRadius: 10, background: 'rgba(244,247,251,0.05)' }}>
                <div style={{ color: 'var(--text-dim)', fontSize: '0.66rem' }}>RESET WAVE</div>
                <strong>{getCosmeticById(save.equipped.resetEffectId).name}</strong>
              </div>
            </div>
          </div>

          {/* Right Catalog */}
          <div style={{ gridColumn: 'span 2', minWidth: 0 }}>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 16 }}>
              {TABS.map((t) => (
                <button
                  key={t.id}
                  className={`btn btn-sm ${tab === t.id ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => setTab(t.id)}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="cards-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))' }}>
              {items.map((item) => {
                const owned = save.ownedCosmetics.includes(item.id);
                const equipped = isEquipped(item.id);
                const canAfford = save.glitchCoins >= item.price;

                return (
                  <div
                    key={item.id}
                    className="level-card"
                    style={{
                      padding: 16,
                      borderColor: equipped ? 'var(--cyan)' : undefined,
                      cursor: 'pointer',
                    }}
                    onMouseEnter={() => {
                      if (item.category === 'skin') setPreviewSkinId(item.id);
                      if (item.paletteColors?.[0]) setPreviewGhostColor(item.paletteColors[0]);
                    }}
                    onClick={() => {
                      if (item.category === 'skin') setPreviewSkinId(item.id);
                      if (item.paletteColors?.[0]) setPreviewGhostColor(item.paletteColors[0]);
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                        <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
                          {item.paletteColors ? (
                            item.paletteColors.slice(0, 5).map((hex) => (
                              <span key={hex} style={{ width: 14, height: 14, borderRadius: '50%', background: hex }} />
                            ))
                          ) : (
                            <>
                              <span style={{ width: 22, height: 22, borderRadius: 7, background: item.swatch, border: '1px solid rgba(255,255,255,0.35)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', color: '#050914', fontWeight: 800 }}>
                                {item.glyph ?? ''}
                              </span>
                              {item.swatchSecondary && (
                                <span style={{ width: 14, height: 14, borderRadius: '50%', background: item.swatchSecondary }} />
                              )}
                            </>
                          )}
                        </div>
                        {equipped && <span className="tag tag-emerald">Equipped</span>}
                      </div>

                      <h3 style={{ margin: '0 0 4px', fontSize: '1rem' }}>{item.name}</h3>
                      <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--text-muted)', lineHeight: 1.42 }}>
                        {item.description}
                      </p>
                    </div>

                    {owned ? (
                      <button
                        className={`btn btn-sm ${equipped ? 'btn-ghost' : 'btn-secondary'}`}
                        disabled={equipped}
                        onClick={(e) => {
                          e.stopPropagation();
                          equipCosmetic(item.id);
                          if (item.category === 'skin') setPreviewSkinId(item.id);
                        }}
                      >
                        <Check size={14} /> {equipped ? 'Active' : 'Equip'}
                      </button>
                    ) : (
                      <button
                        className={`btn btn-sm mono ${canAfford ? 'btn-primary' : 'btn-secondary'}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          buyCosmetic(item.id);
                        }}
                      >
                        {canAfford ? <Coins size={13} /> : <Lock size={13} />}
                        {item.price} Coins
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
