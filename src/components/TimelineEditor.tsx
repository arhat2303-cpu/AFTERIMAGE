import { useRef, useState } from 'react';
import {
  AlertTriangle,
  Eye,
  EyeOff,
  Play,
  Redo2,
  RefreshCw,
  RotateCcw,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { AFTERIMAGE_COLORS, PATTERN_GLYPHS, SIM_HZ } from '@/game/core/constants';
import type { GameEngineController } from '@/game/core/engineController';
import type { RecordedEvent, TimelineConflict, TimelineGroupId } from '@/game/core/types';
import { useAppStore } from '@/state/useAppStore';

interface Props {
  controller: GameEngineController | null;
}

const GROUPS: TimelineGroupId[] = ['none', 'A', 'B', 'C'];

export function TimelineEditor({ controller }: Props) {
  const timelines = useAppStore((s) => s.timelines);
  const conflicts = useAppStore((s) => s.timelineConflicts);
  const canUndo = useAppStore((s) => s.canUndoTimeline);
  const canRedo = useAppStore((s) => s.canRedoTimeline);
  const selectedId = useAppStore((s) => s.selectedTimelineId);
  const setSelectedId = useAppStore((s) => s.setSelectedTimelineId);
  const scrubTick = useAppStore((s) => s.scrubTick);
  const activeLevel = useAppStore((s) => s.activeLevel);
  const showShape = useAppStore((s) => s.settings.colorIndependentIndicators);

  const [inspectedEvent, setInspectedEvent] = useState<{
    timelineName: string;
    ev: RecordedEvent;
    shiftedTick: number;
  } | null>(null);
  const [inspectedConflict, setInspectedConflict] = useState<TimelineConflict | null>(null);
  const [editingNameId, setEditingNameId] = useState<string | null>(null);
  const [nameDraft, setNameDraft] = useState('');

  const dragClipRef = useRef<{
    id: string;
    startX: number;
    origDelay: number;
    laneWidth: number;
  } | null>(null);

  const maxTicks = Math.max(SIM_HZ * 10, Math.round(activeLevel.loopSeconds * SIM_HZ));
  const selected = timelines.find((t) => t.id === selectedId) ?? timelines[0] ?? null;

  const pct = (tick: number) => `${Math.max(0, Math.min(100, (tick / maxTicks) * 100))}%`;

  const scrubFromPointer = (clientX: number, el: HTMLElement) => {
    const rect = el.getBoundingClientRect();
    const frac = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    controller?.scrubTimelineTo(Math.round(frac * maxTicks));
  };

  const activeGroups = (['A', 'B', 'C'] as const).filter((g) =>
    timelines.some((t) => t.groupId === g)
  );

  return (
    <section
      className="timeline-dock"
      aria-label="Timeline Editor"
      data-testid="timeline-editor"
    >
      {/* Top NLE Toolbar */}
      <div className="tl-toolbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span className="tag">TIMELINE EDITOR</span>
          <span className="mono" style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--cyan)' }}>
            {(scrubTick / SIM_HZ).toFixed(2)}s / {activeLevel.loopSeconds.toFixed(0)}s
          </span>
          <span style={{ fontSize: '0.72rem', color: 'var(--text-dim)' }}>
            Tick {scrubTick} · Isolated 3D Preview
          </span>
          {conflicts.length > 0 && (
            <span className="tag tag-coral">
              <AlertTriangle size={12} /> {conflicts.length} Conflict{conflicts.length > 1 ? 's' : ''}
            </span>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <button
            className="btn btn-secondary btn-xs"
            disabled={!canUndo}
            onClick={() => controller?.undoTimeline()}
            title="Undo timeline edit"
          >
            <Undo2 size={13} /> Undo
          </button>
          <button
            className="btn btn-secondary btn-xs"
            disabled={!canRedo}
            onClick={() => controller?.redoTimeline()}
            title="Redo timeline edit"
          >
            <Redo2 size={13} /> Redo
          </button>
          <button
            className="btn btn-secondary btn-xs"
            disabled={timelines.length === 0}
            onClick={() => controller?.restoreOriginalTiming()}
            title="Restore all delays to 0.0s"
          >
            <RotateCcw size={13} /> Reset Timing
          </button>
          <button
            className="btn btn-primary btn-xs"
            onClick={() => controller?.applyEditorAndRestartLoop()}
            title="Sync all edits from tick 0"
          >
            <Play size={13} /> Apply &amp; Sync Loop
          </button>
          <button
            className="btn btn-ghost btn-xs"
            onClick={() => controller?.closeTimelineEditor()}
            aria-label="Close Timeline Editor"
          >
            <X size={16} />
          </button>
        </div>
      </div>

      {/* Synchronized Group Control Strip (appears when timelines are assigned to A/B/C) */}
      {activeGroups.length > 0 && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            padding: '5px 14px',
            background: 'rgba(139, 92, 246, 0.1)',
            borderBottom: '1px solid rgba(244, 247, 251, 0.08)',
            fontSize: '0.72rem',
            flexWrap: 'wrap',
          }}
        >
          <span style={{ fontWeight: 700, color: 'var(--lavender)', letterSpacing: '0.08em' }}>
            GROUPS:
          </span>
          {activeGroups.map((g) => {
            const members = timelines.filter((t) => t.groupId === g);
            const allOn = members.every((m) => m.enabled);
            return (
              <div
                key={g}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  padding: '2px 7px',
                  borderRadius: 6,
                  background: 'rgba(8,12,24,0.55)',
                  border: '1px solid rgba(196,181,253,0.28)',
                }}
              >
                <strong style={{ color: 'var(--lavender)' }}>
                  Grp {g} ({members.length})
                </strong>
                <button
                  className="btn btn-ghost btn-xs"
                  onClick={() => controller?.setGroupEnabled(g, !allOn)}
                  title="Toggle entire group"
                >
                  {allOn ? 'Mute' : 'Enable'}
                </button>
                <button
                  className="btn btn-ghost btn-xs mono"
                  onClick={() => controller?.nudgeGroupDelay(g, -30)}
                >
                  -0.5s
                </button>
                <button
                  className="btn btn-ghost btn-xs mono"
                  onClick={() => controller?.nudgeGroupDelay(g, 30)}
                >
                  +0.5s
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Horizontal Tracks Area */}
      <div className="tl-tracks-wrap">
        {/* Scrub Ruler */}
        <div className="tl-row" style={{ minHeight: 30, borderBottomColor: 'rgba(34,211,238,0.2)' }}>
          <div style={{ fontSize: '0.7rem', color: 'var(--text-dim)', letterSpacing: '0.1em' }}>
            TRACKS ({timelines.length}) · DRAG BAR TO DELAY
          </div>
          <div
            className="tl-ruler"
            onPointerDown={(e) => {
              const target = e.currentTarget;
              target.setPointerCapture?.(e.pointerId);
              scrubFromPointer(e.clientX, target);
            }}
            onPointerMove={(e) => {
              if (e.buttons === 1) scrubFromPointer(e.clientX, e.currentTarget);
            }}
          >
            {[0, 10, 20, 30, 40, 50, 60]
              .filter((sec) => sec <= activeLevel.loopSeconds)
              .map((sec) => (
                <div
                  key={sec}
                  className="mono"
                  style={{
                    position: 'absolute',
                    left: `${(sec / activeLevel.loopSeconds) * 100}%`,
                    top: 3,
                    transform: sec === 0 ? 'none' : sec === activeLevel.loopSeconds ? 'translateX(-100%)' : 'translateX(-50%)',
                    fontSize: '0.64rem',
                    color: 'var(--text-dim)',
                    pointerEvents: 'none',
                  }}
                >
                  {sec}s
                </div>
              ))}
            <div className="tl-playhead" style={{ left: pct(scrubTick) }} />
          </div>
        </div>

        {timelines.length === 0 ? (
          <div
            style={{
              padding: '28px 16px',
              textAlign: 'center',
              color: 'var(--text-muted)',
              fontSize: '0.88rem',
            }}
          >
            No Afterimages recorded yet. Close the editor, perform an action, and press{' '}
            <span className="key-cap">R</span> to save your first timeline track.
          </div>
        ) : (
          timelines.map((tl) => {
            const tlConflicts = conflicts.filter((c) => c.timelineId === tl.id);
            const isSel = selected?.id === tl.id;
            const endTick = Math.min(maxTicks, tl.delayTicks + tl.durationTicks);
            const widthTicks = Math.max(24, endTick - tl.delayTicks);

            return (
              <div
                key={tl.id}
                className={`tl-row ${isSel ? 'selected' : ''}`}
                onClick={() => setSelectedId(tl.id)}
              >
                {/* Left Track Header */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, paddingLeft: 4 }}>
                  <button
                    className="btn btn-ghost btn-xs"
                    style={{ padding: 3 }}
                    onClick={(e) => {
                      e.stopPropagation();
                      controller?.setTimelineEnabled(tl.id, !tl.enabled);
                    }}
                    title={tl.enabled ? 'Disable timeline' : 'Enable timeline'}
                  >
                    {tl.enabled ? <Eye size={14} color={tl.color} /> : <EyeOff size={14} />}
                  </button>

                  <span
                    style={{
                      width: 20,
                      height: 20,
                      borderRadius: 6,
                      background: tl.color,
                      color: '#050914',
                      fontSize: '0.66rem',
                      fontWeight: 800,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    {showShape ? PATTERN_GLYPHS[tl.shape] : tl.order}
                  </span>

                  {editingNameId === tl.id ? (
                    <input
                      className="text-input"
                      style={{ width: 96, padding: '2px 5px', fontSize: '0.76rem' }}
                      value={nameDraft}
                      autoFocus
                      onChange={(e) => setNameDraft(e.target.value)}
                      onBlur={() => {
                        controller?.renameTimeline(tl.id, nameDraft);
                        setEditingNameId(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          controller?.renameTimeline(tl.id, nameDraft);
                          setEditingNameId(null);
                        }
                      }}
                    />
                  ) : (
                    <button
                      style={{
                        fontSize: '0.78rem',
                        fontWeight: 600,
                        maxWidth: 96,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                        textAlign: 'left',
                      }}
                      title="Double-click to rename"
                      onDoubleClick={() => {
                        setEditingNameId(tl.id);
                        setNameDraft(tl.name);
                      }}
                    >
                      {tl.name}
                    </button>
                  )}

                  <span className="mono" style={{ fontSize: '0.66rem', color: 'var(--text-dim)', marginLeft: 'auto' }}>
                    {tl.delayTicks > 0 ? `+${(tl.delayTicks / SIM_HZ).toFixed(1)}s` : `${(tl.durationTicks / SIM_HZ).toFixed(1)}s`}
                  </span>

                  <button
                    className="btn btn-ghost btn-xs"
                    style={{ fontSize: '0.62rem', padding: '2px 5px' }}
                    title="Solo timeline"
                    onClick={(e) => {
                      e.stopPropagation();
                      controller?.soloTimeline(tl.id);
                    }}
                  >
                    S
                  </button>
                </div>

                {/* Horizontal Clip Lane */}
                <div
                  className="tl-lane"
                  onClick={(e) => scrubFromPointer(e.clientX, e.currentTarget)}
                >
                  {/* Hold-position dashed tail when player ended recording early */}
                  {tl.enabled && tl.afterEndBehavior === 'hold' && endTick < maxTicks && (
                    <div
                      className="tl-hold-tail"
                      style={{
                        left: pct(endTick),
                        right: '0%',
                        borderTopColor: `${tl.color}66`,
                      }}
                      title="Holds final position until loop ends"
                    />
                  )}

                  {/* Draggable Recording Clip */}
                  <div
                    className={`tl-clip ${tl.enabled ? '' : 'disabled'}`}
                    style={{
                      left: pct(tl.delayTicks),
                      width: `${Math.max(1.2, (widthTicks / maxTicks) * 100)}%`,
                      background: `linear-gradient(90deg, ${tl.color}, ${tl.color}CC)`,
                    }}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      setSelectedId(tl.id);
                      const lane = e.currentTarget.parentElement;
                      if (!lane) return;
                      e.currentTarget.setPointerCapture?.(e.pointerId);
                      dragClipRef.current = {
                        id: tl.id,
                        startX: e.clientX,
                        origDelay: tl.delayTicks,
                        laneWidth: Math.max(1, lane.getBoundingClientRect().width),
                      };
                    }}
                    onPointerMove={(e) => {
                      const d = dragClipRef.current;
                      if (!d || d.id !== tl.id || e.buttons !== 1) return;
                      const deltaPx = e.clientX - d.startX;
                      const deltaTicks = Math.round((deltaPx / d.laneWidth) * maxTicks);
                      controller?.setTimelineDelay(tl.id, d.origDelay + deltaTicks);
                    }}
                    onPointerUp={() => {
                      dragClipRef.current = null;
                    }}
                  >
                    <span>
                      T{tl.order} · {(tl.durationTicks / SIM_HZ).toFixed(1)}s
                      {tl.groupId !== 'none' ? ` [${tl.groupId}]` : ''}
                    </span>
                  </div>

                  {/* Interaction & Jump Markers (shifted by delayTicks!) */}
                  {tl.events.map((ev) => {
                    const st = ev.tick + tl.delayTicks;
                    if (st > maxTicks) return null;
                    const isJump = ev.type === 'jump';
                    return (
                      <div
                        key={ev.id}
                        className={`tl-marker ${isJump ? 'jump' : ''}`}
                        style={{ left: pct(st) }}
                        title={`${ev.type} @ ${(st / SIM_HZ).toFixed(2)}s`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setInspectedConflict(null);
                          setInspectedEvent({ timelineName: tl.name, ev, shiftedTick: st });
                          controller?.scrubTimelineTo(st);
                        }}
                      />
                    );
                  })}

                  {/* Conflict Warning Markers */}
                  {tlConflicts.map((cf) => (
                    <div
                      key={cf.id}
                      className="tl-marker conflict"
                      style={{ left: pct(cf.tick) }}
                      title={`Conflict: ${cf.message}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        setInspectedEvent(null);
                        setInspectedConflict(cf);
                        controller?.scrubTimelineTo(cf.tick);
                      }}
                    />
                  ))}

                  <div className="tl-playhead" style={{ left: pct(scrubTick) }} />
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Bottom Selected Track & Event/Conflict Inspector */}
      {selected && (
        <div className="tl-inspector">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <strong style={{ color: selected.color }}>
              T{selected.order}: {selected.name}
            </strong>
            <button
              className="btn btn-secondary btn-xs"
              onClick={() => {
                setEditingNameId(selected.id);
                setNameDraft(selected.name);
              }}
            >
              Rename
            </button>

            {/* Color swatch selector */}
            <div style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}>
              {AFTERIMAGE_COLORS.slice(0, 6).map((c) => (
                <button
                  key={c.id}
                  onClick={() => controller?.setTimelineColor(selected.id, c.hex)}
                  title={c.name}
                  style={{
                    width: 16,
                    height: 16,
                    borderRadius: '50%',
                    background: c.hex,
                    border: selected.color === c.hex ? '2px solid #FFFFFF' : '1px solid rgba(255,255,255,0.2)',
                  }}
                />
              ))}
            </div>

            {/* Precision Delay Controls */}
            <span style={{ color: 'var(--text-dim)', marginLeft: 4 }}>Delay:</span>
            <button
              className="btn btn-secondary btn-xs mono"
              onClick={() => controller?.nudgeTimelineDelay(selected.id, -60)}
            >
              -1s
            </button>
            <button
              className="btn btn-secondary btn-xs mono"
              onClick={() => controller?.nudgeTimelineDelay(selected.id, -6)}
            >
              -0.1s
            </button>
            <span className="mono" style={{ minWidth: 44, textAlign: 'center', color: 'var(--cyan)' }}>
              {(selected.delayTicks / SIM_HZ).toFixed(1)}s
            </span>
            <button
              className="btn btn-secondary btn-xs mono"
              onClick={() => controller?.nudgeTimelineDelay(selected.id, 6)}
            >
              +0.1s
            </button>
            <button
              className="btn btn-secondary btn-xs mono"
              onClick={() => controller?.nudgeTimelineDelay(selected.id, 60)}
            >
              +1s
            </button>

            {/* Group Assignment */}
            <select
              className="text-input"
              style={{ padding: '3px 6px', fontSize: '0.72rem' }}
              value={selected.groupId}
              onChange={(e) =>
                controller?.setTimelineGroup(selected.id, e.target.value as TimelineGroupId)
              }
              aria-label="Timeline Group"
            >
              {GROUPS.map((g) => (
                <option key={g} value={g} style={{ background: '#080C18' }}>
                  {g === 'none' ? 'No Group' : `Group ${g}`}
                </option>
              ))}
            </select>

            <button
              className="btn btn-secondary btn-xs"
              onClick={() =>
                controller?.setTimelineAfterEnd(
                  selected.id,
                  selected.afterEndBehavior === 'hold' ? 'vanish' : 'hold'
                )
              }
              title="Toggle behavior after early recording finishes"
            >
              End: {selected.afterEndBehavior === 'hold' ? 'Hold' : 'Vanish'}
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <button
              className="btn btn-secondary btn-xs"
              onClick={() => controller?.replaceTimelineRecording(selected.id)}
              title="Re-record this specific timeline slot"
            >
              <RefreshCw size={12} /> Replace
            </button>
            <button
              className="btn btn-danger btn-xs"
              onClick={() => controller?.deleteTimeline(selected.id)}
            >
              <Trash2 size={12} /> Delete
            </button>
          </div>

          {inspectedConflict && (
            <div style={{ width: '100%', color: '#FECDD3', fontSize: '0.75rem' }}>
              <strong>⚠ Conflict @ {(inspectedConflict.tick / SIM_HZ).toFixed(2)}s ({inspectedConflict.code}):</strong>{' '}
              {inspectedConflict.message}
            </div>
          )}
          {inspectedEvent && !inspectedConflict && (
            <div style={{ width: '100%', color: 'var(--lavender)', fontSize: '0.75rem' }}>
              <strong>◆ Event:</strong> {inspectedEvent.timelineName} →{' '}
              <span className="mono">{inspectedEvent.ev.type}</span>
              {inspectedEvent.ev.targetId ? ` (${inspectedEvent.ev.targetId})` : ''} @{' '}
              {(inspectedEvent.shiftedTick / SIM_HZ).toFixed(2)}s (tick {inspectedEvent.shiftedTick})
            </div>
          )}
        </div>
      )}
    </section>
  );
}
