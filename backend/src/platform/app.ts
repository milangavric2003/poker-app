import Fastify, { type FastifyInstance } from 'fastify';
import { gameApiPrefix, type GameId } from '../../../shared/platform/games.js';
import { platformErrorHandler, sendError } from './errors.js';

/** The only browser origin allowed to call the API (Vite dev/preview). */
export const FRONTEND_ORIGIN = 'http://127.0.0.1:5173';

/** Backend half of a `server` game: registers its routes under its own prefix. */
export interface ServerGameModule {
  readonly id: GameId;
  register(scope: FastifyInstance): void | Promise<void>;
}

/**
 * Builds the shared Fastify instance. Cross-cutting rules live here so every
 * game gets them: origin allowlist, JSON-only mutations, uniform errors and
 * `no-store` responses. Each game is an encapsulated plugin at `/api/games/<id>`.
 */
export function createPlatformApp(games: readonly ServerGameModule[]): FastifyInstance {
  const app = Fastify({ logger: false, bodyLimit: 16 * 1024 });
  app.addHook('onRequest', async (request, reply) => {
    if (request.headers.origin !== undefined && request.headers.origin !== FRONTEND_ORIGIN) {
      return sendError(reply, 400, 'INVALID_INPUT', 'Poreklo zahteva nije dozvoljeno.');
    }
    // Only matched routes: unknown paths keep answering 404, not 415.
    if (request.method === 'POST' && request.routeOptions.url !== undefined
      && request.headers['content-type']?.split(';')[0]?.trim().toLowerCase() !== 'application/json') {
      return sendError(reply, 415, 'UNSUPPORTED_MEDIA_TYPE', 'Zahtev mora biti JSON.');
    }
  });
  app.addHook('onSend', async (_request, reply, payload) => {
    reply.header('cache-control', 'no-store');
    return payload;
  });
  app.setErrorHandler(platformErrorHandler);
  for (const game of games) {
    void app.register(async scope => { await game.register(scope); }, { prefix: gameApiPrefix(game.id) });
  }
  return app;
}
