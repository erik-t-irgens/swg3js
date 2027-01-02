// Who has the developer's tools on a server, through a real relay started with `--tools=admin`: the greeting's word and what the
// browser's own session makes of it, a thing, a building and a prop refused to everybody but the admin in words, what somebody had
// already still theirs to move, take down, colour and destroy, and the grapple's rig still given to a newcomer who has none. And the
// command line's word by itself, and a server that says nothing, which means everybody.
//
// The relay is run here on a port of its own and a world in a temp folder, never `server/data`, with plain sockets for browsers.
// Run: node tools/swg/tests/toolsRelay.test.ts
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

let checks = 0;
const ok = (cond: boolean, what: string): void => {
  assert.ok(cond, what);
  checks++;
  console.log(`ok   ${what}`);
};
type Msg = Record<string, unknown>;

const { TOOLS_SAYS, toolsRefuse, toolsWord } = await import('../../../server/tools.mjs');
ok(toolsWord('') === 'everyone' && toolsWord(undefined) === 'everyone' && toolsWord('everyone') === 'everyone' && toolsWord(' Admin ') === 'admin' && toolsWord('nobody') === '', 'none given is everybody, the two words are read, and another is known for none');
ok(toolsRefuse('everyone', false, 'props') === '' && toolsRefuse('admin', true, 'props') === '' && toolsRefuse('admin', false, 'props') === TOOLS_SAYS.props, 'only somebody else\'s than the admin\'s word is refused, and only where the tools are kept');

{
  const g = globalThis as unknown as Record<string, unknown>;
  const shelf = new Map<string, string>();
  g.localStorage = { getItem: (k: string) => shelf.get(k) ?? null, setItem: (k: string, v: string) => void shelf.set(k, v), removeItem: (k: string) => void shelf.delete(k) };
  const { Session } = await import('../../../src/net/session.ts');
  const it = new Session();
  it.noteCharacter({ id: 'c', name: 'Han' }, { species: 'human_male', class: 'jedi', planet: 'tatooine' });
  const line = (tools?: 'everyone' | 'admin') => {
    it.opening();
    it.hail({ v: 6, now: 1, nonce: 'n', ...(tools ? { tools } : {}) });
  };
  line('admin');
  ok(it.toolsFor === 'everyone', "a greeting's word rests on nothing until the server has this browser");
  it.claimed({ character: 'c' }, 'same');
  ok(it.toolsFor === 'admin' && !it.isAdmin, 'and then it stands');
  it.closed();
  ok(it.toolsFor === 'everyone', 'a line that has gone keeps nobody from them');
  line();
  it.claimed({ character: 'c' }, 'same');
  ok(it.toolsFor === 'everyone', 'and a server that says nothing of them means everybody');
}

// A word nobody knows is most likely somebody meaning to shut them: a server of its own, asked through its status page.
{
  const dir = mkdtempSync(join(tmpdir(), 'swg-tools-word-'));
  const port = 18898;
  const server = spawn(process.execPath, [fileURLToPath(new URL('../../../server/relay.mjs', import.meta.url)), `--data=${dir}`, '--tools=admins'], { env: { ...process.env, PORT: String(port) }, stdio: ['ignore', 'pipe', 'inherit'] });
  let said = '';
  server.stdout.on('data', (b) => (said += String(b)));
  let tools = '';
  for (let i = 0; i < 100 && !tools; i++) {
    await new Promise((r) => setTimeout(r, 100));
    tools = await fetch(`http://127.0.0.1:${port}/`).then(async (r) => ((await r.json()) as { tools: string }).tools, () => '');
  }
  server.kill();
  await new Promise((r) => server.once('exit', r));
  rmSync(dir, { recursive: true, force: true });
  ok(tools === 'admin' && /--tools=admins is none of everyone, admin: taken as admin/.test(said), 'a mistyped --tools keeps them to the admin, and the server says so as it starts');
}

if (typeof WebSocket === 'undefined') {
  console.log('     the relay round trip was skipped: this node has no WebSocket of its own');
} else {
  const { randomBytes } = await import('node:crypto');
  const { playerIdFor, proofFor, verifierFor } = await import('../../../server/identity.mjs');
  const { roomKey } = await import('../../../server/rooms.mjs');
  const dir = mkdtempSync(join(tmpdir(), 'swg-tools-relay-'));
  const port = 18897;
  // A world from before the tools were kept: a guest with a shirt, a house and a chair of their own.
  const guestKey = new Uint8Array(randomBytes(32));
  const guestId = playerIdFor(guestKey);
  writeFileSync(
    join(dir, 'world.json'),
    JSON.stringify({
      v: 1,
      seq: 0,
      epoch: 1_700_000_000_000,
      players: { [guestId]: { id: guestId, key: verifierFor(guestKey), first: 1 } },
      characters: { guest: { id: 'guest', owner: guestId, name: 'Guest', species: 'human_male', class: 'jedi', planet: 'tatooine', zone: '', counter: 1, items: 1 } },
      items: { i1: { id: 'i1', owner: 'guest', kind: 'wear', what: 'shirt_s03', got: 10, thing: 'mine-1' } },
      houses: { h1: { owner: 'guest', world: roomKey('tatooine', ''), model: 'house_small', x: 500, y: 5, z: 500, h: 0, r: 10, at: 1 } },
      houseSeq: 2,
      props: { p1: { owner: 'guest', world: roomKey('tatooine', ''), prop: 'chair_s01', x: 1, y: 2, z: 3, q: [0, 0, 0, 1], inside: false, at: 1 } },
      propSeq: 2,
      settings: {},
    }),
  );
  const adminKey = new Uint8Array(randomBytes(32));
  process.env.PORT = String(port);
  process.argv.push(`--data=${dir}`, '--tools=admin', `--admin=${playerIdFor(adminKey)}`, '--set=close.grace=300');
  await import('../../../server/relay.mjs');
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const open: WebSocket[] = [];
  async function connect(name: string, character: string, key: Uint8Array) {
    const ws = new WebSocket(`ws://127.0.0.1:${port}`);
    open.push(ws);
    const got: Msg[] = [];
    ws.addEventListener('message', (e) => got.push(JSON.parse(String((e as MessageEvent).data)) as Msg));
    await new Promise<void>((done, fail) => {
      ws.addEventListener('open', () => done());
      ws.addEventListener('error', () => fail(new Error(`${name} could not connect`)));
    });
    /** Say something and hear what comes of it. */
    const say = async (m: Msg): Promise<Msg[]> => {
      const from = got.length;
      ws.send(JSON.stringify(m));
      await wait(150);
      return got.slice(from);
    };
    await wait(150);
    const nonce = String(got.find((m) => m.t === 'hail')?.nonce ?? '');
    await say({ t: 'claim', player: playerIdFor(key), key: verifierFor(key), proof: proofFor(verifierFor(key), nonce), character, name, counter: 1, about: { species: 'human_male', class: 'jedi', planet: 'tatooine', zone: '' } });
    await say({ t: 'hello', name, species: 'human_male', class: 'jedi', planet: 'tatooine', v: 6 });
    return { got, say, hail: got.find((m) => m.t === 'hail') as Msg };
  }
  const heard = (ms: Msg[], t: string, d?: string) => ms.find((m) => m.t === t && (d === undefined || m.do === d));
  const chair = { t: 'placeProp', prop: 'chair_s01', x: 10, y: 2, z: 10, q: [0, 0, 0, 1] };
  const house = (x: number) => ({ t: 'placeHome', model: 'house_small', x, y: 5, z: 0, h: 0, r: 10 });
  try {
    const status = (await (await fetch(`http://127.0.0.1:${port}/`)).json()) as { tools: string };
    const guest = await connect('Guest', 'guest', guestKey);
    ok(guest.hail.tools === 'admin' && status.tools === 'admin', 'the greeting and the status page say the tools are the admin\'s');

    // What is new out of nothing is refused, in words.
    const shirt = { t: 'items', do: 'add', kind: 'wear', what: 'robe_s05', got: 5, thing: 'new-1' };
    const gun = { t: 'items', do: 'add', kind: 'weapon', what: 'pistol_dl44', got: 5, thing: 'new-2' };
    await guest.say({ t: 'items', do: 'get' });
    ok(heard(await guest.say(shirt), 'items', 'refused')?.why === TOOLS_SAYS.items && !!heard(await guest.say(gun), 'items', 'refused'), 'a guest is given no clothes and no weapon for the asking');
    ok(heard(await guest.say(house(0)), 'homeNo')?.why === TOOLS_SAYS.homes, 'puts up no new building');
    ok(heard(await guest.say(chair), 'propNo')?.why === TOOLS_SAYS.props, 'and puts down no new prop');

    // What is theirs is theirs.
    const again = await guest.say({ t: 'items', do: 'add', kind: 'wear', what: 'shirt_s03', got: 10, thing: 'mine-1' });
    ok(!!heard(again, 'items', 'added'), 'a thing of theirs said again is answered as ever, and is no second one');
    ok(!heard(await guest.say({ t: 'items', do: 'tint', id: 'i1', tint: { colour: 3 }, at: 20 }), 'items', 'refused'), 'their shirt takes a colour');
    ok(!!heard(await guest.say({ t: 'moveProp', id: 'p1', x: 4, y: 2, z: 4, q: [0, 0, 0, 1] }), 'propMoved'), 'their chair is moved');
    ok(!!heard(await guest.say({ t: 'moveHome', id: 'h1', x: 520, y: 5, z: 500, h: 1, r: 10 }), 'homeMoved'), 'and so is their house');
    ok(!!heard(await guest.say({ t: 'removeProp', id: 'p1' }), 'propDown') && !!heard(await guest.say({ t: 'removeHome', id: 'h1' }), 'homeDown'), 'and both are taken down');

    // The rig a newcomer starts with.
    const rig = (thing: string) => ({ t: 'items', do: 'add', kind: 'gear', what: 'grapple_rig', got: 5, thing });
    ok(!!heard(await guest.say(rig('rig-1')), 'items', 'added'), "the grapple's rig is given to somebody who has none");
    ok(heard(await guest.say(rig('rig-2')), 'items', 'refused')?.why === TOOLS_SAYS.items, 'and never a second');
    ok(heard(await guest.say({ t: 'items', do: 'add', kind: 'gear', what: 'anything_else', got: 5, thing: 'gear-1' }), 'items', 'refused')?.why === TOOLS_SAYS.items, 'nor anything else said to be carried gear');
    const rows = heard(await guest.say({ t: 'items', do: 'get' }), 'items', 'list')?.rows as { what: string }[];
    ok(rows.map((r) => r.what).sort().join() === 'grapple_rig,shirt_s03', 'the list the server holds is the shirt and the rig');
    ok(!!heard(await guest.say({ t: 'items', do: 'drop', id: 'i1' }), 'items', 'gone'), 'and a thing of theirs may be destroyed');

    // A newcomer brings what they own, and is then a guest like any other.
    const newcomer = await connect('New', 'new', new Uint8Array(randomBytes(32)));
    const list = heard(await newcomer.say({ t: 'items', do: 'list', rows: [['weapon', 'pistol_cdef', 1, 'brought-1']] }), 'items', 'list');
    ok(list?.take === 'browser' && (list.rows as unknown[]).length === 1, 'somebody new brings what they had from playing alone');
    ok(!!heard(await newcomer.say(rig('rig-3')), 'items', 'added') && !!heard(await newcomer.say(gun), 'items', 'refused'), 'is given the rig, and nothing else');

    // The admin has them all.
    const admin = await connect('Admin', 'boss', adminKey);
    await admin.say({ t: 'items', do: 'list', rows: [] });
    ok(!!heard(await admin.say(gun), 'items', 'added') && !!heard(await admin.say(house(0)), 'homeUp') && !!heard(await admin.say(chair), 'propUp'), 'the admin is given a weapon, puts up a building and puts down a prop');
  } finally {
    for (const ws of open) ws.close();
    await wait(300);
    try {
      rmSync(dir, { recursive: true, force: true });
    } catch {
      // The server writes its world once more as it goes.
    }
  }
}

console.log(`\n${checks} checks passed`);
process.exit(0);
