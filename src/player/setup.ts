import TrackPlayer, { AppKilledPlaybackBehavior, Capability } from 'react-native-track-player';
import { errMsg } from '../core/format';
import { log } from '../core/log';

let ready: Promise<void> | null = null;

/** Idempotent: safe to call from the UI on every play, and across hot reloads. */
export function ensurePlayerReady(): Promise<void> {
  if (!ready) {
    ready = (async () => {
      try {
        await TrackPlayer.setupPlayer();
      } catch (e) {
        // Hot reload / second call: the native player is already up.
        if (!errMsg(e).toLowerCase().includes('already')) throw e;
      }
      await TrackPlayer.updateOptions({
        android: { appKilledPlaybackBehavior: AppKilledPlaybackBehavior.StopPlaybackAndRemoveNotification },
        capabilities: [
          Capability.Play,
          Capability.Pause,
          Capability.SkipToNext,
          Capability.SkipToPrevious,
          Capability.SeekTo,
          Capability.JumpForward,
          Capability.JumpBackward,
        ],
        forwardJumpInterval: 10,
        backwardJumpInterval: 10,
        progressUpdateEventInterval: 1,
      });
      log('player ready');
    })().catch((e) => {
      ready = null; // allow a retry on the next call
      throw e;
    });
  }
  return ready;
}
