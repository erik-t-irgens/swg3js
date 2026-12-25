// A file of moves (a model's animations) read a move at a time, so that one landing in play never stops the game.
//
// three's GLTFLoader reads every animation of a file in one piece: the 145 of a townsperson's file take 35 to 60 ms of
// the main thread, and the 1,300 of a player's species well over a second. `movesPlugin` holds each back until its turn
// comes. A turn is a message the page sends itself (`browserBreath`), so a frame can be drawn between two of them and a
// hidden tab still reads its files to the end.
//
//  - **One line for the whole page.** Two townspeople's files and a player's can land side by side; with a line each,
//    three turns could fall between the same two frames. The files take it move about, so a player's long file does not
//    keep a townsperson's waiting for its end.
//  - **Only where somebody plays.** Behind a loading screen (`movesCovered`, told by `screenLoads` with the people's
//    loads), and with no world up (`movesInWorld`: the select screen and the creator, where nobody walks who could be
//    stopped and Play waits for the figure's file), three reads the moves itself, all in one go, and what is still
//    waiting as play ends goes in one go too.
//  - The moves come out as three makes them, in the file's own order: only when each is made is another matter. What is
//    left in one piece is the file's list of contents, which three reads before it asks any plugin.
import type { AnimationClip } from 'three';
import type { GLTFLoaderPlugin, GLTFParser } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { browserBreath } from './breath.ts';

/**
 * Whether files of moves are read by turns in play, and how long a turn reads, ms. By turns somebody of a new kind is
 * seen a little later (a townsperson by a fraction of a second, a player of a new species by a few); with `on` false the
 * file is read in one piece and the game stops for it instead. Two milliseconds, because a turn begun just before a frame
 * is due puts that frame off by the turn, and a frame at 144 a second is seven.
 */
export const MOVE_TURNS = { on: true, ms: 2 };

interface Waiting {
  index: number;
  done(clip: AnimationClip): void;
  failed(err: unknown): void;
}

/** The files with moves still to read, the one whose turn it is first. */
const line: FileOfMoves[] = [];
let reading = false;
let covered = false;
let inWorld = false;

const byTurns = (): boolean => MOVE_TURNS.on && inWorld && !covered;

/** The game says a loading screen covers the world (true) or has begun to go (false). */
export function movesCovered(on: boolean): void {
  covered = on;
}

/** The game says a character is in a world (true) or has left it (false). A page opens with none. */
export function movesInWorld(on: boolean): void {
  inWorld = on;
}

async function readByTurns(): Promise<void> {
  reading = true;
  while (line.length) {
    await browserBreath();
    const from = performance.now();
    do {
      await line[0].readOne();
      const file = line.shift()!;
      if (file.waiting.length) line.push(file);
    } while (line.length && (!byTurns() || performance.now() - from < MOVE_TURNS.ms));
  }
  reading = false;
}

/** One file's moves, for its parser. */
class FileOfMoves implements GLTFLoaderPlugin {
  readonly name = 'SWG_moves_by_turns';
  readonly waiting: Waiting[] = [];
  private readonly parser: GLTFParser;

  constructor(parser: GLTFParser) {
    this.parser = parser;
  }

  /** three asks for each move as it reads the file: null leaves it to three, now. */
  loadAnimation(index: number): Promise<AnimationClip> | null {
    if (!byTurns()) return null;
    return new Promise((done, failed) => {
      this.waiting.push({ index, done, failed });
      if (!line.includes(this)) line.push(this);
      if (!reading) void readByTurns();
    });
  }

  /** The next move read, by three's own reader. One that fails fails the file, and nobody is left to read its others for. */
  async readOne(): Promise<void> {
    const next = this.waiting.shift()!;
    try {
      next.done(await this.parser.loadAnimation(next.index));
    } catch (err) {
      this.waiting.length = 0;
      next.failed(err);
    }
  }
}

/** The loader plugin, for every reader of a file with many moves in it. */
export function movesPlugin(parser: GLTFParser): GLTFLoaderPlugin {
  return new FileOfMoves(parser);
}
