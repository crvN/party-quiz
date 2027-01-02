import type { ComponentProps } from 'react';

type Props = Omit<ComponentProps<'button'>, 'className'> & {
  /** For what is not the main thing to do on the screen. */
  secondary?: boolean;
  /** For what costs a player points or cannot be taken back. */
  danger?: boolean;
  /** For two buttons in one row: long words must fit the narrowest phone. */
  half?: boolean;
};

export function BigButton({ secondary = false, danger = false, half = false, ...props }: Props) {
  const color = secondary ? 'bg-slate-700' : danger ? 'bg-red-700' : 'bg-emerald-600';
  return (
    <button
      {...props}
      className={`w-full max-w-sm rounded-xl py-5 font-bold disabled:opacity-50 ${half ? 'px-1 text-xl' : 'px-6 text-2xl'} ${color}`}
    />
  );
}
