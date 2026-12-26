import { useState } from 'react';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';

/** Un seul lecteur par écran : lancer un message arrête le précédent. */
export function usePlayback() {
  const player = useAudioPlayer(null, { updateInterval: 100 });
  const status = useAudioPlayerStatus(player);
  const [current, setCurrent] = useState<string | null>(null);
  return {
    current,
    playing: status.playing,
    position: status.currentTime,
    finished: status.didJustFinish,
    pause: () => player.pause(),
    async toggle(key: string, uri: string) {
      if (current !== key) {
        setCurrent(key);
        player.replace(uri);
      } else if (status.playing) return player.pause();
      else if (status.didJustFinish || (status.duration > 0 && status.currentTime >= status.duration - 0.05)) await player.seekTo(0);
      player.play();
    },
    reset() { player.pause(); setCurrent(null); },
  };
}
export type Playback = ReturnType<typeof usePlayback>;
