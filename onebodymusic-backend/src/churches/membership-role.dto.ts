import { ApiProperty } from '@nestjs/swagger';
import { IsEnum } from 'class-validator';
import { ChurchMembershipRole } from '../database/models';

export class MembershipRoleDto {
  @ApiProperty({ enum: ChurchMembershipRole })
  @IsEnum(ChurchMembershipRole)
  role!: ChurchMembershipRole;
}
