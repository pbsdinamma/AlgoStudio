import { describe, expect, it } from 'vitest';
import {
  EngineController,
  MAX_SPEED,
  MIN_SPEED,
  PlayerController,
  clampSpeed,
  createWorld,
  type ExecEvent,
  type FrameScheduler,
} from '@/core';

function createFakeScheduler(): {
  scheduler: FrameScheduler;
  tick: (timestampMs: number) => void;
  hasPending: () => boolean;
} {
  let nextId = 1;
  const pending = new Map<number, (ts: number) => void>();
  return {
    scheduler: {
      requestFrame: (cb) => {
        const id = nextId++;
        pending.set(id, cb);
        return id;
      },
      cancelFrame: (id) => {
        pending.delete(id);
      },
    },
    tick: (ts) => {
      const entries = Array.from(pending.entries());
      pending.clear();
      for (const [, cb] of entries) {
        cb(ts);
      }
    },
    hasPending: () => pending.size > 0,
  };
}

function makeWriteEvents(count: number): ExecEvent[] {
  const out: ExecEvent[] = [];
  for (let i = 0; i < count; i++) {
    out.push({
      line: 'write',
      note: { key: 'w', args: { i } },
      ops: [{ t: 'arr.write', arr: 'main', i: 0, prev: i, next: i + 1 }],
    });
  }
  return out;
}

describe('PlayerController & EngineController', () => {
  it('clamps speed strictly to 1..2,000 steps/s and steps preset stops', () => {
    expect(clampSpeed(0)).toBe(MIN_SPEED);
    expect(clampSpeed(-50)).toBe(MIN_SPEED);
    expect(clampSpeed(5000)).toBe(MAX_SPEED);
    expect(clampSpeed(Number.NaN)).toBe(MIN_SPEED);

    const engine = new EngineController(createWorld());
    const fake = createFakeScheduler();
    const player = new PlayerController(engine, fake.scheduler, 10);

    player.stepSpeed(1);
    expect(player.getSnapshot().speed).toBe(20);
    player.stepSpeed(-1);
    expect(player.getSnapshot().speed).toBe(10);
    player.setSpeed(2000);
    player.stepSpeed(1);
    expect(player.getSnapshot().speed).toBe(2000);
    player.dispose();
  });

  it('keeps recordingStatus separate and never falsely transitions to ended while generating', () => {
    const world = createWorld({
      arrays: [{ id: 'main', label: 'A', role: 'main', items: [{ id: 'a', value: 0 }] }],
    });
    const engine = new EngineController(world);
    const fake = createFakeScheduler();
    const player = new PlayerController(engine, fake.scheduler, 100);

    engine.resetTrace(world, 'generating');
    engine.appendChunk(makeWriteEvents(5));

    player.play();
    expect(player.getSnapshot().status).toBe('playing');

    fake.tick(0);
    fake.tick(100); // 100ms * 100 steps/s = 10 steps -> hits end of received 5 events
    expect(player.getSnapshot().cursor).toBe(5);
    expect(player.getSnapshot().status).toBe('playing');
    expect(player.getSnapshot().waitingForStream).toBe(true);
    expect(engine.getSnapshot().recordingStatus).toBe('generating');

    // Append more events and mark stream complete -> continues and ends cleanly.
    const more = makeWriteEvents(10).slice(5);
    engine.appendChunk(more);
    engine.setRecordingStatus('complete');
    expect(player.getSnapshot().waitingForStream).toBe(false);

    fake.tick(150);
    fake.tick(250);
    expect(player.getSnapshot().cursor).toBe(10);
    expect(player.getSnapshot().status).toBe('ended');
    expect(engine.getSnapshot().recordingStatus).toBe('complete');
    player.dispose();
  });

  it('supports step forward/back, jump 10, seek, reset, and error pause', () => {
    const world = createWorld({
      arrays: [{ id: 'main', label: 'A', role: 'main', items: [{ id: 'a', value: 0 }] }],
    });
    const engine = new EngineController(world);
    const fake = createFakeScheduler();
    const player = new PlayerController(engine, fake.scheduler, 12);

    engine.resetTrace(world, 'complete');
    engine.appendChunk(makeWriteEvents(25));

    player.stepForward(1);
    expect(player.getSnapshot().cursor).toBe(1);
    expect(engine.world.arrays.get('main')?.items[0]?.value).toBe(1);

    player.stepForward(10);
    expect(player.getSnapshot().cursor).toBe(11);
    expect(engine.world.arrays.get('main')?.items[0]?.value).toBe(11);

    player.stepBack(10);
    expect(player.getSnapshot().cursor).toBe(1);
    expect(engine.world.arrays.get('main')?.items[0]?.value).toBe(1);

    player.seek(25);
    expect(player.getSnapshot().status).toBe('ended');

    player.reset();
    expect(player.getSnapshot().cursor).toBe(0);
    expect(player.getSnapshot().status).toBe('paused');
    expect(engine.world.arrays.get('main')?.items[0]?.value).toBe(0);

    player.play();
    engine.setRecordingStatus('error', 'boom');
    expect(player.getSnapshot().status).toBe('paused');
    player.dispose();
  });
});
