import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { UniqueConstraintError } from 'sequelize';
import { Church, ChurchMembership, ChurchMembershipStatus, Role, Song, User, UserStatus } from '../database/models';
import { CreateChurchDto, ChurchResponseDto } from './churches.dto';

@Injectable()
export class ChurchesService {
  constructor(
    @InjectModel(Church) private readonly churches: typeof Church,
    @InjectModel(ChurchMembership) private readonly memberships: typeof ChurchMembership,
    @InjectModel(Song) private readonly songs: typeof Song,
    @InjectModel(User) private readonly users: typeof User,
  ) {}

  async list(userId?: string): Promise<ChurchResponseDto[]> {
    const churches = await this.churches.findAll({ order: [['name', 'ASC'], ['id', 'ASC']] });
    const memberIds = userId ? new Set((await this.memberships.findAll({ where: { userId, status: ChurchMembershipStatus.ACTIVE }, attributes: ['churchId'] })).map(m => m.churchId)) : new Set<string>();
    return Promise.all(churches.map(async church => ({
      id: church.id, name: church.name, slug: church.slug, description: church.description,
      songCount: await this.songs.count({ where: { churchId: church.id, visibility: 'PUBLIC' } }),
      memberCount: await this.memberships.count({ where: { churchId: church.id, status: ChurchMembershipStatus.ACTIVE } }),
      isMember: memberIds.has(church.id),
    })));
  }

  async findOne(slug: string, userId?: string): Promise<ChurchResponseDto> {
    const church = await this.churches.findOne({ where: { slug } });
    if (!church) throw new NotFoundException('Church not found');
    const [songCount, memberCount, membership] = await Promise.all([
      this.songs.count({ where: { churchId: church.id, visibility: 'PUBLIC' } }),
      this.memberships.count({ where: { churchId: church.id, status: ChurchMembershipStatus.ACTIVE } }),
      userId ? this.memberships.findOne({ where: { churchId: church.id, userId, status: ChurchMembershipStatus.ACTIVE }, attributes: ['id'] }) : null,
    ]);
    return { id: church.id, name: church.name, slug: church.slug, description: church.description, songCount, memberCount, isMember: Boolean(membership) };
  }

  async create(dto: CreateChurchDto): Promise<ChurchResponseDto> {
    const slug = dto.name.normalize('NFKD').replace(/[\u0300-\u036f]/gu, '').toLowerCase().replace(/[^a-z0-9]+/gu, '-').replace(/^-|-$/gu, '');
    if (!slug) throw new ConflictException('Church name must include letters or numbers');
    try {
      const church = await this.churches.create({ name: dto.name, slug, description: dto.description?.trim() || null });
      return { id: church.id, name: church.name, slug: church.slug, description: church.description, songCount: 0, memberCount: 0, isMember: false };
    } catch (error) {
      if (error instanceof UniqueConstraintError) throw new ConflictException('A church with a similar name already exists');
      throw error;
    }
  }

  async join(churchId: string, userId: string): Promise<{ churchId: string; status: ChurchMembershipStatus }> {
    const [church, user] = await Promise.all([this.churches.findByPk(churchId), this.users.findByPk(userId, { attributes: ['id', 'status', 'role'] })]);
    if (!church) throw new NotFoundException('Church not found');
    if (!user || user.status !== UserStatus.ACTIVE) throw new ForbiddenException('An active account is required to join a church');
    const [membership] = await this.memberships.findOrCreate({ where: { churchId, userId }, defaults: { churchId, userId, status: ChurchMembershipStatus.ACTIVE } });
    if (membership.status === ChurchMembershipStatus.SUSPENDED) throw new ForbiddenException('Church membership is suspended');
    return { churchId, status: membership.status };
  }
}
