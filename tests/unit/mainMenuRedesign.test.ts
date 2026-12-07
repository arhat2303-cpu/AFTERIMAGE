import fs from 'node:fs';
import path from 'node:path';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  evaluateMenuEchoPose,
  MENU_ARENA_CENTER,
  MENU_ECHO_SPECS,
} from '@/components/MenuBackground3D';
import { getRankForXp } from '@/data/cosmetics';
import { CAMPAIGN_LEVELS } from '@/game/levels/campaignLevels';
import { FieldGuideScreen } from '@/screens/FieldGuideScreen';
import { MainMenuScreen } from '@/screens/MainMenuScreen';
import { useAccountStore } from '@/state/useAccountStore';
import { useAppStore } from '@/state/useAppStore';
import { createDefaultSaveData, createDefaultSettings } from '@/storage/saveSystem';

// Enable React 19 act() test warnings suppression cleanly inside jsdom
(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

function mountElement(el: React.ReactElement): { container: HTMLDivElement; root: Root } {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(el);
  });
  return { container, root };
}

function unmountElement(container: HTMLDivElement, root: Root): void {
  act(() => {
    root.unmount();
  });
  container.remove();
}

describe('AFTERIMAGE — Premium Main Menu Redesign & GlitchWorks Branding', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    // jsdom omits WebGL; returning null triggers MenuBackground3D's graceful fallback cleanly
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    useAppStore.setState({
      screen: 'menu',
      save: createDefaultSaveData(),
      settings: createDefaultSettings(),
      savedReplays: [],
      toasts: [],
    });
    useAccountStore.setState({
      initialized: true,
      initializing: false,
      user: null,
      syncStatus: 'guest',
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('renders GlitchWorks branding, honest LOOP STABLE / GUEST PLAYER pills, hero copy, and exact title', () => {
    const { container, root } = mountElement(React.createElement(MainMenuScreen));

    expect(container.querySelector('[data-testid="main-menu"]')).not.toBeNull();
    expect(container.textContent).toContain('GW');
    expect(container.textContent).toContain('GLITCHWORKS');
    expect(container.textContent).toContain('TEMPORAL DIVISION');
    expect(container.textContent).toContain('LOOP STABLE');

    const signInBtn = container.querySelector('[data-testid="btn-sign-in"]');
    expect(signInBtn?.textContent?.trim()).toBe('SIGN IN');

    expect(container.textContent).toContain('GLITCHWORKS PRESENTS');
    const h1 = container.querySelector('h1');
    expect(h1?.textContent).toBe('AFTERIMAGE');
    expect(h1?.querySelector('.menu-title-after')?.textContent).toBe('AFTER');
    expect(h1?.querySelector('.menu-title-image')?.textContent).toBe('IMAGE');

    expect(container.textContent).toContain('60 SECONDS. INFINITE SELVES.');
    expect(container.textContent).toContain(
      'You are your own teammate. Record an attempt, let the loop reset, and solve the chamber alongside every version of yourself you have ever been.'
    );

    const playBtn = container.querySelector('[data-testid="btn-play-hero"]');
    expect(playBtn?.textContent?.trim()).toBe('PLAY');

    const campBtn = container.querySelector('[data-testid="btn-campaign"]');
    expect(campBtn?.textContent?.trim()).toBe('CAMPAIGN');

    expect(container.querySelector('.menu-bg-fallback')).not.toBeNull();
    unmountElement(container, root);

    // Repeated mount/unmount cycles (simulating menu <-> gameplay transitions) leave zero leaked window listeners
    const addWinSpy = vi.spyOn(window, 'addEventListener');
    const remWinSpy = vi.spyOn(window, 'removeEventListener');
    for (let i = 0; i < 4; i++) {
      const m = mountElement(React.createElement(MainMenuScreen));
      unmountElement(m.container, m.root);
    }
    expect(remWinSpy.mock.calls.length).toBeGreaterThanOrEqual(addWinSpy.mock.calls.length);
  });

  it('shows a subtle RESTORING SESSION indicator instead of SIGN IN while authentication is being restored', () => {
    useAccountStore.setState({ initialized: false, initializing: true, user: null });
    const { container, root } = mountElement(React.createElement(MainMenuScreen));

    const restoring = container.querySelector('[data-testid="btn-sign-in-restoring"]');
    expect(restoring?.textContent).toContain('RESTORING SESSION');
    expect(container.querySelector('[data-testid="btn-sign-in"]')).toBeNull();
    unmountElement(container, root);
  });

  it('reads genuine live player stats (actual 40 campaign chambers, rank, GlitchCoins) and updates dynamically', () => {
    const { container, root } = mountElement(React.createElement(MainMenuScreen));

    const defaultRank = getRankForXp(0).current.name.toUpperCase();
    const statsRow = container.querySelector('[data-testid="menu-stats-row"]');
    expect(statsRow?.textContent).toContain(`0/${CAMPAIGN_LEVELS.length} CHAMBERS`);
    expect(CAMPAIGN_LEVELS.length).toBe(40);
    expect(statsRow?.textContent).toContain(defaultRank);
    expect(statsRow?.textContent).toContain('0 GC');

    // Simulate completing 4 campaign levels, gaining XP and GlitchCoins
    const updatedSave = createDefaultSaveData();
    updatedSave.glitchCoins = 425;
    updatedSave.xp = 680;
    for (let i = 0; i < 4; i++) {
      updatedSave.levelProgress[CAMPAIGN_LEVELS[i].id] = {
        completed: true,
        stars: 3,
        bestTimelines: 2,
        bestTimeSeconds: 18.4,
        bestScore: 1500,
      };
    }

    act(() => {
      useAppStore.setState({ save: updatedSave });
    });

    const updatedRank = getRankForXp(680).current.name.toUpperCase();
    expect(statsRow?.textContent).toContain('4/40 CHAMBERS');
    expect(statsRow?.textContent).toContain(updatedRank);
    expect(statsRow?.textContent).toContain('425 GC');

    // Primary hero button switches from PLAY to CONTINUE once progress exists
    const playBtn = container.querySelector('[data-testid="btn-play-hero"]');
    expect(playBtn?.textContent?.trim()).toBe('CONTINUE');

    unmountElement(container, root);
  });

  it('labels Leaderboard honestly as local (never "verified") and wires all 4 primary cards to real screens', () => {
    const { container, root } = mountElement(React.createElement(MainMenuScreen));

    const cards: Array<[string, string, string]> = [
      ['card-collection', 'COLLECTION', 'collection'],
      ['card-leaderboard', 'LEADERBOARD', 'leaderboards'],
      ['card-guide', 'FIELD GUIDE', 'guide'],
      ['btn-settings', 'SETTINGS', 'settings'],
    ];

    const leaderboardCard = container.querySelector('[data-testid="card-leaderboard"]');
    expect(leaderboardCard?.textContent?.toLowerCase()).toContain('local');
    expect(leaderboardCard?.textContent?.toLowerCase()).not.toContain('verified');

    for (const [testId, expectedTitle, expectedScreen] of cards) {
      act(() => {
        useAppStore.setState({ screen: 'menu' });
      });
      const el = container.querySelector(`[data-testid="${testId}"]`) as HTMLButtonElement | null;
      expect(el).not.toBeNull();
      expect(el?.textContent).toContain(expectedTitle);
      act(() => {
        el!.click();
      });
      expect(useAppStore.getState().screen).toBe(expectedScreen);
    }

    unmountElement(container, root);
  });

  it('keeps every existing secondary game mode and tool directly accessible from the menu', () => {
    const { container, root } = mountElement(React.createElement(MainMenuScreen));

    const expectedStripButtons: Array<[string, string]> = [
      ['btn-daily-loop', 'play'],
      ['btn-modes', 'modes'],
      ['btn-factory', 'play'],
      ['btn-sandbox', 'play'],
      ['btn-replay-theatre', 'replay'],
      ['btn-level-creator', 'editor'],
      ['btn-achievements', 'achievements'],
    ];

    for (const [testId, expectedScreen] of expectedStripButtons) {
      act(() => {
        useAppStore.setState({ screen: 'menu' });
      });
      const btn = container.querySelector(`[data-testid="${testId}"]`) as HTMLButtonElement | null;
      expect(btn).not.toBeNull();
      act(() => {
        btn!.click();
      });
      expect(useAppStore.getState().screen).toBe(expectedScreen);
    }

    unmountElement(container, root);
  });

  it('runs cinematic PLAY transition cleanly, cleans up timer on unmount, honors reducedMotion, and never auto-locks pointer', () => {
    const requestPointerLockSpy = vi.fn();
    Object.defineProperty(HTMLElement.prototype, 'requestPointerLock', {
      configurable: true,
      value: requestPointerLockSpy,
    });

    // Standard mode: enters brief cinematic launch state before opening cinematic/chamber
    const { container, root } = mountElement(React.createElement(MainMenuScreen));
    const rootEl = container.querySelector('[data-testid="main-menu"]');
    const playBtn = container.querySelector('[data-testid="btn-play-hero"]') as HTMLButtonElement;

    act(() => {
      playBtn.click();
    });
    expect(rootEl?.getAttribute('data-launching')).toBe('true');
    expect(requestPointerLockSpy).not.toHaveBeenCalled();

    // Unmounting mid-transition must cancel pending timer so screen does not flip later
    unmountElement(container, root);
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(useAppStore.getState().screen).toBe('menu');

    // Full launch transition resolves into Opening Cinematic on fresh save
    const m2 = mountElement(React.createElement(MainMenuScreen));
    const playBtn2 = m2.container.querySelector('[data-testid="btn-play-hero"]') as HTMLButtonElement;
    act(() => {
      playBtn2.click();
    });
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(useAppStore.getState().screen).toBe('cinematic');
    expect(requestPointerLockSpy).not.toHaveBeenCalled();
    unmountElement(m2.container, m2.root);

    // Reduced motion launches immediately without artificial wait
    const settings = createDefaultSettings();
    settings.reducedMotion = true;
    const saveWithCinematic = createDefaultSaveData();
    saveWithCinematic.seenCinematic = true;
    useAppStore.setState({ screen: 'menu', settings, save: saveWithCinematic });

    const m3 = mountElement(React.createElement(MainMenuScreen));
    const playBtn3 = m3.container.querySelector('[data-testid="btn-play-hero"]') as HTMLButtonElement;
    act(() => {
      playBtn3.click();
    });
    expect(useAppStore.getState().screen).toBe('play');
    expect(requestPointerLockSpy).not.toHaveBeenCalled();
    unmountElement(m3.container, m3.root);
  });

  it('renders interactive Field Guide tabs and Opening Briefing replay control', () => {
    const { container, root } = mountElement(React.createElement(FieldGuideScreen));
    expect(container.querySelector('[data-testid="guide-screen"]')).not.toBeNull();
    expect(container.textContent).toContain('60 Seconds. Infinite Selves.');

    const tabs = Array.from(container.querySelectorAll('[role="tab"]')) as HTMLButtonElement[];
    expect(tabs.length).toBe(4);

    // Switch to Controls & Camera tab
    act(() => {
      tabs[1].click();
    });
    expect(container.textContent).toContain('Pointer Lock');
    expect(container.textContent).toContain('Scroll Wheel');

    // Switch to Timeline Editor tab
    act(() => {
      tabs[2].click();
    });
    expect(container.textContent).toContain('Mastering the Timeline Editor');

    // Switch to Chamber Systems tab
    act(() => {
      tabs[3].click();
    });
    expect(container.textContent).toContain('AND / OR / NOT / SEQUENTIAL Gates');

    // Opening Briefing button transitions cleanly to cinematic
    const briefBtn = container.querySelector('[data-testid="btn-replay-cinematic"]') as HTMLButtonElement;
    act(() => {
      briefBtn.click();
    });
    expect(useAppStore.getState().screen).toBe('cinematic');

    unmountElement(container, root);
  });

  it('choreographs 5 distinct holographic Afterimage echoes deterministically with jump, pause, and materialize states', () => {
    expect(MENU_ECHO_SPECS.length).toBe(5);
    const colors = new Set(MENU_ECHO_SPECS.map((s) => s.color));
    expect(colors.size).toBe(5);
    expect(colors.has('#22D3EE')).toBe(true); // Cyan
    expect(colors.has('#8B5CF6')).toBe(true); // Violet
    expect(colors.has('#F472B6')).toBe(true); // Magenta
    expect(colors.has('#FBBF24')).toBe(true); // Gold
    expect(colors.has('#34D399')).toBe(true); // Emerald

    let sawJump = false;
    let sawInteract = false;
    let sawMaterialize = false;

    for (const spec of MENU_ECHO_SPECS) {
      for (let t = 0; t <= 24; t += 0.25) {
        const pose = evaluateMenuEchoPose(spec, t);
        expect(Number.isFinite(pose.x)).toBe(true);
        expect(Number.isFinite(pose.y)).toBe(true);
        expect(Number.isFinite(pose.z)).toBe(true);
        expect(Number.isFinite(pose.yaw)).toBe(true);
        expect(pose.materialize).toBeGreaterThan(0);
        expect(pose.materialize).toBeLessThanOrEqual(1);

        const dist = Math.hypot(pose.x - MENU_ARENA_CENTER.x, pose.z - MENU_ARENA_CENTER.z);
        expect(dist).toBeCloseTo(spec.radius, 4);

        if (pose.animState === 'jump' && pose.y > 0.5) sawJump = true;
        if (pose.animState === 'interact' && pose.speedScale === 0) sawInteract = true;
        if (pose.animState === 'materialize' && pose.materialize < 0.9) sawMaterialize = true;
      }
    }

    expect(sawJump).toBe(true);
    expect(sawInteract).toBe(true);
    expect(sawMaterialize).toBe(true);
    // Pure choreographer must never pollute browser storage
    expect(localStorage.length).toBe(0);
  });

  it('ships exact title, meta description, Open Graph tags, favicon, OG preview SVG, and preserved netlify.toml', () => {
    const repoRoot = path.resolve(__dirname, '../..');
    const html = fs.readFileSync(path.join(repoRoot, 'index.html'), 'utf8');
    expect(html).toContain('<title>AFTERIMAGE — 60 Seconds. Infinite Selves. | GlitchWorks</title>');
    expect(html).toContain(
      'Cooperate with your previous selves in AFTERIMAGE, a cinematic 3D time-loop puzzle game by GlitchWorks. Record, reset, synchronize and solve.'
    );
    expect(html).toContain('property="og:title"');
    expect(html).toContain('property="og:description"');
    expect(html).toContain('property="og:image" content="/icons/og-preview.svg"');
    expect(html).toContain('href="/icons/favicon.svg"');

    expect(fs.existsSync(path.join(repoRoot, 'public/icons/favicon.svg'))).toBe(true);
    expect(fs.existsSync(path.join(repoRoot, 'public/icons/og-preview.svg'))).toBe(true);
    expect(fs.existsSync(path.join(repoRoot, 'public/manifest.webmanifest'))).toBe(true);
    expect(fs.existsSync(path.join(repoRoot, 'netlify.toml'))).toBe(true);
  });
});
