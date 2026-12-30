import type { ComponentProps } from 'react';

export function BigButton(props: Omit<ComponentProps<'button'>, 'className'>) {
  return (
    <button
      {...props}
      className="w-full max-w-sm rounded-xl bg-emerald-600 px-6 py-5 text-2xl font-bold disabled:opacity-50"
    />
  );
}
