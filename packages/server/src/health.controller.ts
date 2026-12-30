import { Controller, Get } from '@nestjs/common';

/** The host asks this address whether the server is ready for traffic. */
@Controller('health')
export class HealthController {
  @Get()
  check() {
    return { status: 'ok' };
  }
}
