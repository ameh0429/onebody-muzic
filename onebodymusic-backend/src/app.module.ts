import { NotificationsModule } from './notifications/notifications.module';
import { SessionsModule } from './auth/sessions/sessions.module';
import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { validateEnvironment } from './config/environment';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { DatabaseModule } from './database/database.module';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { ArtistsModule } from './artists/artists.module';
import { AlbumsModule } from './albums/albums.module';
import { MediaModule } from './media/media.module';
import { SongsModule } from './songs/songs.module';
import { PlaylistsModule } from './playlists/playlists.module';
import { RehearsalsModule } from './rehearsals/rehearsals.module';
import { HealthModule } from './health/health.module';
import { ChurchesModule } from './churches/churches.module';

@Module({
  imports: [NotificationsModule, ConfigModule.forRoot({ isGlobal: true, cache: true, validate: validateEnvironment }), DatabaseModule, AuthModule, SessionsModule, UsersModule, ArtistsModule, AlbumsModule, MediaModule, SongsModule, PlaylistsModule, RehearsalsModule, ChurchesModule, HealthModule],
  providers: [{ provide: APP_FILTER, useClass: HttpExceptionFilter }],
})
export class AppModule {}
