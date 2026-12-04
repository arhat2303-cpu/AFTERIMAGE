import { useEffect, useRef, useState } from 'react';
import { CameraController } from '@/game/camera/cameraController';
import { FixedTimestepClock } from '@/game/core/clock';
import { WorldSimulation, createIdleInput } from '@/game/core/simulation';
import {
  MENU_SHOWCASE_LEVEL,
  createMenuShowcaseTimelines,
} from '@/game/levels/specialLevels';
import { SceneRenderer } from '@/game/rendering/sceneRenderer';
import { useAppStore } from '@/state/useAppStore';

/**
 * Genuine animated 3D Main Menu background rendering multiple holographic Afterimages
 * cooperating inside the porcelain Chronos Grand Atrium.
 */
export function MenuBackground3D() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState(false);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    let renderer: SceneRenderer | null = null;
    let rafId = 0;

    try {
      const { settings, save } = useAppStore.getState();
      const sim = new WorldSimulation(MENU_SHOWCASE_LEVEL, {
        mode: 'replay',
        replayOnly: true,
        initialTimelines: createMenuShowcaseTimelines(),
      });

      renderer = new SceneRenderer(el, settings, save.equipped);
      renderer.buildLevel(MENU_SHOWCASE_LEVEL);

      const cam = new CameraController();
      const clock = new FixedTimestepClock();
      const idle = createIdleInput();
      let last = performance.now();
      let elapsed = 0;

      const tick = (now: number) => {
        rafId = requestAnimationFrame(tick);
        const dt = Math.min(0.08, Math.max(0.001, (now - last) / 1000));
        last = now;
        elapsed += dt;

        clock.advance(dt, () => {
          const res = sim.step(idle);
          if (res.loopExpired) {
            sim.resetWorld(true);
            for (const ev of sim.drainAVEvents()) {
              renderer?.triggerAVEffect(ev);
            }
          } else {
            sim.drainAVEvents();
          }
        });

        renderer!.syncFromSimulation(sim, dt, false);
        cam.updateCinematicOrbit(
          renderer!.camera,
          { x: -1.8, y: 0.4, z: -0.5 },
          elapsed,
          17.2,
          7.6,
          useAppStore.getState().settings.reducedMotion ? 0.02 : 0.13
        );
        renderer!.render();
      };

      rafId = requestAnimationFrame(tick);
    } catch {
      setWebglError(true);
    }

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      renderer?.dispose();
    };
  }, []);

  if (webglError) {
    return (
      <div className="webgl-fallback" aria-hidden="true">
        <div style={{ opacity: 0.45, fontSize: '0.82rem', letterSpacing: '0.2em' }}>
          CHRONOS ATRIUM · WEBGL PREVIEW UNAVAILABLE
        </div>
      </div>
    );
  }

  return <div ref={containerRef} className="canvas-layer" aria-hidden="true" />;
}
