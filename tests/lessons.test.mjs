import test from "node:test";
import assert from "node:assert/strict";
import { Chess } from "chess.js";
import { lessons, levels } from "../src/content/lessons.ts";
import { quizzes } from "../src/content/quizzes.ts";

function mateInOne(fen) {
  const d = new Chess(fen);
  return d.moves().some((m) => { const e = new Chess(fen); e.move(m); return e.isCheckmate(); });
}
function checkSpecial(item, probe, played, label) {
  if (item.expect === "castle") assert.ok(played.flags.includes("k") || played.flags.includes("q"), label + ": should castle");
  if (item.expect === "opposition") {
    const [a, b] = probe.board().flat().filter((sq) => sq && sq.type === "k");
    const dx = Math.abs(a.square.charCodeAt(0) - b.square.charCodeAt(0));
    const dy = Math.abs(Number(a.square[1]) - Number(b.square[1]));
    assert.ok((dx === 0 && dy === 2) || (dy === 0 && dx === 2), label + ": kings must face each other with one square between");
  }
  if (item.expect === "safecapture") {
    assert.ok(played.captured, label + ": must capture");
    assert.ok(!probe.moves({ verbose: true }).some((m) => m.to === played.to), label + ": the capturing piece must be safe");
  }
  if (item.expect === "defend") {
    assert.ok(!probe.isCheck(), label + ": a defence is not a check");
    assert.ok(!mateInOne(probe.fen()), label + ": after " + played.san + " black must have no mate in one");
  }
  if (item.expect === "mate2") {
    assert.ok(!probe.isCheckmate() && probe.moves().length > 0, label + ": a two-move mate is not mate yet");
    for (const reply of probe.moves()) {
      const next = new Chess(probe.fen());
      next.move(reply);
      assert.ok(mateInOne(next.fen()), label + ": after " + reply + " there must be mate in one");
    }
  }
  if (item.expect === "sacrifice") {
    const replies = probe.moves({ verbose: true });
    assert.ok(replies.some((m) => m.to === played.to), label + ": the sacrificed piece must be capturable");
    assert.ok(replies.length > 0 && !probe.isCheckmate(), label + ": a sacrifice is not mate yet");
    for (const reply of replies) {
      const next = new Chess(probe.fen());
      next.move(reply.san);
      assert.ok(mateInOne(next.fen()), label + ": after " + reply.san + " there must be mate in one");
    }
  }
}

test("every lesson has an id, both languages and a practice position", () => {
  const ids = new Set();
  for (const lesson of lessons) {
    assert.ok(lesson.id && !ids.has(lesson.id), "duplicate or empty id: " + lesson.id);
    ids.add(lesson.id);
    assert.ok(lesson.title["ar-EG"] && lesson.title.en);
    assert.ok(lesson.goal["ar-EG"] && lesson.goal.en);
    assert.ok(lesson.points["ar-EG"].length >= 3 && lesson.points.en.length >= 3);
    assert.ok(lesson.practice.prompt["ar-EG"] && lesson.practice.hint.en);
  }
});

test("every practice position is legal and every answer is the move it claims", () => {
  for (const lesson of lessons) {
    const start = new Chess(lesson.practice.fen);
    assert.ok(start.moves().length > 0, lesson.id + ": no legal moves");
    for (const solution of lesson.practice.solutions) {
      const probe = new Chess(lesson.practice.fen);
      const played = probe.move(solution);
      assert.equal(played.san.replace(/[+#]/g, ""), solution.replace(/[+#]/g, ""), lesson.id + ": " + solution);
      if (lesson.practice.expect === "check") assert.ok(probe.isCheck(), lesson.id + ": " + solution + " should check");
      if (lesson.practice.expect === "mate") assert.ok(probe.isCheckmate(), lesson.id + ": " + solution + " should mate");
      if (lesson.practice.expect === "promotion") assert.ok(played.promotion, lesson.id + ": " + solution + " should promote");
      if (lesson.practice.expect === "enpassant") assert.ok(played.flags.includes("e"), lesson.id + ": " + solution + " should capture en passant");
      if (lesson.practice.expect === "approach") {
        const target = lesson.practice.target;
        assert.ok(target, lesson.id + ": an approach lesson must name a target square");
        const cheb = (a, b) => Math.max(Math.abs(a.charCodeAt(0) - b.charCodeAt(0)), Math.abs(Number(a[1]) - Number(b[1])));
        assert.ok(cheb(played.to, target) < cheb(played.from, target), lesson.id + ": the king must move closer to " + target);
      }
      if (lesson.practice.expect === "openfile") {
        const file = played.to[0];
        const pawns = probe.board().flat().filter((sq) => sq && sq.type === "p" && sq.square[0] === file);
        assert.equal(pawns.length, 0, lesson.id + ": the destination file must have no pawns on it");
      }
      checkSpecial(lesson.practice, probe, played, lesson.id);
      if (lesson.practice.expect === "pin") {
        assert.ok(lesson.practice.pins, lesson.id + ": a pin lesson must name the pinned square");
        assert.equal(probe.moves({ square: lesson.practice.pins }).length, 0, lesson.id + ": the piece on " + lesson.practice.pins + " must be frozen");
      }
    }
  }
});

test("the mate lesson mates and the fork lesson forks", () => {
  const mate = lessons.find((lesson) => lesson.id === "mate");
  const probe = new Chess(mate.practice.fen);
  probe.move(mate.practice.solutions[0]);
  assert.ok(probe.isCheckmate());
  const fork = lessons.find((lesson) => lesson.id === "fork");
  const forkBoard = new Chess(fork.practice.fen);
  forkBoard.move(fork.practice.solutions[0]);
  assert.ok(forkBoard.isCheck(), "the fork must check the king");
});

test("the check lesson is a check but not a mate, and the double check is a real double check", () => {
  const check = lessons.find((lesson) => lesson.id === "check");
  const checkBoard = new Chess(check.practice.fen);
  checkBoard.move(check.practice.solutions[0]);
  assert.ok(checkBoard.isCheck() && !checkBoard.isCheckmate(), "the check lesson must stay a check");

  const double = lessons.find((lesson) => lesson.id === "discovered");
  const doubleBoard = new Chess(double.practice.fen);
  const played = doubleBoard.move(double.practice.solutions[0]);
  assert.ok(doubleBoard.isCheck(), "the double check lesson must check");
  const attackers = doubleBoard.attackers("g8", "w");
  assert.ok(attackers.includes("f6"), "the knight itself must give check");
  assert.ok(attackers.includes("g1"), "the rook must give check through the vacated square");
  assert.equal(played.san, "Nf6+");
});

test("the academy is a leveled path: every lesson has a level, every level has lessons, numbers are unique", () => {
  const levelIds = levels.map((level) => level.id);
  assert.equal(new Set(levelIds).size, levelIds.length, "level ids must be unique");
  for (const level of levels) {
    assert.ok(level.title["ar-EG"] && level.title.en, "level needs both languages: " + level.id);
    assert.ok(level.goal["ar-EG"] && level.goal.en, "level needs a goal in both languages: " + level.id);
    assert.ok(lessons.some((lesson) => lesson.level === level.id), "level has no lessons: " + level.id);
  }
  for (const lesson of lessons) {
    assert.ok(levelIds.includes(lesson.level), lesson.id + " has an unknown level: " + lesson.level);
  }
  const indexes = lessons.map((lesson) => lesson.index);
  assert.equal(new Set(indexes).size, indexes.length, "lesson numbers must be unique");
});

test("every placement quiz question is legal and its answer does what the question claims", () => {
  const cheb = (a, b) => Math.max(Math.abs(a.charCodeAt(0) - b.charCodeAt(0)), Math.abs(Number(a[1]) - Number(b[1])));
  assert.ok(quizzes.length >= 2, "there must be a quiz for each later level");
  for (const quiz of quizzes) {
    assert.ok(quiz.title["ar-EG"] && quiz.title.en, "quiz needs both languages: " + quiz.level);
    assert.ok(quiz.questions.length >= 3, "quiz needs at least three questions: " + quiz.level);
    for (const question of quiz.questions) {
      const start = new Chess(question.fen);
      assert.ok(start.moves().length > 0, quiz.level + ": position has no legal moves");
      assert.ok(question.prompt["ar-EG"] && question.hint.en, quiz.level + ": question needs both languages");
      for (const solution of question.solutions) {
        const probe = new Chess(question.fen);
        const played = probe.move(solution);
        assert.equal(played.san.replace(/[+#]/g, ""), solution.replace(/[+#]/g, ""), quiz.level + ": " + solution);
        if (question.expect === "check") assert.ok(probe.isCheck(), quiz.level + ": " + solution + " must check");
        if (question.expect === "mate") assert.ok(probe.isCheckmate(), quiz.level + ": " + solution + " must mate");
        checkSpecial(question, probe, played, quiz.level);
        if (question.expect === "pin") assert.equal(probe.moves({ square: question.pins }).length, 0, quiz.level + ": " + question.pins + " must be frozen");
        if (question.expect === "approach") assert.ok(cheb(played.to, question.target) < cheb(played.from, question.target), quiz.level + ": king must get closer");
        if (question.expect === "openfile") {
          const pawns = probe.board().flat().filter((sq) => sq && sq.type === "p" && sq.square[0] === played.to[0]);
          assert.equal(pawns.length, 0, quiz.level + ": destination file must be open");
        }
      }
    }
  }
});

test("each placement quiz covers the levels before it, not only its own", () => {
  const byLevel = new Map(quizzes.map((quiz) => [quiz.level, quiz]));
  const kinds = (quiz) => new Set(quiz.questions.map((question) => question.expect));
  const level2 = kinds(byLevel.get("intermediate"));
  assert.ok(level2.has("promotion"), "level 2 quiz must cover promotion from level 1");
  assert.ok(level2.has("enpassant"), "level 2 quiz must cover en passant from level 1");
  assert.ok(level2.has("mate"), "level 2 quiz must cover mate from level 1");
  const level3 = kinds(byLevel.get("advanced"));
  assert.ok(level3.has("mate"), "level 3 quiz must still cover the basics from level 1");
  assert.ok(level3.has("pin"), "level 3 quiz must cover the pin taught in level 2");
  for (const quiz of quizzes) {
    assert.ok(quiz.questions.length >= 5, quiz.level + " quiz must have at least five questions to cover earlier levels");
  }
});

test("promotion and en passant answers really do what they claim", () => {
  for (const quiz of quizzes) {
    for (const question of quiz.questions) {
      if (question.expect !== "promotion" && question.expect !== "enpassant") continue;
      const probe = new Chess(question.fen);
      const played = probe.move(question.solutions[0]);
      if (question.expect === "promotion") assert.equal(played.promotion, "q", quiz.level + ": must promote to a queen");
      if (question.expect === "enpassant") assert.equal(played.flags.includes("e"), true, quiz.level + ": must be an en passant capture");
    }
  }
});

test("every level has a comprehensive quiz, so a locked lesson always has a way to unlock", () => {
  for (const level of levels) {
    assert.ok(quizzes.some((quiz) => quiz.level === level.id), "no quiz for level " + level.id);
  }
});

test("a beginner lesson either marks the goal square or makes the learner choose", () => {
  const beginner = lessons.filter((lesson) => lesson.level === "beginner");
  assert.ok(beginner.length >= 8);
  for (const lesson of beginner) {
    const practice = lesson.practice;
    const probe = new Chess(practice.fen);
    const played = probe.move(practice.solutions[0]);
    assert.ok(!probe.isGameOver(), lesson.id + ": a first lesson must not end the game");
    if (practice.mark) {
      // A marked square is the answer spelled out: it has to be where the right move lands.
      assert.equal(played.to, practice.mark, lesson.id + ": the answer must land on the marked square");
      continue;
    }
    // No marked square means the learner has to work the answer out, so the lesson owes them an
    // answer to a wrong move: the position punishes it, or the sentence explains why it is wrong.
    assert.ok(practice.trap || practice.why, lesson.id + ": without a marked square a wrong move needs a punishment or an explanation");
    if (practice.trap) assert.notEqual(practice.trap.move, practice.solutions[0], lesson.id + ": the tempting move is the answer");
  }
  for (const question of quizzes.find((quiz) => quiz.level === "beginner").questions) {
    const probe = new Chess(question.fen);
    const played = probe.move(question.solutions[0]);
    assert.ok(question.mark, "quiz: needs a goal square");
    assert.equal(played.to, question.mark, "quiz: the answer must land on the marked square");
  }
});

test("show-me works out the piece, its start, its goal and the squares it can reach", async () => {
  const { showMeFor } = await import("../src/features/academy/showme.ts");
  const info = showMeFor("7k/7p/8/8/8/8/8/1N2K3 w - - 0 1", ["Nc3"], "classic");
  assert.equal(info.from, "b1");
  assert.equal(info.to, "c3");
  assert.deepEqual([...info.legal].sort(), ["a3", "c3", "d2"]);
});

test("the stalemate lesson answer mates, and the tempting wrong move really is a stalemate", () => {
  const lesson = lessons.find((l) => l.id === "stalemate");
  const wrong = new Chess(lesson.practice.fen);
  wrong.move("Qg6");
  assert.ok(wrong.isStalemate(), "Qg6 must be the stalemate trap");
  const right = new Chess(lesson.practice.fen);
  right.move(lesson.practice.solutions[0]);
  assert.ok(right.isCheckmate());
});

test("the pawn fork forks, the rook reaches the seventh row, and the trade really trades queens", () => {
  const get = (id) => lessons.find((l) => l.id === id).practice;
  const fork = new Chess(get("pawnfork").fen);
  fork.move(get("pawnfork").solutions[0]);
  const hit = fork.moves({ verbose: true }).length; // black to move; the pawn must attack both rooks
  const attackers = (sq) => fork.attackers(sq, "w");
  assert.ok(attackers("c6").includes("d5") && attackers("e6").includes("d5"), "the pawn must attack both rooks");
  assert.ok(!fork.attackers("d5", "b").length, "nothing may be able to take the pawn: " + hit);
  const rook = new Chess(get("rook7").fen);
  rook.move(get("rook7").solutions[0]);
  assert.ok(rook.attackers("b7", "w").includes("d7") && rook.attackers("f7", "w").includes("d7"), "the rook must attack two pawns");
  assert.ok(!rook.attackers("d7", "b").length, "the rook must be safe");
  const trade = new Chess(get("tradeahead").fen);
  trade.move(get("tradeahead").solutions[0]);
  assert.ok(trade.moves().includes("Kxd8"), "black can take back");
  trade.move("Kxd8");
  assert.equal(trade.board().flat().filter((sq) => sq && sq.type === "q").length, 0, "both queens must be gone");
});

test("the queen fork checks the king and attacks the rook, and the luft lesson needs a real mate threat first", () => {
  const fork = lessons.find((l) => l.id === "queenfork").practice;
  const board = new Chess(fork.fen);
  board.move(fork.solutions[0]);
  assert.ok(board.isCheck());
  assert.ok(board.attackers("c4", "w").includes("d5"), "the queen must attack the rook");
  assert.ok(!board.attackers("d5", "b").length, "the queen must be safe");
  const luft = lessons.find((l) => l.id === "luft").practice;
  const before = new Chess(luft.fen);
  const black = new Chess(luft.fen.replace(" w ", " b "));
  assert.ok(mateInOne(black.fen()), "black really does threaten mate in one");
  assert.ok(before.moves().length > 0);
});

test("the safe-capture lesson has a tempting protected capture that is only a trade", () => {
  const lesson = lessons.find((l) => l.id === "safecapture").practice;
  const trap = new Chess(lesson.fen);
  const played = trap.move("Nxd5");
  assert.ok(trap.moves({ verbose: true }).some((m) => m.to === played.to), "Nxd5 must be recapturable");
});

test("the sacrifice lesson is Legal's mate: Nxe5 and if the queen is taken, mate follows by force", () => {
  const lesson = lessons.find((l) => l.id === "sacrifice").practice;
  const game = new Chess(lesson.fen);
  game.move("Nxe5");
  const line = ["Bxd1", "Bxf7+", "Ke7", "Nd5#"];
  for (const san of line) game.move(san);
  assert.ok(game.isCheckmate(), "the line must end in mate");
  const decline = new Chess(lesson.fen);
  decline.move("Nxe5");
  decline.move("dxe5");
  assert.ok(decline.moves().includes("Qxg4"), "if he declines, the queen takes the bishop");
});

test("the values lesson trades a knight for a rook", () => {
  const lesson = lessons.find((l) => l.id === "values").practice;
  const game = new Chess(lesson.fen);
  const played = game.move("Nxd5");
  assert.equal(played.captured, "r");
  assert.ok(game.moves().includes("exd5"), "the pawn takes the knight back");
});

test("the analysis and endgame lessons claim only what is true, and the analysis ones open the coach", () => {
  const get = (id) => lessons.find((lesson) => lesson.id === id);
  const mateInOne = (fen) => {
    const board = new Chess(fen);
    return board.moves().some((move) => { const after = new Chess(fen); after.move(move); return after.isCheckmate(); });
  };

  const passer = get("passer").practice;
  const run = new Chess(passer.fen);
  run.move(passer.solutions[0]);
  assert.equal(run.attackers("b8", "b").length, 0, "nothing may guard the promotion square");
  assert.ok(!run.moves().some((move) => move.to === "b7" || move.to === "b8"), "black cannot step onto the pawn's path");

  const dm = get("defendmate").practice;
  const threat = new Chess(dm.fen);
  threat.move("Kh1");
  assert.ok(mateInOne(threat.fen()), "black must really threaten mate in one");
  for (const move of dm.solutions) {
    const after = new Chess(dm.fen);
    after.move(move);
    assert.ok(!mateInOne(after.fen()), "still mate after " + move);
  }

  const mk = get("mistakes").practice;
  for (const move of mk.solutions) {
    const after = new Chess(mk.fen);
    after.move(move);
    assert.ok(after.isCheckmate(), "the punished mistake must be mate: " + move);
  }
  assert.ok(!new Chess(mk.fen).isCheckmate(), "the starting position is not already mate");

  const eg = get("evalgraph").practice;
  const fork = new Chess(eg.fen);
  const played = fork.move(eg.solutions[0]);
  assert.ok(fork.isCheck(), "the evaluation lesson must be a check");
  assert.ok(fork.attackers("d8", "w").includes(played.to), "the knight must attack the queen");
  assert.equal(fork.moves({ verbose: true }).filter((move) => move.to === played.to).length, 0, "the knight must be safe on f7");

  const rg = get("reviewgame").practice;
  const safe = new Chess(rg.fen);
  const taken = safe.move(rg.solutions[0]);
  assert.ok(taken.captured, "the lesson must be a capture");
  assert.equal(safe.moves({ verbose: true }).filter((move) => move.to === taken.to).length, 0, "the capture must be safe");
  const bait = new Chess(rg.fen);
  bait.move("Qxa7");
  assert.ok(bait.moves().includes("Rxa7"), "the tempting capture must really lose the queen");

  for (const id of ["evalgraph", "reviewgame", "mistakes"]) assert.equal(get(id).cta, "coach", id + " must offer the coach link");
});

test("every authored trap is a real wrong move with a legal answer", () => {
  for (const lesson of lessons) {
    const trap = lesson.practice.trap;
    if (!trap) continue;
    // The page compares moves without their check and annotation marks, so the test does the same.
    const norm = (san) => san.replace(/[+#!?]/g, "");
    const legal = new Chess(lesson.practice.fen).moves().map(norm);
    assert.ok(legal.includes(norm(trap.move)), lesson.id + ": the trap move is not legal here: " + trap.move);
    assert.ok(!lesson.practice.solutions.map(norm).includes(norm(trap.move)), lesson.id + ": the trap is also an accepted answer");
    const after = new Chess(lesson.practice.fen);
    after.move(trap.move);
    if (trap.reply) {
      assert.ok(after.moves().map(norm).includes(norm(trap.reply)), lesson.id + ": the trap reply is not legal: " + trap.reply);
    } else {
      assert.ok(after.isStalemate() || after.isDraw(), lesson.id + ": a trap with no reply must end in a draw");
    }
    assert.ok(trap.cost["ar-EG"] && trap.cost.en, lesson.id + ": the trap cost needs both languages");
  }
});

test("every wrong-move sentence and every gain line is written in both languages", () => {
  for (const lesson of lessons) {
    if (lesson.practice.why) assert.ok(lesson.practice.why["ar-EG"] && lesson.practice.why.en, lesson.id + ": why needs both languages");
    if (lesson.practice.gain) assert.ok(lesson.practice.gain["ar-EG"] && lesson.practice.gain.en, lesson.id + ": gain needs both languages");
  }
});

test("a trap that claims a material loss really loses material", () => {
  const V = { p: 1, n: 3, b: 3, r: 5, q: 9 };
  const material = (g) => {
    let s = 0;
    for (const row of g.board()) for (const sq of row) if (sq) s += (sq.color === "w" ? 1 : -1) * (V[sq.type] || 0);
    return s;
  };
  for (const lesson of lessons) {
    const trap = lesson.practice.trap;
    // A soft trap teaches a position, not a material loss: the pawn that runs, the mate that is missed.
    if (!trap || trap.soft || !trap.reply) continue;
    const g = new Chess(lesson.practice.fen);
    const before = material(g);
    g.move(trap.move);
    g.move(trap.reply);
    let best = 0;
    for (const w of g.moves({ verbose: true })) {
      const g2 = new Chess(g.fen());
      g2.move(w.san);
      best = Math.max(best, material(g2) - material(g));
    }
    const net = material(g) - before + best;
    assert.ok(net <= -2, lesson.id + ": the trap " + trap.move + " only costs " + net + " points, so the cost sentence overclaims");
  }
});
