// Who has the developer's tools in this world: everybody, or its admin alone (`--tools=everyone`, which is how it starts, or
// `--tools=admin`).
//
// The tools are the browser's (src/ui/devTools.ts), and the greeting's `tools` is what it goes by. What the server can refuse is what
// they would write down here out of nothing: a new thing in somebody's backpack (`items` `add`), a new building and a new prop.
// What is somebody's already is theirs to wear, colour, trade, move, take down and destroy either way, what a job pays comes through
// the ledger itself and never through such a word, and what a character owned before it came here is believed as it always was. A
// vehicle has no word of its own yet, so there is nothing of one to refuse. None of this is security: see relay.mjs.
//
// Dependency-free, and shared with the node tests as it stands.

/** What `--tools` may say. */
export const TOOLS_FOR = ['everyone', 'admin'];

/** The command line's word read: one of the two, '' for one it does not know. None given is everybody. */
export function toolsWord(given) {
  const word = String(given ?? '').trim().toLowerCase();
  return word === '' ? 'everyone' : TOOLS_FOR.includes(word) ? word : '';
}

/** What somebody who is not the admin is told, in the server's own words. */
export const TOOLS_SAYS = {
  items: 'on this server only its admin can give things',
  homes: 'on this server only its admin can put up a new building',
  props: 'on this server only its admin can put down new things',
};

/** Why this browser may not have something new written down for it, or '' when it may. */
export function toolsRefuse(tools, admin, what) {
  return tools === 'admin' && !admin ? TOOLS_SAYS[what] : '';
}
