/**
 * Sharing a game or an analysis into the community feed (spec 5.10: مشاركة مباراة، مشاركة تحليل).
 *
 * A shared game rides on the post's game_id, so the feed can render the game card itself. An analysis
 * has no column of its own, so its post carries a short line plus the link to the analysis page.
 */
import { supabaseClient } from "../../lib/supabase.ts";

export async function shareGameToCommunity(gameId: string, body: string): Promise<string> {
  const client = await supabaseClient();
  if (!client) throw new Error("accounts-not-configured");
  const { data, error } = await client.rpc("create_post", {
    p_body: body,
    p_visibility: "public",
    p_game_id: gameId,
    p_image_path: null,
    p_sticker: null,
  });
  if (error) throw error;
  const row = data as { id?: string } | null;
  return row?.id ?? "";
}

export async function shareAnalysisToCommunity(title: string, url: string, body: string): Promise<string> {
  const client = await supabaseClient();
  if (!client) throw new Error("accounts-not-configured");
  const text = [body.trim(), `${title.trim()}: ${url}`].filter(Boolean).join("\n").slice(0, 2000);
  const { data, error } = await client.rpc("create_post", {
    p_body: text,
    p_visibility: "public",
    p_game_id: null,
    p_image_path: null,
    p_sticker: null,
  });
  if (error) throw error;
  const row = data as { id?: string } | null;
  return row?.id ?? "";
}
