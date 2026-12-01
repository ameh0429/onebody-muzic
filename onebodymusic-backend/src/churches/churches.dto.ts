import { Transform } from 'class-transformer';
import { IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';

export class CreateChurchDto {
  @Transform(({ value }) => typeof value === 'string' ? value.trim().replace(/\s+/gu, ' ') : value)
  @IsString() @MinLength(2) @MaxLength(160)
  name!: string;

  @IsOptional() @IsString() @MaxLength(2000)
  description?: string | null;

  @IsOptional() @IsUUID()
  logoAssetId?: string | null;
}

export interface ChurchResponseDto {
  id: string; name: string; slug: string; description: string | null; logoImageUrl: string | null; isArchived: boolean;
  songCount: number; memberCount: number; isMember: boolean;
}
