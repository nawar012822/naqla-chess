import { readExperience } from "./experience.ts";

/**
 * The sounds a game makes: a move, a capture, a check, and the end.
 *
 * Every tone is synthesised here with the Web Audio API, so nothing is downloaded, nothing is
 * licensed from anyone, and there is no file to ship or cache. Browsers refuse to make noise
 * before a real gesture, so the audio device is opened on the first tap or key press and the
 * player stays silent (never a console warning) until then.
 */
export type SoundKind = "move" | "capture" | "check" | "end";

/** Which sound a move earns. A finished game outranks the check that ended it. */
export function soundForMove(move: { captured?: boolean; check?: boolean; over?: boolean }): SoundKind {
  if (move.over) return "end";
  if (move.check) return "check";
  if (move.captured) return "capture";
  return "move";
}

type Note = { hz: number; at: number; ms: number; gain: number; type: OscillatorType };

/** Short, quiet, and different enough to tell apart without looking. */
const TONES: Record<SoundKind, Note[]> = {
  move: [{ hz: 520, at: 0, ms: 70, gain: 0.05, type: "triangle" }],
  capture: [
    { hz: 190, at: 0, ms: 110, gain: 0.08, type: "sawtooth" },
    { hz: 120, at: 0.03, ms: 90, gain: 0.05, type: "sine" },
  ],
  check: [
    { hz: 660, at: 0, ms: 90, gain: 0.05, type: "square" },
    { hz: 880, at: 0.1, ms: 110, gain: 0.045, type: "square" },
  ],
  end: [
    { hz: 784, at: 0, ms: 130, gain: 0.06, type: "triangle" },
    { hz: 659, at: 0.13, ms: 130, gain: 0.06, type: "triangle" },
    { hz: 523, at: 0.26, ms: 200, gain: 0.06, type: "triangle" },
  ],
};

type AudioCtor = typeof AudioContext;
let context: AudioContext | null = null;
let unlocked = false;

function audioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const ctor: AudioCtor | undefined =
    window.AudioContext ?? (window as unknown as { webkitAudioContext?: AudioCtor }).webkitAudioContext;
  if (!ctor) return null;
  if (!context) {
    try {
      context = new ctor();
    } catch {
      return null;
    }
  }
  return context;
}

/** Opens the audio device on the first real gesture; safe to call more than once. */
export function armSound(): void {
  if (typeof window === "undefined" || unlocked) return;
  const unlock = () => {
    unlocked = true;
    const audio = audioContext();
    if (audio && audio.state === "suspended") void audio.resume().catch(() => {});
    window.removeEventListener("pointerdown", unlock, true);
    window.removeEventListener("keydown", unlock, true);
  };
  window.addEventListener("pointerdown", unlock, true);
  window.addEventListener("keydown", unlock, true);
}

/** Play one of the game sounds, unless the person has muted them. */
export function playSound(kind: SoundKind): void {
  if (typeof window === "undefined" || !unlocked) return;
  if (!readExperience().sound) return;
  const audio = audioContext();
  if (!audio || audio.state !== "running") return;
  const now = audio.currentTime;
  for (const note of TONES[kind]) {
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    const start = now + note.at;
    const end = start + note.ms / 1000;
    oscillator.type = note.type;
    oscillator.frequency.setValueAtTime(note.hz, start);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(note.gain, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, end);
    oscillator.connect(gain);
    gain.connect(audio.destination);
    oscillator.start(start);
    oscillator.stop(end + 0.02);
  }
}
