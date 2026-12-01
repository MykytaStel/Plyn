import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

interface MockAudioEnv {
  ctx: {
    state: string;
    sampleRate: number;
    currentTime: number;
    destination: object;
    resume: ReturnType<typeof vi.fn>;
    createBuffer: ReturnType<typeof vi.fn>;
    createBufferSource: ReturnType<typeof vi.fn>;
    createBiquadFilter: ReturnType<typeof vi.fn>;
    createGain: ReturnType<typeof vi.fn>;
  };
  source: {
    buffer: AudioBuffer | null;
    loop: boolean;
    connect: ReturnType<typeof vi.fn>;
    start: ReturnType<typeof vi.fn>;
    stop: ReturnType<typeof vi.fn>;
    disconnect: ReturnType<typeof vi.fn>;
  };
  filter: {
    type: string;
    frequency: { value: number };
    connect: ReturnType<typeof vi.fn>;
    disconnect: ReturnType<typeof vi.fn>;
  };
  gain: {
    gain: {
      value: number;
      setValueAtTime: ReturnType<typeof vi.fn>;
      linearRampToValueAtTime: ReturnType<typeof vi.fn>;
      cancelScheduledValues: ReturnType<typeof vi.fn>;
    };
    connect: ReturnType<typeof vi.fn>;
    disconnect: ReturnType<typeof vi.fn>;
  };
}

function installMockAudio(initialState = 'running'): MockAudioEnv {
  const source = {
    buffer: null as AudioBuffer | null,
    loop: false,
    connect: vi.fn(),
    start: vi.fn(),
    stop: vi.fn(),
    disconnect: vi.fn()
  };
  const filter = {
    type: 'lowpass',
    frequency: { value: 0 },
    connect: vi.fn(),
    disconnect: vi.fn()
  };
  const gain = {
    gain: {
      value: 0.14,
      setValueAtTime: vi.fn(),
      linearRampToValueAtTime: vi.fn(),
      cancelScheduledValues: vi.fn()
    },
    connect: vi.fn(),
    disconnect: vi.fn()
  };
  const ctx = {
    state: initialState,
    sampleRate: 8000,
    currentTime: 0,
    destination: {},
    resume: vi.fn(async () => {}),
    createBuffer: vi.fn((_ch: number, len: number) => ({
      getChannelData: () => new Float32Array(len)
    })),
    createBufferSource: vi.fn(() => source),
    createBiquadFilter: vi.fn(() => filter),
    createGain: vi.fn(() => gain)
  };
  function MockAudioContext() {
    return ctx;
  }
  vi.stubGlobal('window', {
    AudioContext: MockAudioContext,
    setTimeout: globalThis.setTimeout.bind(globalThis)
  });
  return { ctx, source, filter, gain };
}

describe('brownNoise', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.advanceTimersByTime(500);
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('starts, reports playing, and disconnects all nodes on stop', async () => {
    const env = installMockAudio('running');
    const { isBrownNoisePlaying, startBrownNoise, stopBrownNoise } = await import('./brownNoise');

    expect(isBrownNoisePlaying()).toBe(false);

    expect(startBrownNoise(0.2)).toBe(true);
    expect(isBrownNoisePlaying()).toBe(true);
    expect(env.source.start).toHaveBeenCalledTimes(1);

    stopBrownNoise();
    expect(isBrownNoisePlaying()).toBe(false);

    vi.advanceTimersByTime(300);
    expect(env.source.stop).toHaveBeenCalledTimes(1);
    expect(env.source.disconnect).toHaveBeenCalledTimes(1);
    expect(env.filter.disconnect).toHaveBeenCalledTimes(1);
    expect(env.gain.disconnect).toHaveBeenCalledTimes(1);
  });

  it('resumes an interrupted iOS AudioContext on start', async () => {
    const env = installMockAudio('interrupted');
    const { startBrownNoise, stopBrownNoise } = await import('./brownNoise');

    expect(startBrownNoise()).toBe(true);
    expect(env.ctx.resume).toHaveBeenCalledTimes(1);
    stopBrownNoise();
  });

  it('returns false when AudioContext is unavailable', async () => {
    vi.stubGlobal('window', {});
    const { isBrownNoisePlaying, startBrownNoise } = await import('./brownNoise');

    expect(startBrownNoise()).toBe(false);
    expect(isBrownNoisePlaying()).toBe(false);
  });
});
