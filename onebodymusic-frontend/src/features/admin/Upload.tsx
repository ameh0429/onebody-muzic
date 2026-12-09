import { FeaturedArtistPicker } from '../../components/FeaturedArtistPicker';
import type { ArtistCredit } from '../../lib/types';
import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { UploadCloud, CheckCircle2 } from 'lucide-react';
import { api, message } from '../../lib/api';
import { refresh } from '../../lib/query';
import type { Church, MediaAsset, Song } from '../../lib/types';
import { useApi } from '../../lib/query';
import { Back, Heading } from '../../components/ui';
import { AlbumCoverEditor, ArtistPhotoEditor, ArtistPhotoInput, uploadAlbumCover, uploadArtistPhoto, artistPhotoError } from '../../components/ArtistPhoto';
import { RemoteSelect } from '../../components/RemoteSelect';
import { useAuth } from '../auth/AuthProvider';
export default function Upload() {
  const { user } = useAuth(); const churches = useApi<Church[]>(user?.role === 'SUPER_ADMIN' ? '/churches/admin' : '/churches/managed');
  const [churchId, setChurchId] = useState(''); const [visibility, setVisibility] = useState<'PUBLIC' | 'MEMBERS'>('MEMBERS');
  const [audioSource, setAudioSource] = useState<'UPLOAD' | 'PLATFORM'>('UPLOAD');
  const [featuredArtists, setFeaturedArtists] = useState<ArtistCredit[]>([]);
  const [albumCover, setAlbumCover] = useState<File | null>(null);
  const [artistPhoto, setArtistPhoto] = useState<File | null>(null);
  const [artistId, setArtistId] = useState(''); const [albumId, setAlbumId] = useState(''); const [error, setError] = useState(''); const [success, setSuccess] = useState(''); const [songId, setSongId] = useState(''); const [busy, setBusy] = useState(false); const [progress, setProgress] = useState(0); const [uploading, setUploading] = useState(false); const [stage, setStage] = useState<'audio' | 'artwork' | 'song' | 'cleanup'>('audio');
  useEffect(() => { if (!churchId && churches.data?.length) setChurchId(churches.data[0]!.id); }, [churchId, churches.data]);
  async function create(e: FormEvent<HTMLFormElement>, resource: 'artists' | 'albums') {
    e.preventDefault(); const form = e.currentTarget; const data = new FormData(form);
    setError(''); setSuccess(''); setBusy(true); let photoId = ''; let saved = false;
    try {
      let photo: { imageUrl: string; imagePublicId: string } | undefined;
      let cover: { coverImageUrl: string; coverImagePublicId: string } | undefined;
      if (resource === 'artists' && artistPhoto) {
        const uploaded = await uploadArtistPhoto(artistPhoto); photoId = uploaded.id;
        photo = { imageUrl: uploaded.url, imagePublicId: uploaded.publicId };
      }
      if (resource === 'albums' && albumCover) {
        const uploaded = await uploadAlbumCover(albumCover); photoId = uploaded.id;
        cover = { coverImageUrl: uploaded.url, coverImagePublicId: uploaded.publicId };
      }
      const payload = resource === 'artists'
        ? { churchId, name: data.get('name'), biography: data.get('biography') || null, ...photo }
        : { churchId, title: data.get('title'), artistId, releaseYear: Number(data.get('releaseYear')), ...cover };
      const { data: created } = await api.post<{ id: string }>(`/${resource}`, payload); saved = true;
      if (resource === 'artists') { setArtistId(created.id); setFeaturedArtists(artists => artists.filter(artist => artist.id !== created.id)); setAlbumId(''); setAlbumCover(null); setArtistPhoto(null); } else { setAlbumId(created.id); setAlbumCover(null); }
      form.reset(); setSuccess(`${resource === 'artists' ? 'Artist' : 'Album'} added to the library.`); await refresh();
    } catch (err: unknown) {
      let detail = message(err);
      if (photoId && !saved) { try { await api.delete(`/media/${photoId}`); } catch { detail += ' An unused upload remains tracked for automatic cleanup.'; } }
      setError(detail);
    } finally { setBusy(false); }
  }
  async function upload(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); const form = e.currentTarget; const data = new FormData(form); const fileValue = data.get('file'); const file = fileValue instanceof File && fileValue.size ? fileValue : null; const externalUrl = String(data.get('externalUrl') || '').trim();
    if (audioSource === 'UPLOAD' && !file) { setError('Choose an MP3 or M4A file.'); return; }
    if (audioSource === 'UPLOAD' && file && !/\.(mp3|m4a)$/iu.test(file.name)) { setError('Choose an MP3 or M4A file.'); return; }
    const limit = Number(import.meta.env.VITE_AUDIO_MAX_BYTES || 26214400); if (audioSource === 'UPLOAD' && file && file.size > limit) { setError(`Audio must be smaller than ${Math.round(limit / 1048576)} MB.`); return; }
    if (audioSource === 'PLATFORM' && !externalUrl) { setError('Paste a YouTube, Spotify, or Audiomack song link.'); return; }
    const cover = data.get('cover');
    if (cover instanceof File && cover.size && (!/\.(jpe?g|png|webp)$/iu.test(cover.name) || cover.size > Number(import.meta.env.VITE_IMAGE_MAX_BYTES || 5242880))) { setError('Choose a JPEG, PNG or WebP image within the configured image size limit.'); return; }
    setBusy(true); setUploading(true); setStage(audioSource === 'UPLOAD' ? 'audio' : 'song'); setProgress(0); setError(''); setSuccess(''); setSongId(''); let currentStage: 'audio' | 'artwork' | 'song' = audioSource === 'UPLOAD' ? 'audio' : 'song'; let assetId = ''; const uploadedAssets: string[] = []; let saved = false;
    try { if (audioSource === 'UPLOAD' && file) { const multipart = new FormData(); multipart.append('file', file); const { data: asset } = await api.post<MediaAsset>('/media/audio', multipart, { timeout: Number(import.meta.env.VITE_MEDIA_UPLOAD_TIMEOUT_SECONDS || 120) * 1000, onUploadProgress: (event) => setProgress(Math.round((event.progress || 0) * 100)) }); assetId = asset.id; uploadedAssets.push(assetId);
      if (asset.status !== 'READY') throw new Error('Audio is not ready. Please try again.'); }
      let coverAssetId: string | null = null;
      if (cover instanceof File && cover.size) { currentStage = 'artwork'; setStage('artwork'); const artwork = new FormData(); artwork.append('folder', 'songs'); artwork.append('file', cover); const image = await api.post<MediaAsset>('/media/images', artwork, { timeout: Number(import.meta.env.VITE_MEDIA_UPLOAD_TIMEOUT_SECONDS || 120) * 1000 }); coverAssetId = image.data.id; uploadedAssets.push(coverAssetId); }
      currentStage = 'song'; setStage('song');
      const category = String(data.get('category') || '').trim().replace(/\s+/gu, ' ');
      const normalizedCategory = category ? category[0].toLocaleUpperCase() + category.slice(1) : null;
      const { data: song } = await api.post<Song>('/songs', { title: String(data.get('title')).trim(), churchId, visibility, artistId, featuredArtistIds: featuredArtists.map(artist => artist.id), albumId: albumId || null, category: normalizedCategory, lyrics: data.get('lyrics') || null, audioSource, ...(audioSource === 'UPLOAD' ? { audioAssetId: assetId } : { externalUrl }), coverAssetId }); saved = true; setSongId(song.id); setFeaturedArtists([]); form.reset(); setAudioSource('UPLOAD'); await refresh(); setSuccess('Your song is ready for the community.');
    } catch (err: unknown) { let detail = `${stageName(currentStage)} failed: ${message(err)}`; setStage('cleanup'); if (!saved) { for (const unused of uploadedAssets) { try { await api.delete(`/media/${unused}`); } catch { detail += ' An unused upload remains tracked for automatic server cleanup.'; } } } setError(detail); } finally { setBusy(false); setUploading(false); }
  }
  return <><Back to="/admin">Admin workspace</Back><Heading eyebrow="GROW YOUR CHURCH’S SOUND" title="Add to the library">A few details. A new opportunity to worship.</Heading><div className="upload-grid"><section className="panel p-6"><h2 className="mb-6">1. Choose the artist & album</h2><fieldset disabled={busy}><RemoteSelect label="Artist" resource="artists" filter={`&churchId=${churchId}`} value={artistId} onChange={(id) => { setArtistId(id); setFeaturedArtists(artists => artists.filter(artist => artist.id !== id)); setAlbumId(''); setAlbumCover(null); }}/><div className="mt-5"><FeaturedArtistPicker churchId={churchId} mainArtistId={artistId} value={featuredArtists} onChange={setFeaturedArtists}/></div><details className="my-5"><summary className="text-accent min-h-11 cursor-pointer flex items-center">+ Add a new artist</summary><form className="form-stack mt-3" onSubmit={(e) => void create(e, 'artists')}><label>Name<input name="name" required maxLength={200}/></label><label>Biography<textarea name="biography" maxLength={5000}/></label><ArtistPhotoInput file={artistPhoto} onChange={setArtistPhoto} optional/><button className="btn secondary" disabled={busy || !!(artistPhoto && artistPhotoError(artistPhoto))}>{busy ? 'Saving artist…' : 'Create artist'}</button></form></details>{artistId && <><ArtistPhotoEditor key={`photo-${artistId}`} artistId={artistId} busy={busy} setBusy={setBusy}/><RemoteSelect key={artistId} label="Album" resource="albums" value={albumId} onChange={setAlbumId} filter={`&artistId=${artistId}&churchId=${churchId}`} optional/>{albumId && <AlbumCoverEditor key={`cover-${albumId}`} albumId={albumId} busy={busy} setBusy={setBusy}/>}<details className="mt-5" key={`new-album-${artistId}`}><summary className="text-accent min-h-11 cursor-pointer flex items-center">+ Create an album</summary><form className="form-stack mt-3" onSubmit={(e) => void create(e, 'albums')}><label>Album title<input name="title" required maxLength={200}/></label><label>Release year<input name="releaseYear" type="number" required min={1} max={9999} defaultValue={new Date().getFullYear()}/></label><ArtistPhotoInput label="Album cover" file={albumCover} onChange={setAlbumCover} optional/><button className="btn secondary" disabled={busy || !!(albumCover && artistPhotoError(albumCover))}>Create album</button></form></details></>}</fieldset></section><section className="panel p-6"><h2 className="mb-6">2. Bring the song to life</h2><form className="form-stack" onSubmit={(e) => void upload(e)}><label>Church<select value={churchId} onChange={event => { setChurchId(event.target.value); setArtistId(""); setAlbumId(""); setFeaturedArtists([]); }} required disabled={churches.isPending || !churches.data?.length}>{churches.data?.filter(church => !church.isArchived).map(church => <option value={church.id} key={church.id}>{church.name}</option>)}</select></label><label>Who can listen?<select value={visibility} onChange={event => setVisibility(event.target.value as typeof visibility)}><option value="MEMBERS">Church members only</option><option value="PUBLIC">Anyone, without signing in</option></select></label><label>Song title<input required name="title" maxLength={200} placeholder="e.g. Amazing Grace"/></label><label>Audio source<select value={audioSource} onChange={event => setAudioSource(event.target.value as typeof audioSource)}><option value="UPLOAD">Upload audio to OnebodyMusic</option><option value="PLATFORM">Link a music platform</option></select></label>{audioSource === 'UPLOAD' ? <label className="file-drop"><UploadCloud size={30}/><strong>Select your audio</strong><span className="subtle text-sm">MP3 or M4A · up to {Math.round(Number(import.meta.env.VITE_AUDIO_MAX_BYTES || 26214400) / 1048576)} MB</span><input type="file" name="file" accept=".mp3,.m4a,audio/mpeg,audio/mp4,audio/x-m4a" required/></label> : <><label>Music platform link<input type="url" name="externalUrl" placeholder="https://open.spotify.com/track/…" required/><span className="subtle text-xs">YouTube, Spotify, or Audiomack. Playback is hosted by that service.</span></label><p className="subtle text-xs">Some platforms may require their own account or app. Their player controls playback.</p></>}<label>Artwork (optional)<input name="cover" type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"/><span className="subtle text-xs">JPEG, PNG or WebP · up to {Math.round(Number(import.meta.env.VITE_IMAGE_MAX_BYTES || 5242880) / 1048576)} MB</span></label><label>Category (optional)<input name="category" maxLength={100} placeholder="e.g. Worship"/></label><label>Lyrics (optional)<textarea name="lyrics" rows={6} maxLength={50000} placeholder="Preserve verses and chorus with line breaks…"/></label>{uploading && <p role="status" className="text-accent">{stage === 'audio' ? progress < 100 ? `Sending audio to the server… ${progress}%` : 'Audio sent. Waiting for Cloudinary to finish the upload…' : stage === 'artwork' ? 'Uploading artwork to Cloudinary…' : stage === 'song' ? 'Saving song details…' : 'Cleaning up unused uploads…'}</p>}<button className="btn" disabled={busy || !artistId}><UploadCloud size={18}/>{busy ? 'Please wait…' : audioSource === 'UPLOAD' ? 'Upload & publish song' : 'Add platform song'}</button><p className="subtle text-xs">Public songs are open to everyone. Members-only songs require an active membership in the selected church.</p></form></section></div>{error && <p className="error mt-6" role="alert">{error}</p>}{success && <div className="notice mt-6" role="status"><CheckCircle2 size={20}/>{success}{songId && <Link className="font-semibold underline" to={`/songs/${songId}`}>View song</Link>}</div>}</>;
}

function stageName(stage: 'audio' | 'artwork' | 'song') { return stage === 'audio' ? 'Audio upload' : stage === 'artwork' ? 'Artwork upload' : 'Saving song'; }
