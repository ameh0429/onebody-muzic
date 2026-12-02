import { PlayAll } from '../player/PlayAll';
import { DeleteLibraryItem } from '../../components/DeleteLibraryItem';
import { SongCredits, creditText } from '../../components/SongCredits';
import { FeaturedArtistPicker } from '../../components/FeaturedArtistPicker';
import type { ArtistCredit } from '../../lib/types';
import { useAuth } from '../auth/AuthProvider';
import { api, message } from '../../lib/api';
import { refresh } from '../../lib/query';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Headphones, Play, RotateCw } from 'lucide-react';
import { useApi } from '../../lib/query';
import { usePlayer } from '../player/PlayerProvider';
import type { Album, Artist, Page, Song } from '../../lib/types';
import { Back, Busy, Cover, Empty, Failure, Heading, duration } from '../../components/ui';
export default function Details({ kind = 'songs' }: { kind?: 'songs' | 'artists' | 'albums' }) {
  const { id } = useParams(); const result = useApi<Song | Artist | Album>(`/${kind}/${id}`);
  if (result.isPending) return <Busy/>; if (result.error) return <Failure error={result.error} retry={() => void result.refetch()}/>;
  const record = result.data; const title = 'name' in record ? record.name : record.title;
  return <><Back to={`/${kind}`}>Back to {kind}</Back><div className="detail-hero"><Cover src={'imageUrl' in record ? record.imageUrl : record.coverImageUrl}/><div><p className="eyebrow">{kind.slice(0, -1)}</p><Heading title={title}/>{'artist' in record && <SongCredits main={record.artist} featured={'featuredArtists' in record ? record.featuredArtists : []}/>}{'biography' in record && <p className="subtle whitespace-pre-wrap">{record.biography || 'A voice in our worship community.'}</p>}{'releaseYear' in record && <p className="subtle mt-2">{record.releaseYear} · {record.songCount} songs</p>}</div></div><DeleteLibraryItem key={`${kind}-${record.id}`} kind={kind} id={record.id} title={title}/>{kind === 'songs' ? <><FeaturedCreditsEditor key={`credits-${record.id}`} song={record as Song}/><SongDetail key={record.id} song={record as Song}/></> : kind === 'artists' ? <><ArtistSongs id={id!}/><ArtistSongs id={id!} featured/></> : <><PlayAll songIds={((record as Album).songs || []).map(song => song.id)} showShuffle/><div className="panel">{(record as Album).songs?.length ? (record as Album).songs?.map((s) => <Link className="song-row" to={`/songs/${s.id}`} key={s.id}><Cover small src={s.coverImageUrl || (record as Album).coverImageUrl}/><div className="flex-1"><strong>{s.title}</strong>{s.featuredArtists?.length > 0 && <span>feat. {s.featuredArtists.map(artist => artist.name).join(' & ')}</span>}</div><span>{duration(s.durationSeconds)}</span></Link>) : <Empty/>}</div></>}</>;
}
function ArtistSongs({ id, featured = false }: { id: string; featured?: boolean }) { const [page, setPage] = useState(1); const result = useApi<Page<Song>>(`/songs?${featured ? 'featuredArtistId' : 'artistId'}=${id}&limit=20&page=${page}`); return <section><h2 className="mb-5">{featured ? 'Featured on' : 'Songs by this artist'}</h2>{result.isPending ? <Busy/> : result.error ? <Failure error={result.error}/> : !result.data.data.length ? <Empty/> : <><div className="panel">{result.data.data.map((s) => <Link className="song-row" to={`/songs/${s.id}`} key={s.id}><Cover small src={s.coverImageUrl}/><div><strong>{s.title}</strong><span>{creditText(s.artist.name, s.featuredArtists)}</span></div></Link>)}</div><div className="pagination"><button className="btn secondary" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button><span>Page {page}</span><button className="btn secondary" disabled={page >= result.data.totalPages} onClick={() => setPage(page + 1)}>Next</button></div></>}</section>; }
function SongDetail({ song }: { song: Song }) {
  const player = usePlayer(); const selected = player.song?.id === song.id;
  const busy = player.busy; const error = selected ? player.error : '';
  return <div className="song-detail-grid"><section className="panel p-6"><p className="eyebrow flex items-center gap-2"><Headphones size={16}/>LISTEN & PREPARE</p><h2 className="my-4">Make yourself familiar.</h2><p className="subtle mb-5">{duration(song.durationSeconds)} · {song.category || 'Worship'}</p>{song.hasAudioAsset ? <><button className="btn" onClick={() => { if (selected) player.refresh(); else void player.prepare(song); }} disabled={busy}>{selected ? <RotateCw size={18}/> : <Play size={18}/>} {busy ? 'Preparing audio…' : selected ? 'Refresh playback access' : 'Load audio'}</button>{selected && <p className="notice mt-5">Use the player below. Your audio stays available as you browse.</p>}<p className="subtle text-xs mt-4">Secure streaming. A connection is required; no offline downloads.</p></> : <p className="notice">Audio is not available for this song yet.</p>}{error && <p className="error mt-4" role="alert">{error}</p>}{song.album && <Link className="back mt-5" to={`/albums/${song.album.id}`}>From {song.album.title} →</Link>}</section><section><h2 className="mb-5">Lyrics</h2>{song.lyrics ? <div className="lyrics">{song.lyrics}</div> : <Empty title="Let the melody lead">Lyrics haven’t been added yet.</Empty>}</section></div>;
}

function FeaturedCreditsEditor({ song }: { song: Song }) {
  const { user } = useAuth(); const player = usePlayer(); const [value, setValue] = useState<ArtistCredit[]>(song.featuredArtists || []); const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [saved, setSaved] = useState(false);
  if (user?.role !== 'ADMIN') return null;
  return <details className="panel p-5 mb-6"><summary className="cursor-pointer min-h-11">Edit featured artists</summary><form className="form-stack mt-4" onSubmit={event => { event.preventDefault(); setBusy(true); setError(''); setSaved(false); void api.patch(`/songs/${song.id}`, { featuredArtistIds: value.map(artist => artist.id) }).then(async response => { player.updateDetails(response.data as Song); setSaved(true); await refresh(); }).catch(error => setError(message(error))).finally(() => setBusy(false)); }}><fieldset disabled={busy}><FeaturedArtistPicker mainArtistId={song.artistId} value={value} onChange={next => { setValue(next); setSaved(false); }}/></fieldset><button className="btn" disabled={busy}>{busy ? 'Saving…' : 'Save featured artists'}</button>{error && <p className="error" role="alert">{error}</p>}{saved && <p role="status">Featured artists saved.</p>}</form></details>;
}
