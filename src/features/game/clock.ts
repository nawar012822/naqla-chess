import { otherSide, type Side } from "./side.ts";

/**
 * The offline clock for local two-player and versus-computer games (spec 5.4/5.5).
 *
 * This clock is client-side and is not used for rating or anti-cheat: an offline game is not
 * rated, so the browser owns the time. Online games keep their server clock and never read this.
 */

export type OfflineTimeControl = {
  id: string;
  initialMs: number;
  incrementMs: number;
  label: string;
};

function control(id: string, minutes: number, incrementSeconds: number): OfflineTimeControl {
  return { id, initialMs: minutes * 60000, incrementMs: incrementSeconds * 1000, label: `${minutes}+${incrementSeconds}` };
}

/** The same eight controls the online lobby offers, so the two screens agree. */
export const OFFLINE_TIME_CONTROLS: OfflineTimeControl[] = [
  control("bullet-1-0", 1, 0),
  control("bullet-2-1", 2, 1),
  control("blitz-3-2", 3, 2),
  control("blitz-5-3", 5, 3),
  control("rapid-10-0", 10, 0),
  control("rapid-15-10", 15, 10),
  control("classical-30-0", 30, 0),
  control("classical-25-10", 25, 10),
];

export const DEFAULT_OFFLINE_CONTROL_ID = "rapid-10-0";

export function findTimeControl(id: string | null | undefined): OfflineTimeControl {
  return OFFLINE_TIME_CONTROLS.find((item) => item.id === id) ?? OFFLINE_TIME_CONTROLS.find((item) => item.id === DEFAULT_OFFLINE_CONTROL_ID)!;
}

export type ClockState = {
  /** Milliseconds left per side, as of `startedAt` for the running side. */
  w: number;
  b: number;
  running: Side | null;
  startedAt: number | null;
};

/**
 * A clock that is not running yet. A visitor reading the settings has not started a game, so no
 * side loses time until the first move: the first move starts the other side's clock.
 */
export function freshClock(control: OfflineTimeControl, _now?: number): ClockState {
  return { w: control.initialMs, b: control.initialMs, running: null, startedAt: null };
}

export function remainingFor(clock: ClockState, side: Side, now: number): number {
  const stored = side === "w" ? clock.w : clock.b;
  if (clock.running !== side || clock.startedAt === null) return Math.max(0, stored);
  return Math.max(0, stored - (now - clock.startedAt));
}

/** Charge the side that just moved for the time it used, add its increment, hand over the clock. */
export function afterMove(clock: ClockState, moved: Side, now: number, incrementMs: number): ClockState {
  // The first move costs nothing and earns no increment: its clock had not started.
  const wasRunning = clock.running === moved && clock.startedAt !== null;
  const left = remainingFor(clock, moved, now);
  const withIncrement = wasRunning ? Math.min(left + incrementMs, Number.MAX_SAFE_INTEGER) : left;
  return {
    w: moved === "w" ? withIncrement : clock.w,
    b: moved === "b" ? withIncrement : clock.b,
    running: otherSide(moved),
    startedAt: now,
  };
}

/** Re-hand the clock to the side to move without charging anyone (undo, load, new game). */
export function handOver(clock: ClockState, side: Side, now: number): ClockState {
  return { ...clock, running: side, startedAt: now };
}

/** The side whose flag fell, or null while both sides still have time. */
export function flaggedSide(clock: ClockState, now: number): Side | null {
  if (clock.running === null) return null;
  return remainingFor(clock, clock.running, now) <= 0 ? clock.running : null;
}

/** m:ss, and tenths under twenty seconds so a running clock is visibly running. */
export function formatClock(ms: number): string {
  const safe = Math.max(0, ms);
  const totalSeconds = safe / 1000;
  if (totalSeconds < 20) return totalSeconds.toFixed(1);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = Math.floor(totalSeconds % 60);
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}
