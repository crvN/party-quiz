import { useState } from 'react';
import type { HostQuestion, HostView, InPhase } from '@party-quiz/game';
import type { Connection } from '@/connection/connection';
import { useRequest } from '@/shared/useRequest';
import { Attempt } from './Attempt';
import { Board } from './Board';
import { OpenQuestion } from './OpenQuestion';
import { QuestionPreview } from './QuestionPreview';
import { ShownAnswer } from './ShownAnswer';

// Each screen here holds its own request, so a failed one is forgotten together with the screen.

type BoardProps = { view: InPhase<HostView, 'board'>; online: boolean } & Pick<
  Connection,
  'openQuestion'
>;

/** Only this phone knows which question the host looks at before opening it. */
export function PlayableBoard({ view, online, openQuestion }: BoardProps) {
  const [pickedId, setPickedId] = useState<number | null>(null);
  const questions = view.categories.flatMap((category) => category.questions);
  const picked = questions.find(({ id }) => id === pickedId);

  if (!picked) return <Board view={view} onPick={setPickedId} />;
  return (
    <OpenablePreview
      question={picked}
      online={online}
      openQuestion={openQuestion}
      onBack={() => setPickedId(null)}
    />
  );
}

type QuestionProps = { question: HostQuestion; online: boolean };
type PreviewProps = QuestionProps & Pick<Connection, 'openQuestion'> & { onBack: () => void };

function OpenablePreview({ question, online, openQuestion, onBack }: PreviewProps) {
  const { state, follow } = useRequest();

  return (
    <QuestionPreview
      question={question}
      online={online}
      opening={state}
      onOpen={() => follow(openQuestion(question.id))}
      onBack={onBack}
    />
  );
}

type OpenProps = { view: InPhase<HostView, 'question'>; online: boolean } & Pick<
  Connection,
  'returnQuestion' | 'closeQuestion' | 'markCorrect' | 'markWrong'
>;

/**
 * Waits for a press or for the verdict of the host. Both share one request: when a press comes
 * just before the question is closed, the refusal has to be seen next to the attempt.
 */
export function PlayableQuestion({ view, online, ...actions }: OpenProps) {
  const { state, follow } = useRequest();
  const { question, attempt, canReturn } = view;
  const returnToBoard = () => follow(actions.returnQuestion(question.id));

  if (!attempt) {
    return (
      <OpenQuestion
        question={question}
        canReturn={canReturn}
        online={online}
        request={state}
        onReturn={returnToBoard}
        onClose={() => follow(actions.closeQuestion(question.id))}
      />
    );
  }
  return (
    <Attempt
      question={question}
      attempt={attempt}
      canReturn={canReturn}
      online={online}
      request={state}
      onCorrect={() => follow(actions.markCorrect(question.id, attempt.id))}
      onWrong={() => follow(actions.markWrong(question.id, attempt.id))}
      onReturn={returnToBoard}
    />
  );
}

type AnswerProps = QuestionProps & Pick<Connection, 'showBoard'>;

export function PlayableAnswer({ question, online, showBoard }: AnswerProps) {
  const { state, follow } = useRequest();

  return (
    <ShownAnswer
      question={question}
      online={online}
      request={state}
      onLeave={() => follow(showBoard(question.id))}
    />
  );
}
