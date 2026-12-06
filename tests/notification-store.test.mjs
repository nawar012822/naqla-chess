import test from "node:test";
import assert from "node:assert/strict";
import { createNotificationStore } from "../src/features/notifications/store.ts";

// A fake that behaves like supabase-js: channels are cached by topic, and adding a handler to a
// channel that is already subscribed throws.
function fakeClient() {
  const channels = new Map();
  const log = { created: 0, subscribed: 0, removed: 0 };
  return {
    log,
    live: () => [...channels.values()].filter((c) => c.subscribed).length,
    channel(topic) {
      let c = channels.get(topic);
      if (!c) {
        c = {
          topic, subscribed: false, handlers: [],
          on(_t, _f, cb) {
            if (this.subscribed) throw new Error("cannot add `postgres_changes` callbacks for realtime:" + topic + " after `subscribe()`.");
            this.handlers.push(cb); return this;
          },
          subscribe() { this.subscribed = true; log.subscribed += 1; return this; },
        };
        channels.set(topic, c); log.created += 1;
      }
      return c;
    },
    removeChannel(c) { channels.delete(c.topic); log.removed += 1; },
  };
}

function build(extra = {}) {
  const client = fakeClient();
  const timers = { started: 0, stopped: 0 };
  const lists = { calls: 0 };
  const store = createNotificationStore({
    list: async () => { lists.calls += 1; await new Promise((r) => setTimeout(r, 5)); return extra.rows ?? []; },
    getClient: async () => { await new Promise((r) => setTimeout(r, 5)); return client; },
    every: () => { timers.started += 1; return () => { timers.stopped += 1; }; },
    onVisible: () => () => {},
  });
  return { store, client, timers, lists };
}

test("two concurrent starts for the same person: no throw, exactly one subscription", async () => {
  const { store, client } = build();
  await Promise.all([store.start("u1"), store.start("u1")]);
  assert.equal(client.live(), 1);
  assert.equal(client.log.subscribed, 1);
  assert.equal(store.get().userId, "u1");
});

test("StrictMode order (start, stop, start) leaves one subscription and no throw", async () => {
  const { store, client, timers } = build();
  const first = store.start("u1");
  store.stop();
  const second = store.start("u1");
  await Promise.all([first, second]);
  assert.equal(client.live(), 1);
  assert.equal(client.log.subscribed, 1);
  assert.equal(timers.started - timers.stopped, 1);
});

test("a stale start that was stopped never subscribes and never refills the store", async () => {
  const { store, client } = build({ rows: [{ id: "n1", read_at: null }] });
  const pending = store.start("u1");
  store.stop();
  await pending;
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(client.live(), 0);
  assert.deepEqual(store.get().items, []);
  assert.equal(store.get().userId, null);
});

test("switching person removes the old channel and keeps one", async () => {
  const { store, client } = build();
  await store.start("u1");
  await store.start("u2");
  assert.equal(client.live(), 1);
  assert.equal(client.log.removed, 1);
  assert.equal(store.get().userId, "u2");
});

test("stop removes the channel and the timer; start after stop works", async () => {
  const { store, client, timers } = build();
  await store.start("u1");
  store.stop();
  assert.equal(client.live(), 0);
  assert.equal(timers.stopped, 1);
  await store.start("u1");
  assert.equal(client.live(), 1);
});

test("a realtime event refreshes the list and flags the new unread row", async () => {
  let rows = [];
  const client = fakeClient();
  const store = createNotificationStore({
    list: async () => rows,
    getClient: async () => client,
    every: () => () => {},
    onVisible: () => () => {},
  });
  await store.start("u1");
  rows = [{ id: "n9", read_at: null }];
  const channel = [...[client.channel("notifications-u1-1")]][0];
  channel.handlers[0]();
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(store.get().items.length, 1);
  assert.equal(store.get().fresh.id, "n9");
});
