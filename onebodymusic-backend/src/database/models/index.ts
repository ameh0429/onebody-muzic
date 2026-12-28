import { CreationOptional, InferAttributes, InferCreationAttributes, NonAttribute, literal } from 'sequelize';
import { AllowNull, BelongsTo, Column, DataType, Default, DefaultScope, ForeignKey, HasMany, Model, PrimaryKey, Table } from 'sequelize-typescript';

export enum Role { SUPER_ADMIN = 'SUPER_ADMIN', MEMBER = 'MEMBER' }
export enum UserStatus { PENDING = 'PENDING', ACTIVE = 'ACTIVE', SUSPENDED = 'SUSPENDED' }
export enum PlaylistPublicationStatus { DRAFT = 'DRAFT', PUBLISHED = 'PUBLISHED' }
export enum PlaylistType { PERSONAL = 'PERSONAL', REHEARSAL = 'REHEARSAL' }
export enum SongVisibility { PUBLIC = 'PUBLIC', MEMBERS = 'MEMBERS' }
export enum SongAudioSource { UPLOAD = 'UPLOAD', PLATFORM = 'PLATFORM' }
export enum MusicPlatform { YOUTUBE = 'YOUTUBE', SPOTIFY = 'SPOTIFY', AUDIOMACK = 'AUDIOMACK' }
export enum ChurchMembershipStatus { ACTIVE = 'ACTIVE', SUSPENDED = 'SUSPENDED' }
export enum ChurchMembershipRole { MEMBER = 'MEMBER', CHURCH_ADMIN = 'CHURCH_ADMIN' }

@Table({ tableName: 'Church', timestamps: true, indexes: [{ name: 'Church_slug_key', fields: ['slug'], unique: true }] })
export class Church extends Model<InferAttributes<Church>, InferCreationAttributes<Church>> {
  @PrimaryKey @Default(literal('gen_random_uuid()')) @Column(DataType.UUID)
  declare id: CreationOptional<string>;
  @AllowNull(false) @Column(DataType.TEXT) declare name: string;
  @AllowNull(false) @Column(DataType.TEXT) declare slug: string;
  @AllowNull(true) @Column(DataType.TEXT) declare description: string | null;
  @AllowNull(true) @Column(DataType.UUID) declare logoAssetId: string | null;
  @AllowNull(true) @Column(DataType.TEXT) declare logoImageUrl: string | null;
  @AllowNull(false) @Default(false) @Column(DataType.BOOLEAN) declare isArchived: CreationOptional<boolean>;
  @Column(DataType.DATE(3)) declare createdAt: CreationOptional<Date>;
  @Column(DataType.DATE(3)) declare updatedAt: CreationOptional<Date>;
  @HasMany(() => Song, 'churchId') declare songs: NonAttribute<Song[]>;
  @HasMany(() => Playlist, 'churchId') declare playlists: NonAttribute<Playlist[]>;
  @HasMany(() => ChurchMembership, 'churchId') declare memberships: NonAttribute<ChurchMembership[]>;
}

@DefaultScope(() => ({ attributes: { exclude: ['passwordHash'] } }))
@Table({ tableName: 'User', timestamps: true, indexes: [{ name: 'User_email_key', fields: ['email'], unique: true }, { name: 'User_role_status_idx', fields: ['role', 'status'], unique: false }, { name: 'User_status_createdAt_idx', fields: ['status', 'createdAt'], unique: false }] })
export class User extends Model<InferAttributes<User>, InferCreationAttributes<User>> {
  @PrimaryKey
  @Default(literal('gen_random_uuid()'))
  @Column(DataType.UUID)
  declare id: CreationOptional<string>;

  @AllowNull(false)
  @Column(DataType.TEXT)
  declare name: string;

  @AllowNull(false)
  @Column(DataType.TEXT)
  declare email: string;

  @AllowNull(false)
  @Column(DataType.TEXT)
  declare passwordHash: string;

  @AllowNull(false)
  @Default(Role.MEMBER)
  @Column(DataType.ENUM(...Object.values(Role)))
  declare role: CreationOptional<Role>;

  @AllowNull(false)
  @Default(UserStatus.PENDING)
  @Column(DataType.ENUM(...Object.values(UserStatus)))
  declare status: CreationOptional<UserStatus>;

  @Column(DataType.DATE(3))
  declare createdAt: CreationOptional<Date>;

  @Column(DataType.DATE(3))
  declare updatedAt: CreationOptional<Date>;

  @AllowNull(true)
  @Column(DataType.TEXT)
  declare profileImageUrl: string | null;

  @AllowNull(true)
  @Column(DataType.UUID)
  declare profileImageAssetId: string | null;

  @HasMany(() => Song, 'uploadedById')
  declare uploadedSongs: NonAttribute<Song[]>;

  @HasMany(() => Playlist, 'createdById')
  declare playlists: NonAttribute<Playlist[]>;

  @HasMany(() => Rehearsal, 'createdById')
  declare rehearsals: NonAttribute<Rehearsal[]>;

  @HasMany(() => ChurchMembership, 'userId')
  declare churchMemberships: NonAttribute<ChurchMembership[]>;

  // Also redact create/unscoped results when serialized; never expose hashes in JSON.
  override toJSON<T extends object = InferAttributes<User>>(): T {
    const values: Record<string, unknown> = { ...this.get({ plain: true }) };
    delete values.passwordHash;
    return values as T;
  }
}

@Table({ tableName: 'ChurchMembership', timestamps: true, indexes: [{ name: 'ChurchMembership_churchId_userId_key', fields: ['churchId', 'userId'], unique: true }, { name: 'ChurchMembership_userId_status_idx', fields: ['userId', 'status'] }] })
export class ChurchMembership extends Model<InferAttributes<ChurchMembership>, InferCreationAttributes<ChurchMembership>> {
  @PrimaryKey @Default(literal('gen_random_uuid()')) @Column(DataType.UUID)
  declare id: CreationOptional<string>;
  @ForeignKey(() => Church) @AllowNull(false) @Column(DataType.UUID) declare churchId: string;
  @ForeignKey(() => User) @AllowNull(false) @Column(DataType.UUID) declare userId: string;
  @AllowNull(false) @Default(ChurchMembershipStatus.ACTIVE) @Column(DataType.TEXT) declare status: CreationOptional<ChurchMembershipStatus>;
  @AllowNull(false) @Default(ChurchMembershipRole.MEMBER) @Column(DataType.TEXT) declare role: CreationOptional<ChurchMembershipRole>;
  @Column(DataType.DATE(3)) declare createdAt: CreationOptional<Date>;
  @Column(DataType.DATE(3)) declare updatedAt: CreationOptional<Date>;
  @BelongsTo(() => Church, { foreignKey: 'churchId', onDelete: 'CASCADE', onUpdate: 'CASCADE' }) declare church: NonAttribute<Church>;
  @BelongsTo(() => User, { foreignKey: 'userId', onDelete: 'CASCADE', onUpdate: 'CASCADE' }) declare user: NonAttribute<User>;
}

@Table({ tableName: 'Artist', timestamps: true, indexes: [{ name: 'Artist_name_idx', fields: ['name'], unique: false }, { name: 'Artist_churchId_idx', fields: ['churchId'], unique: false }] })
export class Artist extends Model<InferAttributes<Artist>, InferCreationAttributes<Artist>> {
  @PrimaryKey
  @Default(literal('gen_random_uuid()'))
  @Column(DataType.UUID)
  declare id: CreationOptional<string>;

  @ForeignKey(() => Church)
  @AllowNull(false)
  @Column(DataType.UUID)
  declare churchId: string;

  @AllowNull(false)
  @Column(DataType.TEXT)
  declare name: string;

  @AllowNull(true)
  @Column(DataType.TEXT)
  declare biography: string | null;

  @AllowNull(true)
  @Column(DataType.TEXT)
  declare imageUrl: string | null;

  @AllowNull(true)
  @Column(DataType.TEXT)
  declare imagePublicId: string | null;

  @Column(DataType.DATE(3))
  declare createdAt: CreationOptional<Date>;

  @Column(DataType.DATE(3))
  declare updatedAt: CreationOptional<Date>;

  @HasMany(() => Album, 'artistId')
  declare albums: NonAttribute<Album[]>;

  @HasMany(() => Song, 'artistId')
  declare songs: NonAttribute<Song[]>;
}

@Table({ tableName: 'Album', timestamps: true, indexes: [{ name: 'Album_artistId_releaseYear_idx', fields: ['artistId', 'releaseYear'], unique: false }, { name: 'Album_title_idx', fields: ['title'], unique: false }, { name: 'Album_churchId_idx', fields: ['churchId'], unique: false }] })
export class Album extends Model<InferAttributes<Album>, InferCreationAttributes<Album>> {
  @PrimaryKey
  @Default(literal('gen_random_uuid()'))
  @Column(DataType.UUID)
  declare id: CreationOptional<string>;

  @ForeignKey(() => Church)
  @AllowNull(false)
  @Column(DataType.UUID)
  declare churchId: string;

  @AllowNull(false)
  @Column(DataType.TEXT)
  declare title: string;

  @ForeignKey(() => Artist)
  @AllowNull(false)
  @Column(DataType.UUID)
  declare artistId: string;

  @AllowNull(true)
  @Column(DataType.TEXT)
  declare coverImageUrl: string | null;

  @AllowNull(true)
  @Column(DataType.TEXT)
  declare coverImagePublicId: string | null;

  @AllowNull(true)
  @Column(DataType.INTEGER)
  declare releaseYear: number | null;

  @Column(DataType.DATE(3))
  declare createdAt: CreationOptional<Date>;

  @Column(DataType.DATE(3))
  declare updatedAt: CreationOptional<Date>;

  @BelongsTo(() => Artist, { foreignKey: 'artistId', onDelete: 'RESTRICT', onUpdate: 'CASCADE' })
  declare artist: NonAttribute<Artist>;

  @HasMany(() => Song, 'albumId')
  declare songs: NonAttribute<Song[]>;
}

@Table({ tableName: 'Song', timestamps: true, indexes: [{ name: 'Song_artistId_idx', fields: ['artistId'], unique: false }, { name: 'Song_albumId_idx', fields: ['albumId'], unique: false }, { name: 'Song_uploadedById_idx', fields: ['uploadedById'], unique: false }, { name: 'Song_category_createdAt_idx', fields: ['category', 'createdAt'], unique: false }, { name: 'Song_title_idx', fields: ['title'], unique: false }, { name: 'Song_createdAt_idx', fields: ['createdAt'], unique: false }] })
export class Song extends Model<InferAttributes<Song>, InferCreationAttributes<Song>> {
  @PrimaryKey
  @Default(literal('gen_random_uuid()'))
  @Column(DataType.UUID)
  declare id: CreationOptional<string>;

  @ForeignKey(() => Church)
  @AllowNull(false)
  @Column(DataType.UUID)
  declare churchId: CreationOptional<string>;

  @AllowNull(false)
  @Default(SongVisibility.MEMBERS)
  @Column(DataType.TEXT)
  declare visibility: CreationOptional<SongVisibility>;

  @AllowNull(false)
  @Column(DataType.TEXT)
  declare title: string;

  @ForeignKey(() => Artist)
  @AllowNull(false)
  @Column(DataType.UUID)
  declare artistId: string;

  @ForeignKey(() => Album)
  @AllowNull(true)
  @Column(DataType.UUID)
  declare albumId: string | null;

  @AllowNull(true)
  @Column(DataType.TEXT)
  declare category: string | null;

  @AllowNull(true)
  @Column(DataType.INTEGER)
  declare durationSeconds: number | null;

  @AllowNull(false)
  @Default(SongAudioSource.UPLOAD)
  @Column(DataType.TEXT)
  declare audioSource: CreationOptional<SongAudioSource>;

  @AllowNull(true)
  @Column(DataType.TEXT)
  declare externalProvider: MusicPlatform | null;

  @AllowNull(true)
  @Column(DataType.TEXT)
  declare externalUrl: string | null;

  @AllowNull(true)
  @Column(DataType.TEXT)
  declare externalId: string | null;

  @AllowNull(true)
  @Column(DataType.TEXT)
  declare audioPublicId: string | null;

  @AllowNull(true)
  @Column(DataType.TEXT)
  declare audioResourceType: string | null;

  @AllowNull(true)
  @Column(DataType.TEXT)
  declare coverImageUrl: string | null;

  @AllowNull(true)
  @Column(DataType.TEXT)
  declare coverImagePublicId: string | null;

  @ForeignKey(() => User)
  @AllowNull(false)
  @Column(DataType.UUID)
  declare uploadedById: string;

  @AllowNull(true)
  @Column(DataType.TEXT)
  declare lyrics: string | null;

  @ForeignKey(() => MediaAsset)
  @AllowNull(true)
  @Column(DataType.UUID)
  declare audioAssetId: string | null;

  @ForeignKey(() => MediaAsset)
  @AllowNull(true)
  @Column(DataType.UUID)
  declare coverAssetId: string | null;

  @Column(DataType.DATE(3))
  declare createdAt: CreationOptional<Date>;

  @Column(DataType.DATE(3))
  declare updatedAt: CreationOptional<Date>;

  @BelongsTo(() => Artist, { foreignKey: 'artistId', onDelete: 'RESTRICT', onUpdate: 'CASCADE' })
  declare artist: NonAttribute<Artist>;

  @BelongsTo(() => Album, { foreignKey: 'albumId', onDelete: 'RESTRICT', onUpdate: 'CASCADE' })
  declare album: NonAttribute<Album | null>;

  @BelongsTo(() => User, { foreignKey: 'uploadedById', onDelete: 'RESTRICT', onUpdate: 'CASCADE' })
  declare uploadedBy: NonAttribute<User>;

  @BelongsTo(() => Church, { foreignKey: 'churchId', onDelete: 'RESTRICT', onUpdate: 'CASCADE' })
  declare church: NonAttribute<Church>;

  @HasMany(() => SongFeaturedArtist, 'songId')
  declare featuredCredits: NonAttribute<SongFeaturedArtist[]>;

  @HasMany(() => PlaylistSong, 'songId')
  declare playlistSongs: NonAttribute<PlaylistSong[]>;
}

@Table({ tableName: 'Playlist', timestamps: true, indexes: [{ name: 'Playlist_createdById_type_idx', fields: ['createdById', 'type'], unique: false }, { name: 'Playlist_type_createdAt_idx', fields: ['type', 'createdAt'], unique: false }, { name: 'Playlist_churchId_type_createdAt_idx', fields: ['churchId', 'type', 'createdAt'], unique: false }] })
export class Playlist extends Model<InferAttributes<Playlist>, InferCreationAttributes<Playlist>> {
  @PrimaryKey
  @Default(literal('gen_random_uuid()'))
  @Column(DataType.UUID)
  declare id: CreationOptional<string>;

  @AllowNull(false)
  @Column(DataType.TEXT)
  declare title: string;

  @AllowNull(true)
  @Column(DataType.TEXT)
  declare description: string | null;

  @AllowNull(false)
  @Default(PlaylistType.PERSONAL)
  @Column(DataType.ENUM(...Object.values(PlaylistType)))
  declare type: CreationOptional<PlaylistType>;

  @AllowNull(false)
  @Default(PlaylistPublicationStatus.DRAFT)
  @Column(DataType.ENUM(...Object.values(PlaylistPublicationStatus)))
  declare publicationStatus: CreationOptional<PlaylistPublicationStatus>;

  @ForeignKey(() => Church)
  @AllowNull(true)
  @Column(DataType.UUID)
  declare churchId: string | null;

  @ForeignKey(() => User)
  @AllowNull(false)
  @Column(DataType.UUID)
  declare createdById: string;

  @BelongsTo(() => Church, { foreignKey: 'churchId', onDelete: 'RESTRICT', onUpdate: 'CASCADE' })
  declare church: NonAttribute<Church | null>;

  @Column(DataType.DATE(3))
  declare createdAt: CreationOptional<Date>;

  @Column(DataType.DATE(3))
  declare updatedAt: CreationOptional<Date>;

  @BelongsTo(() => User, { foreignKey: 'createdById', onDelete: 'RESTRICT', onUpdate: 'CASCADE' })
  declare createdBy: NonAttribute<User>;

  @HasMany(() => PlaylistSong, 'playlistId')
  declare songs: NonAttribute<PlaylistSong[]>;

  @HasMany(() => Rehearsal, 'playlistId')
  declare rehearsals: NonAttribute<Rehearsal[]>;
}

@Table({ tableName: 'PlaylistSong', timestamps: true, updatedAt: false, indexes: [{ name: 'PlaylistSong_playlistId_songId_key', fields: ['playlistId', 'songId'], unique: true }, { name: 'PlaylistSong_playlistId_position_key', fields: ['playlistId', 'position'], unique: true }, { name: 'PlaylistSong_songId_idx', fields: ['songId'], unique: false }] })
export class PlaylistSong extends Model<InferAttributes<PlaylistSong>, InferCreationAttributes<PlaylistSong>> {
  @PrimaryKey
  @Default(literal('gen_random_uuid()'))
  @Column(DataType.UUID)
  declare id: CreationOptional<string>;

  @ForeignKey(() => Playlist)
  @AllowNull(false)
  @Column(DataType.UUID)
  declare playlistId: string;

  @ForeignKey(() => Song)
  @AllowNull(false)
  @Column(DataType.UUID)
  declare songId: string;

  @AllowNull(false)
  @Column(DataType.INTEGER)
  declare position: number;

  @Column(DataType.DATE(3))
  declare createdAt: CreationOptional<Date>;

  @BelongsTo(() => Playlist, { foreignKey: 'playlistId', onDelete: 'CASCADE', onUpdate: 'CASCADE' })
  declare playlist: NonAttribute<Playlist>;

  @BelongsTo(() => Song, { foreignKey: 'songId', onDelete: 'RESTRICT', onUpdate: 'CASCADE' })
  declare song: NonAttribute<Song>;
}

@Table({ tableName: 'Rehearsal', timestamps: true, indexes: [{ name: 'Rehearsal_playlistId_idx', fields: ['playlistId'], unique: false }, { name: 'Rehearsal_createdById_scheduledAt_idx', fields: ['createdById', 'scheduledAt'], unique: false }, { name: 'Rehearsal_scheduledAt_idx', fields: ['scheduledAt'], unique: false }] })
export class Rehearsal extends Model<InferAttributes<Rehearsal>, InferCreationAttributes<Rehearsal>> {
  @PrimaryKey
  @Default(literal('gen_random_uuid()'))
  @Column(DataType.UUID)
  declare id: CreationOptional<string>;

  @AllowNull(false)
  @Column(DataType.TEXT)
  declare title: string;

  @AllowNull(true)
  @Column(DataType.TEXT)
  declare description: string | null;

  @AllowNull(false)
  @Column(DataType.DATE(3))
  declare scheduledAt: Date;

  @ForeignKey(() => Playlist)
  @AllowNull(false)
  @Column(DataType.UUID)
  declare playlistId: string;

  @ForeignKey(() => User)
  @AllowNull(false)
  @Column(DataType.UUID)
  declare createdById: string;

  @Column(DataType.DATE(3))
  declare createdAt: CreationOptional<Date>;

  @Column(DataType.DATE(3))
  declare updatedAt: CreationOptional<Date>;

  @BelongsTo(() => Playlist, { foreignKey: 'playlistId', onDelete: 'RESTRICT', onUpdate: 'CASCADE' })
  declare playlist: NonAttribute<Playlist>;

  @BelongsTo(() => User, { foreignKey: 'createdById', onDelete: 'RESTRICT', onUpdate: 'CASCADE' })
  declare createdBy: NonAttribute<User>;
}

export enum MediaKind { AUDIO = 'AUDIO', IMAGE = 'IMAGE' }
export enum MediaStatus { UPLOADING = 'UPLOADING', READY = 'READY', CLEANUP_PENDING = 'CLEANUP_PENDING', DELETED = 'DELETED' }

@Table({ tableName: 'MediaAsset', timestamps: true, indexes: [
  { name: 'MediaAsset_publicId_key', fields: ['publicId'], unique: true },
  { name: 'MediaAsset_status_updatedAt_idx', fields: ['status', 'updatedAt'] },
  { name: 'MediaAsset_uploadedById_idx', fields: ['uploadedById'] },
] })
export class MediaAsset extends Model<InferAttributes<MediaAsset>, InferCreationAttributes<MediaAsset>> {
  @PrimaryKey
  @Default(literal('gen_random_uuid()'))
  @Column(DataType.UUID)
  declare id: CreationOptional<string>;
  @AllowNull(false)
  @Column(DataType.ENUM(...Object.values(MediaKind)))
  declare kind: MediaKind;
  @AllowNull(false)
  @Default(MediaStatus.UPLOADING)
  @Column(DataType.ENUM(...Object.values(MediaStatus)))
  declare status: CreationOptional<MediaStatus>;
  @AllowNull(false)
  @Column(DataType.TEXT)
  declare folder: string;
  @AllowNull(false)
  @Column(DataType.TEXT)
  declare publicId: string;
  @AllowNull(false)
  @Column(DataType.TEXT)
  declare resourceType: 'video' | 'image';
  @AllowNull(false)
  @Column(DataType.TEXT)
  declare deliveryType: 'authenticated' | 'upload';
  @AllowNull(false)
  @Column(DataType.TEXT)
  declare format: string;
  @AllowNull(false)
  @Column(DataType.TEXT)
  declare mimeType: string;
  @AllowNull(false)
  @Column(DataType.INTEGER)
  declare bytes: number;
  @AllowNull(true)
  @Column(DataType.DOUBLE)
  declare duration: number | null;
  @AllowNull(true)
  @Column(DataType.INTEGER)
  declare width: number | null;
  @AllowNull(true)
  @Column(DataType.INTEGER)
  declare height: number | null;
  @ForeignKey(() => User)
  @AllowNull(false)
  @Column(DataType.UUID)
  declare uploadedById: string;
  @Column(DataType.DATE(3))
  declare createdAt: CreationOptional<Date>;
  @Column(DataType.DATE(3))
  declare updatedAt: CreationOptional<Date>;
  @BelongsTo(() => User, { foreignKey: 'uploadedById', onDelete: 'RESTRICT' })
  declare uploadedBy: NonAttribute<User>;
}

@Table({ tableName: 'SongFeaturedArtist', timestamps: false })
export class SongFeaturedArtist extends Model<InferAttributes<SongFeaturedArtist>, InferCreationAttributes<SongFeaturedArtist>> {
  @PrimaryKey
  @ForeignKey(() => Song)
  @Column(DataType.UUID)
  declare songId: string;
  @PrimaryKey
  @ForeignKey(() => Artist)
  @Column(DataType.UUID)
  declare artistId: string;
  @AllowNull(false)
  @Column(DataType.INTEGER)
  declare position: number;
  @BelongsTo(() => Artist, { foreignKey: 'artistId', onDelete: 'RESTRICT' })
  declare artist: NonAttribute<Artist>;
  @BelongsTo(() => Song, { foreignKey: 'songId', onDelete: 'CASCADE' })
  declare song: NonAttribute<Song>;
}

export const FEATURED_CREDITS_INCLUDE = { model: SongFeaturedArtist, as: 'featuredCredits', separate: true, order: [['position', 'ASC']] as [string, string][], include: [{ model: Artist, as: 'artist', attributes: ['id', 'name'] }] };
export function featuredArtists(song: Song): { id: string; name: string }[] {
  return (song.featuredCredits ?? []).map(credit => ({ id: credit.artist.id, name: credit.artist.name }));
}

export const DATABASE_MODELS = [Church, User, ChurchMembership, Artist, Album, Song, Playlist, PlaylistSong, Rehearsal, MediaAsset, SongFeaturedArtist];
