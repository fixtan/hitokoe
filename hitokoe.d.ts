/** Sample rate of every waveform (48000). */
export const RATE: number;

export type VoiceName = 'a' | 'b' | 'c' | 'd' | 'e' | 'chip' | 'hush';
/** Mouth shape. 'n' = closed. Maps to VRM aa / ih / ou / ee / oh. */
export type Mouth = 'a' | 'i' | 'u' | 'e' | 'o' | 'n';

export interface VoiceOptions {
  /** Preset. Any other option overrides one of its numbers. */
  voice?: VoiceName;
  /** Base pitch in Hz. */ pitch?: number;
  /** Speaking rate, 1 = normal. */ speed?: number;
  /** Vocal tract size. Smaller sounds younger. */ size?: number;
  /** Amount of intonation. */ lift?: number;
  /** Breathiness. Above 1 it turns into a whisper. */ breath?: number;
  /** Glottal shape: 0.5 = pressed, 3.5 = soft. */ rd?: number;
  /** Hoarseness. */ rough?: number;
  /** High shelf in dB. */ bright?: number;
  /** Rise on sentence-final ne / yo / na. */ lilt?: number;
  /** Length of the last sound. */ tail?: number;
  /** Nasality. */ nose?: number;
  /** Natural wobble of pitch. */ shake?: number;
  /** Small room reverb, 0-1. */ room?: number;
  /** Tin-can telephone effect, 0-1. */ string?: number;
  /** Loudness of s / sh sounds. */ hiss?: number;
  low?: number; air?: number; air2?: number; clear?: number; fuzz?: number; melt?: number; chip?: number;
  /** Random seed for the noise. */ seed?: number;
}
export interface SpeakOptions extends VoiceOptions {
  /** Beats per minute (singing only). */
  tempo?: number;
  /** Per-mora edits: st = semitones, len = length ratio. Keys are indexes into plan.moras. */
  edit?: Record<number, { st?: number; len?: number }>;
}
export interface Note {
  /** Kana to sing. Empty string = rest. */ k: string;
  /** MIDI note number (69 = A4 = 440 Hz). */ n: number;
  /** Length in beats. */ b: number;
  /** How to pronounce k, if it differs (k: 'へ', say: 'え'). */ say?: string;
}
export interface Mora {
  id: number; k: string; c: string; v: string;
  /** Start / vowel onset / end, in seconds. */ t0: number; tv: number; t1: number;
  /** Semitones from the base pitch. */ tone: number;
  /** Where the mouth closes for the consonant. */ place: 'lip' | 'tip' | 'velar' | 'pal' | 'none' | undefined | '';
  kind: string; mute: boolean; phrase: number;
}
export interface Plan { moras: Mora[]; mouth: { t: number; v: Mouth }[]; length: number; skipped: string[]; K: Record<string, [number, number][]>; bursts: object[] }
export interface Speech {
  /** Mono waveform, -1 to 1. */ wave: Float32Array;
  rate: number;
  /** Mouth shapes with start times in seconds. */ mouth: { t: number; v: Mouth }[];
  /** Seconds. */ length: number;
  /** Characters that could not be read (kanji, latin letters). */ skipped: string[];
  plan: Plan;
}

/** Text in hiragana / katakana is spoken; an array of notes is sung. */
export function speak(text: string | Note[], options?: SpeakOptions): Speech;
/** Encodes a waveform as a 16-bit WAV file. */
export function wav(wave: Float32Array, rate?: number): ArrayBuffer;
/** Timing only, without rendering audio. */
export function plan(text: string | Note[], options?: SpeakOptions): Plan;
export function render(plan: Plan, options?: VoiceOptions): Float32Array;
/** Reads the parameter tracks of a plan at any time. */
export function tracks(plan: Plan): Record<string, (t: number) => number>;
export function parse(text: string): { phrases: object[]; skipped: string[] };
export function person(options?: VoiceOptions): Required<Omit<VoiceOptions, 'voice' | 'seed' | 'string'>> & VoiceOptions;
export function roomy(wave: Float32Array, amount: number): Float32Array;
export function throughString(wave: Float32Array, amount?: number): Float32Array;

export interface Pose { f0: number; F: [number, number, number, number]; av: number; ah: number; nas: number; rd: number; vib?: number }
/** The throat itself, for realtime use. Call run() with 48 samples at a time. */
export class Voice { constructor(options?: VoiceOptions); set(options: VoiceOptions): void; run(out: Float32Array, offset: number, count: number, pose: Pose): void }

export const PEOPLE: Record<VoiceName, VoiceOptions>;
/** Formant frequencies (Hz) of each vowel. */
export const VOWEL: Record<'a' | 'i' | 'u' | 'e' | 'o', number[]>;
export const CONS: Record<string, object>;
export const HISS: Record<string, unknown[]>;
export const VOICE: Record<string, number>;
