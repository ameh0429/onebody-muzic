import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, LockKeyhole, Play, Shuffle } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { api, message } from '../../lib/api';
import { hydrateSongDurations, refresh } from '../../lib/query';
import type { Church, Page, Song } from '../../lib/types';
import { useAuth } from '../auth/AuthProvider';
import { usePlayer } from '../player/PlayerProvider';
import { Busy, Cover, Empty, Failure, Heading, duration } from '../../components/ui';
import { creditText } from '../../components/SongCredits';
import { BrandLogo } from '../../components/BrandLogo';
import { ThemeToggle } from '../../components/ThemeToggle';

export default function ChurchMusic() {
  const { slug = '' } = useParams();
  const { user } = useAuth(); const player = usePlayer();
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const churchQuery = useQuery({ queryKey: ['church', slug], queryFn: async ({ signal }) => (await api.get<Church>(`/churches/${encodeURIComponent(slug)}`, { signal })).data });
  const church = churchQuery.data;
  const songsQuery = useQuery({ queryKey: ['church-songs', church?.id, user?.id], enabled: !!church?.id, queryFn: async ({ signal }) => hydrateSongDurations((await api.get<Page<Song>>(`/songs?churchId=${church!.id}&limit=50&page=1`, { signal })).data) });
  const [queueBusy, setQueueBusy] = useState(false);
  const [queueError, setQueueError] = useState('');
  async function playAll(shuffle: boolean) {
    if (!church || queueBusy) return;
    setQueueBusy(true); setQueueError('');
    try {
      const first = songsQuery.data || (await api.get<Page<Song>>(`/songs?churchId=${church.id}&limit=50&page=1`)).data;
      const pages = await Promise.all(Array.from({ length: Math.max(0, first.totalPages - 1) }, (_, index) =>
        api.get<Page<Song>>(`/songs?churchId=${church.id}&limit=50&page=${index + 2}`).then(response => response.data)));
      const allSongs = [first, ...pages].flatMap(page => page.data);
      const ids = allSongs.filter(song => song.hasAudioAsset || song.audioSource === 'PLATFORM').map(song => song.id);
      if (shuffle) {
        for (let index = ids.length - 1; index > 0; index--) {
          const randomIndex = Math.floor(Math.random() * (index + 1));
          [ids[index], ids[randomIndex]] = [ids[randomIndex]!, ids[index]!];
        }
      }
      if (!ids.length) { setQueueError('There are no playable songs in this church library yet.'); return; }
      player.playQueue(ids);
    } catch (cause: unknown) { setQueueError(message(cause)); }
    finally { setQueueBusy(false); }
  }
  async function join() {
    if (!church) return;
    setBusy(true); setError('');
    try { await api.post(`/churches/${church.id}/join`); await refresh(); await churchQuery.refetch(); await songsQuery.refetch(); }
    catch (cause) { setError(message(cause)); }
    finally { setBusy(false); }
  }
  if (churchQuery.isPending) return <main className="main-content public-page"><Busy/></main>;
  if (churchQuery.error || !church) return <main className="main-content public-page"><Failure error={churchQuery.error || new Error('Church not found')} retry={() => void churchQuery.refetch()}/></main>;
  const songs = songsQuery.data?.data || [];
  return <main className="main-content public-page">
    <header className="topbar"><Link to="/churches" className="brand"><BrandLogo/><span>Onebody<span className="font-normal">Music</span></span></Link><div className="topbar-actions"><ThemeToggle/><Link to="/churches" className="public-back"><ArrowLeft size={16}/>All churches</Link>{user ? <Link className="btn secondary" to="/">Member space</Link> : <Link className="btn secondary" to="/login">Sign in</Link>}</div></header>
    <div className="church-music-content">
    <div className="church-profile-heading">{church.logoImageUrl && <img src={church.logoImageUrl} alt={`${church.name} logo`}/>}<Heading eyebrow="CHURCH MUSIC LIBRARY" title={church.name}>{church.description || 'Songs shared by this church community.'}</Heading></div>
    <section className="panel p-5 mb-6 flex flex-wrap items-center justify-between gap-4"><div><strong>{church.memberCount} members</strong><p className="subtle text-sm">Public music can be played by anyone. Members can also access private songs.</p></div>{user?.role === 'SUPER_ADMIN' || church.isMember ? <span className="pill">{user?.role === 'SUPER_ADMIN' ? 'Super Admin access' : 'You’re a member'}</span> : user ? <button className="btn" disabled={busy} onClick={() => void join()}>{busy ? 'Joining…' : 'Join this church'}<ArrowRight size={18}/></button> : <Link className="btn" to={`/register?church=${encodeURIComponent(church.slug)}`}>Create an account to join<ArrowRight size={18}/></Link>}</section>
    {error && <p className="error mb-4" role="alert">{error}</p>}
    <div className="section-heading church-music-section-heading"><h2>Music</h2><div className="church-play-actions"><button className="btn" disabled={queueBusy || player.busy || songsQuery.isPending || !songsQuery.data?.total} onClick={() => void playAll(false)}><Play size={17}/>{queueBusy ? 'Preparing…' : 'Play all'}</button><button className="btn" disabled={queueBusy || player.busy || songsQuery.isPending || !songsQuery.data?.total} onClick={() => void playAll(true)}><Shuffle size={17}/>Shuffle</button></div><span className="subtle text-sm">{songsQuery.data?.total ?? church.songCount} songs available to you</span></div>
    {queueError && <p className="error mb-4" role="alert">{queueError}</p>}
    {songsQuery.isPending ? <Busy/> : songsQuery.error ? <Failure error={songsQuery.error} retry={() => void songsQuery.refetch()}/> : songs.length === 0 ? <Empty title={church.isMember ? 'No songs yet' : 'No public songs yet'}>{church.isMember ? 'Songs added by this church will appear here.' : 'Join this church to see its members-only songs.'}</Empty> : <div className="panel">{songs.map((song, index) => <div className="song-row church-song-row" key={song.id}><Cover small src={song.coverImageUrl} index={index}/><Link className="church-song-copy" to={`/songs/${song.id}`}><strong>{song.title}</strong><span>{creditText(song.artist.name, song.featuredArtists)}{song.visibility === 'MEMBERS' ? ' · Members' : ''}</span></Link><span className="church-song-duration subtle text-sm">{duration(song.durationSeconds)}</span><button className="icon-btn" aria-label={`Play ${song.title}`} disabled={(!song.hasAudioAsset && song.audioSource !== 'PLATFORM') || player.busy} onClick={() => void player.prepare(song, true)}><Play size={19}/></button>{song.visibility === 'MEMBERS' && <LockKeyhole className="church-song-lock" size={16} aria-label="Church members"/>}</div>)}</div>}
    </div>
  </main>;
}
