export type Role = 'SUPER_ADMIN' | 'MEMBER';
export interface User { profileImageUrl?: string | null; isChurchAdmin?: boolean; id: string; name: string; email: string; role: Role; status: 'PENDING' | 'ACTIVE' | 'SUSPENDED' }
export interface Page<T> { data: T[]; page: number; limit: number; total: number; totalPages: number }
export interface Artist { id: string; churchId: string; name: string; biography: string | null; imageUrl: string | null; albumCount: number; songCount: number }
export interface ArtistCredit { id: string; name: string }
export interface Song { featuredArtists: ArtistCredit[]; id: string; churchId: string; visibility: 'PUBLIC' | 'MEMBERS'; title: string; artistId: string; artist: { id: string; name: string }; albumId: string | null; album: { id: string; title: string } | null; category: string | null; durationSeconds: number | null; coverImageUrl: string | null; hasAudioAsset: boolean; audioSource: 'UPLOAD' | 'PLATFORM'; externalProvider: 'YOUTUBE' | 'SPOTIFY' | 'AUDIOMACK' | null; externalUrl: string | null; lyrics?: string | null }
export interface Church { id: string; name: string; slug: string; description: string | null; logoImageUrl: string | null; isArchived: boolean; songCount: number; memberCount: number; isMember: boolean }
export interface Album { id: string; churchId: string; title: string; artistId: string; artist: { id: string; name: string }; releaseYear: number; coverImageUrl: string | null; songCount: number; songs?: Pick<Song, 'id' | 'title' | 'durationSeconds' | 'coverImageUrl' | 'featuredArtists'>[] }
export interface Playlist { id: string; title: string; description: string | null; type: 'PERSONAL' | 'REHEARSAL'; publicationStatus: 'DRAFT' | 'PUBLISHED'; churchId: string | null; createdById: string; songCount: number; songs?: { songId: string; position: number; song: { id: string; title: string; artistName: string; featuredArtists: ArtistCredit[] } }[] }
export interface Rehearsal { id: string; title: string; description: string | null; scheduledAt: string; playlistId: string; playlist: Playlist }
export interface MediaAsset { id: string; status: string }
