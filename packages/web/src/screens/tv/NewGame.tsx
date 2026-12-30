import { useState, type ChangeEvent } from 'react';
import type { Connection } from '@/connection/connection';
import { StartScreen, type Upload } from './StartScreen';

type Props = { online: boolean; openGame: Connection['openGame'] };

export function NewGame({ online, openGame }: Props) {
  const [upload, setUpload] = useState<Upload>('idle');

  const send = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;

    setUpload('sending');
    try {
      const result = await openGame(file);
      setUpload(result.ok ? 'idle' : { errors: result.errors });
    } catch {
      setUpload('failed');
    }
    // Without this the browser ignores choosing the same file again after it was corrected.
    input.value = '';
  };

  return <StartScreen online={online} upload={upload} onChange={send} />;
}
