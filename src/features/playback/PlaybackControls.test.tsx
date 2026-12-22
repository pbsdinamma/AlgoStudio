import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { EngineController, PlayerController, createWorld } from '@/core';
import { PlaybackBar } from '@/features/playback/PlaybackBar';

function setup() {
  const world = createWorld({
    arrays: [{ id: 'main', label: 'A', role: 'main', items: [{ id: 'a', value: 0 }] }],
  });
  const engine = new EngineController(world);
  const player = new PlayerController(engine, {
    requestFrame: () => 1,
    cancelFrame: () => undefined,
  }, 12);
  engine.resetTrace(world, 'complete');
  engine.appendChunk([
    {
      line: 'w1',
      note: { key: 'w', args: {} },
      ops: [{ t: 'arr.write', arr: 'main', i: 0, prev: 0, next: 1 }],
    },
    {
      line: 'w2',
      note: { key: 'w', args: {} },
      ops: [{ t: 'arr.write', arr: 'main', i: 0, prev: 1, next: 2 }],
    },
  ]);
  return { engine, player };
}

describe('PlaybackBar', () => {
  it('renders separate player/recording status and advances/rewinds on clicks', async () => {
    const user = userEvent.setup();
    const { engine, player } = setup();

    render(<PlaybackBar engine={engine} player={player} />);

    expect(screen.getByTestId('player-status')).toHaveTextContent('IDLE');
    expect(screen.getByTestId('recording-status')).toHaveTextContent('TRACE READY');
    expect(screen.getByTestId('btn-step-back')).toBeDisabled();

    await user.click(screen.getByTestId('btn-step-forward'));
    expect(player.getSnapshot().cursor).toBe(1);
    expect(screen.getByTestId('player-status')).toHaveTextContent('PAUSED');
    expect(screen.getByTestId('btn-step-back')).toBeEnabled();

    await user.click(screen.getByTestId('btn-step-back'));
    expect(player.getSnapshot().cursor).toBe(0);

    await user.click(screen.getByTestId('btn-play-pause'));
    expect(screen.getByTestId('player-status')).toHaveTextContent('PLAYING');
    await user.click(screen.getByTestId('btn-play-pause'));
    expect(screen.getByTestId('player-status')).toHaveTextContent('PAUSED');
    player.dispose();
  });
});
