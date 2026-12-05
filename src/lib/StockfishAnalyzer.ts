export type EngineAnalysis = {
  scoreCp: number | null;
  mate: number | null;
  depth: number;
  bestMove: string;
  principalVariation: string[];
};

/**
 * A separate Stockfish worker for post-game analysis. It never shares a worker
 * with the live opponent, so reviewing a game cannot interrupt an active game.
 */
export class StockfishAnalyzer {
  private readonly worker: Worker;
  private readyResolve: (() => void) | null = null;
  private readyReject: ((error: Error) => void) | null = null;
  private analysisResolve: ((result: EngineAnalysis) => void) | null = null;
  private analysisReject: ((error: Error) => void) | null = null;
  private readyPromise: Promise<void>;
  private timeoutId: number | null = null;
  private latestInfo: Omit<EngineAnalysis, "bestMove"> = {
    scoreCp: null,
    mate: null,
    depth: 0,
    principalVariation: [],
  };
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
      this.clearTimeout();
      this.readyResolve();
      this.readyResolve = null;
      this.readyReject = null;
      return;
    }

    if (message.startsWith("info ")) {
      const depth = message.match(/\bdepth (\d+)/);
      const cp = message.match(/\bscore cp (-?\d+)/);
      const mate = message.match(/\bscore mate (-?\d+)/);
      const pv = message.match(/\bpv (.+)$/);
      if (depth) this.latestInfo.depth = Number(depth[1]);
      if (cp) {
        this.latestInfo.scoreCp = Number(cp[1]);
        this.latestInfo.mate = null;
      } else if (mate) {
        this.latestInfo.mate = Number(mate[1]);
        this.latestInfo.scoreCp = null;
      }
      if (pv) this.latestInfo.principalVariation = pv[1].split(/\s+/);
      return;
    }

    if (message.startsWith("bestmove ") && this.analysisResolve) {
      const bestMove = message.split(/\s+/)[1] ?? "";
      const resolve = this.analysisResolve;
      this.analysisResolve = null;
      this.analysisReject = null;
      this.clearTimeout();
      resolve({
        ...this.latestInfo,
        principalVariation: [...this.latestInfo.principalVariation],
        bestMove: bestMove === "(none)" || bestMove === "0000" ? "" : bestMove,
      });
    }
  };

  private onError = () => this.fail(new Error("Stockfish worker could not be loaded."));

  private clearTimeout() {
    if (this.timeoutId !== null) window.clearTimeout(this.timeoutId);
    this.timeoutId = null;
  }

  private fail(error: Error) {
    this.clearTimeout();
    this.readyReject?.(error);
    this.analysisReject?.(error);
    this.readyResolve = null;
    this.readyReject = null;
    this.analysisResolve = null;
    this.analysisReject = null;
  }

  async analyze(fen: string, moveTimeMs = 280): Promise<EngineAnalysis> {
    if (this.disposed) throw new Error("Stockfish analyzer is closed.");
    await this.readyPromise;
    if (this.analysisResolve) throw new Error("An analysis is already running.");

    this.latestInfo = {
      scoreCp: null,
      mate: null,
      depth: 0,
      principalVariation: [],
    };

    return new Promise<EngineAnalysis>((resolve, reject) => {
      const boundedTime = Math.max(150, Math.min(1200, Math.round(moveTimeMs)));
      this.analysisResolve = resolve;
      this.analysisReject = reject;
      this.timeoutId = window.setTimeout(() => {
        this.fail(new Error("Stockfish analysis timed out."));
      }, boundedTime + 12000);

      this.worker.postMessage("ucinewgame");
      this.worker.postMessage("position fen " + fen);
      this.worker.postMessage("go movetime " + boundedTime);
    });
  }

  stop() {
    if (this.disposed) return;
    this.worker.postMessage("stop");
    this.clearTimeout();
    const reject = this.analysisReject;
    this.analysisResolve = null;
    this.analysisReject = null;
    reject?.(new Error("Stockfish analysis stopped."));
  }

  terminate() {
    if (this.disposed) return;
    this.disposed = true;
    this.clearTimeout();
    this.worker.removeEventListener("message", this.onMessage);
    this.worker.removeEventListener("error", this.onError);
    this.worker.terminate();
    this.fail(new Error("Stockfish analyzer terminated."));
  }
}
