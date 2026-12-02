import { afterEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../../../backend/src/app.js';
import { createPlatformApp, type ServerGameModule } from '../../../backend/src/platform/app.js';
import { GAME_CATALOG, findGame, gameApiPrefix, type GameId } from '../../../shared/platform/games.js';

const apps: FastifyInstance[] = [];
afterEach(async () => { await Promise.all(apps.splice(0).map(app => app.close())); });
function track<T extends FastifyInstance>(app: T): T { apps.push(app); return app; }

/** Minimal fake game: proves the platform rules without depending on poker. */
function echoGame(): ServerGameModule {
  return { id: 'poker' as GameId, register: scope => {
    scope.get('/ping', async () => ({ pong: true }));
    scope.post('/echo', async request => ({ body: request.body }));
    scope.get('/boom', async () => { throw new Error('secret internal detail'); });
  } };
}

describe('game catalog', () => {
  it('has unique, URL-safe ids and finds games by id', () => {
    const ids = GAME_CATALOG.map(game => game.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z][a-z0-9-]*$/);
    expect(findGame('poker')?.kind).toBe('server');
    expect(findGame('missing')).toBeUndefined();
  });

  it('builds API prefixes and rejects unsafe ids', () => {
    expect(gameApiPrefix('poker')).toBe('/api/games/poker');
    expect(() => gameApiPrefix('../x' as GameId)).toThrow();
  });
});

describe('platform HTTP rules', () => {
  it('mounts each game under /api/games/<id> with no-store', async () => {
    const app = track(createPlatformApp([echoGame()]));
    const response = await app.inject('/api/games/poker/ping');
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ pong: true });
    expect(response.headers['cache-control']).toBe('no-store');
    expect((await app.inject('/ping')).statusCode).toBe(404);
  });

  it('answers unknown paths with 404 and no-store, even for non-JSON POST', async () => {
    const app = track(createPlatformApp([echoGame()]));
    const missing = await app.inject({ method: 'POST', url: '/api/games/poker/missing',
      headers: { 'content-type': 'text/plain' }, payload: 'x' });
    expect(missing.statusCode).toBe(404);
    expect(missing.headers['cache-control']).toBe('no-store');
  });

  it('requires JSON for POST to a known route', async () => {
    const app = track(createPlatformApp([echoGame()]));
    const rejected = await app.inject({ method: 'POST', url: '/api/games/poker/echo',
      headers: { 'content-type': 'text/plain' }, payload: 'x' });
    expect(rejected.statusCode).toBe(415);
    expect(rejected.json()).toEqual({ error: { code: 'UNSUPPORTED_MEDIA_TYPE', message: 'Zahtev mora biti JSON.' } });
    const accepted = await app.inject({ method: 'POST', url: '/api/games/poker/echo', payload: { a: 1 } });
    expect(accepted.json()).toEqual({ body: { a: 1 } });
  });

  it('rejects foreign origins before the game sees the request', async () => {
    const app = track(createPlatformApp([echoGame()]));
    const response = await app.inject({ url: '/api/games/poker/ping', headers: { origin: 'http://evil.example' } });
    expect(response.statusCode).toBe(400);
    expect(response.json().error.code).toBe('INVALID_INPUT');
    const allowed = await app.inject({ url: '/api/games/poker/ping', headers: { origin: 'http://127.0.0.1:5173' } });
    expect(allowed.statusCode).toBe(200);
  });

  it('maps malformed JSON, oversized bodies and throws to the stable error shape', async () => {
    const app = track(createPlatformApp([echoGame()]));
    const malformed = await app.inject({ method: 'POST', url: '/api/games/poker/echo',
      headers: { 'content-type': 'application/json' }, payload: '{' });
    expect(malformed.statusCode).toBe(400);
    expect(malformed.json().error.code).toBe('INVALID_INPUT');
    const large = await app.inject({ method: 'POST', url: '/api/games/poker/echo',
      payload: { text: 'x'.repeat(17 * 1024) } });
    expect(large.statusCode).toBe(413);
    expect(large.json().error.code).toBe('PAYLOAD_TOO_LARGE');
    const thrown = await app.inject('/api/games/poker/boom');
    expect(thrown.statusCode).toBe(500);
    expect(thrown.body).not.toContain('secret internal detail');
  });

  it('serves poker only under its prefix', async () => {
    const app = track(buildApp());
    expect((await app.inject('/api/games/poker/game')).json()).toEqual({ game: null });
    expect((await app.inject('/api/game')).statusCode).toBe(404);
    expect((await app.inject('/api/ai/usage')).statusCode).toBe(404);
  });
});
