import test from 'node:test';
import assert from 'node:assert/strict';
import { createSocialService } from '../server/social.mjs';
import { createMessageCursor, mergeChatMessages, mergeFetchedMessages, pollMessagePages, readableSequence } from '../src/components/ChatPolling.js';

test('An own send ACK cannot skip an interleaved incoming message or mark it read early', async t => {
  const service = createSocialService(); t.after(() => service.close());
  const call = (action, options = {}) => service.handle({ pathname: `/api/social/${action}`, method: 'GET', ...options });
  const register = name => call('register', { method: 'POST', body: { name, email: `${name}@example.test`, password: 'Password12345' } });
  const a = await register('alice'), b = await register('bob');
  const auth = actor => `Bearer ${actor.session.token}`;
  const send = (actor, peer, clientId) => call('messages', { method: 'POST', authorization: auth(actor), body: { peerId: peer.account.id, clientId, type: 'text', text: clientId } });
  const cursor = createMessageCursor(); let displayed = []; const requested = [];
  const poll = () => pollMessagePages({ cursor,
    request: bounds => { requested.push(bounds); return call('messages', { authorization: auth(a), query: new URLSearchParams({ peerId: b.account.id, limit: 1, ...bounds }) }); },
    onPage: (response, meta) => { displayed = mergeFetchedMessages(displayed, response, meta.initial); },
  });
  const first = (await send(a, b, 'a-first')).message;
  await poll(); assert.equal(cursor.after, first.seq);
  const incoming = (await send(b, a, 'b-interleaved')).message;
  const ownAck = (await send(a, b, 'a-second')).message;
  displayed = mergeChatMessages(displayed, [ownAck]);
  assert.equal(displayed.at(-1).seq, ownAck.seq);
  assert.equal(cursor.after, first.seq, 'POST response does not advance GET cursor');
  await call('read', { method: 'POST', authorization: auth(a), body: { peerId: b.account.id, throughSeq: readableSequence(cursor, ownAck.seq) } });
  assert.equal((await call('threads', { authorization: auth(a) })).threads[0].unreadCount, 1, 'Unfetched peer message remains unread');
  await poll();
  assert.deepEqual(requested, [{}, { after: first.seq }, { after: incoming.seq }], 'hasMore after pages drain immediately');
  assert.deepEqual(displayed.map(message => message.id), [first.id, incoming.id, ownAck.id]);
  assert.equal(cursor.after, ownAck.seq);
  await call('read', { method: 'POST', authorization: auth(a), body: { peerId: b.account.id, throughSeq: readableSequence(cursor, ownAck.seq) } });
  assert.equal((await call('threads', { authorization: auth(a) })).threads[0].unreadCount, 0);
});

test('Failed initial GET retries the latest page; it does not adopt a cached or rendered tail', async () => {
  const cursor = createMessageCursor(); const requested = [];
  await assert.rejects(pollMessagePages({ cursor, request: async bounds => { requested.push(bounds); throw new Error('offline'); }, onPage: () => assert.fail('No page was received') }));
  assert.deepEqual(cursor, { initialized: false, after: 0 });
  await pollMessagePages({ cursor, request: async bounds => { requested.push(bounds); return { messages: [{ id: 'msg_12', seq: 12 }], latestSeq: 12, hasMore: true }; }, onPage: (_response, meta) => assert.equal(meta.initial, true) });
  assert.deepEqual(requested, [{}, {}]);
  assert.equal(cursor.after, 12);
});

test('A latest page after 200 cached messages and 200 offline arrivals leaves a usable older anchor', () => {
  const message = seq => ({ id: `msg_${seq}`, seq });
  const cached = Array.from({ length: 200 }, (_, index) => message(index + 1));
  const fetched = Array.from({ length: 50 }, (_, index) => message(index + 351));
  const result = mergeFetchedMessages([...cached, message(401)], { messages: fetched, latestSeq: 400, hasMore: true }, true);
  assert.deepEqual(result.map(row => row.seq), [...fetched.map(row => row.seq), 401]);
  assert.equal(result[0].seq, 351, 'Next before=351 request can load the missing 301–350 page');
});

test('Empty initial page starts after=0 and a cancelled response does not mutate the cursor', async () => {
  const cursor = createMessageCursor(); const requested = [];
  const request = async bounds => { requested.push(bounds); return { messages: [], latestSeq: null, hasMore: false }; };
  await pollMessagePages({ cursor, request, onPage: () => {} });
  await pollMessagePages({ cursor, request, onPage: () => {} });
  assert.deepEqual(requested, [{}, { after: 0 }]);
  await pollMessagePages({ cursor, request: async () => ({ messages: [{ id: 'msg_1', seq: 1 }] }), onPage: () => assert.fail('Cancelled page reached UI'), isActive: () => false });
  assert.equal(cursor.after, 0);
});
