import { useState } from 'react';
import { BigButton } from '@/shared/BigButton';
import { Refusal } from '@/shared/Refusal';
import type { RequestState } from '@/shared/useRequest';

type Props = {
  online: boolean;
  /** The code from the QR code, or empty when the player types it. */
  roomCode: string;
  joining: RequestState;
  onJoin?: (roomCode: string, name: string) => void;
};

const field = 'w-full rounded-xl border border-slate-500 bg-slate-800 px-4 py-3 text-2xl';

export function JoinPlayer({ online, roomCode, joining, onJoin }: Props) {
  const [code, setCode] = useState(roomCode);
  const [name, setName] = useState('');

  return (
    <form
      className="flex w-full max-w-sm flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        onJoin?.(code.trim(), name);
      }}
    >
      <h1 className="text-4xl font-bold">Гравець</h1>
      <label className="text-left">
        Код кімнати
        <input
          className={field}
          inputMode="numeric"
          autoComplete="off"
          value={code}
          onChange={(event) => setCode(event.target.value)}
        />
      </label>
      <label className="text-left">
        Імʼя
        <input
          className={field}
          autoComplete="off"
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
      </label>
      <BigButton disabled={!online || joining === 'sending'}>Увійти</BigButton>
      <Refusal request={joining} />
    </form>
  );
}
