// The questions other players ask you -- into a group, on a trip, to trade -- and the two keys that answer them.
//
// A question stands over the world with two buttons, and the pointer that would press them is the game's while you play. So the
// first one standing has two keys (the `answerYes` and `answerNo` bindings) for as long as it stands, over whatever else those
// keys do, and wears them on its buttons; a second waits its turn with bare buttons, and has them when the first is answered or
// runs out. What is asked and what an answer does are each question's own.
//
// Pure: no page, so a node test runs it (tools/swg/tests/askKeys.test.ts).

export interface Question {
  /** Answered, as its own two buttons answer it. */
  answer(yes: boolean): void;
  /** The keys it is to wear on its two buttons now, or '' on both while another question has them. */
  wear(yes: string, no: string): void;
}

export class AskKeys {
  /** Standing now, in the order they were asked. */
  private readonly standing: Question[] = [];
  private yes = '';
  private no = '';
  private heard = true;

  /** The two keys as the display spells them, as they are bound now; '' for an action with no key. */
  setKeys(yes: string, no: string): void {
    this.yes = yes;
    this.no = no;
    this.dress();
  }

  /** Whether the two keys would be heard now. While they would not -- you are typing -- no button wears one. */
  setHeard(on: boolean): void {
    if (on === this.heard) return;
    this.heard = on;
    this.dress();
  }

  /** A question has come up, or is gone: answered, run out, or its asker away. */
  stand(q: Question, on: boolean): void {
    const at = this.standing.indexOf(q);
    if (on === at >= 0) return;
    if (on) this.standing.push(q);
    else this.standing.splice(at, 1);
    this.dress();
  }

  get asking(): boolean {
    return this.standing.length > 0;
  }

  /** The first question answered. */
  answer(yes: boolean): void {
    this.standing[0]?.answer(yes);
  }

  private dress(): void {
    for (let i = 0; i < this.standing.length; i++) {
      const has = i === 0 && this.heard;
      this.standing[i].wear(has ? this.yes : '', has ? this.no : '');
    }
  }
}

/** One of a question's buttons: its word, and beside it the key that presses it. */
export const askButton = (kind: 'yes' | 'no', word: string): string => `<button type="button" class="${kind}">${word}<b class="ask-cap" hidden></b></button>`;
