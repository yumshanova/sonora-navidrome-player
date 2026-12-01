import type { SubsonicSong } from '../types/subsonic';
import { lastfmGetSimilarArtists, lastfmGetSimilarTracks } from './lastfm';
import { SubsonicClient } from './subsonic';

function getPrimaryArtist(artist?: string): string {
  if (!artist) return '';
  return (
    artist
      .split(/\s*(?:,|;|&|feat\.?|ft\.?)\s*/i)
      .map((s) => s.trim())
      .find(Boolean) ?? artist.trim()
  );
}

function normKey(artist?: string, title?: string): string {
  return `${getPrimaryArtist(artist).toLowerCase()}|${(title ?? '').trim().toLowerCase()}`;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Finds recommended playable tracks from the user's Navidrome library using:
 * 1. Direct Last.fm similar tracks/artists matched against Navidrome (when API key is configured)
 * 2. Subsonic/Navidrome `getSimilarSongs2`
 * 3. Local fallbacks: same artist tracks, same genre tracks, and library random mix
 */
export async function fetchRecommendedTracks(
  client: SubsonicClient,
  seedTrack: SubsonicSong,
  existingQueue: SubsonicSong[],
  lastfmApiKey?: string,
  targetCount = 12
): Promise<SubsonicSong[]> {
  const seenIds = new Set<string>(existingQueue.map((s) => s.id));
  const seenTitles = new Set<string>(existingQueue.map((s) => normKey(s.artist, s.title)));
  seenIds.add(seedTrack.id);
  seenTitles.add(normKey(seedTrack.artist, seedTrack.title));

  const picked: SubsonicSong[] = [];
  const pushUnique = (songs: SubsonicSong[]) => {
    for (const song of songs) {
      if (picked.length >= targetCount) break;
      const tk = normKey(song.artist, song.title);
      if (seenIds.has(song.id) || seenTitles.has(tk)) continue;
      seenIds.add(song.id);
      seenTitles.add(tk);
      picked.push(song);
    }
  };

  const primaryArtist = getPrimaryArtist(seedTrack.artist);

  // 1. Last.fm similar tracks & artists matched in local library + Navidrome similar songs
  const [lfmSimilarTracks, lfmSimilarArtists, navSimilar] = await Promise.all([
    lastfmApiKey?.trim()
      ? lastfmGetSimilarTracks(lastfmApiKey, primaryArtist, seedTrack.title, 12)
      : Promise.resolve([]),
    lastfmApiKey?.trim()
      ? lastfmGetSimilarArtists(lastfmApiKey, primaryArtist, 8)
      : Promise.resolve([]),
    client.getSimilarSongs(seedTrack.id, 15),
  ]);

  // Match Last.fm similar tracks in Navidrome
  if (lfmSimilarTracks.length > 0) {
    const matches = await Promise.all(
      lfmSimilarTracks.slice(0, 8).map(async (item) => {
        try {
          const res = await client.search(`${item.artist} ${item.title}`, {
            artistCount: 0,
            albumCount: 0,
            songCount: 4,
          });
          const targetArtist = item.artist.toLowerCase();
          const targetTitle = item.title.toLowerCase();
          return (
            res.song.find(
              (s) =>
                s.title.toLowerCase().includes(targetTitle) &&
                (s.artist ?? '').toLowerCase().includes(targetArtist)
            ) ?? null
          );
        } catch {
          return null;
        }
      })
    );
    pushUnique(matches.filter((m): m is SubsonicSong => Boolean(m)));
  }

  // Match Last.fm similar artists in Navidrome
  if (picked.length < targetCount && lfmSimilarArtists.length > 0) {
    const artistTracks = await Promise.all(
      lfmSimilarArtists.slice(0, 5).map(async (artName) => {
        try {
          const res = await client.search(artName, {
            artistCount: 0,
            albumCount: 0,
            songCount: 6,
          });
          const target = artName.toLowerCase();
          return shuffle(
            res.song.filter((s) => (s.artist ?? '').toLowerCase().includes(target))
          ).slice(0, 2);
        } catch {
          return [];
        }
      })
    );
    pushUnique(artistTracks.flat());
  }

  // 2. Navidrome built-in similar songs
  if (picked.length < targetCount && navSimilar.length > 0) {
    pushUnique(shuffle(navSimilar));
  }

  // 3. Same primary artist tracks in local library (different tracks/albums)
  if (picked.length < targetCount && primaryArtist) {
    try {
      const [top, searched] = await Promise.all([
        client.getTopSongs(primaryArtist, 12),
        client.search(primaryArtist, { artistCount: 0, albumCount: 0, songCount: 18 }),
      ]);
      const sameArtist = [...top, ...searched.song].filter((s) =>
        (s.artist ?? '').toLowerCase().includes(primaryArtist.toLowerCase())
      );
      pushUnique(shuffle(sameArtist).slice(0, 5));
    } catch {
      // Ignore
    }
  }

  // 4. Same genre in local library
  if (picked.length < targetCount && seedTrack.genre) {
    const primaryGenre = seedTrack.genre.split(/\s*[,;]\s*/)[0]?.trim();
    if (primaryGenre) {
      try {
        const genreSongs = await client.getRandomSongs(20, primaryGenre);
        pushUnique(shuffle(genreSongs));
      } catch {
        // Ignore
      }
    }
  }

  // 5. Final local random library mix so autoplay never stalls silently
  if (picked.length < Math.min(5, targetCount)) {
    try {
      const randomMix = await client.getRandomSongs(15);
      pushUnique(shuffle(randomMix));
    } catch {
      // Ignore
    }
  }

  return picked;
}
