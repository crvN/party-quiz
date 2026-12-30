type Props = { online: boolean };

export function ConnectionStatus({ online }: Props) {
  return (
    <p role="status" className={online ? 'text-emerald-400' : 'text-amber-300'}>
      {online ? 'На звʼязку' : 'Зʼєднуємось…'}
    </p>
  );
}
