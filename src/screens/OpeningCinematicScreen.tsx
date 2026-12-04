import { useEffect, useState } from 'react';
import { FastForward } from 'lucide-react';
import { soundEngine } from '@/game/audio/soundEngine';
import { useAppStore } from '@/state/useAppStore';

const LINES: Array<{ text: string; size: string; color: string; delayMs: number }> = [
  { text: 'CHRONOS INSTITUTE', size: 'clamp(1.25rem, 3.2vw, 2.2rem)', color: '#F4F7FB', delayMs: 250 },
  { text: 'TEMPORAL EXPERIMENT 001', size: 'clamp(0.85rem, 1.8vw, 1.15rem)', color: '#94A3B8', delayMs: 1150 },
  { text: 'INITIALIZING…', size: 'clamp(0.8rem, 1.6vw, 1rem)', color: '#22D3EE', delayMs: 2100 },
  { text: 'TIME WINDOW: 60 SECONDS', size: 'clamp(0.9rem, 2vw, 1.25rem)', color: '#F4F7FB', delayMs: 3150 },
  { text: 'TEMPORAL DUPLICATION DETECTED', size: 'clamp(0.92rem, 2.1vw, 1.3rem)', color: '#C4B5FD', delayMs: 4300 },
];

export function OpeningCinematicScreen() {
  const completeCinematic = useAppStore((s) => s.completeCinematic);
  const reducedMotion = useAppStore((s) => s.settings.reducedMotion);
  const [visibleCount, setVisibleCount] = useState(0);
  const [fadingOut, setFadingOut] = useState(false);

  useEffect(() => {
    const speed = reducedMotion ? 0.45 : 1;
    const timers: number[] = [];

    LINES.forEach((line, idx) => {
      const id = window.setTimeout(() => {
        setVisibleCount(idx + 1);
        soundEngine.handleEvent({ type: 'countdown_tick', value: idx === 4 ? 1 : 5 });
      }, line.delayMs * speed);
      timers.push(id);
    });

    const fadeId = window.setTimeout(() => {
      setFadingOut(true);
      soundEngine.handleEvent({ type: 'materialize' });
    }, 5700 * speed);
    timers.push(fadeId);

    const doneId = window.setTimeout(() => {
      completeCinematic();
    }, 6450 * speed);
    timers.push(doneId);

    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'Escape' || e.code === 'Enter') {
        completeCinematic();
      }
    };
    window.addEventListener('keydown', onKey);

    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      window.removeEventListener('keydown', onKey);
    };
  }, [completeCinematic, reducedMotion]);

  return (
    <div
      className="cinematic-screen"
      data-testid="opening-cinematic"
      style={{
        transition: 'opacity 0.7s ease, background 0.7s ease',
        opacity: fadingOut ? 0 : 1,
        background: fadingOut ? '#E8F2FA' : '#03050B',
      }}
    >
      <div
        style={{
          width: 48,
          height: 48,
          borderRadius: '50%',
          border: '2px solid rgba(34,211,238,0.5)',
          boxShadow: '0 0 36px rgba(34,211,238,0.35)',
          marginBottom: 28,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <div
          style={{
            width: 14,
            height: 14,
            borderRadius: '50%',
            background: visibleCount >= 5 ? '#C4B5FD' : '#22D3EE',
          }}
        />
      </div>

      {LINES.slice(0, visibleCount).map((line) => (
        <div
          key={line.text}
          className="cinematic-line"
          style={{ fontSize: line.size, color: line.color, fontWeight: 700 }}
        >
          {line.text}
        </div>
      ))}

      <button
        className="btn btn-secondary btn-sm cinematic-skip"
        onClick={completeCinematic}
        data-testid="btn-skip-cinematic"
      >
        <FastForward size={14} /> Skip Intro
      </button>
    </div>
  );
}
