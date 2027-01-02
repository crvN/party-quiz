import type { ReactNode } from 'react';
import {
  createGame,
  type HostView,
  type PlayerStatus,
  type PlayerView,
  type TvView,
  type View,
} from '@party-quiz/game';
import { ConnectionProvider } from '@/connection/ConnectionProvider';
import { createFakeConnection } from '@/connection/fakeConnection';
import { HostScreen } from '@/screens/host/HostScreen';
import { JoinHost } from '@/screens/host/JoinHost';
import { Attempt } from '@/screens/host/Attempt';
import { Lobby as HostLobby } from '@/screens/host/Lobby';
import { OpenQuestion } from '@/screens/host/OpenQuestion';
import { QuestionPreview } from '@/screens/host/QuestionPreview';
import { RoundEnding } from '@/screens/host/RoundEnding';
import { RoundScores } from '@/screens/host/RoundScores';
import { ShownAnswer } from '@/screens/host/ShownAnswer';
import { JoinPlayer } from '@/screens/play/JoinPlayer';
import { PlayScreen } from '@/screens/play/PlayScreen';
import { Round } from '@/screens/play/Round';
import { StartScreen, type Upload } from '@/screens/tv/StartScreen';
import { TvLayout } from '@/screens/tv/TvLayout';
import { TvScreen } from '@/screens/tv/TvScreen';
import { PhoneLayout } from '@/shared/PhoneLayout';
import type { RequestState } from '@/shared/useRequest';
import { access, joinAs, openLobby, questionSet, startGame, twoRounds } from './sampleGame';

function mistakesIn(source: string) {
  const result = createGame(source, access);
  return result.ok ? [] : result.errors;
}

/** A game that the host and the given players have joined, and the views of its screens. */
function gameWith(names: string[], source = questionSet) {
  const game = openLobby(source);
  game.joinHost();
  const players = names.map((name) => joinAs(game, name));
  const views = () => ({
    tv: game.tvView(),
    host: game.hostView(),
    play: players[0]?.view() ?? null,
  });
  return { game, players, views };
}

/** A board as big as people are likely to make, with long names. */
const bigSet = `# Раунд 1
${['Кіно 90-х', 'Українська література', 'Tech', 'Пісні, які знають усі', 'Програмування', 'Числа']
  .map((name) => `## ${name}\n${[100, 200, 300, 400, 500].map((price) => `${price}: Яке це питання?\n= Відповідь (нотатка)`).join('\n')}`)
  .join('\n')}
## Довге
100: ${'Дуже довге питання, яке автор написав з усіма подробицями. '.repeat(5)}
= ${'Довга відповідь '.repeat(6)}
# Фінал
Натяк: Космос
Питання: Яка планета найменша?
= Меркурій`;

const emptyLobby = gameWith([]).views();
// The most players a game takes, some with the longest name.
const longestNames = [
  'Анастасія-Марія-Юлія',
  'Оля',
  'Тарас',
  'Ніна',
  'Богдан',
  'Соломія',
  'Юрко',
  'Анастасія-Вікторія',
  'Ґеник',
  'Їжак',
];
const fullGame = gameWith(longestNames, bigSet);
// Views are taken in the order of the game, because every action changes all of them.
const fullLobby = fullGame.views();
fullGame.game.start();
fullGame.game.openQuestion(31);
const longQuestion = fullGame.views();
// The player with the longest name is late, and another long name answers.
fullGame.players[7]!.press(31);
fullGame.players[0]!.press(31);
const longAttempt = fullGame.views();
fullGame.game.markWrong(31, 1);
fullGame.game.closeQuestion(31);
const longAnswer = fullGame.views();
fullGame.game.showBoard(31);
// The first two questions of the first category and the whole third one.
for (const id of [1, 2, 11, 12, 13, 14, 15]) {
  fullGame.game.openQuestion(id);
  fullGame.game.closeQuestion(id);
  fullGame.game.showBoard(id);
}
const bigBoard = fullGame.views();
// Оля and Тарас differ from the rest, who share a place.
fullGame.game.openQuestion(3);
fullGame.players[2]!.press(3);
fullGame.game.markWrong(3, 2);
fullGame.players[1]!.press(3);
fullGame.game.markCorrect(3, 3);
fullGame.game.showBoard(3);
fullGame.game.endRound(1);
const bigScores = fullGame.views();

const { game: smallGame, olia, taras } = startGame(twoRounds);
const smallViews = () => ({
  tv: smallGame.tvView(),
  host: smallGame.hostView(),
  olia: olia.view(),
  taras: taras.view(),
});
const board = smallViews();
smallGame.openQuestion(2);
const question = smallViews();
taras.press(2);
const attempt = smallViews();
smallGame.markWrong(2, 1);
const afterMistake = smallViews();
olia.press(2);
const lastAttempt = smallViews();
smallGame.markWrong(2, 2);
smallGame.closeQuestion(2);
const answer = smallViews();
smallGame.showBoard(2);
smallGame.openQuestion(1);
smallGame.closeQuestion(1);
const lastAnswer = smallViews();
smallGame.showBoard(1);
const scores = smallViews();
const errors = mistakesIn(questionSet.replace('= Титанік\n', '').replace('Натяк: Космос\n', ''));

const connected = (screen: ReactNode, online: boolean, view: View | null = null) => (
  <ConnectionProvider connection={createFakeConnection(online, { view })}>
    {screen}
  </ConnectionProvider>
);

const uploading = (upload: Upload) => (
  <TvLayout online>
    <StartScreen online upload={upload} />
  </TvLayout>
);

const joiningHost = (joining: RequestState) => (
  <PhoneLayout online>
    <JoinHost online invited joining={joining} />
  </PhoneLayout>
);

const startingGame = (starting: RequestState) => (
  <PhoneLayout online>
    {fullLobby.host.phase === 'lobby' && (
      <HostLobby view={fullLobby.host} online starting={starting} />
    )}
  </PhoneLayout>
);

const openingQuestion = (opening: RequestState) => (
  <PhoneLayout online>
    {question.host.phase === 'question' && (
      <QuestionPreview question={question.host.question} online opening={opening} />
    )}
  </PhoneLayout>
);

const closingQuestion = (request: RequestState) => (
  <PhoneLayout online>
    {question.host.phase === 'question' && (
      <OpenQuestion question={question.host.question} canReturn online request={request} />
    )}
  </PhoneLayout>
);

const judging = (request: RequestState) => (
  <PhoneLayout online>
    {attempt.host.phase === 'question' && attempt.host.attempt && (
      <Attempt
        question={attempt.host.question}
        attempt={attempt.host.attempt}
        settled
        canReturn
        online
        request={request}
      />
    )}
  </PhoneLayout>
);

const pressing = (request: RequestState) => (
  <PhoneLayout online>
    {question.olia.phase === 'round' && (
      <Round view={question.olia} online pressing={request} />
    )}
  </PhoneLayout>
);

const leavingAnswer = (request: RequestState) => (
  <PhoneLayout online>
    {answer.host.phase === 'answer' && (
      <ShownAnswer
        question={answer.host.question}
        lastInRound={false}
        settled
        online
        request={request}
      />
    )}
  </PhoneLayout>
);

const endingRound = (request: RequestState) => (
  <PhoneLayout online>
    {board.host.phase === 'board' && (
      <RoundEnding view={board.host} settled online request={request} />
    )}
  </PhoneLayout>
);

const startingRound = (request: RequestState) => (
  <PhoneLayout online>
    {scores.host.phase === 'scores' && (
      <RoundScores view={scores.host} settled online request={request} />
    )}
  </PhoneLayout>
);

const joiningPlayer = (roomCode: string, joining: RequestState) => (
  <PhoneLayout online>
    <JoinPlayer online roomCode={roomCode} joining={joining} />
  </PhoneLayout>
);

const tv = 'h-90 w-160';
const phone = 'h-160 w-80';

/** What every phase looks like. The types make a forgotten phase fail the type check. */
const phases: {
  tv: Record<TvView['phase'], View>;
  host: Record<HostView['phase'], View>;
  play: Record<PlayerView['phase'], View | null>;
} = {
  tv: {
    lobby: fullLobby.tv,
    board: board.tv,
    question: question.tv,
    answer: answer.tv,
    scores: scores.tv,
  },
  host: {
    lobby: fullLobby.host,
    board: board.host,
    question: question.host,
    answer: answer.host,
    scores: scores.host,
  },
  play: { lobby: fullLobby.play, round: board.olia },
};

/** What a player can see in a round. A forgotten status fails the type check too. */
const statuses: Record<PlayerStatus['kind'], View> = {
  board: board.taras,
  open: question.olia,
  attempt: attempt.taras,
  'other-attempt': attempt.olia,
  out: afterMistake.taras,
  answer: answer.olia,
  'round-over': scores.olia,
};

const drawPhases = (name: string, size: string, screen: ReactNode, views: Record<string, View | null>) =>
  Object.entries(views).map(([phase, view]) => ({
    name: `${name}: ${phase}`,
    size,
    content: connected(screen, true, view),
  }));

/** A screen while its request is on the way, and after a refusal. Named after its component. */
const drawRequest = (
  name: string,
  draw: (request: RequestState) => ReactNode,
  reason = 'Сервер не відповідає. Спробуйте ще раз.',
) => [
  { name: `${name}: sending`, size: phone, content: draw('sending') },
  { name: `${name}: refused`, size: phone, content: draw({ refused: reason }) },
];

const badLink = 'Це посилання не діє. Відскануйте QR-код хоста на телевізорі.';
const badCode = 'Гри з таким кодом немає. Перевірте код на телевізорі.';

const states = [
  { name: 'tv: online', size: tv, content: connected(<TvScreen />, true) },
  { name: 'tv: offline', size: tv, content: connected(<TvScreen />, false) },
  { name: 'tv: waiting for the host', size: tv, content: connected(<TvScreen />, true, openLobby().tvView()) },
  { name: 'tv: empty lobby', size: tv, content: connected(<TvScreen />, true, emptyLobby.tv) },
  ...drawPhases('tv', tv, <TvScreen />, phases.tv),
  { name: 'tv: big board', size: tv, content: connected(<TvScreen />, true, bigBoard.tv) },
  { name: 'tv: board, offline', size: tv, content: connected(<TvScreen />, false, bigBoard.tv) },
  { name: 'tv: long question', size: tv, content: connected(<TvScreen />, true, longQuestion.tv) },
  { name: 'tv: attempt', size: tv, content: connected(<TvScreen />, true, attempt.tv) },
  { name: 'tv: long attempt', size: tv, content: connected(<TvScreen />, true, longAttempt.tv) },
  { name: 'tv: attempt, offline', size: tv, content: connected(<TvScreen />, false, longAttempt.tv) },
  { name: 'tv: long answer', size: tv, content: connected(<TvScreen />, true, longAnswer.tv) },
  { name: 'tv: scores of 10 players', size: tv, content: connected(<TvScreen />, true, bigScores.tv) },
  { name: 'tv: scores, offline', size: tv, content: connected(<TvScreen />, false, bigScores.tv) },
  { name: 'tv: sending the file', size: tv, content: uploading('sending') },
  { name: 'tv: upload failed', size: tv, content: uploading('failed') },
  { name: 'tv: mistakes in the file', size: tv, content: uploading({ errors }) },
  { name: 'host: online, no link', size: phone, content: connected(<HostScreen />, true) },
  { name: 'host: joining by the link', size: phone, content: joiningHost('idle') },
  ...drawRequest('host/JoinHost', joiningHost, badLink),
  { name: 'host: empty lobby', size: phone, content: connected(<HostScreen />, true, emptyLobby.host) },
  ...drawPhases('host', phone, <HostScreen />, phases.host),
  ...drawRequest('host/Lobby', startingGame),
  { name: 'host: big board', size: phone, content: connected(<HostScreen />, true, bigBoard.host) },
  { name: 'host: long question', size: phone, content: connected(<HostScreen />, true, longQuestion.host) },
  { name: 'host: looking at a question', size: phone, content: openingQuestion('idle') },
  ...drawRequest('host/QuestionPreview', openingQuestion),
  ...drawRequest('host/OpenQuestion', closingQuestion),
  { name: 'host: attempt', size: phone, content: connected(<HostScreen />, true, attempt.host) },
  { name: 'host: attempt, offline', size: phone, content: connected(<HostScreen />, false, attempt.host) },
  { name: 'host: long attempt', size: phone, content: connected(<HostScreen />, true, longAttempt.host) },
  { name: 'host: after a mistake', size: phone, content: connected(<HostScreen />, true, afterMistake.host) },
  { name: 'host: attempt after a mistake', size: phone, content: connected(<HostScreen />, true, lastAttempt.host) },
  ...drawRequest('host/Attempt', judging),
  ...drawRequest('host/ShownAnswer', leavingAnswer),
  { name: 'host: last answer of a round', size: phone, content: connected(<HostScreen />, true, lastAnswer.host) },
  { name: 'host: ending the round', size: phone, content: endingRound('idle') },
  ...drawRequest('host/RoundEnding', endingRound),
  ...drawRequest('host/RoundScores', startingRound),
  { name: 'host: scores before the final', size: phone, content: connected(<HostScreen />, true, bigScores.host) },
  { name: 'host: offline', size: phone, content: connected(<HostScreen />, false) },
  { name: 'play: online', size: phone, content: connected(<PlayScreen />, true) },
  { name: 'play: joining by the QR code', size: phone, content: joiningPlayer('4821', 'idle') },
  ...drawRequest('play/JoinPlayer', (request) => joiningPlayer('0000', request), badCode),
  ...drawPhases('play', phone, <PlayScreen />, phases.play),
  ...drawPhases('play: round', phone, <PlayScreen />, statuses),
  ...drawRequest('play/Round', pressing),
  { name: 'play: late, long names', size: phone, content: connected(<PlayScreen />, true, longAttempt.play) },
  { name: 'play: round, offline', size: phone, content: connected(<PlayScreen />, false, question.olia) },
  { name: 'play: offline', size: phone, content: connected(<PlayScreen />, false) },
];

/** Every state of every screen side by side. Exists only during development. */
export default function DevPage() {
  return (
    <div className="flex flex-wrap items-start gap-6 p-6">
      {states.map(({ name, size, content }) => (
        <figure key={name}>
          <figcaption className="mb-2 font-mono text-sm">{name}</figcaption>
          <div className={`overflow-auto rounded border border-slate-600 ${size}`}>{content}</div>
        </figure>
      ))}
    </div>
  );
}
