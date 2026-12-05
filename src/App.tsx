import { useEffect, useMemo, useRef, useState } from "react";
import { Chess, type Square } from "chess.js";
import { StockfishClient } from "./lib/StockfishClient";
import { GameReview } from "./components/GameReview";

type Tab = "play" | "coach" | "learn" | "pgn" | "settings";
type GameMode = "local" | "computer";
type Locale = "ar-EG" | "en";
type PromotionChoice = "q" | "r" | "b" | "n";
type PieceView = { type: string; color: "w" | "b" } | null;

const files = "abcdefgh";
const symbols: Record<string, string> = {
  wK: "♔", wQ: "♕", wR: "♖", wB: "♗", wN: "♘", wP: "♙",
  bK: "♚", bQ: "♛", bR: "♜", bB: "♝", bN: "♞", bP: "♟︎",
};

const text = {
  "ar-EG": {
    tagline: "كل نقلة ليها حكاية.",
    subtitle: "مساحتك العربية للعب الشطرنج، وفهم أفكارك، والتعلّم من كل مباراة.",
    play: "العب دلوقتي",
    coach: "المدرب الذكي",
    learn: "اتعلّم",
    pgn: "استورد مباراة",
    settings: "الإعدادات",
    local: "لعب محلي",
    localMode: "لاعبان على نفس الجهاز",
    computerMode: "العب ضد الكمبيوتر",
    computerName: "Stockfish",
    computerThinking: "الكمبيوتر بيفكر...",
    computerDifficulty: "مستوى الكمبيوتر",
    difficultyEasy: "سهل",
    difficultyMedium: "متوسط",
    difficultyHard: "صعب",
    engineError: "تعذر تشغيل محرك الشطرنج. حدّث الصفحة وحاول مرة تانية.",
    localHint: "لاعبان على نفس الجهاز",
    white: "الأبيض",
    black: "الأسود",
    yourTurn: "الدور على",
    check: "كش!",
    checkmate: "كش مات",
    draw: "تعادل",
    whiteWins: "الأبيض كسب",
    blackWins: "الأسود كسب",
    newGame: "مباراة جديدة",
    undo: "تراجع",
    flip: "اقلب الرقعة",
    export: "تنزيل PGN",
    moves: "سجل النقلات",
    noMoves: "لسه مفيش نقلات. ابدأ بتحريك قطعة من الرقعة.",
    live: "مباراة مباشرة على جهازك",
    boardHint: "اختار قطعة من لون الدور، وبعدها اختار المربع اللي هتتحرك له.",
    gameOver: "المباراة انتهت",
    choosePromotion: "اختار قطعة الترقية",
    cancel: "إلغاء",
    queen: "وزير",
    rook: "قلعة",
    bishop: "فيل",
    knight: "حصان",
    learnTitle: "اتعلّم الشطرنج خطوة بخطوة",
    learnIntro: "مبادئ قصيرة تساعدك تفهم قراراتك على الرقعة. المحتوى هنا تعليمي، ومش تقييم آلي لمستواك.",
    pgnTitle: "استيراد مباراة بصيغة PGN",
    pgnIntro: "الصق ملف PGN علشان نحمّل المباراة ونعرض سجل النقلات على الرقعة. الاستيراد بيتم داخل المتصفح.",
    pgnPlaceholder: '[Event "Casual Game"]\n1. e4 e5 2. Nf3 Nc6 3. Bc4',
    import: "تحميل المباراة",
    importSuccess: "تم تحميل المباراة بنجاح.",
    importError: "ملف PGN مش واضح أو فيه نقلات غير صحيحة. راجع النص وحاول تاني.",
    settingsTitle: "ظبط نَقْلة على مزاجك",
    settingsIntro: "اختيارات الواجهة بتتحفظ على جهازك فقط في النسخة الحالية.",
    language: "لغة الواجهة",
    arabic: "العربية المصرية",
    english: "English",
    appearance: "المظهر",
    light: "فاتح",
    dark: "داكن",
    orientation: "اتجاه الرقعة",
    whiteBottom: "الأبيض تحت",
    blackBottom: "الأسود تحت",
    localNotice: "اللعب المحلي متاح الآن. اللعب أونلاين والحسابات والبطولات هتحتاج خادمًا آمنًا، ولسه مش مفعّلة.",
    noPgn: "مفيش مباراة مستوردة لسه.",
    exportReady: "تم تنزيل ملف المباراة.",
    principle1: "سيطر على الوسط",
    principle1Text: "المربعات الأربعة في وسط الرقعة بتدي قطعك مساحة وحركة أكتر. حاول تنافس عليها ببيادقك وقطعك.",
    principle2: "طوّر قطعك",
    principle2Text: "طلّع الأحصنة والفيلة لمربعات نشيطة بدل ما تحرّك نفس القطعة مرات كتير من غير سبب.",
    principle3: "أمّن الملك",
    principle3Text: "التبييت غالبًا بيساعدك تحط الملك في أمان وتوصل القلعتين ببعض.",
    principle4: "راجع قبل ما تلعب",
    principle4Text: "قبل كل نقلة، اسأل نفسك: هل قطعتي هتكون مهددة؟ وهل خصمي عنده كش أو أخذ مباشر؟",
    comingSoon: "قريبًا",
    learnBadge: "مبادئ للمبتدئين",
    footer: "نَقْلة مشروع مستقل قيد البناء. مفيش حسابات أو لعب أونلاين في المرحلة دي.",
    copyPgn: "نسخ PGN",
    copied: "اتنسخ PGN.",
  },
  en: {
    tagline: "Every move tells a story.",
    subtitle: "An Arabic-first space to play chess, understand your ideas, and learn from every game.",
    play: "Play now",
    coach: "Personal coach",
    learn: "Learn",
    pgn: "Import a game",
    settings: "Settings",
    local: "Local game",
    localMode: "Two players, one device",
    computerMode: "Play against computer",
    computerName: "Stockfish",
    computerThinking: "Computer is thinking...",
    computerDifficulty: "Computer strength",
    difficultyEasy: "Easy",
    difficultyMedium: "Medium",
    difficultyHard: "Hard",
    engineError: "The chess engine could not start. Refresh and try again.",
    localHint: "Two players, one device",
    white: "White",
    black: "Black",
    yourTurn: "To move",
    check: "Check!",
    checkmate: "Checkmate",
    draw: "Draw",
    whiteWins: "White wins",
    blackWins: "Black wins",
    newGame: "New game",
    undo: "Undo",
    flip: "Flip board",
    export: "Download PGN",
    moves: "Move history",
    noMoves: "No moves yet. Start by moving a piece on the board.",
    live: "Live game on this device",
    boardHint: "Select a piece belonging to the side to move, then select its destination.",
    gameOver: "Game over",
    choosePromotion: "Choose promotion piece",
    cancel: "Cancel",
    queen: "Queen",
    rook: "Rook",
    bishop: "Bishop",
    knight: "Knight",
    learnTitle: "Learn chess, one step at a time",
    learnIntro: "Short principles to help you understand your decisions. This is learning material, not an automated skill rating.",
    pgnTitle: "Import a PGN game",
    pgnIntro: "Paste PGN to load a game and display its move history on the board. Import happens in your browser.",
    pgnPlaceholder: '[Event "Casual Game"]\n1. e4 e5 2. Nf3 Nc6 3. Bc4',
    import: "Load game",
    importSuccess: "Game loaded successfully.",
    importError: "The PGN is invalid or contains illegal moves. Check the text and try again.",
    settingsTitle: "Make NAQLA yours",
    settingsIntro: "Interface preferences are stored on this device only in this version.",
    language: "Interface language",
    arabic: "Egyptian Arabic",
    english: "English",
    appearance: "Appearance",
    light: "Light",
    dark: "Dark",
    orientation: "Board orientation",
    whiteBottom: "White at bottom",
    blackBottom: "Black at bottom",
    localNotice: "Local play is available. Online play, accounts, and tournaments need a secure backend and are not enabled yet.",
    noPgn: "No imported game yet.",
    exportReady: "Game file downloaded.",
    principle1: "Control the center",
    principle1Text: "The four central squares give your pieces more space and activity. Compete for them with pawns and pieces.",
    principle2: "Develop your pieces",
    principle2Text: "Bring knights and bishops to active squares instead of moving the same piece repeatedly without a reason.",
    principle3: "Keep your king safe",
    principle3Text: "Castling often helps shelter your king and connect your rooks.",
    principle4: "Review before moving",
    principle4Text: "Before each move, ask: is my piece hanging? Does my opponent have a check or a direct capture?",
    comingSoon: "Coming soon",
    learnBadge: "Beginner principles",
    footer: "NAQLA is an independent project in development. Accounts and online play are not available in this phase.",
    copyPgn: "Copy PGN",
    copied: "PGN copied.",
  },
} as const;

function squareAt(file: number, row: number): Square {
  return `${files[file]}${8 - row}` as Square;
}

function getStatus(game: Chess, locale: Locale): string {
  const t = text[locale];
  if (game.isCheckmate()) return game.turn() === "w" ? t.blackWins + " · " + t.checkmate : t.whiteWins + " · " + t.checkmate;
  if (game.isDraw()) return t.draw;
  const side = game.turn() === "w" ? t.white : t.black;
  return (game.isCheck() ? t.check + " " : "") + side + " " + t.yourTurn;
}

function App() {
  const gameRef = useRef(new Chess());
  const engineRef = useRef<StockfishClient | null>(null);
  const gameSessionRef = useRef(0);
  const [, setRevision] = useState(0);
  const [tab, setTab] = useState<Tab>("play");
  const [gameMode, setGameMode] = useState<GameMode>("local");
  const [skillLevel, setSkillLevel] = useState(4);
  const [engineThinking, setEngineThinking] = useState(false);
  const [engineError, setEngineError] = useState("");
  const [selected, setSelected] = useState<Square | null>(null);
  const [promotion, setPromotion] = useState<{ from: Square; to: Square } | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [locale, setLocale] = useState<Locale>(() => localStorage.getItem("naqla-locale") === "en" ? "en" : "ar-EG");
  const [dark, setDark] = useState(() => localStorage.getItem("naqla-theme") === "dark");
  const [pgnInput, setPgnInput] = useState("");
  const [pgnMessage, setPgnMessage] = useState("");
  const [toast, setToast] = useState("");
  const game = gameRef.current;
  const t = text[locale];
  const isArabic = locale === "ar-EG";
  const board = useMemo(() => game.board(), [game, game.history().length, game.fen()]);
  const history = useMemo(() => game.history({ verbose: true }), [game, game.history().length, game.fen()]);
  const legalTargets = useMemo(
    () => selected ? game.moves({ square: selected, verbose: true }).map((move) => move.to) : [],
    [game, selected, game.fen()],
  );
  const lastMove = history.length ? history[history.length - 1] : null;
  const status = engineThinking ? t.computerThinking : getStatus(game, locale);
  const ended = game.isGameOver();

  const refresh = () => setRevision((value) => value + 1);

  useEffect(() => () => engineRef.current?.terminate(), []);

  async function requestComputerMove() {
    if (gameMode !== "computer" || game.isGameOver() || game.turn() !== "b" || engineThinking) return;
    const session = gameSessionRef.current;
    const position = game.fen();
    setEngineThinking(true);
    setEngineError("");
    refresh();
    try {
      if (!engineRef.current) engineRef.current = new StockfishClient();
      const best = await engineRef.current.bestMove(position, skillLevel, skillLevel <= 3 ? 450 : skillLevel <= 9 ? 800 : 1200);
      if (session !== gameSessionRef.current || game.fen() !== position) return;
      if (!best) throw new Error("Stockfish returned no legal move.");
      game.move({
        from: best.slice(0, 2) as Square,
        to: best.slice(2, 4) as Square,
        ...(best[4] ? { promotion: best[4] as PromotionChoice } : {}),
      });
    } catch {
      if (session === gameSessionRef.current) setEngineError(t.engineError);
    } finally {
      if (session === gameSessionRef.current) {
        setEngineThinking(false);
        refresh();
      }
    }
  }

  function startMode(mode: GameMode) {
    gameSessionRef.current += 1;
    engineRef.current?.stop();
    game.reset();
    setGameMode(mode);
    setEngineThinking(false);
    setEngineError("");
    setSelected(null);
    setPromotion(null);
    refresh();
  }

  function resetGame() {
    gameSessionRef.current += 1;
    engineRef.current?.stop();
    game.reset();
    setSelected(null);
    setPromotion(null);
    setEngineThinking(false);
    setEngineError("");
    refresh();
  }

  function undoMove() {
    if (engineThinking) return;
    const count = gameMode === "computer" && game.turn() === "w" && game.history().length >= 2 ? 2 : 1;
    let changed = false;
    for (let i = 0; i < count; i += 1) changed = Boolean(game.undo()) || changed;
    if (changed) {
      gameSessionRef.current += 1;
      setSelected(null);
      setPromotion(null);
      setEngineError("");
      refresh();
    }
  }

  function makeMove(from: Square, to: Square, choice?: PromotionChoice) {
    try {
      if (gameMode === "computer" && game.turn() !== "w") return;
      game.move({ from, to, ...(choice ? { promotion: choice } : {}) });
      setSelected(null);
      setPromotion(null);
      refresh();
      if (gameMode === "computer" && game.turn() === "b" && !game.isGameOver()) void requestComputerMove();
    } catch {
      setSelected(null);
    }
  }

  function chooseSquare(square: Square) {
    if (ended || promotion || engineThinking || (gameMode === "computer" && game.turn() !== "w")) return;
    const piece = game.get(square) as PieceView;
    if (selected) {
      const candidates = game.moves({ square: selected, verbose: true }).filter((move) => move.to === square);
      if (candidates.length) {
        if (candidates.some((move) => move.promotion)) {
          setPromotion({ from: selected, to: square });
        } else {
          makeMove(selected, square);
        }
        return;
      }
    }
    if (piece && piece.color === game.turn()) {
      setSelected(square);
    } else {
      setSelected(null);
    }
  }

  function loadPgn() {
    try {
      gameSessionRef.current += 1;
      engineRef.current?.stop();
      const candidate = new Chess();
      candidate.loadPgn(pgnInput.trim());
      gameSessionRef.current += 1;
      gameRef.current = candidate;
      setGameMode("local");
      setEngineThinking(false);
      setSelected(null);
      setPromotion(null);
      setPgnMessage(t.importSuccess);
      setTab("play");
      refresh();
    } catch {
      setPgnMessage(t.importError);
    }
  }

  function downloadPgn() {
    const contents = game.pgn({ maxWidth: 80, newline: "\n" });
    if (!contents.trim()) {
      setToast(t.noPgn);
      window.setTimeout(() => setToast(""), 2600);
      return;
    }
    const blob = new Blob([contents], { type: "application/x-chess-pgn;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "naqla-game.pgn";
    anchor.click();
    URL.revokeObjectURL(url);
    setToast(t.exportReady);
    window.setTimeout(() => setToast(""), 2600);
  }

  async function copyPgn() {
    try {
      await navigator.clipboard.writeText(game.pgn({ maxWidth: 80, newline: "\n" }));
      setToast(t.copied);
    } catch {
      setToast(locale === "ar-EG" ? "المتصفح منع النسخ التلقائي. استخدم زر التنزيل." : "Clipboard access was blocked. Use download instead.");
    }
    window.setTimeout(() => setToast(""), 2600);
  }

  function changeLocale(next: Locale) {
    setLocale(next);
    localStorage.setItem("naqla-locale", next);
    document.documentElement.lang = next === "ar-EG" ? "ar" : "en";
    document.documentElement.dir = next === "ar-EG" ? "rtl" : "ltr";
  }

  function changeTheme(nextDark: boolean) {
    setDark(nextDark);
    localStorage.setItem("naqla-theme", nextDark ? "dark" : "light");
  }

  const moveRows = [];
  for (let i = 0; i < history.length; i += 2) {
    moveRows.push({ number: Math.floor(i / 2) + 1, white: history[i], black: history[i + 1] });
  }

  return (
    <div className={`app-shell ${dark ? "theme-dark" : "theme-light"}`} dir={isArabic ? "rtl" : "ltr"}>
      <header className="topbar">
        <button className="brand" onClick={() => setTab("play")} aria-label="NAQLA home">
          <span className="brand-mark">ن</span>
          <span className="brand-copy"><strong>نَقْلة</strong><small>NAQLA CHESS</small></span>
        </button>
        <nav className="main-nav" aria-label={locale === "ar-EG" ? "القائمة الرئيسية" : "Main navigation"}>
          <button className={tab === "play" ? "nav-link active" : "nav-link"} onClick={() => setTab("play")}>{t.play}</button>
          <button className={tab === "coach" ? "nav-link active" : "nav-link"} onClick={() => setTab("coach")}>{t.coach}</button>
          <button className={tab === "learn" ? "nav-link active" : "nav-link"} onClick={() => setTab("learn")}>{t.learn}</button>
          <button className={tab === "pgn" ? "nav-link active" : "nav-link"} onClick={() => setTab("pgn")}>{t.pgn}</button>
        </nav>
        <div className="top-actions">
          <button className="icon-button language-button" onClick={() => changeLocale(isArabic ? "en" : "ar-EG")} aria-label="Switch language">{isArabic ? "EN" : "عربي"}</button>
          <button className="icon-button" onClick={() => changeTheme(!dark)} aria-label={t.appearance}>{dark ? "☼" : "☾"}</button>
          <button className="settings-button" onClick={() => setTab("settings")}>⚙ <span>{t.settings}</span></button>
        </div>
      </header>

      <main className="page-wrap">
        {tab === "play" && (
          <>
            <section className="intro-row">
              <div>
                <div className="eyebrow"><span className="eyebrow-dot" /> {gameMode === "computer" ? t.computerMode : t.local}</div>
                <h1>{t.tagline}</h1>
                <p>{t.subtitle}</p>
              </div>
              <div className="intro-side">
                <div className="mini-brand-art" aria-hidden="true"><span>♞</span><i /></div>
                <span className="local-label">{t.localHint}</span>
              </div>
            </section>

            <section className="play-layout">
              <div className="board-panel">
                <div className="board-panel-head">
                  <div className="game-mode"><span className="mode-icon">♟</span><span><strong>{gameMode === "computer" ? t.computerMode : t.local}</strong><small>{gameMode === "computer" ? t.computerName : t.live}</small></span></div>
                  <span className={ended ? "status-pill ended" : "status-pill"}><i />{status}</span>
                </div>
                <div className="game-mode-switch" role="group" aria-label={isArabic ? "نوع المباراة" : "Game mode"}>
                  <button className={gameMode === "local" ? "chosen" : ""} onClick={() => startMode("local")}>{t.local}</button>
                  <button className={gameMode === "computer" ? "chosen" : ""} onClick={() => startMode("computer")}>♞ {t.computerMode}</button>
                </div>
                {gameMode === "computer" && (
                  <div className="difficulty-row">
                    <span>{t.computerDifficulty}</span>
                    <div className="difficulty-options">
                      <button className={skillLevel === 2 ? "chosen" : ""} onClick={() => setSkillLevel(2)}>{t.difficultyEasy}</button>
                      <button className={skillLevel === 8 ? "chosen" : ""} onClick={() => setSkillLevel(8)}>{t.difficultyMedium}</button>
                      <button className={skillLevel === 14 ? "chosen" : ""} onClick={() => setSkillLevel(14)}>{t.difficultyHard}</button>
                    </div>
                  </div>
                )}
                <div className="players-row">
                  <div className={game.turn() === "b" && !ended ? "player-card active-player" : "player-card"}>
                    <span className="avatar black-avatar">♚</span>
                    <span><strong>{gameMode === "computer" ? t.computerName : t.black}</strong><small>{gameMode === "computer" ? "Stockfish 19 · " + t.black : (locale === "ar-EG" ? "القطع الداكنة" : "Dark pieces")}</small></span>
                    <span className="player-turn">{game.turn() === "b" && !ended ? "●" : ""}</span>
                  </div>
                  <div className={game.turn() === "w" && !ended ? "player-card active-player" : "player-card"}>
                    <span className="avatar white-avatar">♔</span>
                    <span><strong>{gameMode === "computer" ? (isArabic ? "أنت" : "You") : t.white}</strong><small>{locale === "ar-EG" ? "القطع الفاتحة" : "Light pieces"}</small></span>
                    <span className="player-turn">{game.turn() === "w" && !ended ? "●" : ""}</span>
                  </div>
                </div>

                <div className="board-stage">
                  <div className="board-coordinates board-files">
                    {(flipped ? [...files].reverse() : [...files]).map((file) => <span key={file}>{file}</span>)}
                  </div>
                  <div className="board-with-ranks">
                    <div className="board-coordinates board-ranks">
                      {(flipped ? [1,2,3,4,5,6,7,8] : [8,7,6,5,4,3,2,1]).map((rank) => <span key={rank}>{rank}</span>)}
                    </div>
                    <div className="chessboard" role="group" aria-label={locale === "ar-EG" ? "رقعة الشطرنج" : "Chessboard"}>
                      {(flipped ? [7,6,5,4,3,2,1,0] : [0,1,2,3,4,5,6,7]).map((row) =>
                        (flipped ? [7,6,5,4,3,2,1,0] : [0,1,2,3,4,5,6,7]).map((file) => {
                          const square = squareAt(file, row);
                          const piece = board[row][file] as PieceView;
                          const isLight = (row + file) % 2 === 0;
                          const isSelected = selected === square;
                          const isTarget = legalTargets.includes(square);
                          const isLast = lastMove?.from === square || lastMove?.to === square;
                          return (
                            <button
                              key={square}
                              className={`square ${isLight ? "light-square" : "dark-square"} ${isSelected ? "selected-square" : ""} ${isLast ? "last-square" : ""} ${isTarget ? "legal-target" : ""}`}
                              onClick={() => chooseSquare(square)}
                              aria-label={`${square}${piece ? " " + piece.type : ""}`}
                              disabled={ended || !!promotion || engineThinking || (gameMode === "computer" && game.turn() !== "w")}
                            >
                              {piece && <span className={`chess-piece ${piece.color === "w" ? "white-piece" : "black-piece"}`}>{symbols[piece.color + piece.type]}</span>}
                              {isTarget && <span className={piece ? "target-ring" : "target-dot"} />}
                            </button>
                          );
                        }),
                      )}
                    </div>
                  </div>
                </div>

                {promotion && (
                  <div className="promotion-panel">
                    <strong>{t.choosePromotion}</strong>
                    <div className="promotion-options">
                      {(["q", "r", "b", "n"] as PromotionChoice[]).map((choice) => (
                        <button key={choice} onClick={() => makeMove(promotion.from, promotion.to, choice)}>
                          <span>{symbols[game.turn() + choice.toUpperCase()]}</span>
                          {choice === "q" ? t.queen : choice === "r" ? t.rook : choice === "b" ? t.bishop : t.knight}
                        </button>
                      ))}
                      <button className="cancel-promotion" onClick={() => setPromotion(null)}>{t.cancel}</button>
                    </div>
                  </div>
                )}

                <p className="board-hint">{engineError || (ended ? t.gameOver : engineThinking ? t.computerThinking : t.boardHint)}</p>
                <div className="board-controls">
                  <button className="primary-button" onClick={resetGame}><span>＋</span>{t.newGame}</button>
                  <button className="secondary-button" onClick={undoMove} disabled={history.length === 0 || engineThinking}>↶ {t.undo}</button>
                  <button className="secondary-button" onClick={() => setFlipped(!flipped)}>⇅ {t.flip}</button>
                  <button className="secondary-button export-button" onClick={downloadPgn}>↓ {t.export}</button>
                </div>
              </div>

              <aside className="side-column">
                <section className="side-card move-card">
                  <div className="card-heading"><div><span className="card-kicker">01 / GAME</span><h2>{t.moves}</h2></div><span className="move-count">{history.length}</span></div>
                  {moveRows.length === 0 ? (
                    <div className="empty-moves"><span>♙</span><p>{t.noMoves}</p></div>
                  ) : (
                    <div className="move-list">
                      {moveRows.map((row) => (
                        <div className="move-row" key={row.number}>
                          <span className="move-number">{row.number}.</span>
                          <strong>{row.white?.san ?? "—"}</strong>
                          <strong>{row.black?.san ?? "…"}</strong>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="move-card-footer"><span className="live-indicator" />{ended ? t.gameOver : status}</div>
                </section>
                <section className="side-card note-card">
                  <span className="card-kicker">02 / NOTE</span>
                  <h3>{locale === "ar-EG" ? "خد وقتك قبل النقلة" : "Take a moment before moving"}</h3>
                  <p>{locale === "ar-EG" ? "بص على القطع المهددة، والكش المحتمل، والمربعات اللي ممكن تسيبها وراك." : "Look for hanging pieces, possible checks, and the squares you may leave undefended."}</p>
                </section>
                <section className="online-card">
                  <div className="online-symbol">⌁</div>
                  <div><strong>{locale === "ar-EG" ? "اللعب أونلاين" : "Online play"}</strong><p>{t.localNotice}</p></div>
                  <span className="coming-tag">{t.comingSoon}</span>
                </section>
              </aside>
            </section>
          </>
        )}

        {tab === "learn" && (
          <section className="content-page">
            <div className="content-heading"><span className="eyebrow"><span className="eyebrow-dot" /> {t.learnBadge}</span><h1>{t.learnTitle}</h1><p>{t.learnIntro}</p></div>
            <div className="principle-grid">
              {[
                { n: "01", icon: "✣", title: t.principle1, body: t.principle1Text },
                { n: "02", icon: "♞", title: t.principle2, body: t.principle2Text },
                { n: "03", icon: "♔", title: t.principle3, body: t.principle3Text },
                { n: "04", icon: "◉", title: t.principle4, body: t.principle4Text },
              ].map((item) => (
                <article className="principle-card" key={item.n}>
                  <div className="principle-top"><span>{item.n}</span><b>{item.icon}</b></div>
                  <h2>{item.title}</h2><p>{item.body}</p>
                </article>
              ))}
            </div>
            <div className="learning-footer"><span>♟</span><div><strong>{locale === "ar-EG" ? "التدريب التفاعلي قيد التطوير" : "Interactive training is in development"}</strong><p>{locale === "ar-EG" ? "هنضيف دروسًا بأمثلة قابلة للعب وألغازًا بحلول يمكن التحقق منها." : "Interactive lessons with playable examples and verifiable puzzle solutions are planned."}</p></div><span className="coming-tag">{t.comingSoon}</span></div>
          </section>
        )}

        {tab === "coach" && <GameReview pgn={game.pgn({ maxWidth: 80, newline: "\n" })} locale={locale} />}

        {tab === "pgn" && (
          <section className="content-page pgn-page">
            <div className="content-heading"><span className="eyebrow"><span className="eyebrow-dot" /> PGN / IMPORT</span><h1>{t.pgnTitle}</h1><p>{t.pgnIntro}</p></div>
            <div className="pgn-card">
              <label htmlFor="pgn-input">PGN</label>
              <textarea id="pgn-input" value={pgnInput} onChange={(event) => { setPgnInput(event.target.value); setPgnMessage(""); }} placeholder={t.pgnPlaceholder} spellCheck={false} />
              <div className="pgn-actions"><button className="primary-button" onClick={loadPgn} disabled={!pgnInput.trim()}>{t.import} <span>↗</span></button>{pgnMessage && <span className={pgnMessage === t.importSuccess ? "success-message" : "error-message"}>{pgnMessage}</span>}</div>
            </div>
            <div className="pgn-card exported-card">
              <div className="card-heading"><div><span className="card-kicker">CURRENT GAME</span><h2>{t.export}</h2></div><button className="text-button" onClick={copyPgn}>{t.copyPgn}</button></div>
              <pre>{game.pgn() || t.noPgn}</pre>
              <button className="secondary-button" onClick={downloadPgn}>↓ {t.export}</button>
            </div>
          </section>
        )}

        {tab === "settings" && (
          <section className="content-page settings-page">
            <div className="content-heading"><span className="eyebrow"><span className="eyebrow-dot" /> PERSONAL SPACE</span><h1>{t.settingsTitle}</h1><p>{t.settingsIntro}</p></div>
            <div className="settings-card">
              <div className="setting-row"><div><strong>{t.language}</strong><small>{locale === "ar-EG" ? "اختار اللغة اللي تريحك" : "Choose your preferred language"}</small></div><div className="segmented-control"><button className={isArabic ? "chosen" : ""} onClick={() => changeLocale("ar-EG")}>{t.arabic}</button><button className={!isArabic ? "chosen" : ""} onClick={() => changeLocale("en")}>{t.english}</button></div></div>
              <div className="setting-row"><div><strong>{t.appearance}</strong><small>{locale === "ar-EG" ? "اختار ألوان الواجهة" : "Choose the interface palette"}</small></div><div className="segmented-control"><button className={!dark ? "chosen" : ""} onClick={() => changeTheme(false)}>☼ {t.light}</button><button className={dark ? "chosen" : ""} onClick={() => changeTheme(true)}>☾ {t.dark}</button></div></div>
              <div className="setting-row"><div><strong>{t.orientation}</strong><small>{locale === "ar-EG" ? "اتجاه الرقعة مستقل عن اتجاه اللغة" : "Board orientation is independent from text direction"}</small></div><div className="segmented-control"><button className={!flipped ? "chosen" : ""} onClick={() => setFlipped(false)}>{t.whiteBottom}</button><button className={flipped ? "chosen" : ""} onClick={() => setFlipped(true)}>{t.blackBottom}</button></div></div>
            </div>
            <div className="privacy-note"><span>⌑</span><div><strong>{locale === "ar-EG" ? "الخصوصية في النسخة الحالية" : "Privacy in this version"}</strong><p>{locale === "ar-EG" ? "المباريات والإعدادات بتفضل داخل المتصفح. مفيش حسابات أو رفع تلقائي للمباريات أو تخزين سحابي." : "Games and preferences stay in the browser. There are no accounts, automatic game uploads, or cloud storage."}</p></div></div>
          </section>
        )}
      </main>

      <footer className="site-footer"><span>نَقْلة <b>✦</b> NAQLA</span><p>{t.footer}</p><a className="footer-license" href="/engine/NOTICE.txt" target="_blank" rel="noreferrer">{locale === "ar-EG" ? "تراخيص البرمجيات" : "Open-source notices"}</a><span className="footer-version">BUILD 0.2</span></footer>
      {toast && <div className="toast-message" role="status">{toast}</div>}
    </div>
  );
}

export default App;
