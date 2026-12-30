import 'reflect-metadata';
import { Module, type DynamicModule } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { ServeStaticModule } from '@nestjs/serve-static';
import { GameGateway } from './game.gateway.js';
import { HealthController } from './health.controller.js';

@Module({})
class AppModule {
  static serving(webRoot: string): DynamicModule {
    return {
      module: AppModule,
      imports: [ServeStaticModule.forRoot({ rootPath: webRoot })],
      controllers: [HealthController],
      providers: [GameGateway],
    };
  }
}

/** One server for everything: it serves the built frontend and accepts screen connections. */
export function createApp(webRoot: string): Promise<NestExpressApplication> {
  return NestFactory.create<NestExpressApplication>(AppModule.serving(webRoot), {
    logger: ['error', 'warn'],
  });
}
