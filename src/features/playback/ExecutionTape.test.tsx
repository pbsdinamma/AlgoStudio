import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { EngineController, PlayerController, createWorld } from '@/core';
import { ExecutionTape } from './ExecutionTape';

describe('ExecutionTape single-event regression', () => {
  it('draws a single discrete marker on a baseline rail rather than stretching across every bucket', () => {
    const rects: Array<[number, number, number, number]> = [];
    const mockCtx = {
      setTransform: vi.fn(),
      clearRect: vi.fn(),
      fillRect: vi.fn((x: number, y: number, w: number, h: number) => {
        rects.push([x, y, w, h]);
      }),
      globalAlpha: 1,
      fillStyle: '',
    };

    const origGetContext = HTMLCanvasElement.prototype.getContext;
    const origGetRect = HTMLCanvasElement.prototype.getBoundingClientRect;
    HTMLCanvasElement.prototype.getContext = vi.fn(() => mockCtx as unknown as RenderingContext) as typeof origGetContext;
    HTMLCanvasElement.prototype.getBoundingClientRect = vi.fn(() => ({
      width: 600,
      height: 28,
      top: 0,
      left: 0,
      bottom: 28,
      right: 600,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    }));

    try {
      const engine = new EngineController(createWorld({ vars: { x: 0 } }));
      engine.resetTrace(engine.world, 'complete', 1);
      engine.appendChunk([
        {
          line: 'test',
          note: { key: 'step', args: {} },
          ops: [{ t: 'var', name: 'x', prev: { present: true, value: 0 }, next: { present: true, value: 1 } }],
        },
      ]);
      engine.seek(1);

      const player = new PlayerController(engine, {
        requestFrame: () => 1,
        cancelFrame: () => undefined,
      });

      render(<ExecutionTape engine={engine} player={player} />);
      // Expect exactly 2 fillRect calls: 1 full-width baseline rail + 1 discrete event tick (10px wide).
      expect(rects).toHaveLength(2);
      expect(rects[0]?.[2]).toBe(600);
      expect(rects[1]?.[2]).toBe(10);
      expect(rects[1]?.[0]).toBe(295); // centered at (600 - 10) / 2
      player.dispose();
    } finally {
      HTMLCanvasElement.prototype.getContext = origGetContext;
      HTMLCanvasElement.prototype.getBoundingClientRect = origGetRect;
    }
  });
});
