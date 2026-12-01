import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { AuthModule } from '../auth/auth.module';
import { Church, ChurchMembership, MediaAsset, Song, User } from '../database/models';
import { ChurchesController } from './churches.controller';
import { ChurchesService } from './churches.service';
import { MediaModule } from '../media/media.module';

@Module({ imports: [AuthModule, SequelizeModule.forFeature([Church, ChurchMembership, MediaAsset, Song, User]), MediaModule], controllers: [ChurchesController], providers: [ChurchesService] })
export class ChurchesModule {}
