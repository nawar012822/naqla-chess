/**
 * Public chat rooms (commissioning 5.11, part 2).
 *
 * Same arrangement as the feed: the database decides everything (`chat_rooms_list`,
 * `chat_messages_list`, `send_chat_message`, `delete_chat_message`). This module calls them and
 * turns their refusals into a code the page can translate.
 */
import { supabaseClient } from "../../lib/supabase.ts";

export type ChatRoom = {
  id: string;
  slug: string;
  name_ar: string;
  name_en: string;
  description_ar: string | null;
  description_en: string | null;
  recent: number;
  last_at: string | null;
};

export type ChatMessage = {
  id: string;
  author_id: string;
  author_name: string;
  body: string;
  created_at: string;
  mine: boolean;
  can_manage: boolean;
  hidden: boolean;
  image_path: string | null;
  sticker: string | null;
};

export type ChatErrorCode = "notSignedIn" | "muted" | "suspended" | "tooMany" | "tooLong" | "tooShort" | "forbidden" | "noRoom" | "failed";

type Failure = { ok: false; code: ChatErrorCode };

export function chatErrorCode(message: string): ChatErrorCode {
  const text = message.toLowerCase();
  if (text.includes("sign in")) return "notSignedIn";
  if (text.includes("muted")) return "muted";
  if (text.includes("suspended")) return "suspended";
  if (text.includes("slow down") || text.includes("too many")) return "tooMany";
  if (text.includes("too long")) return "tooLong";
  if (text.includes("empty") || text.includes("too short")) return "tooShort";
  if (text.includes("no such room")) return "noRoom";
  if (text.includes("only the author") || text.includes("permission denied")) return "forbidden";
  return "failed";
}

const fail = (error: { message?: string } | null): Failure => ({ ok: false, code: chatErrorCode(String(error?.message ?? "")) });

export async function loadRooms(): Promise<{ ok: true; rooms: ChatRoom[] } | Failure> {
  const client = await supabaseClient();
  if (!client) return { ok: false, code: "failed" };
  const { data, error } = await client.rpc("chat_rooms_list");
  if (error) return fail(error);
  return { ok: true, rooms: ((data ?? []) as ChatRoom[]).map((room) => ({ ...room, recent: Number(room.recent ?? 0) })) };
}

export async function loadMessages(roomId: string, before?: string | null): Promise<{ ok: true; messages: ChatMessage[] } | Failure> {
  const client = await supabaseClient();
  if (!client) return { ok: false, code: "failed" };
  const { data, error } = await client.rpc("chat_messages_list", { p_room: roomId, p_before: before ?? null, p_limit: 40 });
  if (error) return fail(error);
  return { ok: true, messages: (data ?? []) as ChatMessage[] };
}

export async function sendMessage(
  roomId: string,
  body: string,
  imagePath: string | null = null,
  sticker: string | null = null,
): Promise<{ ok: true } | Failure> {
  const client = await supabaseClient();
  if (!client) return { ok: false, code: "failed" };
  const { error } = await client.rpc("send_chat_message", { p_room: roomId, p_body: body, p_image_path: imagePath, p_sticker: sticker });
  return error ? fail(error) : { ok: true };
}

export async function deleteMessage(id: string): Promise<{ ok: true } | Failure> {
  const client = await supabaseClient();
  if (!client) return { ok: false, code: "failed" };
  const { error } = await client.rpc("delete_chat_message", { p_message_id: id, p_reason: null });
  return error ? fail(error) : { ok: true };
}

/** Room name in the reader's language, falling back to Arabic when the English one is missing. */
export function roomName(room: ChatRoom, locale: string): string {
  return locale === "en" ? room.name_en || room.name_ar : room.name_ar || room.name_en;
}

export function roomDescription(room: ChatRoom, locale: string): string | null {
  return locale === "en" ? room.description_en ?? room.description_ar : room.description_ar ?? room.description_en;
}
