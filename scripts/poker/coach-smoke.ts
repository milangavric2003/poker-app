import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { buildApp, productionAiDependencies } from '../../backend/src/app.js';
import type { SessionDependencies } from '../../backend/src/games/poker/session.js';
import { ProviderError, type AgentProvider } from '../../backend/src/games/poker/ai/types.js';
import { processUsageStore } from '../../backend/src/games/poker/ai/usage.js';
import { getDecisionEvidence } from '../../backend/src/games/poker/agent/tools.js';
import { CORE_AGENT_LIMITS } from '../../backend/src/games/poker/agent/types.js';
import { parseProviderCandidate } from '../../backend/src/games/poker/ai/schemas.js';
import type { RandomSource, PokerAction } from '../../backend/src/games/poker/engine/types.js';
import { CoachModelStepSchema, CoachResponseSchema, GameResponseSchema, UsageResponseSchema, type CoachRunView,
  type GameView, type UsageDashboardView } from '../../shared/games/poker/contracts.js';

export type CoachSmokeDependencies = Pick<SessionDependencies, 'aiConfig' | 'aiProvider'>;
export interface CoachSmokeResult {
  exitCode: number;
  report: Record<string, unknown>;
}

// A constructor-only synthetic fixture. No server listener or debug HTTP capability.
const deck = ['As', 'Kc', 'Ah', 'Kd', '6c', '2c', '3d', '7h', '8c', '9s', 'Tc', 'Jc'] as const;
function fixedRandom(): RandomSource { return { next: () => 0.9, clone: fixedRandom }; }
const identity = (game: GameView) => ({ gameId: game.gameId, handId: game.handId, expectedVersion: game.version });
function gameFrom(value: unknown): GameView {
  const game = GameResponseSchema.parse(value).game; assert.ok(game); return game;
}
function skipped(reason: string, exitCode: number): CoachSmokeResult {
  return { exitCode, report: { event: 'coach-smoke', executed: false, passed: false,
    reason, providerCallCount: 0, toolCallCount: 0 } };
}
type SmokeStep = { stepOrdinal: 1 | 2; kind: 'tool_request' | 'refusal' | 'final' | 'invalid';
  refusalReason?: 'insufficient_context' | 'cannot_complete'; completed?: boolean; evidenceCount?: number };
function stepMetadata(stepOrdinal: 1 | 2, candidate: unknown): SmokeStep {
  try {
    const parsed = CoachModelStepSchema.safeParse(parseProviderCandidate(candidate));
    if (parsed.success) {
      const value = parsed.data;
      return { stepOrdinal, kind: value.kind,
        ...(value.kind === 'refusal' ? { refusalReason: value.reason } : {}),
        ...(value.kind === 'final' ? { completed: value.completed, evidenceCount: value.evidence.length } : {}) };
    }
  } catch { /* Keep unvalidated fields and raw parse exceptions out of the report. */ }
  return { stepOrdinal, kind: 'invalid' };
}

/** One run only; no retry/fallback and no raw provider/game data in the report. */
export async function runCoachSmoke(
  args: readonly string[],
  dependencies: () => CoachSmokeDependencies = () => productionAiDependencies(),
): Promise<CoachSmokeResult> {
  if (!args.includes('--live')) return skipped('opt_in_required', 0);
  const focusFlags = args.filter(arg => arg === '--focus' || arg.startsWith('--focus='));
  const focus = focusFlags.length === 0 ? 'street' : focusFlags[0]?.slice('--focus='.length);
  if (focusFlags.length > 1 || (focus !== 'street' && focus !== 'betting' && focus !== 'showdown')) return skipped('invalid_focus', 2);
  const scenarioFlags = args.filter(arg => arg === '--scenario' || arg.startsWith('--scenario='));
  const scenario = scenarioFlags.length === 0 ? 'single-all-in' : scenarioFlags[0]?.slice('--scenario='.length);
  if (scenarioFlags.length > 1 || (scenario !== 'single-all-in' && scenario !== 'street-review' && scenario !== 'long-match')) {
    return skipped('invalid_scenario', 2);
  }
  let resolved: CoachSmokeDependencies;
  try { resolved = dependencies(); } catch { return skipped('configuration_unavailable', 2); }
  const { aiConfig, aiProvider } = resolved;
  if (!aiConfig?.enabled || !aiConfig.apiKey || !aiProvider || !('generateAgent' in aiProvider)
    || typeof aiProvider.generateAgent !== 'function') return skipped('configuration_unavailable', 2);
  const provider = aiProvider as typeof aiProvider & AgentProvider;
  const config = { ...aiConfig, maxAttempts: 1 as const, fallbackModel: null,
    public: { ...aiConfig.public, maxAttempts: 1 as const, fallbackModel: null } };
  processUsageStore.reset(processUsageStore.snapshot().revision);
  let providerCalls = 0, toolCalls = 0, toolSnapshotPreserved = true;
  let availableDecisionCount = 0, toolDecisionCount = 0, fixtureVerified = false;
  const modelSteps: SmokeStep[] = [];
  const app = buildApp({ deck, deckRandom: fixedRandom(), botRandom: fixedRandom(), aiConfig: config,
    aiProvider: {
      async generate() { throw new ProviderError('config_error'); },
      async generateAgent(request, signal) {
        // Independent dispatch guard: a bug in retry/routing cannot spend another call.
        if (providerCalls >= 2 || request.stepOrdinal !== providerCalls + 1 || request.attemptOrdinal !== 1
          || request.runAttemptOrdinal !== providerCalls + 1 || request.model !== config.primaryModel) {
          throw new ProviderError('config_error');
        }
        if (request.stepOrdinal === 1) availableDecisionCount = request.context.availableDecisionCount;
        providerCalls++;
        const result = await provider.generateAgent(request, signal);
        modelSteps.push(stepMetadata(request.stepOrdinal, result.candidate));
        return result;
      },
    } as typeof aiProvider & AgentProvider,
    coachExecuteTool: (snapshot, args, controls) => {
      if (toolCalls >= 1) throw new Error('Tool budget exhausted');
      toolCalls++;
      const before = JSON.stringify(snapshot);
      try {
        const result = getDecisionEvidence(snapshot, args, controls);
        toolDecisionCount = result.decisions.length;
        return result;
      }
      finally { toolSnapshotPreserved = toolSnapshotPreserved && JSON.stringify(snapshot) === before; }
    },
  });
  const started = performance.now();
  let stage = 'create', passed = false, readOnlySnapshotPreserved: boolean | null = null;
  let run: CoachRunView | null = null;
  let terminal: GameView | null = null;
  let usage: UsageDashboardView['coach'];
  try {
    const created = await app.inject({ method: 'POST', url: '/api/games/poker/game',
      headers: { 'if-none-match': '*' }, payload: { botCount: 1, aiMode: false } });
    assert.equal(created.statusCode, 201);
    let fixture = gameFrom(created.json());
    stage = 'finish-synthetic-game';
    const actions: PokerAction[] = scenario !== 'single-all-in'
      ? [{ type: 'call' }, { type: 'check' }, { type: 'check' }, { type: 'all_in' }] : [{ type: 'all_in' }];
    const phases = ['preflop', 'flop', 'turn', 'river'] as const;
    const handCount = scenario === 'long-match' ? 3 : 1;
    for (let hand = 0; hand < handCount; hand++) {
      for (const [index, scripted] of actions.entries()) {
        if (scenario !== 'single-all-in') assert.equal(fixture.phase, phases[index]);
        const action: PokerAction = scenario === 'long-match' && (hand < handCount - 1 || index < 3)
          ? { type: fixture.legalActions.some(option => option.type === 'check') ? 'check' : 'call' } : scripted;
        const moved: { statusCode: number; json(): unknown } = await app.inject({ method: 'POST', url: '/api/games/poker/game/actions',
          payload: { ...identity(fixture), ...action } });
        assert.equal(moved.statusCode, 200);
        fixture = gameFrom(moved.json());
        assert.equal(providerCalls, 0);
      }
      if (hand < handCount - 1) {
        assert.equal(fixture.status, 'playing'); assert.equal(fixture.phase, 'complete');
        const next: { statusCode: number; json(): unknown } = await app.inject({ method: 'POST', url: '/api/games/poker/game/next-hand', payload: identity(fixture) });
        assert.equal(next.statusCode, 200); fixture = gameFrom(next.json());
      }
    }
    terminal = fixture;
    assert.equal(terminal.phase, 'complete'); assert.notEqual(terminal.status, 'playing');
    // Dealing starts after button seat 0: bot AA beats human KK on the fixed board.
    assert.equal(terminal.status, 'lost');
    assert.equal(terminal.players.find(player => player.kind === 'human')?.stack, 0);
    assert.equal(terminal.players.find(player => player.kind === 'bot')?.stack, 2000);
    fixtureVerified = true;
    assert.equal(providerCalls, 0);
    stage = 'start-coach';
    const response = await app.inject({ method: 'POST', url: '/api/games/poker/game/coach',
      payload: { ...identity(terminal), goal: { focus } } });
    assert.equal(response.statusCode, 202);
    assert.equal(response.headers['cache-control'], 'no-store');
    run = CoachResponseSchema.parse(response.json()).run;
    const runId = run.runId;
    const deadline = performance.now() + CORE_AGENT_LIMITS.totalDeadlineMs + 1000;
    stage = 'poll-coach';
    // GET waits for the queued terminal usage commit without holding the provider await.
    do {
      await delay(25);
      const status = await app.inject(`/api/games/poker/game/coach/${runId}`);
      assert.equal(status.statusCode, 200);
      run = CoachResponseSchema.parse(status.json()).run;
      usage = UsageResponseSchema.parse((await app.inject('/api/games/poker/ai/usage')).json()).usage.coach;
      if (run.stopReason && usage?.runCount === 1) break;
    } while (performance.now() < deadline);
    stage = 'verify-read-only';
    readOnlySnapshotPreserved = toolSnapshotPreserved
      && JSON.stringify(gameFrom((await app.inject('/api/games/poker/game')).json())) === JSON.stringify(terminal);
    assert.equal(readOnlySnapshotPreserved, true);
    assert.equal(run.providerAttemptCount, providerCalls); assert.equal(run.toolCallCount, toolCalls);
    assert.equal(usage?.runCount, 1); assert.equal(usage?.retryCount, 0); assert.equal(usage?.modelFallbackCount, 0);
    stage = 'verify-final';
    assert.equal(run.status, 'completed'); assert.equal(run.stopReason, 'completed');
    assert.equal(run.stepCount, 2); assert.equal(providerCalls, 2); assert.equal(toolCalls, 1);
    assert.equal(run.result?.completed, true); assert.ok(run.result.evidence.length > 0);
    assert.equal(usage?.validationRejectedCount, 0); assert.equal(usage?.validationCount, 5);
    passed = true; stage = 'completed';
  } catch {
    // Assertion diffs, error messages and provider contents never cross this boundary.
  } finally {
    // If an unexpected verification failure interrupted an active run, cancel its slot.
    if (run && !run.stopReason && terminal) {
      await app.inject({ method: 'POST', url: '/api/games/poker/game',
        headers: { 'if-match': `"${terminal.gameId}:${terminal.version}"` }, payload: { botCount: 1, aiMode: false } });
    }
    await app.close();
  }
  return { exitCode: passed ? 0 : 1, report: {
    event: 'coach-smoke', executed: providerCalls > 0, passed, stage,
    reason: passed ? null : 'verification_failed', model: config.primaryModel, runId: run?.runId ?? null,
    scenario, fixtureVerified, availableDecisionCount, toolDecisionCount, modelSteps,
    goal: { focus }, maxRuns: 1, maxProviderCalls: 2,
    providerAttemptTimeoutMs: CORE_AGENT_LIMITS.providerAttemptTimeoutMs, totalDeadlineMs: CORE_AGENT_LIMITS.totalDeadlineMs,
    status: run?.status ?? null, stopReason: run?.stopReason ?? null, failureCategory: run?.failureCategory ?? null,
    ...(run?.outputIssue ? { outputIssue: run.outputIssue } : {}),
    stepCount: run?.stepCount ?? 0, providerCallCount: providerCalls, toolCallCount: toolCalls,
    finalValidated: run?.status === 'completed' && run.result?.completed === true,
    evidenceCount: run?.result?.evidence.length ?? 0, readOnlySnapshotPreserved,
    durationMs: Math.round(performance.now() - started), usage: usage ?? null,
  } };
}
