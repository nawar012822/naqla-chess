-- Public directory views deliberately use owner privileges because profiles itself is owner-only.
-- Every returned row must explicitly opt in to a public profile. Never grant the profiles table
-- publicly just to make an invoker view work. Keep field-level privacy switches here too.

CREATE OR REPLACE VIEW public.rating_progress_weekly WITH (security_barrier=true) AS
 SELECT h.user_id,
    p.display_name,
    h.category,
    sum(h.rating_after - h.rating_before) AS delta,
    count(*) AS games,
    max(h.created_at) AS last_game_at
   FROM rating_history h
     JOIN profiles p ON p.id = h.user_id
  WHERE h.created_at > (now() - '7 days'::interval) AND COALESCE(p.status, 'active'::text) = 'active'::text AND COALESCE((p.privacy->>'public')::boolean,false) AND COALESCE((p.privacy->>'showRatings')::boolean,true)
  GROUP BY h.user_id, p.display_name, h.category;

CREATE OR REPLACE VIEW public.public_profiles WITH (security_barrier=true) AS
 SELECT id,
    display_name,
    handle,
    CASE WHEN COALESCE((p.privacy->>'showBio')::boolean,true) THEN bio ELSE NULL END AS bio,
    avatar_url,
    CASE WHEN COALESCE((p.privacy->>'showJoined')::boolean,true) THEN created_at ELSE NULL END AS created_at,
    COALESCE((privacy ->> 'public'::text)::boolean, false) AS is_public,
    COALESCE(( SELECT pp.allow_challenges
           FROM profile_privacy pp
          WHERE pp.user_id = p.id), 'friends'::text) AS allow_challenges,
    ( SELECT count(*) AS count
           FROM friendships f
          WHERE f.user_a = p.id OR f.user_b = p.id) AS friend_count
   FROM profiles p
  WHERE COALESCE(status, 'active'::text) = 'active'::text AND COALESCE((p.privacy->>'public')::boolean,false);

CREATE OR REPLACE VIEW public.rating_progress_monthly WITH (security_barrier=true) AS
 SELECT h.user_id,
    p.display_name,
    h.category,
    sum(h.rating_after - h.rating_before) AS delta,
    count(*) AS games,
    max(h.created_at) AS last_game_at
   FROM rating_history h
     JOIN profiles p ON p.id = h.user_id
  WHERE h.created_at > (now() - '30 days'::interval) AND COALESCE(p.status, 'active'::text) = 'active'::text AND COALESCE((p.privacy->>'public')::boolean,false) AND COALESCE((p.privacy->>'showRatings')::boolean,true)
  GROUP BY h.user_id, p.display_name, h.category;

CREATE OR REPLACE VIEW public.leaderboard WITH (security_barrier=true) AS
 SELECT r.user_id,
    p.display_name,
    r.category,
    r.rating,
    r.games,
    r.updated_at
   FROM user_ratings r
     JOIN profiles p ON p.id = r.user_id
  WHERE COALESCE(p.status, 'active'::text) = 'active'::text AND COALESCE((p.privacy->>'public')::boolean,false) AND COALESCE((p.privacy->>'showRatings')::boolean,true);
