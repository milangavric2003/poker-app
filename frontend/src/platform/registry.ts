import { lazy, type ComponentType, type LazyExoticComponent } from 'react';
import type { GameId } from '../../../shared/platform/games';

/**
 * Frontend half of every game in GAME_CATALOG. The `Record<GameId, ...>` type
 * makes a catalog entry without a component a compile error. Each game is a
 * separate lazy chunk, so the lobby does not download game code.
 */
export const GAME_COMPONENTS: Record<GameId, LazyExoticComponent<ComponentType>> = {
  poker: lazy(() => import('../games/poker/PokerGame').then(module => ({ default: module.PokerGame }))),
  snake: lazy(() => import('../games/snake/SnakeGame').then(module => ({ default: module.SnakeGame }))),
  blocks: lazy(() => import('../games/blocks/BlocksGame').then(module => ({ default: module.BlocksGame }))),
};
