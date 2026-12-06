/**
 * The realtime subscription for one online game.
 *
 * supabase-js caches channels by topic: calling `channel(topic)` twice returns the same object,
 * and adding a postgres_changes callback to a channel that is already subscribed throws
 * "cannot add postgres_changes callbacks after subscribe". A fixed topic therefore breaks the
 * second mount of the same game (StrictMode runs every effect twice), which shows up as a board
 * that never updates. Every run gets its own topic, and a run waits for the previous removal
 * before it creates its channel.
 */

export type RealtimeChannelLike = {
  on: (event: string, filter: unknown, callback: () => void) => RealtimeChannelLike;
  subscribe: () => RealtimeChannelLike;
};

export type RealtimeClientLike = {
  channel: (topic: string) => RealtimeChannelLike;
  removeChannel: (channel: RealtimeChannelLike) => Promise<unknown>;
};

let run = 0;

/** A topic no earlier mount can be holding: the game id plus a per-run suffix. */
export function gameChannelTopic(gameId: string): string {
  run += 1;
  return `online-game-${gameId}-${run}`;
}

export function createGameChannel(client: RealtimeClientLike, gameId: string, onChange: () => void): { channel: RealtimeChannelLike; topic: string } {
  const topic = gameChannelTopic(gameId);
  const channel = client
    .channel(topic)
    .on("postgres_changes", { event: "*", schema: "public", table: "online_moves", filter: "game_id=eq." + gameId }, onChange)
    .on("postgres_changes", { event: "UPDATE", schema: "public", table: "online_games", filter: "id=eq." + gameId }, onChange)
    .subscribe();
  return { channel, topic };
}

/** Removes a channel and hands back the promise, so the next run can wait for it. */
export function removeGameChannel(client: RealtimeClientLike, channel: RealtimeChannelLike): Promise<unknown> {
  return client.removeChannel(channel).then(
    (value) => value,
    () => null,
  );
}
