import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { MusicPlatform, SongAudioSource } from '../../database/models';

export class SongArtistDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;
  @ApiProperty({ example: 'Church Choir' })
  name!: string;
}
export class SongAlbumDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;
  @ApiProperty({ example: 'Songs of Praise' })
  title!: string;
  @ApiProperty({ type: Number, nullable: true, example: 2024 })
  releaseYear!: number | null;
}
export class SongResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;
  @ApiProperty({ format: 'uuid' })
  churchId!: string;
  @ApiProperty({ enum: ['PUBLIC', 'MEMBERS'] })
  visibility!: 'PUBLIC' | 'MEMBERS';
  @ApiProperty({ example: 'Amazing Grace' })
  title!: string;
  @ApiProperty({ format: 'uuid' })
  artistId!: string;
  @ApiProperty({ type: SongArtistDto })
  artist!: SongArtistDto;
  @ApiProperty({ type: [SongArtistDto], description: 'Featured artists in credit order.' })
  featuredArtists!: SongArtistDto[];
  @ApiProperty({ type: String, nullable: true, format: 'uuid' })
  albumId!: string | null;
  @ApiProperty({ type: SongAlbumDto, nullable: true })
  album!: SongAlbumDto | null;
  @ApiProperty({ type: String, nullable: true, example: 'Worship' })
  category!: string | null;
  @ApiProperty({ type: Number, nullable: true, example: 240 })
  durationSeconds!: number | null;
  @ApiProperty({ type: String, nullable: true })
  coverImageUrl!: string | null;
  @ApiProperty({ enum: SongAudioSource })
  audioSource!: SongAudioSource;
  @ApiPropertyOptional({ enum: MusicPlatform, nullable: true })
  externalProvider!: MusicPlatform | null;
  @ApiPropertyOptional({ type: String, nullable: true, format: 'uri', description: 'Validated provider share link. Playback is hosted by the provider.' })
  externalUrl!: string | null;
  @ApiProperty({ description: 'False for legacy songs that must be assigned a tracked audio asset before playback.' })
  hasAudioAsset!: boolean;
  @ApiProperty({ format: 'date-time' })
  createdAt!: string;
  @ApiProperty({ format: 'date-time' })
  updatedAt!: string;
}
export class SongDetailResponseDto extends SongResponseDto {
  @ApiProperty({ type: String, nullable: true, maxLength: 50000, example: 'Amazing grace, how sweet the sound\nThat saved a wretch like me', description: 'Plain text with original line breaks. Null when lyrics have not been provided.' })
  lyrics!: string | null;
}

export class SongsPageDto {
  @ApiProperty({ type: [SongResponseDto] })
  data!: SongResponseDto[];
  @ApiProperty({ example: 1 })
  page!: number;
  @ApiProperty({ example: 20 })
  limit!: number;
  @ApiProperty({ example: 45 })
  total!: number;
  @ApiProperty({ example: 3 })
  totalPages!: number;
}
