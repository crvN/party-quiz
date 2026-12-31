import type { ReactNode } from 'react';
import { ConnectionStatus } from './ConnectionStatus';

type Props = { online: boolean; children: ReactNode };

export function PhoneLayout({ online, children }: Props) {
  return (
    <main className="flex min-h-full flex-col items-center justify-center gap-6 p-6 text-center text-xl">
      {children}
      <ConnectionStatus online={online} />
    </main>
  );
}
