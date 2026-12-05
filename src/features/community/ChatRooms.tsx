import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "../auth/useAuth.ts";
import { useI18n } from "../../i18n/index.tsx";
import {
  deleteMessage,
  loadMessages,
  loadRooms,
  roomDescription,
  roomName,
  sendMessage,
  type ChatErrorCode,
  type ChatMessage,
  type ChatRoom,
} from "./chat.ts";
import type { MessageKey } from "../../i18n/translate.ts";
import { AuthorAvatar, MediaPicker, MediaView } from "./MediaBits.tsx";
import { FriendActionButton } from "../../components/social/FriendActionButton.tsx";
import { loadAvatars, type UploadedImage } from "./media.ts";

const errorKey: Record<ChatErrorCode, MessageKey> = {
  notSignedIn: "community.errNotSignedIn",
  muted: "community.errMuted",
  suspended: "community.errSuspended",
  tooMany: "community.errTooMany",
  tooLong: "community.errTooLong",
  tooShort: "community.errTooShort",
  forbidden: "community.errForbidden",
  noRoom: "community.errNoRoom",
  failed: "community.errFailed",
};

function clockTime(locale: string, iso: string): string {
  return new Date(iso).toLocaleTimeString(locale === "en" ? "en-GB" : "ar-EG", { hour: "2-digit", minute: "2-digit" });
}

/**
 * The public rooms, above the feed. One open room at a time, refreshed while the tab is visible,
 * so two people in the same room see each other without reloading.
 */
export function ChatRooms() {
  const { t, locale } = useI18n();
  const auth = useAuth();
  const signedIn = auth.status === "signedIn";
  const [rooms, setRooms] = useState<ChatRoom[] | null>(null);
  const [roomId, setRoomId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [image, setImage] = useState<UploadedImage | null>(null);
  const [sticker, setSticker] = useState<string | null>(null);
  const [avatars, setAvatars] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const listRef = useRef<HTMLUListElement | null>(null);
  const atBottom = useRef(true);

  const active = rooms?.find((room) => room.id === roomId) ?? rooms?.[0] ?? null;

  useEffect(() => {
    void (async () => {
      const result = await loadRooms();
      if (result.ok) {
        setRooms(result.rooms);
        setRoomId((current) => current ?? result.rooms[0]?.id ?? null);
      } else {
        setRooms([]);
      }
    })();
  }, []);

  const refresh = useCallback(async (id: string, quiet = true) => {
    const result = await loadMessages(id);
    if (!result.ok) {
      if (!quiet) setNotice(t(errorKey[result.code]));
      return;
    }
    setMessages(result.messages);
  }, [t]);

  useEffect(() => {
    if (!active) return;
    void refresh(active.id);
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh(active.id);
    }, 6000);
    return () => window.clearInterval(timer);
  }, [active, refresh]);

  useEffect(() => {
    if (!signedIn || messages.length === 0) return;
    void (async () => setAvatars(await loadAvatars(messages.map((message) => message.author_id))))();
  }, [messages, signedIn]);

  useEffect(() => {
    const list = listRef.current;
    if (list && atBottom.current) list.scrollTop = list.scrollHeight;
  }, [messages]);

  async function send(event: React.FormEvent) {
    event.preventDefault();
    if (!active) return;
    const text = draft.trim();
    if (!text && !image && !sticker) return;
    if (!signedIn) {
      setNotice(t("community.errNotSignedIn"));
      return;
    }
    setBusy(true);
    const result = await sendMessage(active.id, text, image?.path ?? null, sticker);
    setBusy(false);
    if (result.ok) {
      setDraft("");
      setImage(null);
      setSticker(null);
      atBottom.current = true;
      await refresh(active.id, false);
      setNotice(null);
    } else {
      setNotice(t(errorKey[result.code]));
    }
  }

  async function remove(message: ChatMessage) {
    if (!window.confirm(t("community.deleteConfirmMessage"))) return;
    const result = await deleteMessage(message.id);
    if (result.ok) {
      if (active) await refresh(active.id);
    } else {
      setNotice(t(errorKey[result.code]));
    }
  }

  if (rooms !== null && rooms.length === 0) return null;

  return (
    <section className="chat-rooms" aria-label={t("community.roomsTitle")}>
      <div className="chat-head">
        <h2>{t("community.roomsTitle")}</h2>
        <span className="chat-hint">{t("community.roomsHint")}</span>
      </div>

      <div className="chat-room-tabs" role="tablist" aria-label={t("community.roomsTitle")}>
        {(rooms ?? []).map((room) => (
          <button
            key={room.id}
            type="button"
            role="tab"
            aria-selected={active?.id === room.id}
            className={`chat-room-tab${active?.id === room.id ? " is-active" : ""}`}
            onClick={() => {
              atBottom.current = true;
              setRoomId(room.id);
              setMessages([]);
              setNotice(null);
            }}
          >
            {roomName(room, locale)}
            {room.recent > 0 && <span className="chat-room-count">{room.recent}</span>}
          </button>
        ))}
      </div>

      {active && roomDescription(active, locale) && <p className="chat-room-note">{roomDescription(active, locale)}</p>}

      <ul className="chat-list" ref={listRef} onScroll={(event) => {
        const node = event.currentTarget;
        atBottom.current = node.scrollHeight - node.scrollTop - node.clientHeight < 40;
      }}>
        {messages.length === 0 && <li className="chat-empty">{t("community.roomsEmpty")}</li>}
        {messages.map((message) => (
          <li key={message.id} className={`chat-bubble${message.mine ? " is-mine" : ""}${message.hidden ? " is-hidden" : ""}`}>
            <div className="chat-meta">
              <AuthorAvatar name={message.author_name} url={avatars[message.author_id]} small />
              <b data-author-id={message.author_id}>{message.author_name}</b>
              <FriendActionButton authorId={message.author_id} />
              <time dateTime={message.created_at}>{clockTime(locale, message.created_at)}</time>
              {message.can_manage && (
                <button type="button" className="chat-delete" onClick={() => void remove(message)} aria-label={t("community.delete")}>×</button>
              )}
            </div>
            {message.hidden ? (
              <p>{t("community.messageHidden")}</p>
            ) : (
              <>
                {message.body && <p>{message.body}</p>}
                <MediaView imagePath={message.image_path} sticker={message.sticker} compact />
              </>
            )}
          </li>
        ))}
      </ul>

      {notice && <p className="account-notice chat-notice" role="status">{notice}</p>}

      <MediaPicker
        image={image}
        sticker={sticker}
        disabled={!signedIn}
        onChange={({ image: nextImage, sticker: nextSticker }) => {
          setImage(nextImage);
          setSticker(nextSticker);
        }}
        onError={setNotice}
      />

      <form className="chat-form" onSubmit={(event) => void send(event)}>
        <input
          className="import-input"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder={signedIn ? t("community.chatPlaceholder") : t("community.chatSignIn")}
          maxLength={500}
          aria-label={t("community.chatPlaceholder")}
        />
        <button type="submit" className="primary-button" disabled={busy || (!draft.trim() && !image && !sticker)}>{t("community.send")}</button>
      </form>
    </section>
  );
}
