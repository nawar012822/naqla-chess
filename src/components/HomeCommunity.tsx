import { useI18n } from "../i18n/index.tsx";
import { formatNumber } from "../i18n/translate.ts";
import { Link } from "../lib/router.tsx";
import { topicLabelKey } from "../features/community/topics.ts";
import type { HomeCommunity } from "../features/home/community.ts";

/** Long posts are cut at a word, so a card never ends mid-letter. */
function excerpt(text: string, max = 150): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  const space = cut.lastIndexOf(" ");
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s،,.!?]+$/, "")}…`;
}

/**
 * The community, on the home page: the newest discussions and the topic counts the community page
 * itself uses. Nothing here is a mock - if the feed cannot load, the section says so.
 */
export function HomeCommunity({ data, failed }: { data: HomeCommunity | null; failed: boolean }) {
  const { t, uiLocale } = useI18n();
  return (
    <section className="home-community" aria-labelledby="home-community-heading">
      <div className="section-head">
        <span className="card-kicker">{t("home.communityKicker")}</span>
        <h2 id="home-community-heading">{t("home.communityTitle")}</h2>
        <p>{t("home.communityLead")}</p>
      </div>
      {data === null ? (
        <p className="home-note" role="status">{failed ? t("home.communityFailed") : t("home.loading")}</p>
      ) : data.posts.length === 0 ? (
        <div className="community-empty">
          <p>{t("home.communityEmpty")}</p>
          <Link className="secondary-button" to="/community">{t("home.communityCta")}</Link>
        </div>
      ) : (
        <div className="community-split">
          <div className="community-posts">
            <h3 className="community-subhead">{t("home.communityPostsLabel")}</h3>
            <ul className="home-post-list">
              {data.posts.map((post) => (
                <li className="home-post" key={post.id}>
                  <div className="home-post-head">
                    <strong className="home-post-author">{post.author_name}</strong>
                    <span className="post-topic">{t(topicLabelKey[post.topic])}</span>
                  </div>
                  {post.body.trim() ? (
                    <p className="home-post-body">{excerpt(post.body)}</p>
                  ) : post.image_path || post.sticker ? (
                    <p className="home-post-body home-post-media">
                      {t(post.image_path ? "home.communityImage" : "home.communitySticker")}
                    </p>
                  ) : null}
                  <span className="home-post-meta">
                    {t("home.communityMeta", {
                      likes: formatNumber(uiLocale, post.reactions),
                      replies: formatNumber(uiLocale, post.comments),
                    })}
                  </span>
                </li>
              ))}
            </ul>
            <Link className="secondary-button" to="/community">{t("home.communityCta")}</Link>
          </div>
          {data.topics.length > 0 && (
            <div className="community-topics">
              <h3 className="community-subhead">{t("home.communityTopicsLabel")}</h3>
              <ul className="home-topic-list">
                {data.topics.map((row) => (
                  <li className="home-topic-pill" key={row.topic}>
                    <span>{t(topicLabelKey[row.topic])}</span>
                    <b>{formatNumber(uiLocale, row.count)}</b>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
