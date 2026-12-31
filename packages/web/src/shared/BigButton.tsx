import type { ComponentProps } from 'react';

type Props = Omit<ComponentProps<'button'>, 'className'> & {
  /** For what is not the main thing to do on the screen. */
  secondary?: boolean;
};

export function BigButton({ secondary = false, ...props }: Props) {
  return (
    <button
      {...props}
      className={`w-full max-w-sm rounded-xl px-6 py-5 text-2xl font-bold disabled:opacity-50 ${
        secondary ? 'bg-slate-700' : 'bg-emerald-600'
      }`}
    />
  );
}
