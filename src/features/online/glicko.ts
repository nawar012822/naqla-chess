/**
 * Glicko-2 rating update for one finished game, per Mark Glickman's specification.
 * The document asks for a real rating system rather than a random number (5.7), and warns that
 * a rating must come from recorded results; this module only computes from a played game.
 *
 * Ratings are stored on the familiar scale (default 1500, deviation 350, volatility 0.06).
 */

export type Rating = { rating: number; deviation: number; volatility: number };
export type Outcome = "win" | "loss" | "draw";

const SCALE = 173.7178;
const DEFAULT_TAU = 0.5;

const scoreOf = (outcome: Outcome) => (outcome === "win" ? 1 : outcome === "loss" ? 0 : 0.5);

function g(phi: number): number {
  return 1 / Math.sqrt(1 + (3 * phi * phi) / (Math.PI * Math.PI));
}

function expectedScore(mu: number, muOpponent: number, phiOpponent: number): number {
  return 1 / (1 + Math.exp(-g(phiOpponent) * (mu - muOpponent)));
}

/** Illinois-algorithm step that finds the new volatility, exactly as the paper describes. */
function newVolatility(phi: number, sigma: number, v: number, delta: number, tau = DEFAULT_TAU): number {
  const a = Math.log(sigma * sigma);
  const phiSq = phi * phi;
  const deltaSq = delta * delta;

  const f = (x: number) => {
    const ex = Math.exp(x);
    const numerator = ex * (deltaSq - phiSq - v - ex);
    const denominator = 2 * Math.pow(phiSq + v + ex, 2);
    return numerator / denominator - (x - a) / (tau * tau);
  };

  let A = a;
  let B: number;
  if (deltaSq > phiSq + v) {
    B = Math.log(deltaSq - phiSq - v);
  } else {
    let k = 1;
    while (f(a - k * tau) < 0 && k < 100) k += 1;
    B = a - k * tau;
  }

  let fA = f(A);
  let fB = f(B);
  for (let i = 0; i < 100 && Math.abs(B - A) > 0.000001; i += 1) {
    const C = A + ((A - B) * fA) / (fB - fA);
    const fC = f(C);
    if (fC * fB <= 0) {
      A = B;
      fA = fB;
    } else {
      fA = fA / 2;
    }
    B = C;
    fB = fC;
  }
  return Math.exp(A / 2);
}

export function updateRating(player: Rating, opponent: Rating, outcome: Outcome, tau = DEFAULT_TAU): Rating {
  const mu = (player.rating - 1500) / SCALE;
  const phi = player.deviation / SCALE;
  const muOpponent = (opponent.rating - 1500) / SCALE;
  const phiOpponent = opponent.deviation / SCALE;

  const gOpponent = g(phiOpponent);
  const expected = expectedScore(mu, muOpponent, phiOpponent);
  const v = 1 / (gOpponent * gOpponent * expected * (1 - expected));
  const delta = v * gOpponent * (scoreOf(outcome) - expected);

  const sigmaPrime = newVolatility(phi, player.volatility, v, delta, tau);
  const phiStar = Math.sqrt(phi * phi + sigmaPrime * sigmaPrime);
  const phiPrime = 1 / Math.sqrt(1 / (phiStar * phiStar) + 1 / v);
  const muPrime = mu + phiPrime * phiPrime * gOpponent * (scoreOf(outcome) - expected);

  return {
    rating: muPrime * SCALE + 1500,
    deviation: phiPrime * SCALE,
    volatility: sigmaPrime,
  };
}

/** A player who has not played for a while becomes less certain, never weaker. */
export function inflateDeviation(player: Rating, periods = 1): Rating {
  const phi = player.deviation / SCALE;
  const phiPrime = Math.min(Math.sqrt(phi * phi + periods * player.volatility * player.volatility), 350 / SCALE);
  return { ...player, deviation: phiPrime * SCALE };
}

export function roundRating(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Glicko-2 moves a brand-new rating (deviation 350) by more than 150 points after a single
 * game, because the formula is doing exactly what it should with that much uncertainty. On a
 * real ladder that reads as broken, so the change per game is capped the way provisional
 * systems do it: wide while the player is new, tight once the rating is established. The
 * deviation still comes from Glicko-2, so the cap loosens nothing else.
 */
export function kFactorFor(gamesPlayed: number): number {
  if (gamesPlayed < 20) return 40;
  if (gamesPlayed < 50) return 20;
  return 10;
}

/** The rating after one game, never moving more than the provisional K allows. */
export function cappedRating(before: number, after: number, gamesPlayed: number): number {
  const k = kFactorFor(gamesPlayed);
  const change = Math.max(-k, Math.min(k, after - before));
  return roundRating(before + change);
}
