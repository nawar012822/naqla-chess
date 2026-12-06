/**
 * What the home page says about the community: the same topic counts and the same feed the
 * community page reads, so a number here can never promise a discussion that page would hide.
 */
import { loadFeed, loadTopics, type Post, type TopicCount } from "../community/api.ts";

export type HomeCommunity = { topics: TopicCount[]; posts: Post[]; total: number };

export async function loadHomeCommunity(limit = 3): Promise<HomeCommunity | null> {
  const [feed, topics] = await Promise.all([loadFeed("all", null), loadTopics()]);
  if (!feed.ok) return null;
  const counts = topics.ok ? topics.topics : [];
  return {
    topics: counts,
    posts: feed.posts.slice(0, limit),
    total: counts.reduce((sum, row) => sum + row.count, 0),
  };
}
