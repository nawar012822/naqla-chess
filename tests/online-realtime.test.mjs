import test from "node:test";
import assert from "node:assert/strict";
import { createGameChannel, removeGameChannel } from "../src/features/online/realtime.ts";

/**
 * A client that behaves like supabase-js: channels are cached by topic, and adding a
 * postgres_changes callback to an already-subscribed channel throws.
 */
function fakeClient() {
  const channels = new Map();
  return {
    channels,
    client: {
      channel(topic) {
        const cached = channels.get(topic);
        if (cached) return cached;
        const channel = {
          topic,
          subscribed: false,
          on() {
            if (channel.subscribed) throw new Error("cannot add postgres_changes callbacks after subscribe()");
            return channel;
          },
          subscribe() {
            channel.subscribed = true;
            return channel;
          },
        };
        channels.set(topic, channel);
        return channel;
      },
      removeChannel(channel) {
        channels.delete(channel.topic);
        return Promise.resolve("ok");
      },
    },
  };
}

test("mounting the same game twice gets a second, unsubscribed channel instead of the cached one", () => {
  const { client } = fakeClient();
  const first = createGameChannel(client, "game-1", () => {});
  // StrictMode runs every effect twice; a fixed topic would hand back the subscribed channel here.
  const second = createGameChannel(client, "game-1", () => {});
  assert.notEqual(first.topic, second.topic);
  assert.notEqual(first.channel, second.channel);
});

test("a channel is removed before the next one for the same game is created", async () => {
  const { client, channels } = fakeClient();
  const first = createGameChannel(client, "game-2", () => {});
  await removeGameChannel(client, first.channel);
  assert.equal(channels.size, 0, "the first channel must be gone before the next is created");
  const second = createGameChannel(client, "game-2", () => {});
  assert.notEqual(second.topic, first.topic);
});

test("removal never rejects the caller, even when the client fails", async () => {
  const client = { channel: () => ({ on: () => client, subscribe: () => client }), removeChannel: () => Promise.reject(new Error("boom")) };
  const channel = client.channel("t");
  assert.equal(await removeGameChannel(client, channel), null);
});
