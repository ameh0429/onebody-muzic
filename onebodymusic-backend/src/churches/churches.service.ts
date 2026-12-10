import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/sequelize';
import { UniqueConstraintError } from 'sequelize';
import { Church, ChurchMembership, ChurchMembershipRole, ChurchMembershipStatus, MediaAsset, MediaKind, MediaStatus, Role, Song, User, UserStatus } from '../database/models';
import { CreateChurchDto, ChurchResponseDto } from './churches.dto';
import { CloudinaryClient } from '../media/cloudinary.client';
import { Sequelize } from 'sequelize-typescript';

export interface ChurchMemberDto { id: string; name: string; email: string; role: ChurchMembershipRole }

@Injectable()
export class ChurchesService {
  constructor(
    @InjectModel(Church) private readonly churches: typeof Church,
    @InjectModel(ChurchMembership) private readonly memberships: typeof ChurchMembership,
    @InjectModel(Song) private readonly songs: typeof Song,
    @InjectModel(User) private readonly users: typeof User,
    @InjectModel(MediaAsset) private readonly assets: typeof MediaAsset,
    private readonly cloudinary: CloudinaryClient,
    @InjectConnection() private readonly database: Sequelize,
  ) {}

  async list(userId?: string): Promise<ChurchResponseDto[]> {
    const churches = await this.churches.findAll({ where: { isArchived: false }, order: [['name', 'ASC'], ['id', 'ASC']] });
    return this.toResponses(churches, userId);
  }

  async listAll(): Promise<ChurchResponseDto[]> {
    const churches = await this.churches.findAll({ order: [['name', 'ASC'], ['id', 'ASC']] });
    return this.toResponses(churches);
  }

  async listManaged(userId: string): Promise<ChurchResponseDto[]> {
    const memberships = await this.memberships.findAll({ where: { userId, role: ChurchMembershipRole.CHURCH_ADMIN, status: ChurchMembershipStatus.ACTIVE }, include: [{ model: Church, as: 'church', required: true, where: { isArchived: false } }], order: [[{ model: Church, as: 'church' }, 'name', 'ASC']] });
    return this.toResponses(memberships.map(m => m.church));
  }

  async listMembers(churchId: string): Promise<ChurchMemberDto[]> {
    const memberships = await this.memberships.findAll({ where: { churchId, status: ChurchMembershipStatus.ACTIVE }, include: [{ model: User, as: 'user', required: true, attributes: ['id', 'name', 'email', 'status'] }], order: [[{ model: User, as: 'user' }, 'name', 'ASC']] });
    return memberships.filter(m => m.user.status === UserStatus.ACTIVE).map(m => ({ id: m.user.id, name: m.user.name, email: m.user.email, role: m.role }));
  }

  async updateMembershipRole(churchId: string, userId: string, role: ChurchMembershipRole) {
    return this.database.transaction(async transaction => {
      const membership = await this.memberships.findOne({ where: { churchId, userId, status: ChurchMembershipStatus.ACTIVE }, include: [{ model: User, as: 'user', required: true }], transaction, lock: transaction.LOCK.UPDATE });
      if (!membership || membership.user.status !== UserStatus.ACTIVE) throw new NotFoundException('Active church membership not found');
      await membership.update({ role }, { transaction });
      return { churchId, userId, role };
    });
  }

  private async toResponses(churches: Church[], userId?: string): Promise<ChurchResponseDto[]> {
    const memberIds = userId ? new Set((await this.memberships.findAll({ where: { userId, status: ChurchMembershipStatus.ACTIVE }, attributes: ['churchId'] })).map(m => m.churchId)) : new Set<string>();
    return Promise.all(churches.map(async church => ({
      id: church.id, name: church.name, slug: church.slug, description: church.description, logoImageUrl: church.logoImageUrl, isArchived: church.isArchived,
      songCount: await this.songs.count({ where: { churchId: church.id, visibility: 'PUBLIC' } }),
      memberCount: await this.memberships.count({ where: { churchId: church.id, status: ChurchMembershipStatus.ACTIVE } }),
      isMember: memberIds.has(church.id),
    })));
  }

  async findOne(slug: string, userId?: string): Promise<ChurchResponseDto> {
    const church = await this.churches.findOne({ where: { slug } });
    if (!church || church.isArchived) throw new NotFoundException('Church not found');
    const [songCount, memberCount, membership] = await Promise.all([
      this.songs.count({ where: { churchId: church.id, visibility: 'PUBLIC' } }),
      this.memberships.count({ where: { churchId: church.id, status: ChurchMembershipStatus.ACTIVE } }),
      userId ? this.memberships.findOne({ where: { churchId: church.id, userId, status: ChurchMembershipStatus.ACTIVE }, attributes: ['id'] }) : null,
    ]);
    return { id: church.id, name: church.name, slug: church.slug, description: church.description, logoImageUrl: church.logoImageUrl, isArchived: church.isArchived, songCount, memberCount, isMember: Boolean(membership) };
  }

  async create(dto: CreateChurchDto): Promise<ChurchResponseDto> {
    const slug = dto.name.normalize('NFKD').replace(/[\u0300-\u036f]/gu, '').toLowerCase().replace(/[^a-z0-9]+/gu, '-').replace(/^-|-$/gu, '');
    if (!slug) throw new ConflictException('Church name must include letters or numbers');
    try {
      const church = await this.database.transaction(async transaction => {
        let asset: MediaAsset | null = null;
        if (dto.logoAssetId) {
          asset = await this.assets.findByPk(dto.logoAssetId, { transaction });
          if (!asset || asset.status !== MediaStatus.READY || asset.kind !== MediaKind.IMAGE || asset.folder !== 'onebodymusic/churches' || asset.deliveryType !== 'upload') throw new ConflictException('Choose a ready church logo image');
        }
        return this.churches.create({ name: dto.name, slug, description: dto.description?.trim() || null, logoAssetId: asset?.id ?? null, logoImageUrl: asset ? this.cloudinary.imageUrl(asset) : null }, { transaction });
      });
      return { id: church.id, name: church.name, slug: church.slug, description: church.description, logoImageUrl: church.logoImageUrl, isArchived: church.isArchived, songCount: 0, memberCount: 0, isMember: false };
    } catch (error) {
      if (error instanceof UniqueConstraintError) throw new ConflictException('A church with a similar name already exists');
      throw error;
    }
  }

  async archive(id: string): Promise<{ id: string; archived: boolean }> {
    const church = await this.churches.findByPk(id);
    if (!church) throw new NotFoundException('Church not found');
    await church.update({ isArchived: true });
    await this.memberships.update({ status: ChurchMembershipStatus.SUSPENDED }, { where: { churchId: id, status: ChurchMembershipStatus.ACTIVE } });
    return { id: church.id, archived: true };
  }

  async restore(id: string): Promise<{ id: string; archived: boolean }> {
    return this.database.transaction(async transaction => {
      const church = await this.churches.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE });
      if (!church) throw new NotFoundException('Church not found');
      await church.update({ isArchived: false }, { transaction });
      await this.memberships.update({ status: ChurchMembershipStatus.ACTIVE }, {
        where: { churchId: id, status: ChurchMembershipStatus.SUSPENDED }, transaction,
      });
      return { id: church.id, archived: false };
    });
  }

  async join(churchId: string, userId: string): Promise<{ churchId: string; status: ChurchMembershipStatus }> {
    const [church, user] = await Promise.all([this.churches.findByPk(churchId), this.users.findByPk(userId, { attributes: ['id', 'status', 'role'] })]);
    if (!church || church.isArchived) throw new NotFoundException('Church not found');
    if (!user || user.status !== UserStatus.ACTIVE) throw new ForbiddenException('An active account is required to join a church');
    const [membership] = await this.memberships.findOrCreate({ where: { churchId, userId }, defaults: { churchId, userId, status: ChurchMembershipStatus.ACTIVE } });
    if (membership.status === ChurchMembershipStatus.SUSPENDED) throw new ForbiddenException('Church membership is suspended');
    return { churchId, status: membership.status };
  }
}
