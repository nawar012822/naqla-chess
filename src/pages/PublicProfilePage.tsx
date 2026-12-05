import { useEffect, useState } from "react";
import { PageHeading } from "../components/PageHeading.tsx";
import { Avatar } from "../components/Avatar.tsx";
import { PublicProfileBlocks } from "../components/PublicProfileBlocks.tsx";
import { Link } from "../lib/router.tsx";
import { useI18n } from "../i18n/index.tsx";
import { formatDate } from "../i18n/translate.ts";
import { loadPublicBadges, loadPublicProfile, type PublicProfile } from "../lib/supabase.ts";

/** The handle from ?u=..., read straight from the address bar so a shared link always works. */
function handleFromLocation(): string {
  const params = new URLSearchParams(window.location.search);
  return (params.get("u") ?? "").trim().toLowerCase();
}

/** What a visitor sees: only the parts the owner published, decided by the database. */
export function PublicProfilePage() {
  const { t, locale } = useI18n();
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const handle = handleFromLocation();
  const [roles, setRoles] = useState<string[]>([]);
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const result = handle ? await loadPublicBadges(handle) : null;
      if (!cancelled) setRoles(result?.roles ?? []);
    })();
    return () => { cancelled = true; };
  }, [handle]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const result = handle ? await loadPublicProfile(handle) : null;
      if (cancelled) return;
      setProfile(result);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [handle]);

  if (loading) {
    return (
      <section className="content-page narrow-page">
        <PageHeading eyebrow={t("player.eyebrow")} title={t("player.title")} intro="" />
        <p className="field-hint" role="status">{t("account.loading")}</p>
      </section>
    );
  }

  if (!profile) {
    return (
      <section className="content-page narrow-page">
        <PageHeading eyebrow={t("player.eyebrow")} title={t("player.missing")} intro={t("player.missingBody")} />
        <Link className="secondary-button" to="/">{t("player.back")}</Link>
      </section>
    );
  }

  return (
    <section className="content-page narrow-page player-page">
      <div className="profile-hero">
        <Avatar url={profile.avatar_url} name={profile.display_name || profile.handle} className="avatar-large profile-avatar" />
        <div className="profile-identity">
          <h2>{profile.display_name || profile.handle}</h2>
          <p className="profile-handle" dir="ltr">@{profile.handle}</p>
          {roles.length > 0 && (
            <p className="account-note owner-line">
              {roles.map((role) => (
                <span key={role} className="owner-badge">{t(("admin.role." + role) as never)}</span>
              ))}
            </p>
          )}
          {profile.bio && <p className="profile-bio">{profile.bio}</p>}
          {profile.joined_at && (
            <p className="profile-meta">{t("player.joined", { date: formatDate(locale, new Date(profile.joined_at)) })}</p>
          )}
        </div>
      </div>

      <PublicProfileBlocks profile={profile} />
    </section>
  );
}
