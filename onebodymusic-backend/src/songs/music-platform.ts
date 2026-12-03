import { BadRequestException } from '@nestjs/common';
import { MusicPlatform } from '../database/models';

export interface ParsedMusicLink { provider: MusicPlatform; externalId: string; url: string }

/** Accepts only share URLs for supported music providers; never accepts embed markup or arbitrary hosts. */
export function parseMusicLink(value: string): ParsedMusicLink {
  let url: URL;
  try { url = new URL(value); } catch { throw new BadRequestException('Enter a valid YouTube, Spotify, or Audiomack song link'); }
  if (url.protocol !== 'https:' || url.username || url.password) throw new BadRequestException('Music links must use a secure https URL');
  const host = url.hostname.toLowerCase().replace(/^www\./u, '');

  if (['youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtu.be'].includes(host)) {
    const id = host === 'youtu.be' ? url.pathname.split('/').filter(Boolean)[0] : url.searchParams.get('v') || url.pathname.match(/^\/(?:embed|shorts|live)\/([^/]+)/u)?.[1];
    if (!id || !/^[\w-]{11}$/u.test(id)) throw new BadRequestException('Enter a YouTube video link');
    return { provider: MusicPlatform.YOUTUBE, externalId: id, url: `https://www.youtube.com/watch?v=${id}` };
  }

  if (host === 'open.spotify.com') {
    const match = url.pathname.match(/^\/(?:intl-[a-z]{2}\/)?(track|album|playlist)\/([A-Za-z0-9]+)\/?$/u);
    if (!match) throw new BadRequestException('Enter a Spotify track, album, or playlist link');
    return { provider: MusicPlatform.SPOTIFY, externalId: `${match[1]}/${match[2]}`, url: `https://open.spotify.com/${match[1]}/${match[2]}` };
  }

  if (host === 'audiomack.com') {
    const match = url.pathname.match(/^\/([^/]+)\/(song|album|playlist)\/([^/]+)\/?$/u);
    if (!match) throw new BadRequestException('Enter an Audiomack song, album, or playlist link');
    const path = `/${match[1]}/${match[2]}/${match[3]}`;
    return { provider: MusicPlatform.AUDIOMACK, externalId: path, url: `https://audiomack.com${path}` };
  }

  throw new BadRequestException('Supported providers are YouTube, Spotify, and Audiomack');
}
