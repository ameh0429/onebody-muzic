import { useEffect, useRef } from 'react';
import type { Song } from '../../lib/types';

type YouTubeEvent = { data: number };
type YouTubePlayer = { destroy: () => void; getDuration: () => number };
type YouTubeApi = { Player: new (element: HTMLElement, options: Record<string, unknown>) => YouTubePlayer };
type SpotifyPlaybackUpdate = { data?: { duration?: number; position?: number; isPaused?: boolean; isBuffering?: boolean } };
type SpotifyController = { addListener: (event: string, callback: (event: SpotifyPlaybackUpdate) => void) => void; destroy?: () => void };
type SpotifyApi = { createController: (element: HTMLElement, options: { width: string; height: string; url: string }, callback: (controller: SpotifyController) => void) => void };

declare global {
  interface Window {
    YT?: YouTubeApi;
    onYouTubeIframeAPIReady?: () => void;
    onSpotifyIframeApiReady?: (api: SpotifyApi) => void;
  }
}

let youtubeApiPromise: Promise<YouTubeApi> | null = null;
let spotifyApiPromise: Promise<SpotifyApi> | null = null;
let spotifyApiInstance: SpotifyApi | null = null;

function loadYouTubeApi(): Promise<YouTubeApi> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (!youtubeApiPromise) youtubeApiPromise = new Promise((resolve, reject) => {
    window.onYouTubeIframeAPIReady = () => window.YT?.Player ? resolve(window.YT) : reject(new Error('YouTube player API did not initialize'));
    const script = document.querySelector<HTMLScriptElement>('script[src="https://www.youtube.com/iframe_api"]') || document.createElement('script');
    if (!script.src) { script.src = 'https://www.youtube.com/iframe_api'; script.async = true; document.head.appendChild(script); }
    script.onerror = () => reject(new Error('Could not load YouTube player API'));
  });
  return youtubeApiPromise;
}

function loadSpotifyApi(): Promise<SpotifyApi> {
  if (spotifyApiInstance) return Promise.resolve(spotifyApiInstance);
  if (!spotifyApiPromise) spotifyApiPromise = new Promise((resolve, reject) => {
    window.onSpotifyIframeApiReady = api => { spotifyApiInstance = api; resolve(api); };
    const script = document.querySelector<HTMLScriptElement>('script[src="https://open.spotify.com/embed/iframe-api/v1"]') || document.createElement('script');
    if (!script.src) { script.src = 'https://open.spotify.com/embed/iframe-api/v1'; script.async = true; document.head.appendChild(script); }
    script.onerror = () => reject(new Error('Could not load Spotify player API'));
  });
  return spotifyApiPromise;
}

function youtubeId(url: string): string | null {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase().replace(/^www\./u, '');
    const id = host === 'youtu.be' ? parsed.pathname.split('/').filter(Boolean)[0] : parsed.searchParams.get('v') || parsed.pathname.match(/^\/(?:embed|shorts|live)\/([\w-]{11})/u)?.[1];
    return id && /^[\w-]{11}$/u.test(id) ? id : null;
  } catch { return null; }
}

export function PlatformPlayerFrame({ song, onEnded, onDuration }: { song: Song; onEnded: () => void; onDuration: (seconds: number) => void }) {
  const host = useRef<HTMLDivElement>(null);
  const ended = useRef(false);
  const onEndedRef = useRef(onEnded);
  const onDurationRef = useRef(onDuration);
  useEffect(() => { onEndedRef.current = onEnded; }, [onEnded]);
  useEffect(() => { onDurationRef.current = onDuration; }, [onDuration]);

  useEffect(() => {
    const element = host.current;
    if (!element || !song.externalUrl || !song.externalProvider) return;
    let disposed = false;
    let destroy: (() => void) | undefined;
    ended.current = false;

    if (song.externalProvider === 'YOUTUBE') {
      const id = youtubeId(song.externalUrl);
      if (!id) return;
      void loadYouTubeApi().then(api => {
        if (disposed || !host.current) return;
        let player: YouTubePlayer | undefined;
        const reportDuration = () => {
          const seconds = player?.getDuration();
          if (seconds && Number.isFinite(seconds) && seconds > 0) onDurationRef.current(Math.ceil(seconds));
        };
        player = new api.Player(host.current, {
          width: '100%', height: '270', videoId: id,
          playerVars: { autoplay: 1, playsinline: 1, origin: window.location.origin },
          events: { onReady: reportDuration, onStateChange: (event: YouTubeEvent) => { reportDuration(); if (event.data === 0 && !ended.current) { ended.current = true; onEndedRef.current(); } } },
        });
        let attempts = 0;
        const durationTimer = window.setInterval(() => { reportDuration(); attempts += 1; if (attempts >= 60 || player?.getDuration() > 0) window.clearInterval(durationTimer); }, 500);
        destroy = () => { window.clearInterval(durationTimer); player?.destroy(); };
      }).catch(() => undefined);
    } else if (song.externalProvider === 'SPOTIFY') {
      void loadSpotifyApi().then(api => {
        if (disposed || !host.current || !song.externalUrl) return;
        api.createController(host.current, { width: '100%', height: '152', url: song.externalUrl }, controller => {
          if (disposed) { controller.destroy?.(); return; }
          controller.addListener('playback_started', () => { ended.current = false; });
          controller.addListener('playback_update', event => {
            const state = event.data;
            if (!state) return;
            if (state.duration && Number.isFinite(state.duration) && state.duration > 0) onDurationRef.current(Math.ceil(state.duration / 1000));
            if (state.isBuffering || !state.isPaused || !state.duration || !state.position) return;
            if (state.position >= state.duration - 1200 && !ended.current) { ended.current = true; onEndedRef.current(); }
          });
          destroy = () => controller.destroy?.();
        });
      }).catch(() => undefined);
    } else if (song.externalProvider === 'AUDIOMACK') {
      const path = new URL(song.externalUrl).pathname.match(/^\/([^/]+)\/(song|album|playlist)\/([^/]+)\/?$/u);
      if (!path) return;
      const iframe = document.createElement('iframe');
      iframe.src = `https://www.audiomack.com/embed/${path[2]}/${path[1]}/${path[3]}`;
      iframe.title = `${song.title} on Audiomack`;
      iframe.allow = 'autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture';
      iframe.allowFullscreen = true;
      iframe.loading = 'eager';
      iframe.referrerPolicy = 'strict-origin-when-cross-origin';
      element.replaceChildren(iframe);
      return () => { disposed = true; element.replaceChildren(); };
    }

    return () => { disposed = true; destroy?.(); };
  }, [song.id, song.audioSource, song.externalProvider, song.externalUrl]);

  return <div className={`platform-player provider-${song.externalProvider?.toLowerCase()}`} aria-label={`${song.externalProvider?.toLowerCase()} player`}><div ref={host} className="platform-player-mount"/></div>;
}
