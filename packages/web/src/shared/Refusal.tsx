import type { RequestState } from './useRequest';

type Props = { request: RequestState };

export function Refusal({ request }: Props) {
  if (typeof request === 'string') return null;
  return (
    <p role="alert" className="text-amber-300">
      {request.refused}
    </p>
  );
}
