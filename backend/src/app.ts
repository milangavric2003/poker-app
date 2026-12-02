import { pokerServerModule, type PokerDependencies } from './games/poker/index.js';
import { createPlatformApp } from './platform/app.js';

export { productionAiDependencies } from './games/poker/index.js';

/**
 * Composition root: the platform plus every server-side game. Browser-only games
 * have no backend module. `poker` overrides exist for tests and the security demo.
 */
export function buildApp(poker: Partial<PokerDependencies> = {}) {
  return createPlatformApp([pokerServerModule(poker)]);
}
