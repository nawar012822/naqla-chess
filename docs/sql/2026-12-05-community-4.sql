-- Community fixes after the media work (commissioning 5.11).
--
-- 1. chat_messages.hidden_by referenced auth.users with no delete rule, so deleting a moderator
--    account failed. It now clears the reference instead.
-- 2. A post or a comment may carry only a picture or a sticker, so the body-length checks accept an
--    empty body when there is media. The functions still enforce the same limits.

alter table public.chat_messages drop constraint if exists chat_messages_hidden_by_fkey;
alter table public.chat_messages
  add constraint chat_messages_hidden_by_fkey foreign key (hidden_by) references auth.users(id) on delete set null;

alter table public.posts drop constraint if exists posts_body_length;
alter table public.posts
  add constraint posts_body_length check (
    length(btrim(body)) <= 2000
    and (length(btrim(body)) >= 3 or image_path is not null or sticker is not null)
  );

alter table public.post_comments drop constraint if exists post_comments_body_length;
alter table public.post_comments
  add constraint post_comments_body_length check (
    length(btrim(body)) <= 800
    and (length(btrim(body)) >= 1 or image_path is not null or sticker is not null)
  );
