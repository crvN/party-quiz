import type { Joining } from './useJoining';

type Props = { joining: Joining };

export function Refusal({ joining }: Props) {
  if (typeof joining === 'string') return null;
  return (
    <p role="alert" className="text-amber-300">
      {joining.refused}
    </p>
  );
}
