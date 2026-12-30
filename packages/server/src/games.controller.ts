import {
  Body,
  Controller,
  Headers,
  Inject,
  Post,
  UnprocessableEntityException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import { Games } from './games.js';

/** The TV uploads a question set here as plain text and gets the key to its new game. */
@Controller('games')
export class GamesController {
  constructor(@Inject(Games) private readonly games: Games) {}

  @Post()
  open(@Headers('content-type') type: string | undefined, @Body() body: unknown) {
    if (!type?.startsWith('text/plain')) throw new UnsupportedMediaTypeException();

    // The parser leaves no string for an empty file.
    const result = this.games.open(typeof body === 'string' ? body : '');
    if (!result.ok) throw new UnprocessableEntityException({ errors: result.errors });
    return { tvKey: result.tvKey };
  }
}
