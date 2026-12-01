/**
 * Офлайн-генератор м'якого коричневого шуму (Brown Noise) на Web Audio API.
 * 0 КБ аудіофайлів, працює 100% офлайн, допомагає приглушити фоновий шум думок при РДУГ.
 */

import type { NoiseVolumePreset } from '../../core/models/types';

/** Gain per volume step; `medium` is the level before 0.36. */
export const NOISE_GAINS: Record<NoiseVolumePreset, number> = {
  soft: 0.08,
  medium: 0.14,
  full: 0.22
};
/** Seconds: a slow fade in, a softer fade out, a short glide between volumes. */
export const FADE_IN_S = 1.5;
export const FADE_OUT_S = 0.8;
export const VOLUME_RAMP_S = 0.3;

let audioCtx: AudioContext | null = null;
let filterNode: BiquadFilterNode | null = null;
let gainNode: GainNode | null = null;
let sourceNode: AudioBufferSourceNode | null = null;
let isPlayingState = false;

export function isBrownNoisePlaying(): boolean {
  return isPlayingState;
}

export function startBrownNoise(volume = NOISE_GAINS.medium): boolean {
  if (typeof window === 'undefined') return false;
  const AudioContextCtor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioContextCtor) return false;

  if (isPlayingState) return true;

  try {
    if (!audioCtx) {
      audioCtx = new AudioContextCtor();
    }
    const state = audioCtx.state as string;
    if (state === 'suspended' || state === 'interrupted') {
      void audioCtx.resume();
    }

    // Генеруємо 4-секундний безшовний буфер теплого коричневого шуму
    const bufferSize = audioCtx.sampleRate * 4;
    const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);

    let lastOut = 0;
    for (let i = 0; i < bufferSize; i += 1) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.02 * white) / 1.02;
      data[i] = lastOut * 2.8;
    }

    // Плавне зшивання кінців буфера, щоб не було клацання на циклі
    const fadeSamples = Math.min(2000, Math.floor(bufferSize * 0.05));
    for (let i = 0; i < fadeSamples; i += 1) {
      const t = i / fadeSamples;
      const tailIdx = bufferSize - fadeSamples + i;
      data[tailIdx] = data[tailIdx] * (1 - t) + data[i] * t;
    }

    const source = audioCtx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;

    const filter = audioCtx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;

    const gain = audioCtx.createGain();
    gain.gain.setValueAtTime(0.001, audioCtx.currentTime);
    gain.gain.linearRampToValueAtTime(volume, audioCtx.currentTime + FADE_IN_S);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(audioCtx.destination);
    source.start();

    sourceNode = source;
    filterNode = filter;
    gainNode = gain;
    isPlayingState = true;
    return true;
  } catch {
    return false;
  }
}

export function stopBrownNoise(): void {
  if (!isPlayingState) return;
  isPlayingState = false;

  try {
    if (audioCtx && gainNode && sourceNode) {
      const now = audioCtx.currentTime;
      gainNode.gain.cancelScheduledValues(now);
      gainNode.gain.setValueAtTime(gainNode.gain.value, now);
      gainNode.gain.linearRampToValueAtTime(0.0001, now + FADE_OUT_S);

      const nodeToStop = sourceNode;
      const filterToStop = filterNode;
      const gainToStop = gainNode;
      window.setTimeout(() => {
        try {
          nodeToStop.stop();
          nodeToStop.disconnect();
          filterToStop?.disconnect();
          gainToStop.disconnect();
        } catch {
          // Ігноруємо
        }
      }, FADE_OUT_S * 1000 + 30);
    }
  } catch {
    // Ігноруємо
  } finally {
    sourceNode = null;
    filterNode = null;
    gainNode = null;
  }
}

/** Glides to a new volume while the noise plays; does nothing while it is off. */
export function setBrownNoiseVolume(volume: number): void {
  if (!isPlayingState || !audioCtx || !gainNode) return;
  try {
    const now = audioCtx.currentTime;
    gainNode.gain.cancelScheduledValues(now);
    gainNode.gain.setValueAtTime(gainNode.gain.value, now);
    gainNode.gain.linearRampToValueAtTime(volume, now + VOLUME_RAMP_S);
  } catch {
    // Ignore: the volume stays as it was.
  }
}

/** Tests only: forget the audio context and state between cases. */
export function resetBrownNoiseForTests(): void {
  audioCtx = null;
  filterNode = null;
  gainNode = null;
  sourceNode = null;
  isPlayingState = false;
}
