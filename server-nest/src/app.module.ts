import { PermissionsModule } from './entities/permissions/permissions.module';
import { ExecutionContext, Logger, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { MongooseModule } from '@nestjs/mongoose';
import { ServeStaticModule } from '@nestjs/serve-static';
import { ThrottlerModule, seconds } from '@nestjs/throttler';
import { join } from 'node:path';
import configuration from './config/configuration';
import { AlertsModule } from './entities/alerts/alerts.module';
import { AuditInterceptor } from './entities/audit/audit.interceptor';
import { AuditModule } from './entities/audit/audit.module';
import { AuthModule } from './entities/auth';
import { AuthController } from './entities/auth/auth.controller';
import { GoogleAuthController } from './entities/auth/google-auth.controller';
import { BackupsModule } from './entities/backups/backups.module';
import { ChartsModule } from './entities/charts/charts.module';
import { StatsController } from './entities/stats/stats.controller';
import { StatsModule } from './entities/stats/stats.module';
import { FeaturesModule } from './entities/features/features.module';
import { GamesModule } from './entities/games/games.module';
import { CommentsController } from './entities/comments/comments.controller';
import { CommentsModule } from './entities/comments/comments.module';
import { AvatarsModule } from './entities/avatars/avatars.module';
import { HealthModule } from './entities/health/health.module';
import { ImagesModule } from './shared/images/images.module';
import { MediaModule } from './entities/media/media.module';
import { MigrationsModule } from './entities/migrations/migrations.module';
import { NotificationsModule } from './entities/notifications/notifications.module';
import { PlayersController } from './entities/players/players.controller';
import { PlayersModule } from './entities/players/players.module';
import { PreviewsModule } from './entities/previews/previews.module';
import { RolesModule } from './entities/roles/roles.module';
import { SeasonsModule } from './entities/seasons/seasons.module';
import { ServerLoadModule } from './entities/server-load/server-load.module';
import { TagsModule } from './entities/tags/tags.module';
import { TeamsModule } from './entities/teams/teams.module';
import { User, UserSchema, UsersModule } from './entities/users';
import { AccessRequestsController } from './entities/users/access-requests.controller';
import { VersionModule } from './entities/version/version.module';
import { UsersService } from './entities/users/users.service';
import { AllExceptionsFilter } from './shared/filters/all-exceptions.filter';
import { AuthGuard } from './shared/guards/auth.guard';
import { RolesGuard } from './shared/guards/roles.guard';
import { describeDatabaseTarget } from './shared/utils/database-target';
import { ResponseInterceptor } from './shared/interceptors/response.interceptor';
import { VisitsModule } from './entities/visits/visits.module';
import { AppThrottlerGuard } from './shared/guards/throttler.guard';
import { FileLoggerService } from './shared/services/logger.service';

@Module({
  imports: [
    ServeStaticModule.forRoot({
      rootPath: join(__dirname, '..', 'public'),
      // An unknown API route is a JSON 404, not the index.html of the SPA
      exclude: ['/rest/{*any}'],
      // The build has a folder `media` with fonts: /media is still the page of the album
      serveStaticOptions: { redirect: false },
    }),
    ConfigModule.forRoot({
      envFilePath: '.env',
      load: [configuration],
    }),
    MongooseModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: async (configService: ConfigService) => {
        const url = configService.getOrThrow<string>('DATABASE_URL');
        const dbName = configService.getOrThrow<string>('DATABASE_DB');

        // Host only: the URL itself may contain the user name and password
        new Logger('Database').log(
          `Connecting to the database: ${describeDatabaseTarget(url, dbName)}`,
        );

        return {
          // dbName as an option: the URL may carry a query (replicaSet=rs0)
          uri: url,
          dbName,
        };
      },
      inject: [ConfigService],
    }),
    MongooseModule.forFeature([
      {
        name: User.name,
        schema: UserSchema,
      },
    ]),
    JwtModule.register({
      // TODO: add secrets 100%
      // TODO: add public & private keys (why, optional)
      global: true,
      signOptions: {
        algorithm: 'HS512',
      },
    }),
    // Rate limits (S8.11): a soft one for the whole API and a strict one for the
    // start of a sign-in, per IP (each start writes an OAuth state, S8.19)
    ThrottlerModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        // A route is known by its handler: one handler, one limit
        const signIn = new Set<unknown>([
          GoogleAuthController.prototype.start,
          AuthController.prototype.devSignIn,
          // A request for access writes an address of a stranger (S8.26)
          AccessRequestsController.prototype.create,
          // A registration makes a user (S8.20)
          GoogleAuthController.prototype.register,
        ]);
        const isSignIn = (context: ExecutionContext) =>
          signIn.has(context.getHandler());
        const isComment = (context: ExecutionContext) => {
          return context.getHandler() === CommentsController.prototype.create;
        };

        // The routes that send the statistics of every player (S13.8)
        const isStatistics = (context: ExecutionContext) => {
          const handler = context.getHandler();
          if (handler === StatsController.prototype.players) return true;
          const { includeMetadata } = context.switchToHttp().getRequest().query;
          return (
            handler === PlayersController.prototype.find &&
            includeMetadata !== undefined &&
            includeMetadata !== 'false'
          );
        };

        return {
          throttlers: [
            {
              name: 'api',
              limit: config.getOrThrow<number>('API_LIMIT'),
              ttl: seconds(config.getOrThrow<number>('API_WINDOW_SEC')),
            },
            {
              name: 'comment-ip',
              limit: config.getOrThrow<number>('COMMENT_LIMIT'),
              ttl: seconds(config.getOrThrow<number>('COMMENT_WINDOW_SEC')),
              skipIf: (context: ExecutionContext) => !isComment(context),
            },
            {
              name: 'stats-ip',
              limit: config.getOrThrow<number>('STATS_LIMIT'),
              ttl: seconds(config.getOrThrow<number>('STATS_WINDOW_SEC')),
              skipIf: (context: ExecutionContext) => !isStatistics(context),
            },
            {
              name: 'sign-in-ip',
              limit: config.getOrThrow<number>('SIGN_IN_LIMIT'),
              ttl: seconds(config.getOrThrow<number>('SIGN_IN_WINDOW_SEC')),
              skipIf: (context: ExecutionContext) => !isSignIn(context),
            },
          ],
        };
      },
    }),
    AuthModule,
    RolesModule,
    UsersModule,
    PlayersModule,
    GamesModule,
    TeamsModule,
    ImagesModule,
    AvatarsModule,
    MediaModule,
    CommentsModule,
    NotificationsModule,
    TagsModule,
    SeasonsModule,
    ServerLoadModule,
    VisitsModule,
    BackupsModule,
    AlertsModule,
    AuditModule,
    ChartsModule,
    StatsModule,
    HealthModule,
    VersionModule,
    MigrationsModule,
    PermissionsModule,
    FeaturesModule,
    PreviewsModule,
  ],
  providers: [
    // First of all: a flood is rejected before anything else runs
    {
      provide: APP_GUARD,
      useClass: AppThrottlerGuard,
    },
    // Every route requires a token unless it is marked with @Public()
    {
      provide: APP_GUARD,
      useClass: AuthGuard,
    },
    // Then roles: ADMIN unless a route says otherwise with @Can(), @Roles() or @Public() (S8.9, S8.28)
    {
      provide: APP_GUARD,
      useClass: RolesGuard,
    },
    {
      provide: APP_FILTER,
      useClass: AllExceptionsFilter,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: ResponseInterceptor,
    },
    // Who changed what (S10.21): the log for the admin
    {
      provide: APP_INTERCEPTOR,
      useExisting: AuditInterceptor,
    },
    UsersService,
    FileLoggerService,
  ],
  exports: [FileLoggerService],
})
export class AppModule {}
