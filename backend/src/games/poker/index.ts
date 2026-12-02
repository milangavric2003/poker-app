import { randomBytes } from 'node:crypto';
import type { ServerGameModule } from '../../platform/app.js';
import { loadAiConfig } from './ai/config.js';
import { createGeminiProvider } from './ai/providers/gemini.js';
import type { RandomSource } from './engine/types.js';
import { registerRoutes } from './routes.js';
import { GameSession, type SessionDependencies } from './session.js';

export type PokerDependencies = SessionDependencies;

class SeededRandom implements RandomSource {
  constructor(private state: number) {}
  next(): number {
    this.state ^= this.state << 13; this.state ^= this.state >>> 17; this.state ^= this.state << 5;
    return (this.state >>> 0) / 0x1_0000_0000;
  }
  clone(): RandomSource { return new SeededRandom(this.state); }
}

function secureRandom(): RandomSource { return new SeededRandom(randomBytes(4).readUInt32LE(0)); }

/** Gemini config/provider from the environment; without a key AI stays off. */
export function productionAiDependencies(
  env: Readonly<Record<string, string | undefined>> = process.env,
  providerFactory: (apiKey: string) => NonNullable<SessionDependencies['aiProvider']> = createGeminiProvider,
): Partial<Pick<SessionDependencies, 'aiConfig' | 'aiProvider'>> {
  const aiConfig = loadAiConfig(env);
  return aiConfig.enabled && aiConfig.apiKey
    ? { aiConfig, aiProvider: providerFactory(aiConfig.apiKey) }
    : { aiConfig };
}

/** Server module for the platform; tests may inject deck/bot RNG, clock and AI fakes. */
export function pokerServerModule(dependencies: Partial<PokerDependencies> = {}): ServerGameModule {
  const resolved: PokerDependencies = { deckRandom: secureRandom(), botRandom: secureRandom(), ...dependencies };
  return pokerModuleForSession(new GameSession(resolved));
}

/** Mounts an existing session (tests that prepare canonical state in-process). */
export function pokerModuleForSession(session: GameSession): ServerGameModule {
  return { id: 'poker', register: scope => registerRoutes(scope, session) };
}
