export type UciMove = string;

export class StockfishClient {
  private readonly worker: Worker;
  private readyResolve: (() => void) | null = null;
  private readyReject: ((error: Error) => void) | null = null;
  private bestMoveResolve: ((move: UciMove) => void) | null = null;
  private bestMoveReject: ((error: Error) => void) | null = null;
  private readyPromise: Promise<void>;
  private timeoutId: number | null = null;
  private disposed = false;

  constructor() {
    this.readyPromise = new Promise<void>((resolve, reject) => {
      this.readyResolve = resolve;
      this.readyReject = reject;
    });

    this.worker = new Worker("/engine/stockfish.js");
    this.worker.addEventListener("message", this.onMessage);
    this.worker.addEventListener("error", this.onError);
    this.worker.postMessage("uci");

    this.timeoutId = window.setTimeout(() => {
      this.fail(new Error("Stockfish initialization timed out."));
    }, 20000);
  }

  private onMessage = (event: MessageEvent<string>) => {
    const message = String(event.data ?? "").trim();

    if (message === "uciok") {
      this.worker.postMessage("setoption name Threads value 1");
      this.worker.postMessage("isready");
      return;
    }

    if (message === "readyok" && this.readyResolve) {
      if (this.timeoutId !== null) window.clearTimeout(this.timeoutId);
      this.timeoutId = null;
      this.readyResolve();
      this.readyResolve = null;
      this.readyReject = null;
      return;
    }

    if (message.startsWith("bestmove ") && this.bestMoveResolve) {
      const move = message.split(/\s+/)[1] ?? "";
      if (this.timeoutId !== null) window.clearTimeout(this.timeoutId);
      this.timeoutId = null;
      const resolve = this.bestMoveResolve;
      this.bestMoveResolve = null;
      this.bestMoveReject = null;
      resolve(move === "(none)" || move === "0000" ? "" : move);
    }
  };

  private onError = () => {
    this.fail(new Error("Stockfish worker could not be loaded."));
  };

  private fail(error: Error) {
    if (this.timeoutId !== null) window.clearTimeout(this.timeoutId);
    this.timeoutId = null;
    this.readyReject?.(error);
    this.bestMoveReject?.(error);
    this.readyResolve = null;
    this.readyReject = null;
    this.bestMoveResolve = null;
    this.bestMoveReject = null;
  }

  async bestMove(fen: string, skill: number, moveTimeMs: number): Promise<UciMove> {
    if (this.disposed) throw new Error("Stockfish client is closed.");
    await this.readyPromise;

    return new Promise<UciMove>((resolve, reject) => {
      if (this.bestMoveResolve) {
        reject(new Error("Stockfish is already calculating a move."));
        return;
      }

      const boundedSkill = Math.max(0, Math.min(20, Math.round(skill)));
      const boundedTime = Math.max(250, Math.min(2500, Math.round(moveTimeMs)));

      this.bestMoveResolve = resolve;
      this.bestMoveReject = reject;
      this.timeoutId = window.setTimeout(() => {
        this.fail(new Error("Stockfish search timed out."));
      }, boundedTime + 15000);

      this.worker.postMessage("ucinewgame");
      this.worker.postMessage(`setoption name Skill Level value ${boundedSkill}`);
      this.worker.postMessage(`position fen ${fen}`);
      this.worker.postMessage(`go movetime ${boundedTime}`);
    });
  }

  stop() {
    if (this.disposed) return;
    this.worker.postMessage("stop");
    if (this.timeoutId !== null) window.clearTimeout(this.timeoutId);
    this.timeoutId = null;
    const reject = this.bestMoveReject;
    this.bestMoveResolve = null;
    this.bestMoveReject = null;
    reject?.(new Error("Stockfish search stopped."));
  }

  terminate() {
    if (this.disposed) return;
    this.disposed = true;
    if (this.timeoutId !== null) window.clearTimeout(this.timeoutId);
    this.timeoutId = null;
    this.worker.removeEventListener("message", this.onMessage);
    this.worker.removeEventListener("error", this.onError);
    this.worker.terminate();
    this.fail(new Error("Stockfish worker terminated."));
  }
}
