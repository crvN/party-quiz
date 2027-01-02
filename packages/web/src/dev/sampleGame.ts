import { createGame, type Game, type Player } from '@party-quiz/game';

/** A question set with 1 round and 2 questions, for tests and the development page. */
export const questionSet = `# Раунд 1
## Кіно
100: Як звали корабель, на якому пливли Джек і Роуз?
= Титанік
200: Хто зіграв Нео?
= Кіану Рівз (досить прізвища)
# Фінал
Натяк: Космос
Питання: Яка планета найменша?
= Меркурій`;

/** The same questions, with one more round after them. */
export const twoRounds = questionSet.replace(
  '# Фінал',
  `# Раунд 2
## Космос
500: Яка планета найбільша?
= Юпітер
# Фінал`,
);

export const access = { roomCode: '4821', hostKey: '3f0c2b1e-5d6a-4c7b-8e9f-0a1b2c3d4e5f' };

/** A new lobby that runs the real game rules. The first player to join will choose first. */
export function openLobby(source = questionSet): Game {
  const result = createGame(source, access, { random: () => 0 });
  if (!result.ok) throw new Error('The question set was rejected');
  return result.game;
}

/** Lets a player in, who must be welcome in this game. */
export function joinAs(game: Game, name: string): Player {
  const result = game.joinPlayer(name);
  if (!result.ok) throw new Error(`${name}: ${result.reason}`);
  return result.player;
}

/** A game of Оля and Тарас that shows the board of the first round. Оля chooses. */
export function startGame(source = questionSet): { game: Game; olia: Player; taras: Player } {
  const game = openLobby(source);
  game.joinHost();
  const olia = joinAs(game, 'Оля');
  const taras = joinAs(game, 'Тарас');
  game.start();
  return { game, olia, taras };
}
