import { BigButton } from '@/shared/BigButton';
import { Refusal } from '@/shared/Refusal';
import type { RequestState } from '@/shared/useRequest';

type Props = { online: boolean; invited: boolean; joining: RequestState; onJoin?: () => void };

/** Joining takes a tap: the key works once, and a link preview must not use it up. */
export function JoinHost({ online, invited, joining, onJoin }: Props) {
  return (
    <>
      <h1 className="text-4xl font-bold">Хост</h1>
      {invited ? (
        <BigButton disabled={!online || joining === 'sending'} onClick={onJoin}>
          Вести гру
        </BigButton>
      ) : (
        <p>Відскануйте QR-код хоста на телевізорі.</p>
      )}
      <Refusal request={joining} />
    </>
  );
}
