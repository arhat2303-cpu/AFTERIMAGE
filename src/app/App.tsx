import { useEffect } from 'react';
import { AuthModal } from '@/components/AuthModal';
import { GuestMigrationModal } from '@/components/GuestMigrationModal';
import { ProfileModal } from '@/components/ProfileModal';
import { TemporalAssistanceModal } from '@/components/TemporalAssistanceModal';
import { ToastLayer } from '@/components/ToastLayer';
import { soundEngine } from '@/game/audio/soundEngine';
import { decodeLevelShareCode, extractLevelCodeFromInput } from '@/game/levels/shareCode';
import { AchievementsScreen } from '@/screens/AchievementsScreen';
import { CampaignScreen } from '@/screens/CampaignScreen';
import { ChapterCompletionScreen } from '@/screens/ChapterCompletionScreen';
import { EchoGuideScreen } from '@/screens/EchoGuideScreen';
import { CollectionScreen } from '@/screens/CollectionScreen';
import { FieldGuideScreen } from '@/screens/FieldGuideScreen';
import { GameplayScreen } from '@/screens/GameplayScreen';
import { LeaderboardsScreen } from '@/screens/LeaderboardsScreen';
import { LevelCreatorScreen } from '@/screens/LevelCreatorScreen';
import { MainMenuScreen } from '@/screens/MainMenuScreen';
import { ModesScreen } from '@/screens/ModesScreen';
import { OpeningCinematicScreen } from '@/screens/OpeningCinematicScreen';
import { ReplayTheatreScreen } from '@/screens/ReplayTheatreScreen';
import { SettingsScreen } from '@/screens/SettingsScreen';
import { useAccountStore } from '@/state/useAccountStore';
import { useAppStore } from '@/state/useAppStore';

export function App() {
  const screen = useAppStore((s) => s.screen);
  const activeGuideLevelId = useAppStore((s) => s.activeGuideLevelId);
  const reducedMotion = useAppStore((s) => s.settings.reducedMotion);
  const hydrateAsync = useAppStore((s) => s.hydrateAsync);

  useEffect(() => {
    void hydrateAsync();
    void useAccountStore.getState().initialize();

    // Open shared custom level from #level=AI1_... URL hash (strictly schema-validated, zero code execution)
    const checkHashLevel = async () => {
      const code = extractLevelCodeFromInput(window.location.hash);
      if (!code) return;
      const res = await decodeLevelShareCode(code);
      if (res.valid && res.level) {
        const st = useAppStore.getState();
        st.openEditor(res.level);
        st.pushToast({
          kind: 'info',
          title: `Loaded shared level "${res.level.name}"`,
          subtitle: 'Click Test Level to play or Save to keep locally.',
        });
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      } else {
        useAppStore.getState().pushToast({
          kind: 'warning',
          title: 'Invalid shared level link',
          subtitle: res.errors[0],
        });
      }
    };
    void checkHashLevel();

    // Respect browser autoplay policies: unlock Web Audio smoothly on first user interaction
    const unlockOnce = () => {
      soundEngine.unlock();
      window.removeEventListener('pointerdown', unlockOnce);
      window.removeEventListener('keydown', unlockOnce);
    };
    window.addEventListener('pointerdown', unlockOnce, { passive: true });
    window.addEventListener('keydown', unlockOnce, { passive: true });

    // Prevent unintended iOS Safari elastic bounce scrolling on gameplay touch
    const preventGesture = (e: Event) => e.preventDefault();
    document.addEventListener('gesturestart', preventGesture);

    return () => {
      window.removeEventListener('pointerdown', unlockOnce);
      window.removeEventListener('keydown', unlockOnce);
      document.removeEventListener('gesturestart', preventGesture);
      useAccountStore.getState().cleanupListeners();
    };
  }, [hydrateAsync]);

  return (
    <div className="app-root" data-reduced-motion={reducedMotion ? 'true' : 'false'}>
      {screen === 'menu' && <MainMenuScreen />}
      {screen === 'cinematic' && <OpeningCinematicScreen />}
      {screen === 'chapter_complete' && <ChapterCompletionScreen />}
      {screen === 'campaign' && <CampaignScreen />}
      {screen === 'modes' && <ModesScreen />}
      {screen === 'play' && <GameplayScreen />}
      {screen === 'replay' && <ReplayTheatreScreen />}
      {screen === 'editor' && <LevelCreatorScreen />}
      {screen === 'collection' && <CollectionScreen />}
      {screen === 'achievements' && <AchievementsScreen />}
      {screen === 'leaderboards' && <LeaderboardsScreen />}
      {screen === 'guide' && <FieldGuideScreen />}
      {screen === 'settings' && <SettingsScreen />}
      {/* Echo Guide is a full-screen spectator player that overlays gameplay (never mutates it). */}
      {activeGuideLevelId && <EchoGuideScreen />}
      <TemporalAssistanceModal />
      <AuthModal />
      <ProfileModal />
      <GuestMigrationModal />
      <ToastLayer />
    </div>
  );
}
