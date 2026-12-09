import { creditText } from '../../components/SongCredits';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, ChevronUp, Pause, Play, RotateCw, SkipBack, SkipForward, X } from 'lucide-react';
import { api, message, playbackUrl } from '../../lib/api';
import type { Song } from '../../lib/types';
import { PlatformPlayerFrame } from './PlatformPlayerFrame';
import { rememberSongDuration, hydrateSongDurations } from '../../lib/query';
import { useAuth } from '../auth/AuthProvider';

interface Player {
  song: Song | null; busy: boolean; error: string;
  prepare: (song: Song, play?: boolean, position?: number) => Promise<void>;
  playQueue: (songIds: string[]) => void;
  updateDetails: (song: Song) => void;
  stopIfSelected: (id: string) => void;
  openPlatformPlayer: () => void;
  stop: () => void; refresh: () => void;
}
const Context = createContext<Player | null>(null);
export function usePlayer() { const value = useContext(Context); if (!value) throw new Error('Player provider missing'); return value; }

export function PlayerProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const audio = useRef<HTMLAudioElement>(null); const request = useRef<AbortController | null>(null);
  const generation = useRef(0); const current = useRef<Song | null>(null); const expires = useRef(0);
  const position = useRef(0); const pendingPosition = useRef(0); const retried = useRef(false);
  const [song, setSong] = useState<Song | null>(null); const [busy, setBusy] = useState(false);
  const [error, setError] = useState(''); const [playing, setPlaying] = useState(false); const [time, setTime] = useState(0);
  const queue = useRef<{ ids: string[]; index: number }>({ ids: [], index: 0 });
  const [queuePosition, setQueuePosition] = useState({ index: 0, total: 0 });
  function clearQueue() { queue.current = { ids: [], index: 0 }; setQueuePosition({ index: 0, total: 0 }); }
  function move(offset: number) {
    const next = queue.current.index + offset;
    if (next < 0 || next >= queue.current.ids.length) return;
    queue.current.index = next; setQueuePosition({ index: next, total: queue.current.ids.length });
    void loadTrack(queue.current.ids[next]!, true);
  }
  function playQueue(ids: string[]) {
    if (!ids.length) return;
    queue.current = { ids: [...ids], index: 0 }; setQueuePosition({ index: 0, total: ids.length });
    void loadTrack(ids[0]!, true);
  }
  const [length, setLength] = useState(0);
  const [embedVersion, setEmbedVersion] = useState(0);
  const [embedOpen, setEmbedOpen] = useState(false);
  const durationWrites = useRef(new Set<string>());

  function reportPlatformDuration(songId: string, seconds: number) {
    const durationSeconds = Math.ceil(seconds);
    if (!Number.isFinite(durationSeconds) || durationSeconds < 1 || durationSeconds > 86400) return;
    rememberSongDuration(songId, durationSeconds);
    const active = current.current;
    if (active?.id === songId && active.audioSource === 'PLATFORM' && active.durationSeconds !== durationSeconds) {
      const updated = { ...active, durationSeconds };
      current.current = updated; setSong(updated);
    }
    if (user?.role === 'SUPER_ADMIN' && !durationWrites.current.has(songId)) {
      durationWrites.current.add(songId);
      void api.patch<Song>(`/songs/${songId}`, { durationSeconds }).then(({ data }) => {
        const updated = hydrateSongDurations(data);
        if (current.current?.id === songId) { current.current = updated; setSong(updated); }
        if (updated.durationSeconds) rememberSongDuration(songId, updated.durationSeconds);
      }).catch(() => { durationWrites.current.delete(songId); });
    }
  }
  function stop() {
    clearQueue(); generation.current++; request.current?.abort(); current.current = null; expires.current = 0;
    setEmbedOpen(false);
    const element = audio.current; if (element) { element.pause(); element.removeAttribute('src'); element.load(); }
    position.current = 0; pendingPosition.current = 0; retried.current = false;
    setSong(null); setBusy(false); setPlaying(false); setTime(0); setLength(0); setError('');
  }
  useEffect(() => {
    const element = audio.current;
    return () => { generation.current++; request.current?.abort(); if (element) { element.pause(); element.removeAttribute('src'); element.load(); } };
  }, []);
  async function prepare(next: Song, play = false, resume = 0) {
    clearQueue(); await loadTrack(next, play, resume);
  }
  async function loadTrack(target: Song | string, play = false, resume = 0) {
    const version = ++generation.current; request.current?.abort(); const controller = new AbortController(); request.current = controller;
    const changing = current.current?.id !== (typeof target === 'string' ? target : target.id);
    setBusy(true); setError('');
    if (changing) { current.current = null; setSong(null); setPlaying(false); setEmbedOpen(false); const element = audio.current; if (element) { element.pause(); element.removeAttribute('src'); element.load(); } position.current = 0; expires.current = 0; setTime(0); retried.current = false; setLength(0); }
    try {
      const next = typeof target === 'string' ? (await api.get<Song>(`/songs/${target}`, { signal: controller.signal })).data : target;
      if (version !== generation.current) return;
      current.current = next; setSong(next);
      if (next.audioSource === 'PLATFORM') {
        if (!platformEmbedUrl(next)) throw new Error('This platform link is unavailable or unsupported.');
        setEmbedVersion(value => value + 1); setEmbedOpen(play); setLength(0); position.current = 0; setTime(0); setPlaying(false);
        return;
      }
      if (!next.hasAudioAsset) throw new Error('Audio is not available for this song. Choose another song to continue.');
      const { data } = await api.get<{ url: string; expiresAt?: string; expiresIn?: number }>(`/songs/${next.id}/stream?redirect=false`, { signal: controller.signal });
      if (version !== generation.current) return;
      const element = audio.current; if (!element) return;
      const url = playbackUrl(data.url);
      expires.current = data.expiresAt ? Date.parse(data.expiresAt) : Date.now() + (data.expiresIn || 60) * 1000;
      position.current = resume; pendingPosition.current = resume; setTime(resume);
      element.src = url; element.load();
      if (play) {
        try { await element.play(); }
        catch { if (version === generation.current) setError('Press Play to continue playback.'); }
      }
    } catch (err: unknown) { if (version === generation.current && !controller.signal.aborted) setError(message(err)); }
    finally { if (version === generation.current) setBusy(false); }
  }
  async function toggle() {
    const element = audio.current; const track = current.current; if (!element || !track) return;
    if (!element.paused) { element.pause(); return; }
    if (Date.now() >= expires.current) { retried.current = false; await loadTrack(track, true, element.ended ? 0 : Number.isFinite(element.currentTime) ? element.currentTime : position.current); return; }
    try { await element.play(); setError(''); } catch { setError('Press Play again, or refresh playback access.'); }
  }
  function seek(value: number) {
    const track = current.current; if (!track) return;
    if (Date.now() >= expires.current) { retried.current = false; void loadTrack(track, playing, value); }
    else if (audio.current) { pendingPosition.current = audio.current.readyState === 0 ? value : 0; audio.current.currentTime = value; position.current = value; setTime(value); }
  }
  useEffect(() => {
    if (!('mediaSession' in navigator)) return;
    navigator.mediaSession.metadata = song && typeof MediaMetadata !== 'undefined' ? new MediaMetadata({ title: song.title, artist: creditText(song.artist.name, song.featuredArtists), album: song.album?.title || '', artwork: song.coverImageUrl ? [{ src: song.coverImageUrl }] : [] }) : null;
    const handlers: Partial<Record<MediaSessionAction, MediaSessionActionHandler>> = {
      play: () => { if (audio.current?.paused) void toggle(); }, pause: () => audio.current?.pause(), stop,
      previoustrack: () => move(-1), nexttrack: () => move(1),
      seekto: (details) => { if (details.seekTime !== undefined) seek(details.seekTime); },
      seekbackward: (details) => seek(Math.max(0, position.current - (details.seekOffset || 10))),
      seekforward: (details) => seek(Math.min(length || position.current + 10, position.current + (details.seekOffset || 10))),
    };
    for (const [action, handler] of Object.entries(handlers)) { try { navigator.mediaSession.setActionHandler(action as MediaSessionAction, handler!); } catch { /* Some browsers support only a subset. */ } }
    navigator.mediaSession.playbackState = song ? playing ? 'playing' : 'paused' : 'none';
    return () => {
      for (const action of Object.keys(handlers)) { try { navigator.mediaSession.setActionHandler(action as MediaSessionAction, null); } catch { /* Unsupported action. */ } }
      navigator.mediaSession.metadata = null; navigator.mediaSession.playbackState = 'none';
    };
  }, [song, playing, length, queuePosition]);
  useEffect(() => {
    if (!('mediaSession' in navigator) || !navigator.mediaSession.setPositionState) return;
    try { if (length > 0) navigator.mediaSession.setPositionState({ duration: length, playbackRate: 1, position: Math.min(time, length) }); else navigator.mediaSession.setPositionState(); } catch { /* Browser may not support position state. */ }
  }, [time, length]);
  useEffect(() => {
    document.body.classList.toggle('has-player', !!song || queuePosition.total > 0);
    document.body.classList.toggle('has-platform-player', song?.audioSource === 'PLATFORM');
    document.body.classList.toggle('has-platform-player-expanded', song?.audioSource === 'PLATFORM' && embedOpen);
    return () => { document.body.classList.remove('has-player'); document.body.classList.remove('has-platform-player'); document.body.classList.remove('has-platform-player-expanded'); };
  }, [song, queuePosition.total, embedOpen]);
  const openPlatformPlayer = () => { if (current.current?.audioSource === 'PLATFORM') setEmbedOpen(true); };
  return <Context.Provider value={{ song, busy, error, prepare, playQueue, stop, openPlatformPlayer, stopIfSelected: id => { if (current.current?.id === id) stop(); }, updateDetails: next => { if (current.current?.id === next.id) { current.current = next; setSong(next); } }, refresh: () => { const track = current.current; if (track) { retried.current = false; void loadTrack(track, !audio.current?.paused, audio.current && Number.isFinite(audio.current.currentTime) ? audio.current.currentTime : position.current); } } }}>{children}
    <section className={`mini-player${song?.audioSource === 'PLATFORM' ? ' platform-dock' : ''}`} aria-label="Now playing" hidden={!song && !queuePosition.total}>
      {(song || queuePosition.total > 0) && <><div className="player-title">{song ? <Link to={`/songs/${song.id}`}><strong>{song.title}</strong><span>{creditText(song.artist.name, song.featuredArtists)}</span></Link> : <strong>{busy ? 'Loading song…' : 'Song unavailable'}</strong>}</div>
        {queuePosition.total > 0 && <><span className="subtle text-xs" aria-label="Queue position">{queuePosition.index + 1} / {queuePosition.total}</span><button className="icon-btn" aria-label="Previous song" disabled={busy || queuePosition.index === 0} onClick={() => move(-1)}><SkipBack size={20}/></button></>}
        {song?.audioSource === 'PLATFORM' && <button className="icon-btn" aria-label={embedOpen ? 'Minimize platform player' : 'Show platform player'} aria-expanded={embedOpen} onClick={() => setEmbedOpen(value => !value)}>{embedOpen ? <ChevronDown size={20}/> : <ChevronUp size={20}/>}</button>}
        {song?.audioSource !== 'PLATFORM' && <button className="icon-btn" aria-label={playing ? 'Pause audio' : 'Play audio'} disabled={busy || !song} onClick={() => void toggle()}>{playing ? <Pause size={20}/> : <Play size={20}/>}</button>}
        {queuePosition.total > 0 && <button className="icon-btn" aria-label="Next song" disabled={busy || queuePosition.index >= queuePosition.total - 1} onClick={() => move(1)}><SkipForward size={20}/></button>}
        {song?.audioSource !== 'PLATFORM' && <button className="icon-btn" aria-label="Refresh playback access" disabled={busy} onClick={() => { retried.current = false; const target = song || queue.current.ids[queue.current.index]; if (target) void loadTrack(target, !song || playing, audio.current && Number.isFinite(audio.current.currentTime) ? audio.current.currentTime : position.current); }}><RotateCw size={18}/></button>}
        <button className="icon-btn" aria-label="Close player" onClick={stop}><X size={20}/></button></>}
      {song?.audioSource === 'PLATFORM' && platformEmbedUrl(song) && <div className={`platform-player-dock-content${embedOpen ? ' is-expanded' : ' is-collapsed'}`} aria-hidden={!embedOpen} inert={!embedOpen}><PlatformPlayerFrame key={`${song.id}-${embedVersion}`} song={song} onEnded={() => move(1)} onDuration={seconds => reportPlatformDuration(song.id, seconds)}/></div>}
      {song?.audioSource !== 'PLATFORM' && <audio ref={audio} crossOrigin="anonymous" controls preload="none" className="player-native" aria-label="Audio player"
        onLoadedMetadata={() => { const element = audio.current; if (!element) return; if (Number.isFinite(element.duration)) setLength(element.duration); if (pendingPosition.current > 0) { element.currentTime = Math.min(pendingPosition.current, Number.isFinite(element.duration) ? element.duration : pendingPosition.current); pendingPosition.current = 0; } }}
        onTimeUpdate={() => { const value = audio.current?.currentTime || 0; position.current = value; setTime(value); }}
        onPlay={() => { const track = current.current; if (track && Date.now() >= expires.current && !retried.current) { retried.current = true; void loadTrack(track, true, position.current); } }}
        onPlaying={() => { setPlaying(true); setError(''); retried.current = false; }} onPause={() => setPlaying(false)} onEnded={() => { if (audio.current?.ended) { setPlaying(false); move(1); } }}
        onError={() => { const track = current.current; if (!track || !audio.current?.getAttribute('src')) return; if (!retried.current && navigator.onLine && Date.now() >= expires.current) { retried.current = true; void loadTrack(track, playing, position.current); } else setError('Audio could not be played. Refresh playback access and try again.'); }}/>}
      {busy && <p role="status">Preparing audio…</p>}{error && <p className="player-error" role="alert">{error}</p>}
    </section>
  </Context.Provider>;
}

function platformEmbedUrl(song: Song): string | null {
  if (!song.externalUrl || !song.externalProvider) return null;
  try {
    const url = new URL(song.externalUrl);
    if (url.protocol !== 'https:' || url.username || url.password) return null;
    const host = url.hostname.toLowerCase().replace(/^www\./u, '');
    if (song.externalProvider === 'YOUTUBE' && ['youtube.com', 'm.youtube.com', 'music.youtube.com'].includes(host)) {
      const id = url.searchParams.get('v') || url.pathname.match(/^\/(?:embed|shorts|live)\/([\w-]{11})/u)?.[1];
      return id && /^[\w-]{11}$/u.test(id) ? `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&playsinline=1` : null;
    }
    if (song.externalProvider === 'YOUTUBE' && host === 'youtu.be') {
      const id = url.pathname.split('/').filter(Boolean)[0];
      return id && /^[\w-]{11}$/u.test(id) ? `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&playsinline=1` : null;
    }
    if (song.externalProvider === 'SPOTIFY' && host === 'open.spotify.com') {
      const match = url.pathname.match(/^\/(?:intl-[a-z]{2}\/)?(track|album|playlist)\/([A-Za-z0-9]+)\/?$/u);
      return match ? `https://open.spotify.com/embed/${match[1]}/${match[2]}?utm_source=generator` : null;
    }
    if (song.externalProvider === 'AUDIOMACK' && host === 'audiomack.com') {
      const match = url.pathname.match(/^\/([^/]+)\/(song|album|playlist)\/([^/]+)\/?$/u);
      return match ? `https://www.audiomack.com/embed/${match[2]}/${match[1]}/${match[3]}` : null;
    }
  } catch { return null; }
  return null;
}
