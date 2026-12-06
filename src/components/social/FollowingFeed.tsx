/**
 * Posts from the players this user follows (spec 5.10, متابعة نشاط الأصدقاء).
 * Rendered by whoever owns the page it sits on; it fetches its own data.
 */
import { useEffect, useState } from "react";
import { Link } from "../../lib/router.tsx";
import { EmptyState } from "../EmptyState.tsx";
import { useI18n } from "../../i18n/index.tsx";
import { loadFollowingFeed, type FeedPost } from "../../features/social/follows.ts";

export function FollowingFeed() {
  const { t, locale } = useI18n();
  const [posts, setPosts] = useState<FeedPost[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    void loadFollowingFeed(20)
      .then((rows) => { if (!cancelled) setPosts(rows); })
      .catch(() => { if (!cancelled) setPosts([]); });
    return () => { cancelled = true; };
  }, []);

  if (posts === null) return <p className="social-muted" role="status">{t("social.loading")}</p>;
  if (posts.length === 0) {
    return (
      <EmptyState
        title={t("social.followingEmpty")}
        body={t("social.followingEmptyBody")}
        action={{ label: t("empty.followingAction"), to: "/community" }}
      />
    );
  }

  return (
    <ul className="following-feed">
      {posts.map((post) => (
        <li key={post.id} className="following-post">
          <div className="following-head">
            <Link className="post-author" to={`/players/${post.author_id}`}>{post.author_name}</Link>
            <time dateTime={post.created_at}>
              {new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "ar-EG", { day: "numeric", month: "short" }).format(new Date(post.created_at))}
            </time>
          </div>
          <p>{post.body}</p>
        </li>
      ))}
    </ul>
  );
}
