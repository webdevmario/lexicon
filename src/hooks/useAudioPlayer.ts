import { useCallback, useRef, useState } from "react";

/**
 * Provides audio playback for word pronunciation.
 * Manages a single Audio instance to avoid overlapping playback.
 */
export function useAudioPlayer() {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [failed, setFailed] = useState(false);

  const play = useCallback((url: string) => {
    // Stop any currently playing audio
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }

    setFailed(false);
    const audio = new Audio(url);
    audioRef.current = audio;

    audio.addEventListener("play", () => setIsPlaying(true));
    audio.addEventListener("ended", () => setIsPlaying(false));

    audio.play().catch((err: unknown) => {
      // Tapping again stops the first try, which isn't a failure
      if (audioRef.current !== audio) return;
      console.error("Couldn't play the pronunciation", err);
      setIsPlaying(false);
      setFailed(true);
    });
  }, []);

  return { play, isPlaying, failed };
}
