// Dummy catalogue for the spike. Only the videoId matters: title, artist,
// duration and the stream itself all come back from the on-device resolve.
// `label` is just a placeholder shown before the first resolve. Swap IDs
// freely — a track that fails to resolve is itself a useful test result.

export interface SeedTrack {
  videoId: string;
  label: string;
  note: string; // why this track is in the test set
}

export const TRACKS: SeedTrack[] = [
  { videoId: 'dQw4w9WgXcQ', label: 'Rick Astley – Never Gonna Give You Up', note: 'baseline: official, universally available' },
  { videoId: 'kJQP7kiw5Fk', label: 'Luis Fonsi – Despacito', note: 'VEVO upload, very high traffic' },
  { videoId: 'JGwWNGJdvx8', label: 'Ed Sheeran – Shape of You', note: 'VEVO upload, long-lived URL test' },
  { videoId: 'OPf0YbXqDm0', label: 'Mark Ronson – Uptown Funk', note: 'VEVO upload, region sensitivity' },
  { videoId: 'RLsqk_eY-5I', label: 'Zara Zara – MTV Unwind', note: 'Indian catalogue, non-VEVO channel' },
  { videoId: 'GX9x62kFsVU', label: 'Gehra Hua – Dhurandhar', note: 'official movie upload (never in YT Music)' },
];
