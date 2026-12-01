/** The in-app assignment alarm: our alert sound on a loop plus vibration, until the rider acts or time runs out. */
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { Vibration } from 'react-native';
import alertSound from '../../assets/sounds/assignment_alert.wav';

let player: AudioPlayer | null = null;
let ringing = false;

export async function startAlert(): Promise<void> {
  if (ringing) return;
  ringing = true;
  Vibration.vibrate([0, 600, 300, 600, 500], true);
  try {
    await setAudioModeAsync({ playsInSilentMode: true, interruptionMode: 'duckOthers' });
    player ??= createAudioPlayer(alertSound);
    player.loop = true;
    player.volume = 1;
    await player.seekTo(0);
    if (ringing) player.play();          // may have been stopped while loading
  } catch {
    // Sound is best-effort; vibration and the full-screen alert still work.
  }
}

export function stopAlert(): void {
  ringing = false;
  Vibration.cancel();
  try { player?.pause(); } catch { /* already released */ }
}

export const isRinging = () => ringing;
