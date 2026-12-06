import { supabaseClient } from "../../lib/supabase.ts";
import { isBoardTheme, type BoardThemeId } from "../../lib/boardThemes.ts";

/** The account's board colour, in `user_settings` beside the sound switch. Null when never chosen. */
export async function loadBoardThemePreference(userId: string): Promise<BoardThemeId | null> {
  try {
    const client = await supabaseClient();
    if (!client) return null;
    const { data, error } = await client.from("user_settings").select("board_theme").eq("user_id", userId).maybeSingle();
    if (error || !data) return null;
    const value = (data as { board_theme: string | null }).board_theme;
    return isBoardTheme(value) ? value : null;
  } catch {
    return null;
  }
}

export async function saveBoardThemePreference(userId: string, theme: BoardThemeId): Promise<void> {
  const client = await supabaseClient();
  if (!client) return;
  const { error } = await client
    .from("user_settings")
    .upsert({ user_id: userId, board_theme: theme, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
  if (error) throw error;
}
