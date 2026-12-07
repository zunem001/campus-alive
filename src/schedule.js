// The eight-minute school day: phase boundaries, clock mapping and the lunch shower.

import { clamp, smoothstep } from './utils.js';

export const DAY_LENGTH = 480; // real seconds for one whole school day

export const PHASES = [
  { id: 'arrival', label: 'Arrival', start: 0.0, end: 0.16, blurb: 'Gates open · first bell soon' },
  { id: 'lectures', label: 'Lectures', start: 0.16, end: 0.45, blurb: 'Morning lectures' },
  { id: 'lunch', label: 'Lunch', start: 0.45, end: 0.63, blurb: 'Lunch in the courtyard' },
  { id: 'sports', label: 'Sports', start: 0.63, end: 0.78, blurb: 'Court, pitch and library' },
  { id: 'dismissal', label: 'Dismissal', start: 0.78, end: 1.0, blurb: 'Buses, cars and home' },
];

export const CLOCK_START = 7 * 60 + 40; // 07:40
export const CLOCK_END = 16 * 60 + 20; // 16:20

export function schoolMinutes(progress) {
  return CLOCK_START + clamp(progress, 0, 1) * (CLOCK_END - CLOCK_START);
}

export function phaseFor(progress) {
  const p = clamp(progress, 0, 0.999999);
  return PHASES.find((ph) => p >= ph.start && p < ph.end) || PHASES[PHASES.length - 1];
}

export function phaseById(id) {
  return PHASES.find((ph) => ph.id === id) || PHASES[0];
}

// The surprise shower: a short, soft rain in the middle of lunch.
export function rainAmount(progress) {
  const rise = smoothstep(0.512, 0.535, progress);
  const fall = 1 - smoothstep(0.568, 0.598, progress);
  return clamp(rise * fall, 0, 1);
}

export function isRaining(progress) {
  return rainAmount(progress) > 0.12;
}

// Golden hour ramps in during dismissal.
export function goldenAmount(progress) {
  return smoothstep(0.8, 0.93, progress);
}

export function dayProgressFromPhase(id) {
  return phaseById(id).start + 0.002;
}
