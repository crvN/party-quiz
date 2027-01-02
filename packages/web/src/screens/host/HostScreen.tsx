import { useEffect, type ReactElement } from 'react';
import { useLocation } from 'react-router';
import type { HostView } from '@party-quiz/game';
import { useGame } from '@/connection/ConnectionProvider';
import { PhoneLayout } from '@/shared/PhoneLayout';
import { useRequest } from '@/shared/useRequest';
import { JoinHost } from './JoinHost';
import { PlayableAnswer, PlayableBoard, PlayableQuestion, PlayableScores } from './PlayableRound';
import { StartableLobby } from './StartableLobby';

export function HostScreen() {
  const {
    online,
    view,
    joinHost,
    resume,
    startGame,
    startRound,
    endRound,
    openQuestion,
    returnQuestion,
    closeQuestion,
    showBoard,
    markCorrect,
    markWrong,
  } = useGame();
  const { state: joining, follow } = useRequest();
  // The key comes after #, which browsers never send to a server, so it stays out of logs.
  const hostKey = useLocation().hash.slice(1);

  useEffect(() => resume('host', hostKey), [resume, hostKey]);

  // The return type makes a forgotten phase fail the type check.
  const drawPhase = (view: HostView): ReactElement => {
    switch (view.phase) {
      case 'lobby':
        return <StartableLobby view={view} online={online} startGame={startGame} />;
      case 'board':
        return (
          <PlayableBoard
            // What the host was about to do in one round is forgotten in the next.
            key={view.roundNumber}
            view={view}
            online={online}
            openQuestion={openQuestion}
            endRound={endRound}
          />
        );
      case 'question':
        return (
          <PlayableQuestion
            view={view}
            online={online}
            returnQuestion={returnQuestion}
            closeQuestion={closeQuestion}
            markCorrect={markCorrect}
            markWrong={markWrong}
          />
        );
      case 'answer':
        return <PlayableAnswer view={view} online={online} showBoard={showBoard} />;
      case 'scores':
        return <PlayableScores view={view} online={online} startRound={startRound} />;
    }
  };

  return (
    <PhoneLayout online={online}>
      {view?.screen === 'host' ? (
        drawPhase(view)
      ) : (
        <JoinHost
          online={online}
          invited={hostKey !== ''}
          joining={joining}
          onJoin={() => follow(joinHost(hostKey))}
        />
      )}
    </PhoneLayout>
  );
}
