import { Transform } from 'class-transformer';
import { ArrayMaxSize, ArrayUnique, IsArray, ValidateIf, IsOptional, IsString, IsUUID, Matches, MaxLength, MinLength, IsEnum, IsUrl, IsInt, Min, Max } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { SongAudioSource, SongVisibility } from '../../database/models';

export class CreateSongDto {
  @ApiPropertyOptional({ enum: SongAudioSource, default: SongAudioSource.UPLOAD, description: 'UPLOAD stores a file; PLATFORM uses an approved provider embed.' })
  @IsOptional()
  @IsEnum(SongAudioSource)
  audioSource?: SongAudioSource;

  @ApiPropertyOptional({ type: Number, minimum: 1, maximum: 86400, description: 'Platform duration in whole seconds. Uploaded-song duration is read from its audio asset.' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(86400)
  durationSeconds?: number;

  @ApiPropertyOptional({ format: 'uri', description: 'Public track or video URL from YouTube, Spotify, or Audiomack. Required for PLATFORM source.' })
  @ValidateIf((object: CreateSongDto) => object.audioSource === SongAudioSource.PLATFORM)
  @IsUrl({ protocols: ['https'], require_protocol: true })
  externalUrl?: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Church whose library will contain the song. Omit for the legacy OnebodyMusic church.' })
  @IsOptional()
  @IsUUID()
  churchId?: string;

  @ApiPropertyOptional({ enum: SongVisibility, default: SongVisibility.MEMBERS, description: 'PUBLIC is available to visitors; MEMBERS requires an active church membership.' })
  @IsOptional()
  @IsString()
  @Matches(/^(PUBLIC|MEMBERS)$/u)
  visibility?: SongVisibility;

  @ApiProperty({ example: 'Amazing Grace', minLength: 1, maxLength: 200 })
  @Transform(({ value }: { value: unknown }) => {
    if (typeof value !== 'string') return value;
    const normalized = value.trim().replace(/\s+/gu, ' ');
    return normalized ? normalized.charAt(0).toLocaleUpperCase() + normalized.slice(1) : normalized;
  })
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  title!: string;
  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 50000, example: 'Amazing grace, how sweet the sound\nThat saved a wretch like me', description: 'Plain text. Line breaks and whitespace are preserved. Omit or use null for no lyrics.' })
  @IsOptional()
  @IsString()
  @MaxLength(50000)
  @Matches(/^[^\u0000]*$/u, { message: 'lyrics must not contain null characters' })
  lyrics?: string | null;

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  artistId!: string;
  @ApiPropertyOptional({ type: [String], format: 'uuid', maxItems: 20, description: 'Featured artist IDs in credit order. Omit to preserve existing credits on update; [] clears them.' })
  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsArray()
  @ArrayMaxSize(20)
  @ArrayUnique((id: unknown) => typeof id === 'string' ? id.toLowerCase() : id)
  @IsUUID(undefined, { each: true })
  featuredArtistIds?: string[];
  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  @IsOptional()
  @IsUUID()
  albumId?: string | null;
  @ApiPropertyOptional({ example: 'Worship', nullable: true, maxLength: 100 })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => typeof value === 'string' ? value.trim().replace(/\s+/gu, ' ') : value)
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  category?: string | null;
  @ApiPropertyOptional({ format: 'uuid', description: 'READY authenticated audio MediaAsset. Required for UPLOAD source.' })
  @ValidateIf((object: CreateSongDto) => object.audioSource !== SongAudioSource.PLATFORM)
  @IsUUID()
  audioAssetId?: string;
  @ApiPropertyOptional({ format: 'uuid', nullable: true, description: 'Optional READY image MediaAsset in onebodymusic/songs.' })
  @IsOptional()
  @IsUUID()
  coverAssetId?: string | null;
}
