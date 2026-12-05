/**
 * Which side the player takes (spec 5.4 "اختيار اللون الأبيض أو الأسود" and "اختيار البدء
 * العشوائي", spec 5.5 "اختيار لون اللاعب"). Pure so the choice can be tested without a board.
 */

export type Side = "w" | "b";
export type ColorChoice = "w" | "b" | "random";

export const COLOR_CHOICES: ColorChoice[] = ["w", "random", "b"];

export function isColorChoice(value: unknown): value is ColorChoice {
  return value === "w" || value === "b" || value === "random";
}

export function otherSide(side: Side): Side {
  return side === "w" ? "b" : "w";
}

/** A random choice is resolved once per game, never re-rolled mid-game. */
export function resolveSide(choice: ColorChoice, random: () => number = Math.random): Side {
  if (choice === "w" || choice === "b") return choice;
  return random() < 0.5 ? "w" : "b";
}
