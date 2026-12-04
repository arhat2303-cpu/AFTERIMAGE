import { useEffect } from 'react';
import { ToastLayer } from '@/components/ToastLayer';
import { soundEngine } from '@/game/audio/soundEngine';
import { AchievementsScreen } from '@/screens/AchievementsScreen';
import { CampaignScreen } from '@/screens/CampaignScreen';
import { CollectionScreen } from '@/screens/CollectionScreen';
import { GameplayScreen } from '@/screens/GameplayScreen';
import { LeaderboardsScreen } from '@/screens/LeaderboardsScreen';
import { LevelCreatorScreen } from '@/screens/LevelCreatorScreen';
import { MainMenuScreen } from '@/screens/MainMenuScreen';
import { ModesScreen } from '@/screens/ModesScreen';
import { OpeningCinematicScreen } from '@/screens/OpeningCinematicScreen';
import { ReplayTheatreScreen } from '@/screens/ReplayTheatreScreen';
import { SettingsScreen } from '@/screens/SettingsScreen';
import { useAppStore } from '@/state/useAppStore';

export function App() {
  const screen = useAppStore((s) => s.screen);
  const hydrateAsync = useAppStore((s) => s.hydrateAsync);

  useEffect(() => {
    void hydrateAsync();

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
    };
  }, [hydrateAsync]);

  return (
    <div className="app-root">
      {screen === 'menu' && <MainMenuScreen />}
      {screen === 'cinematic' && <OpeningCinematicScreen />}
      {screen === 'campaign' && <CampaignScreen />}
      {screen === 'modes' && <ModesScreen />}
      {screen === 'play' && <GameplayScreen />}
      {screen === 'replay' && <ReplayTheatreScreen />}
      {screen === 'editor' && <LevelCreatorScreen />}
      {screen === 'collection' && <CollectionScreen />}
      {screen === 'achievements' && <AchievementsScreen />}
      {screen === 'leaderboards' && <LeaderboardsScreen />}
      {screen === 'settings' && <SettingsScreen />}
      <ToastLayer />
    </div>
  );
}
