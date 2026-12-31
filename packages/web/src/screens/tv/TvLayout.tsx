import type { ReactNode } from 'react';
import { ConnectionStatus } from '@/shared/ConnectionStatus';

type Props = { online: boolean; children: ReactNode };

/**
 * Sizes follow the width of the screen, so the TV stays readable from a distance.
 * The connection is mentioned only when it is lost: the board needs the height.
 */
export function TvLayout({ online, children }: Props) {
  return (
    <div className="@container h-full">
      <main className="flex h-full flex-col items-center justify-center gap-[2cqw] p-[3cqw] text-[3cqw]">
        {children}
        {!online && <ConnectionStatus online={online} />}
      </main>
    </div>
  );
}
