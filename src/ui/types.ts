import type { SpeedResult, StreamProbe } from '../core/probes';
import type { Attempt, ResolvedTrack } from '../core/resolver';

export type Phase = 'idle' | 'resolving' | 'ready' | 'error';

export interface Entry {
  phase: Phase;
  resolved?: ResolvedTrack;
  attempts?: Attempt[];
  error?: string;
  probe?: StreamProbe;
  probeError?: string;
  speed?: SpeedResult;
  speedError?: string;
  busy?: 'probe' | 'speed';
}
