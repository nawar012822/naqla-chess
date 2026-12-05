import { GameReview } from "../components/GameReview.tsx";
import { useGame } from "../features/game/GameProvider.tsx";

export function CoachPage() {
  const game = useGame();
  return <GameReview pgn={game.pgnText} />;
}
