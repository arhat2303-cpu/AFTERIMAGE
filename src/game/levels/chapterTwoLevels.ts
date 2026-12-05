import type { LevelDefinition } from '@/game/core/types';
import { CHAPTER_TWO_PART_A } from './chapterTwoPartA';
import { CHAPTER_TWO_PART_B } from './chapterTwoPartB';

/**
 * Complete Chapter II — Beyond the Loop campaign (Chambers 21–40).
 * Organized into lazy-loadable modular part files so future chapters
 * (Chapter III+) can plug cleanly into the same registry without bloating core files.
 */
export const CHAPTER_TWO_LEVELS: LevelDefinition[] = [
  ...CHAPTER_TWO_PART_A,
  ...CHAPTER_TWO_PART_B,
];

/**
 * Dynamic async loader helper supporting lazy chapter initialization
 * and future expandable chapter bundles.
 */
export async function loadChapterTwoLevelsAsync(): Promise<LevelDefinition[]> {
  const [partA, partB] = await Promise.all([
    import('./chapterTwoPartA'),
    import('./chapterTwoPartB'),
  ]);
  return [...partA.CHAPTER_TWO_PART_A, ...partB.CHAPTER_TWO_PART_B];
}
