import { useEffect, useState } from 'react';
import type { HostAttempt, HostQuestion, HostView, InPhase } from '@party-quiz/game';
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

export function PlayableQuestion({ view, online, ...actions }: OpenProps) {
  const leaving = useRequest();
  const { question, attempt, canReturn } = view;
  const returnToBoard = () => leaving.follow(actions.returnQuestion(question.id));

  if (!attempt) {
    return (
      <OpenQuestion
        question={question}
        canReturn={canReturn}
        online={online}
        request={leaving.state}
        onReturn={returnToBoard}
        onClose={() => leaving.follow(actions.closeQuestion(question.id))}
      />
    );
  }
  return (
    <JudgeableAttempt
      key={attempt.id}
      question={question}
      attempt={attempt}
      canReturn={canReturn}
      online={online}
      leaving={leaving}
      markCorrect={actions.markCorrect}
      markWrong={actions.markWrong}
      onReturn={returnToBoard}
    />
  );
}

/** Nobody answers faster than this, but the second tap of a double one comes sooner. */
const settlingTime = 500;

type JudgeableProps = QuestionProps & Pick<Connection, 'markCorrect' | 'markWrong'> & {
  attempt: HostAttempt;
  canReturn: boolean;
  /** A question that was being closed when the press came: the refusal is seen here. */
  leaving: ReturnType<typeof useRequest>;
  onReturn: () => void;
};

/** An attempt can begin between two taps, so its verdicts wait for a moment. */
function JudgeableAttempt(props: JudgeableProps) {
  const { question, attempt, canReturn, online, leaving, markCorrect, markWrong, onReturn } = props;
  const verdict = useRequest();
  const [settled, setSettled] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setSettled(true), settlingTime);
    return () => clearTimeout(timer);
  }, []);

  const judge = (mark: Connection['markCorrect' | 'markWrong']) => {
    leaving.forget();
    void verdict.follow(mark(question.id, attempt.id));
  };

  return (
    <Attempt
      question={question}
      attempt={attempt}
      settled={settled}
      canReturn={canReturn}
      online={online}
      request={verdict.state === 'idle' ? leaving.state : verdict.state}
      onCorrect={() => judge(markCorrect)}
      onWrong={() => judge(markWrong)}
      onReturn={onReturn}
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
