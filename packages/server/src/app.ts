import 'reflect-metadata';
import { Module, type DynamicModule } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { ServeStaticModule } from '@nestjs/serve-static';
import { GameGateway } from './game.gateway.js';
import { Games } from './games.js';
import { GamesController } from './games.controller.js';
import { HealthController } from './health.controller.js';

@Module({})
class AppModule {
  static serving(webRoot: string): DynamicModule {
    return {
      module: AppModule,
      imports: [ServeStaticModule.forRoot({ rootPath: webRoot })],
      controllers: [HealthController, GamesController],
      providers: [Games, GameGateway],
    };
  }
}

/** One server for everything: it serves the built frontend and accepts screen connections. */
export async function createApp(webRoot: string): Promise<NestExpressApplication> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule.serving(webRoot), {
    logger: ['error', 'warn'],
  });
  // Question sets are uploaded as text; a real one takes about 10 KB.
  app.useBodyParser('text', { limit: '200kb' });
  return app;
}
