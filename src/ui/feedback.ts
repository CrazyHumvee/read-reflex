import type { AppSettings } from '../domain/records';

let audioContext: AudioContext | null = null;

export function vibrate(settings: AppSettings, pattern: number | number[]): void {
  if (!settings.haptics) return;
  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate(pattern);
}

export function beep(settings: AppSettings, frequency = 880, durationMs = 180): void {
  if (!settings.sound) return;
  try {
    const AudioCtor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return;
    audioContext ??= new AudioCtor();
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    oscillator.frequency.value = frequency;
    gain.gain.value = 0.08;
    oscillator.connect(gain);
    gain.connect(audioContext.destination);
    oscillator.start();
    oscillator.stop(audioContext.currentTime + durationMs / 1000);
  } catch {
    audioContext = null;
  }
}

export function unlockAudio(settings: AppSettings): void {
  if (!settings.sound) return;
  beep(settings, 440, 1);
}
