/**
 * Pictures and stickers for the community (commissioning 5.11).
 *
 * Pictures go to the free Supabase Storage bucket `community`, inside the person's own folder, with
 * the same limits as avatars: png/jpeg/webp and at most 2 MB. The bucket itself refuses anything
 * else, so the checks here are only there to answer fast with a friendly sentence. Stickers are
 * built-in SVG files shipped with the app; only their code is stored.
 */
import { supabaseClient } from "../../lib/supabase.ts";

export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
export const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;

export const STICKERS = [
  { code: "pawn", labelAr: "بيدق", labelEn: "Pawn" },
  { code: "knight", labelAr: "حصان", labelEn: "Knight" },
  { code: "queen", labelAr: "ملكة", labelEn: "Queen" },
  { code: "check", labelAr: "كش ملك", labelEn: "Check" },
  { code: "nice", labelAr: "تحفة", labelEn: "Nice" },
  { code: "gg", labelAr: "لعبة حلوة", labelEn: "Good game" },
  { code: "fire", labelAr: "حماس", labelEn: "Fire" },
  { code: "think", labelAr: "بفكر", labelEn: "Thinking" },
] as const;

export type StickerCode = (typeof STICKERS)[number]["code"];

export type MediaError = "type" | "size" | "offline" | "failed";

export type UploadedImage = { path: string; url: string };

export function stickerUrl(code: string): string {
  return `/stickers/${code}.svg`;
}

export function stickerLabel(code: string, locale: string): string {
  const found = STICKERS.find((sticker) => sticker.code === code);
  if (!found) return code;
  return locale === "en" ? found.labelEn : found.labelAr;
}

/** The public address of a stored picture. Paths are validated by the database, not here. */
export function communityImageUrl(path: string): string {
  const base = String(import.meta.env.VITE_SUPABASE_URL ?? "").replace(/\/$/, "");
  return `${base}/storage/v1/object/public/community/${path}`;
}

/** Check the file before touching the network, so the answer is immediate and in Arabic. */
export function checkImage(file: File): MediaError | null {
  if (!IMAGE_TYPES.includes(file.type as (typeof IMAGE_TYPES)[number])) return "type";
  if (file.size > MAX_IMAGE_BYTES) return "size";
  if (file.size === 0) return "failed";
  return null;
}

export async function uploadCommunityImage(file: File): Promise<{ ok: true; image: UploadedImage } | { ok: false; error: MediaError }> {
  const problem = checkImage(file);
  if (problem) return { ok: false, error: problem };
  const client = await supabaseClient();
  if (!client) return { ok: false, error: "offline" };
  const { data: auth } = await client.auth.getUser();
  const userId = auth.user?.id;
  if (!userId) return { ok: false, error: "offline" };
  const extension = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
  const random = Math.random().toString(36).slice(2, 10);
  const path = `${userId}/${Date.now()}-${random}.${extension}`;
  const { error } = await client.storage.from("community").upload(path, file, { contentType: file.type, upsert: false });
  if (error) return { ok: false, error: "failed" };
  return { ok: true, image: { path, url: communityImageUrl(path) } };
}

/**
 * Pictures for a list of people, through the accounts RPC that applies each profile's own rule.
 * A visitor gets nothing back, and the surfaces fall back to the first letter of the name.
 */
export async function loadAvatars(ids: string[]): Promise<Record<string, string>> {
  const unique = [...new Set(ids.filter(Boolean))].slice(0, 60);
  if (unique.length === 0) return {};
  const client = await supabaseClient();
  if (!client) return {};
  const { data: auth } = await client.auth.getUser();
  if (!auth.user) return {};
  const { data, error } = await client.rpc("public_avatars", { ids: unique });
  if (error) return {};
  const map: Record<string, string> = {};
  for (const row of (data ?? []) as { user_id: string; avatar_url: string | null }[]) {
    if (row.avatar_url) map[row.user_id] = row.avatar_url;
  }
  return map;
}
