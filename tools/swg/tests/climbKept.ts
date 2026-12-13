// The climbing switches the movement pass's wave 0e kept (those that set a jump's, a hop's or a leap's distance, which the
// owner still compares, and the hang's keys whose 'before' grammar those hops act in) put to the words an older round's
// climbing had, as the rounds' own put-backs did before the purge took the rest: each round's chain puts back every newer
// round's first and then its own, so where two rounds share a switch the older round's word wins. The purged switches have
// no other word left, so a suite that held an older round's climbing holds it here only as far as these switches reach.
import { CLIMB_TUNE } from '../../../src/anim/climbTune.ts';
import { MOVE_TUNE } from '../../../src/anim/moveTune.ts';

/**
 * The phase 1 suites' grab, which took a move at a lip or into a face as asking (`climb.grab` 'auto', gone since the movement
 * pass's wave 0e), asked with the use key the game ships instead: held from here on, and pressed afresh with every press of W
 * or Space, so the climb is asked wherever the old rule took a move as asking.
 */
export function askOnMove(b: { key(code: string, down: boolean): void }): void {
  const key = b.key.bind(b);
  key('KeyE', true);
  b.key = (code: string, down: boolean): void => {
    if (down && (code === 'KeyW' || code === 'Space')) {
      key('KeyE', false);
      key('KeyE', true);
    }
    key(code, down);
  };
}

/** The rounds, oldest first, each with the kept switches it added and their words before it. */
const ROUNDS: readonly (readonly [string, Readonly<Record<string, string>>])[] = [
  ['two', { wUp: 'before', spaceOff: 'before', hops: 'before', lookAway: 'before' }],
  ['feedback', {}],
  ['smooth', { hangKeys: 'before', diagonals: 'before' }],
  ['smooth2', { hopFlight: 'before', pushOff: 'before' }],
  ['smooth3', { hopFlight: 'timed', dropMove: 'hop', freeHops: 'off' }],
  ['bars', { barFlight: 'plain' }],
  ['ropes', { ropeLand: 'plain' }],
  ['fb2', { freeBehind: 'side' }],
  ['poles', { poleJump: 'plain' }],
  ['ropelook', {}],
  ['vaults', { 'move.vault': 'off' }],
];

export type ClimbRound = 'two' | 'feedback' | 'smooth' | 'smooth2' | 'smooth3' | 'bars' | 'ropes' | 'fb2' | 'poles' | 'ropelook' | 'vaults';

/**
 * The kept switches at the words they had before `round` and every newer one (the newest put first, the oldest's words last).
 * The tables written are today's unless others are handed (an older commit's modules, loaded beside today's to hold a digest's
 * change to the purge's settings alone).
 */
export function keptBefore(round: ClimbRound, climbTune: object = CLIMB_TUNE, moveTune: object = MOVE_TUNE): void {
  const from = ROUNDS.findIndex(([r]) => r === round);
  if (from < 0) throw new Error(`no round ${round}`);
  const climb = climbTune as Record<string, unknown>;
  const move = moveTune as Record<string, unknown>;
  for (let i = ROUNDS.length - 1; i >= from; i--) {
    for (const [k, v] of Object.entries(ROUNDS[i][1])) {
      if (k.startsWith('move.')) move[k.slice(5)] = v;
      else climb[k] = v;
    }
  }
}
