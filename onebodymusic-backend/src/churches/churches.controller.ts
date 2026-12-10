import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { UserResponseDto } from '../auth/dto/user-response.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../auth/guards/optional-jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Role } from '../database/models';
import { CreateChurchDto } from './churches.dto';
import { MembershipRoleDto } from './membership-role.dto';
import { ChurchMemberDto, ChurchesService } from './churches.service';

type MaybeAuthenticatedRequest = Request & { user?: UserResponseDto };
@ApiTags('Churches')
@Controller({ path: 'churches', version: '1' })
export class ChurchesController {
  constructor(private readonly churches: ChurchesService) {}

  @Get()
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({ summary: 'List churches available for public browsing' })
  list(@Req() request: MaybeAuthenticatedRequest) { return this.churches.list(request.user?.id); }

  @Get('managed')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List churches the signed-in user administers' })
  listManaged(@CurrentUser() user: UserResponseDto) { return this.churches.listManaged(user.id); }

  @Get('admin')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.SUPER_ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List active and archived churches for administrators (ADMIN)' })
  listAdmin() { return this.churches.listAll(); }

  @Get(':id/members')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.SUPER_ADMIN)
  @ApiBearerAuth()
  listMembers(@Param('id', new ParseUUIDPipe()) id: string): Promise<ChurchMemberDto[]> { return this.churches.listMembers(id); }

  @Patch(':id/members/:userId/role')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.SUPER_ADMIN)
  @ApiBearerAuth()
  updateMembershipRole(@Param('id', new ParseUUIDPipe()) id: string, @Param('userId', new ParseUUIDPipe()) userId: string, @Body() dto: MembershipRoleDto) { return this.churches.updateMembershipRole(id, userId, dto.role); }

  @Get(':slug')
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({ summary: 'Get a church public profile' })
  findOne(@Param('slug') slug: string, @Req() request: MaybeAuthenticatedRequest) { return this.churches.findOne(slug, request.user?.id); }

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.SUPER_ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create a church (ADMIN)' })
  create(@Body() dto: CreateChurchDto) { return this.churches.create(dto); }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.SUPER_ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Archive a church and hide it from public browsing (ADMIN)' })
  archive(@Param('id', new ParseUUIDPipe()) id: string) { return this.churches.archive(id); }

  @Post(':id/restore')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.SUPER_ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Restore an archived church and its suspended memberships (ADMIN)' })
  restore(@Param('id', new ParseUUIDPipe()) id: string) { return this.churches.restore(id); }

  @Post(':id/join')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Join a church as an active member' })
  join(@Param('id', new ParseUUIDPipe()) id: string, @CurrentUser() user: UserResponseDto) { return this.churches.join(id, user.id); }
}
