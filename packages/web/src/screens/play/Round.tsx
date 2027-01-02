import type { InPhase, PlayerView } from '@party-quiz/game';
import { roundOver } from '@/shared/roundOver';
import type { RequestState } from '@/shared/useRequest';

type Props = {
  view: InPhase<PlayerView, 'round'>;
  online: boolean;
  pressing: RequestState;
  onPress?: () => void;
};

/**
 * A player looks at the TV, not here: the button is wide and under the thumb, and nothing moves
 * when the words change.
 */
export function Round({ view, online, pressing, onPress }: Props) {
  const sending = pressing === 'sending';
  const canPress = online && view.status.kind === 'open' && !sending;

  return (
    <div className="flex w-full max-w-sm flex-1 flex-col gap-5">
      <header className="flex min-h-32 flex-1 flex-col items-center justify-center">
        <h1 className="max-w-full text-2xl break-words text-slate-300">{view.name}</h1>
        <p className="text-7xl font-bold tabular-nums">{view.score}</p>
      </header>
      <Banner {...bannerFor(view, online, pressing)} />
      <button
        disabled={!canPress}
        onClick={onPress}
        className={`min-h-52 flex-[1.4] touch-manipulation rounded-3xl text-4xl font-bold ${buttonColor(canPress, sending)}`}
      >
        {sending ? 'Надіслано…' : 'Відповісти'}
      </button>
    </div>
  );
}

function buttonColor(canPress: boolean, sending: boolean): string {
  if (canPress) return 'bg-emerald-600 active:bg-emerald-800';
  if (sending) return 'bg-emerald-950 text-emerald-200';
  return 'bg-slate-800 text-slate-500';
}

type BannerProps = { message: string; detail?: string; color?: string; failed?: boolean };

function Banner({ message, detail, color = 'bg-slate-800', failed = false }: BannerProps) {
  return (
    <div className={`flex h-40 flex-col justify-center rounded-2xl p-4 ${color}`}>
      <p className="text-2xl font-bold break-words">{message}</p>
      {detail && (
        <p role={failed ? 'alert' : undefined} className="text-lg">
          {detail}
        </p>
      )}
    </div>
  );
}

function bannerFor(
  { name, status }: InPhase<PlayerView, 'round'>,
  online: boolean,
  pressing: RequestState,
): BannerProps {
  if (!online) {
    return {
      message: 'Немає звʼязку',
      detail: 'Кнопка запрацює, щойно він повернеться',
      color: 'border border-amber-300 text-amber-300',
    };
  }

  switch (status.kind) {
    case 'board':
      if (status.chooser !== name) return { message: `Обирає ${status.chooser}` };
      return { message: 'Обираєте ви', detail: 'Назвіть питання вголос' };
    case 'open':
      if (typeof pressing === 'string') return { message: 'Питання на телевізорі' };
      return { message: 'Питання на телевізорі', detail: pressing.refused, failed: true };
    case 'attempt':
      return {
        message: 'Ви перші',
        detail: 'Кажіть відповідь уголос',
        color: 'bg-amber-300 text-slate-950',
      };
    case 'other-attempt':
      if (status.lateBy === null) return { message: `Відповідає ${status.player}` };
      return {
        message: `Відповідає ${status.player}`,
        detail: `Ви пізніше на ${status.lateBy} мс`,
        color: 'bg-indigo-800',
      };
    case 'out':
      return {
        message: 'Ваша відповідь неправильна',
        detail: 'Чекайте на наступне питання',
        color: 'bg-red-900',
      };
    case 'answer':
      return { message: 'Відповідь на телевізорі' };
    case 'round-over':
      return { message: roundOver(status.roundName), detail: 'Рахунок усіх на телевізорі' };
  }
}
