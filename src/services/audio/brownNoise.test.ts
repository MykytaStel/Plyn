import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  FADE_IN_S,
  FADE_OUT_S,
  NOISE_GAINS,
  VOLUME_RAMP_S,
  isBrownNoisePlaying,
  resetBrownNoiseForTests,
  setBrownNoiseVolume,
  startBrownNoise,
  stopBrownNoise
} from './brownNoise';

class FakeParam {
  value = 1;
  ramps: Array<[number, number]> = [];
  setValueAtTime = vi.fn((v: number) => {
    this.value = v;
  });
  linearRampToValueAtTime = vi.fn((v: number, t: number) => {
    this.ramps.push([v, t]);
  });
  cancelScheduledValues = vi.fn();
}

class FakeNode {
  connections: unknown[] = [];
  connect = vi.fn((to: unknown) => {
    this.connections.push(to);
    return to;
  });
  disconnect = vi.fn();
}

class FakeSource extends FakeNode {
  buffer: unknown = null;
  loop = false;
  start = vi.fn();
  stop = vi.fn();
}

class FakeFilter extends FakeNode {
  type = '';
  frequency = new FakeParam();
}

class FakeGain extends FakeNode {
  gain = new FakeParam();
}

let contexts: FakeContext[] = [];

class FakeContext {
  state = 'running';
  currentTime = 10;
  sampleRate = 100;
  destination = {};
  sources: FakeSource[] = [];
  filters: FakeFilter[] = [];
  gains: FakeGain[] = [];
  resume = vi.fn(() => Promise.resolve());
  failBuffer = false;
  constructor() {
    contexts.push(this);
  }
  createBuffer(_channels: number, length: number) {
    if (this.failBuffer) throw new Error('no buffer');
    const data = new Float32Array(length);
    return { getChannelData: () => data };
  }
  createBufferSource() {
    const s = new FakeSource();
    this.sources.push(s);
    return s;
  }
  createBiquadFilter() {
    const f = new FakeFilter();
    this.filters.push(f);
    return f;
  }
  createGain() {
    const g = new FakeGain();
    this.gains.push(g);
    return g;
  }
}

function installWindow(withAudio = true) {
  (globalThis as unknown as { window: unknown }).window = {
    AudioContext: withAudio ? FakeContext : undefined,
    setTimeout: (fn: () => void, ms: number) => setTimeout(fn, ms)
  };
}

const ctx = () => contexts[0];

describe('brown noise', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    contexts = [];
    resetBrownNoiseForTests();
    installWindow();
  });
  afterEach(() => {
    vi.useRealTimers();
    delete (globalThis as unknown as { window?: unknown }).window;
  });

  it('has three calm volume steps, today’s level in the middle', () => {
    expect(NOISE_GAINS).toEqual({ soft: 0.08, medium: 0.14, full: 0.22 });
    expect(FADE_IN_S).toBe(1.5);
    expect(FADE_OUT_S).toBe(0.8);
    expect(VOLUME_RAMP_S).toBe(0.3);
  });

  it('does nothing without Web Audio', () => {
    installWindow(false);
    expect(startBrownNoise()).toBe(false);
    expect(isBrownNoisePlaying()).toBe(false);
  });

  it('builds a looping, low-passed source and fades in to the volume', () => {
    expect(startBrownNoise(NOISE_GAINS.medium)).toBe(true);
    expect(isBrownNoisePlaying()).toBe(true);
    const c = ctx();
    const [source] = c.sources;
    const [filter] = c.filters;
    const [gain] = c.gains;
    expect(source.loop).toBe(true);
    expect(source.start).toHaveBeenCalled();
    expect(filter.type).toBe('lowpass');
    expect(filter.frequency.value).toBe(420);
    expect(source.connections).toEqual([filter]);
    expect(filter.connections).toEqual([gain]);
    expect(gain.connections).toEqual([c.destination]);
    expect(gain.gain.ramps.at(-1)).toEqual([0.14, 10 + 1.5]);
  });

  it('a second start keeps the one sound', () => {
    startBrownNoise();
    expect(startBrownNoise()).toBe(true);
    expect(ctx().sources).toHaveLength(1);
  });

  it('wakes a suspended or interrupted context', () => {
    startBrownNoise();
    stopBrownNoise();
    vi.runAllTimers();
    ctx().state = 'suspended';
    startBrownNoise();
    expect(ctx().resume).toHaveBeenCalledTimes(1);

    stopBrownNoise();
    vi.runAllTimers();
    ctx().state = 'interrupted';
    startBrownNoise();
    expect(ctx().resume).toHaveBeenCalledTimes(2);
  });

  it('fades out, then stops and disconnects all audio nodes', () => {
    startBrownNoise();
    const [source] = ctx().sources;
    const [filter] = ctx().filters;
    const [gain] = ctx().gains;
    stopBrownNoise();
    expect(isBrownNoisePlaying()).toBe(false);
    expect(gain.gain.ramps.at(-1)).toEqual([0.0001, 10 + 0.8]);
    vi.advanceTimersByTime(700);
    expect(source.stop).not.toHaveBeenCalled();
    vi.advanceTimersByTime(200);
    expect(source.stop).toHaveBeenCalled();
    expect(source.disconnect).toHaveBeenCalled();
    expect(filter.disconnect).toHaveBeenCalled();
    expect(gain.disconnect).toHaveBeenCalled();
  });

  it('stopping twice is harmless', () => {
    startBrownNoise();
    stopBrownNoise();
    stopBrownNoise();
    vi.runAllTimers();
    expect(ctx().sources[0].stop).toHaveBeenCalledTimes(1);
  });

  it('changes volume smoothly while playing', () => {
    startBrownNoise(NOISE_GAINS.medium);
    setBrownNoiseVolume(NOISE_GAINS.full);
    expect(ctx().gains[0].gain.ramps.at(-1)).toEqual([0.22, 10 + 0.3]);
  });

  it('a volume change while quiet does not start anything', () => {
    setBrownNoiseVolume(NOISE_GAINS.full);
    expect(contexts).toHaveLength(0);
    expect(isBrownNoisePlaying()).toBe(false);
  });

  it('a failure inside start leaves it off', () => {
    startBrownNoise();
    stopBrownNoise();
    vi.runAllTimers();
    ctx().failBuffer = true;
    expect(startBrownNoise()).toBe(false);
    expect(isBrownNoisePlaying()).toBe(false);
  });
});
