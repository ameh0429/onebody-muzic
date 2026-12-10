import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/sequelize';
import { Readable } from 'node:stream';
import { Sequelize } from 'sequelize-typescript';
import { ForeignKeyConstraintError, literal, Op, Transaction, UniqueConstraintError, WhereOptions } from 'sequelize';
import { Album, Artist, Church, ChurchMembership, ChurchMembershipRole, ChurchMembershipStatus, MediaAsset, MediaKind, MediaStatus, Role, Song, SongAudioSource, SongFeaturedArtist, SongVisibility, FEATURED_CREDITS_INCLUDE, featuredArtists } from '../database/models';
import { UserResponseDto } from '../auth/dto/user-response.dto';
import { MediaService } from '../media/media.service';
import { CloudinaryClient } from '../media/cloudinary.client';
import { AudioUpstream, CloudinaryAudioGateway } from '../media/cloudinary-audio.gateway';
import { CreateSongDto } from './dto/create-song.dto';
import { UpdateSongDto } from './dto/update-song.dto';
import { ListSongsDto } from './dto/list-songs.dto';
import { SongDetailResponseDto, SongResponseDto, SongsPageDto } from './dto/song-response.dto';
import { PlaybackTicketsService } from './playback-tickets.service';
import { PlaybackResponseDto } from './dto/playback.dto';
import { parseMusicLink } from './music-platform';

const INCLUDES = [{ model: Artist, as: 'artist', attributes: ['id', 'name'], required: true }, { model: Album, as: 'album', attributes: ['id', 'title', 'releaseYear'], required: false }, FEATURED_CREDITS_INCLUDE];

@Injectable()
export class SongsService {
  constructor(@InjectModel(Song) private readonly songs: typeof Song, @InjectModel(Artist) private readonly artists: typeof Artist, @InjectModel(Album) private readonly albums: typeof Album, @InjectModel(MediaAsset) private readonly assets: typeof MediaAsset, @InjectConnection() private readonly database: Sequelize, private readonly media: MediaService, private readonly cloudinary: CloudinaryClient, private readonly gateway: CloudinaryAudioGateway, private readonly tickets: PlaybackTicketsService) {}

  async create(dto: CreateSongDto, actor: UserResponseDto): Promise<SongDetailResponseDto> {
    return this.write(async (transaction) => {
      const church = dto.churchId ? await Church.findByPk(dto.churchId, { attributes: ['id', 'isArchived'], transaction }) : await Church.findOne({ where: { slug: 'onebodymusic' }, attributes: ['id', 'isArchived'], transaction });
      if (!church || church.isArchived) throw new NotFoundException('Church not found');
      await this.assertChurchAdmin(church.id, actor, transaction);
      await this.validateArtistAlbum(dto.artistId, dto.albumId ?? null, church.id, transaction);
      await this.validateFeatured(dto.artistId, dto.featuredArtistIds ?? [], church.id, transaction);
      const source = dto.audioSource ?? SongAudioSource.UPLOAD;
      if (source === SongAudioSource.UPLOAD && dto.durationSeconds !== undefined) throw new BadRequestException('Uploaded-song duration is read from its audio file');
      const external = source === SongAudioSource.PLATFORM ? parseMusicLink(dto.externalUrl ?? '') : null;
      const audio = source === SongAudioSource.UPLOAD ? await this.asset(dto.audioAssetId ?? '', MediaKind.AUDIO, actor.id, transaction) : null;
      if (audio) await this.assertUnusedAudio(audio, transaction);
      const cover = dto.coverAssetId ? await this.asset(dto.coverAssetId, MediaKind.IMAGE, actor.id, transaction) : null;
      const song = await this.songs.create({ title: dto.title, churchId: church.id, visibility: dto.visibility ?? SongVisibility.MEMBERS, artistId: dto.artistId, albumId: dto.albumId ?? null, category: dto.category ?? null, lyrics: dto.lyrics ?? null, audioSource: source, audioAssetId: audio?.id ?? null, audioPublicId: audio?.publicId ?? null, audioResourceType: audio?.resourceType ?? null, durationSeconds: audio ? this.duration(audio) : dto.durationSeconds ?? null, externalProvider: external?.provider ?? null, externalUrl: external?.url ?? null, externalId: external?.externalId ?? null, uploadedById: actor.id, coverAssetId: cover?.id ?? null, coverImagePublicId: cover?.publicId ?? null, coverImageUrl: cover ? this.cloudinary.imageUrl(cover) : null }, { transaction });
      if (dto.featuredArtistIds?.length) await this.replaceFeatured(song.id, dto.featuredArtistIds, transaction);
      return this.detailResponse(await this.required(song.id, transaction, false, true));
    });
  }

  async list(query: ListSongsDto, actor?: UserResponseDto): Promise<SongsPageDto> {
    const where: WhereOptions<Song> = {};
    if (query.churchId) where.churchId = query.churchId;
    if (query.artistId) where.artistId = query.artistId;
    if (query.featuredArtistId) where.id = { [Op.in]: literal(`(SELECT "songId" FROM "SongFeaturedArtist" WHERE "artistId" = ${this.database.escape(query.featuredArtistId)})`) };
    if (query.albumId) where.albumId = query.albumId;
    if (query.category) where.category = query.category;
    if (query.search) where.title = { [Op.iLike]: `%${query.search.replace(/[\\%_]/g, '\\$&')}%` };
    const readable = actor?.role === Role.SUPER_ADMIN ? undefined : actor
      ? `"Song"."churchId" IN (SELECT cm."churchId" FROM "ChurchMembership" cm WHERE cm."userId" = ${this.database.escape(actor.id)} AND cm.status = 'ACTIVE')`
      : `"Song"."visibility" = 'PUBLIC'`;
    const filters: WhereOptions<Song> = { [Op.and]: [where, literal(`"Song"."churchId" IN (SELECT id FROM "Church" WHERE NOT "isArchived")`), ...(readable ? [literal(readable)] : [])] };
    const { rows, count } = await this.songs.findAndCountAll({ where: filters, attributes: { exclude: ['lyrics'] }, include: INCLUDES, limit: query.limit, offset: (query.page - 1) * query.limit, order: [[query.sortBy, query.sortOrder], ['id', 'ASC']] });
    return { data: rows.map((song) => this.response(song)), page: query.page, limit: query.limit, total: count, totalPages: Math.ceil(count / query.limit) };
  }
  async findOne(id: string, actor?: UserResponseDto): Promise<SongDetailResponseDto> { const song = await this.required(id, undefined, false, true); await this.assertReadable(song, actor); return this.detailResponse(song); }

  async update(id: string, dto: UpdateSongDto, actor: UserResponseDto): Promise<SongDetailResponseDto> {
    if (Object.keys(dto).length === 0) throw new BadRequestException('Provide at least one song field');
    return this.write(async (transaction) => {
      const song = await this.required(id, transaction, true);
      await this.assertChurchAdmin(song.churchId, actor, transaction);
      if (dto.churchId !== undefined) await this.validateChurch(dto.churchId, transaction);
      const destinationChurchId = dto.churchId ?? song.churchId;
      if (destinationChurchId !== song.churchId) await this.assertChurchAdmin(destinationChurchId, actor, transaction);
      const artistId = dto.artistId ?? song.artistId;
      const albumId = dto.albumId === undefined ? song.albumId : dto.albumId;
      await this.validateArtistAlbum(artistId, albumId, destinationChurchId, transaction);
      if (dto.featuredArtistIds !== undefined || dto.artistId !== undefined) {
        const current = dto.featuredArtistIds ?? (await SongFeaturedArtist.findAll({ where: { songId: id }, transaction })).map(credit => credit.artistId);
        await this.validateFeatured(artistId, current, destinationChurchId, transaction);
      }
      const changes: Partial<Pick<Song, 'title' | 'churchId' | 'visibility' | 'artistId' | 'albumId' | 'category' | 'lyrics' | 'audioAssetId' | 'audioPublicId' | 'audioResourceType' | 'durationSeconds' | 'coverAssetId' | 'coverImageUrl' | 'coverImagePublicId' | 'audioSource' | 'externalProvider' | 'externalUrl' | 'externalId'>> = {};
      if (dto.title !== undefined) changes.title = dto.title;
      if (dto.churchId !== undefined) changes.churchId = dto.churchId;
      if (dto.visibility !== undefined) changes.visibility = dto.visibility;
      if (dto.artistId !== undefined) changes.artistId = dto.artistId;
      if (dto.albumId !== undefined) changes.albumId = dto.albumId;
      if (dto.category !== undefined) changes.category = dto.category;
      if (dto.lyrics !== undefined) changes.lyrics = dto.lyrics;
      const oldAudioId = song.audioAssetId; const oldCoverId = song.coverAssetId;
      const requestedSource = dto.audioSource ?? (dto.audioAssetId !== undefined ? SongAudioSource.UPLOAD : song.audioSource);
      if (requestedSource === SongAudioSource.PLATFORM) {
        if (dto.externalUrl !== undefined || song.audioSource !== SongAudioSource.PLATFORM) {
          const link = parseMusicLink(dto.externalUrl ?? '');
          Object.assign(changes, { externalProvider: link.provider, externalUrl: link.url, externalId: link.externalId });
        }
        const durationSeconds = dto.durationSeconds ?? (song.audioSource === SongAudioSource.PLATFORM && dto.externalUrl === undefined ? song.durationSeconds : null);
        Object.assign(changes, { audioSource: SongAudioSource.PLATFORM, audioAssetId: null, audioPublicId: null, audioResourceType: null, durationSeconds });
      } else {
        if (dto.durationSeconds !== undefined) throw new BadRequestException('Uploaded-song duration is read from its audio file');
        if (dto.audioAssetId !== undefined) {
          const audio = await this.asset(dto.audioAssetId, MediaKind.AUDIO, actor.id, transaction, oldAudioId);
          await this.assertUnusedAudio(audio, transaction, id);
          Object.assign(changes, { audioAssetId: audio.id, audioPublicId: audio.publicId, audioResourceType: audio.resourceType, durationSeconds: this.duration(audio) });
        } else if (song.audioSource === SongAudioSource.PLATFORM) {
          throw new BadRequestException('Choose an uploaded audio file when switching this song to Upload source');
        }
        Object.assign(changes, { audioSource: SongAudioSource.UPLOAD, externalProvider: null, externalUrl: null, externalId: null });
      }
      if (dto.coverAssetId !== undefined) {
        const cover = dto.coverAssetId ? await this.asset(dto.coverAssetId, MediaKind.IMAGE, actor.id, transaction, oldCoverId) : null;
        Object.assign(changes, { coverAssetId: cover?.id ?? null, coverImagePublicId: cover?.publicId ?? null, coverImageUrl: cover ? this.cloudinary.imageUrl(cover) : null });
      }
      await song.update(changes, { transaction });
      if (dto.featuredArtistIds !== undefined) await this.replaceFeatured(id, dto.featuredArtistIds, transaction);
      if (oldAudioId && 'audioAssetId' in changes && oldAudioId !== changes.audioAssetId) await this.media.scheduleUnreferenced(oldAudioId, transaction);
      if (oldCoverId && dto.coverAssetId !== undefined && oldCoverId !== changes.coverAssetId) await this.media.scheduleUnreferenced(oldCoverId, transaction);
      return this.detailResponse(await this.required(id, transaction, false, true));
    });
  }

  async remove(id: string, actor: UserResponseDto): Promise<void> {
    await this.write(async (transaction) => {
      const song = await this.required(id, transaction, true); await this.assertChurchAdmin(song.churchId, actor, transaction); await song.destroy({ transaction });
      if (song.audioAssetId) await this.media.scheduleUnreferenced(song.audioAssetId, transaction);
      if (song.coverAssetId) await this.media.scheduleUnreferenced(song.coverAssetId, transaction);
    });
  }

  async playback(id: string, actor?: UserResponseDto | string): Promise<PlaybackResponseDto> {
    const reader = typeof actor === 'string' ? ({ id: actor, role: Role.MEMBER, status: 'ACTIVE' } as UserResponseDto) : actor;
    const song = await this.required(id);
    await this.assertReadable(song, reader);
    await this.playbackAsset(id);
    if (!this.cloudinary.configured()) throw new ServiceUnavailableException('Audio delivery is not configured');
    return this.tickets.issue(reader?.id, id.toLowerCase());
  }

  async openStream(id: string, range: string | undefined, head: boolean, signal: AbortSignal, actor?: UserResponseDto, playbackSubject?: string): Promise<AudioUpstream> {
    const song = await this.required(id);
    await this.assertReadable(song, actor, playbackSubject === 'guest');
    const asset = await this.playbackAsset(id);
    if (!this.cloudinary.configured()) throw new ServiceUnavailableException('Audio delivery is not configured');
    if (range && (!/^bytes=(\d{0,15})-(\d{0,15})$/.test(range) || range === 'bytes=-')) throw new BadRequestException('Only one valid byte range is supported');
    if (range) {
      const [start, end] = range.slice(6).split('-');
      if ((start && Number(start) >= asset.bytes) || (start && end && Number(start) > Number(end)) || (!start && Number(end) === 0)) {
        return { stream: Readable.from([]), status: 416, contentType: asset.mimeType, contentLength: '0', contentRange: `bytes */${asset.bytes}`, acceptRanges: 'bytes' } as AudioUpstream;
      }
    }
    return this.gateway.open(asset, range, head, signal);
  }

  private async playbackAsset(id: string): Promise<MediaAsset> {
    const song = await this.required(id);
    if (!song.audioAssetId) throw new ConflictException(song.audioSource === SongAudioSource.PLATFORM ? 'This song is played in its music platform player' : 'Assign a tracked audio asset to this legacy song before playback');
    const asset = await this.assets.findByPk(song.audioAssetId);
    if (!asset || asset.status !== MediaStatus.READY || asset.kind !== MediaKind.AUDIO || asset.folder !== 'onebodymusic/audio' || asset.deliveryType !== 'authenticated' || asset.resourceType !== 'video' || asset.publicId !== song.audioPublicId || asset.resourceType !== song.audioResourceType) throw new ConflictException('Song audio is unavailable');
    return asset;
  }
  private async assertReadable(song: Song, actor?: UserResponseDto, guestTicket = false): Promise<void> {
    if (!await Church.findOne({ where: { id: song.churchId, isArchived: false }, attributes: ['id'] })) throw new NotFoundException('Song not found');
    if (actor?.role === Role.SUPER_ADMIN) return;
    if (!actor) { if (song.visibility === SongVisibility.MEMBERS) throw new NotFoundException('Song not found'); return; }
    if (actor.status !== 'ACTIVE') throw new NotFoundException('Song not found');
    const membership = await ChurchMembership.findOne({ where: { churchId: song.churchId, userId: actor.id, status: ChurchMembershipStatus.ACTIVE }, attributes: ['id'] });
    if (!membership) throw new NotFoundException('Song not found');
  }
  private async validateChurch(churchId: string, transaction: Transaction): Promise<void> {
    const church = await Church.findByPk(churchId, { attributes: ['id', 'isArchived'], transaction, lock: transaction.LOCK.KEY_SHARE });
    if (!church || church.isArchived) throw new NotFoundException('Church not found');
  }

  private async validateArtistAlbum(artistId: string, albumId: string | null, churchId: string, transaction: Transaction): Promise<void> {
    if (albumId) {
      const album = await this.albums.findOne({ where: { id: albumId, churchId }, transaction, lock: transaction.LOCK.SHARE });
      if (!album) throw new NotFoundException('Album not found');
      if (album.artistId.toLowerCase() !== artistId.toLowerCase()) throw new BadRequestException('Album must belong to the selected artist');
    }
    if (!await this.artists.findOne({ where: { id: artistId, churchId }, attributes: ['id'], transaction, lock: transaction.LOCK.KEY_SHARE })) throw new NotFoundException('Artist not found');
  }
  private async validateFeatured(mainId: string, ids: string[], churchId: string, transaction: Transaction): Promise<void> {
    if (!Array.isArray(ids) || ids.length > 20 || new Set(ids.map(id => id.toLowerCase())).size !== ids.length) throw new BadRequestException('Choose up to 20 distinct featured artists');
    if (ids.some(id => id.toLowerCase() === mainId.toLowerCase())) throw new BadRequestException('The main artist cannot also be a featured artist');
    for (const id of [...ids].sort()) {
      if (!await this.artists.findOne({ where: { id, churchId }, attributes: ['id'], transaction, lock: transaction.LOCK.KEY_SHARE })) throw new NotFoundException('Featured artist not found');
    }
  }
  private async assertChurchAdmin(churchId: string, actor: UserResponseDto, transaction: Transaction): Promise<void> {
    if (actor.role === Role.SUPER_ADMIN) return;
    const membership = await ChurchMembership.findOne({ where: { churchId, userId: actor.id, status: ChurchMembershipStatus.ACTIVE }, attributes: ['id', 'role'], transaction, lock: transaction.LOCK.SHARE });
    if (membership?.role !== ChurchMembershipRole.CHURCH_ADMIN) throw new ForbiddenException('Church administrator access is required');
  }
  private async replaceFeatured(songId: string, ids: string[], transaction: Transaction): Promise<void> {
    await SongFeaturedArtist.destroy({ where: { songId }, transaction });
    if (ids.length) await SongFeaturedArtist.bulkCreate(ids.map((artistId, position) => ({ songId, artistId, position })), { transaction });
  }
  private async asset(id: string, kind: MediaKind, actorId: string, transaction: Transaction, currentId?: string | null): Promise<MediaAsset> {
    const asset = await this.assets.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE });
    if (!asset) throw new NotFoundException('Media asset not found');
    if (asset.status !== MediaStatus.READY || asset.kind !== kind || asset.folder !== `onebodymusic/${kind === MediaKind.AUDIO ? 'audio' : 'songs'}` || (kind === MediaKind.AUDIO && (asset.resourceType !== 'video' || asset.deliveryType !== 'authenticated'))) throw new ConflictException('A ready, compatible media asset is required');
    if (asset.uploadedById !== actorId && asset.id !== currentId) throw new ForbiddenException('Only the uploader can attach an unused asset');
    return asset;
  }
  private async assertUnusedAudio(asset: MediaAsset, transaction: Transaction, currentId?: string): Promise<void> {
    if (await this.songs.findOne({ where: { audioPublicId: asset.publicId, audioResourceType: asset.resourceType, ...(currentId ? { id: { [Op.ne]: currentId } } : {}) }, attributes: ['id'], transaction })) throw new ConflictException('Audio asset already belongs to another song');
  }
  private duration(asset: MediaAsset): number | null {
    if (asset.duration === null) return null;
    if (!Number.isFinite(asset.duration) || asset.duration < 0 || asset.duration > 2147483647) throw new ConflictException('Invalid audio duration metadata');
    return Math.ceil(asset.duration);
  }
  private async required(id: string, transaction?: Transaction, lock = false, details = false): Promise<Song> {
    const song = await this.songs.findByPk(id, { transaction, ...(details ? { include: INCLUDES } : { attributes: { exclude: ['lyrics'] } }), ...(lock && transaction ? { lock: transaction.LOCK.UPDATE } : {}) });
    if (!song) throw new NotFoundException('Song not found'); return song;
  }
  private async write<T>(work: (transaction: Transaction) => Promise<T>): Promise<T> {
    try {
      return await this.database.transaction({ isolationLevel: Transaction.ISOLATION_LEVELS.READ_COMMITTED }, async (transaction) => {
        await this.database.query('SELECT pg_advisory_xact_lock(172932, 3)', { transaction });
        return work(transaction);
      });
    } catch (error: unknown) {
      if (error instanceof UniqueConstraintError) throw new ConflictException('Audio asset already belongs to a song');
      if (error instanceof ForeignKeyConstraintError) throw new ConflictException('Song is referenced by a playlist or another related record');
      throw error;
    }
  }
  private detailResponse(song: Song): SongDetailResponseDto { return { ...this.response(song), lyrics: song.lyrics ?? null }; }

  private response(song: Song): SongResponseDto {
    return { id: song.id, churchId: song.churchId, visibility: song.visibility, title: song.title, artistId: song.artistId, artist: { id: song.artist.id, name: song.artist.name }, featuredArtists: featuredArtists(song), albumId: song.albumId, album: song.album ? { id: song.album.id, title: song.album.title, releaseYear: song.album.releaseYear } : null, category: song.category, durationSeconds: song.durationSeconds, coverImageUrl: song.coverImageUrl, audioSource: song.audioSource, externalProvider: song.externalProvider, externalUrl: song.externalUrl, hasAudioAsset: Boolean(song.audioAssetId), createdAt: song.createdAt.toISOString(), updatedAt: song.updatedAt.toISOString() };
  }
}
