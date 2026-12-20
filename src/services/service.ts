import TrackPlayer, { Event, type ServiceHandler } from 'react-native-track-player';
import { remoteBus } from '../player/remoteBus';

// Handles notification / lock-screen / headset buttons. Registered in index.js.
export const PlaybackService: ServiceHandler = async () => {
  TrackPlayer.addEventListener(Event.RemotePlay, () => TrackPlayer.play());
  TrackPlayer.addEventListener(Event.RemotePause, () => TrackPlayer.pause());
  TrackPlayer.addEventListener(Event.RemoteStop, () => TrackPlayer.stop());
  TrackPlayer.addEventListener(Event.RemoteSeek, (e) => TrackPlayer.seekTo(e.position));
  TrackPlayer.addEventListener(Event.RemoteJumpForward, (e) => TrackPlayer.seekBy(e.interval));
  TrackPlayer.addEventListener(Event.RemoteJumpBackward, (e) => TrackPlayer.seekBy(-e.interval));
  TrackPlayer.addEventListener(Event.RemoteNext, () => remoteBus.emit('next'));
  TrackPlayer.addEventListener(Event.RemotePrevious, () => remoteBus.emit('previous'));
};
