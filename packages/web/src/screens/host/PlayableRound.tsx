import { useState } from 'react';
import type { HostQuestion, HostView, InPhase } from '@party-quiz/game';
import type { Connection } from '@/connection/connection';
import { useRequest } from '@/shared/useRequest';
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

type OpenProps = QuestionProps & Pick<Connection, 'returnQuestion' | 'closeQuestion'>;

export function PlayableQuestion({ question, online, returnQuestion, closeQuestion }: OpenProps) {
  const { state, follow } = useRequest();

  return (
    <OpenQuestion
      question={question}
      online={online}
      request={state}
      onReturn={() => follow(returnQuestion(question.id))}
      onClose={() => follow(closeQuestion(question.id))}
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
