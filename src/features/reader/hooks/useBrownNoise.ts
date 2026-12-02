import { useCallback, useEffect, useState } from 'react';
import {
  NOISE_GAINS,
  isBrownNoisePlaying,
  setBrownNoiseVolume,
  startBrownNoise,
  stopBrownNoise
} from '../../../services/audio/brownNoise';
import { currentI18n } from '../../../i18n';
import { useSettingsStore } from '../../../store/useSettingsStore';

/**
 * Manages brown noise playback, volume gliding from Settings, and toasts.
 */
export function useBrownNoise(showToast: (text: string) => void) {
  const noiseVolume = useSettingsStore((s) => s.noiseVolume);
  const [brownNoiseOn, setBrownNoiseOn] = useState(() => isBrownNoisePlaying());

  useEffect(() => {
    setBrownNoiseVolume(NOISE_GAINS[noiseVolume]);
  }, [noiseVolume]);

  const toggleBrownNoise = useCallback(
    (enabled: boolean) => {
      const toasts = currentI18n().m.reader.toasts;
      if (enabled) {
        const started = startBrownNoise(NOISE_GAINS[useSettingsStore.getState().noiseVolume]);
        setBrownNoiseOn(started);
        if (started) showToast(toasts.noiseOn);
      } else {
        stopBrownNoise();
        setBrownNoiseOn(false);
        showToast(toasts.noiseOff);
      }
    },
    [showToast]
  );

  return { brownNoiseOn, toggleBrownNoise, stopBrownNoise };
}
