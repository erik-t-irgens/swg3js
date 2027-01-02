// Another player's question and the two keys that answer it (src/ui/askKeys.ts): the first one standing has them, and wears them,
// and the next has them as soon as that one is gone. What the press does in the game, and that nothing else on those keys hears
// it, is played in mouseRule.test.ts.
import assert from 'node:assert/strict';
import { AskKeys, askButton, type Question } from '../../../src/ui/askKeys.ts';
import { DEFAULT_BINDINGS, Input, controlsActions, loadedBindings } from '../../../src/core/input.ts';
import { KEY_GROUPS } from '../../../src/ui/menuWords.ts';

let checks = 0;
const ok = (cond: unknown, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};

const question = () => {
  const q = { caps: '', said: [] as boolean[], answer: (yes: boolean) => void q.said.push(yes), wear: (yes: string, no: string) => void (q.caps = `${yes}|${no}`) };
  return q satisfies Question & { caps: string; said: boolean[] };
};
{
  const asks = new AskKeys();
  const group = question();
  const trade = question();
  asks.setKeys('Y', 'N');
  ok(!asks.asking, 'with nobody asking there is nothing to answer');
  asks.answer(true);
  asks.stand(group, true);
  asks.stand(group, true);
  ok(asks.asking && group.caps === 'Y|N', 'the first question has the keys and wears them');
  asks.stand(trade, true);
  ok(trade.caps === '|' && group.caps === 'Y|N', 'a second one waits with bare buttons, since its keys would answer the first');
  asks.answer(false);
  ok(group.said.join() === 'false' && trade.said.length === 0, 'an answer goes to the first alone');
  asks.stand(group, false);
  ok(trade.caps === 'Y|N', 'and with that one gone the next has the keys');
  asks.setHeard(false);
  ok(trade.caps === '|', 'while the keys would not be heard it wears none');
  asks.setHeard(true);
  ok(trade.caps === 'Y|N', 'and has them back as they would');
  asks.setKeys('U', '');
  ok(trade.caps === 'U|', 'a key moved on the Controls page is on the button at once, and an action with no key shows none');
  asks.stand(trade, false);
  asks.stand(trade, false);
  ok(!asks.asking, 'and with the last one gone nothing is left standing');
  ok(askButton('yes', 'Accept') === '<button type="button" class="yes">Accept<b class="ask-cap" hidden></b></button>', 'a button is its word and a cap, hidden until it has a key to show');
}
{
  ok(DEFAULT_BINDINGS.answerYes.join() === 'KeyY' && DEFAULT_BINDINGS.answerNo.join() === 'KeyN', 'Y is yes and N is no');
  ok(loadedBindings({}).waypoints.join() === 'KeyY' && loadedBindings({}).noclip.join() === 'KeyN', 'borrowed: the waypoints and noclip keep theirs');
  ok(loadedBindings({ emote1: ['KeyY'] }).answerYes.length === 0, 'a player who chose Y for something else keeps it there, and the question its buttons');
  ok(['answerYes', 'answerNo'].every((a) => controlsActions(false).includes(a as never) && KEY_GROUPS.some((g) => (g.actions as readonly string[]).includes(a))), 'both are on the Controls page of a release, in a group of their own');
  void Input;
}

console.log(`\n${checks} checks passed`);
