import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { AuthModule } from '../auth/auth.module';
import { Church, ChurchMembership, Song, User } from '../database/models';
import { ChurchesController } from './churches.controller';
import { ChurchesService } from './churches.service';

@Module({ imports: [AuthModule, SequelizeModule.forFeature([Church, ChurchMembership, Song, User])], controllers: [ChurchesController], providers: [ChurchesService] })
export class ChurchesModule {}
