import { createGame } from '@party-quiz/game';

/** A question set with 1 round and 2 questions, for tests and the development page. */
export const questionSet = `# Раунд 1
## Кіно
100: Як звали корабель, на якому пливли Джек і Роуз?
= Титанік
200: Хто зіграв Нео?
= Кіану Рівз
# Фінал
Натяк: Космос
Питання: Яка планета найменша?
= Меркурій`;

export const access = { roomCode: '4821', hostKey: '3f0c2b1e-5d6a-4c7b-8e9f-0a1b2c3d4e5f' };

/** A new lobby that runs the real game rules. */
export function openLobby() {
  const result = createGame(questionSet, access);
  if (!result.ok) throw new Error('The question set was rejected');
  return result.game;
}
