/** «Раунд 1 завершено». A round with a name of its own, such as «Розминка», needs the word too. */
export function roundOver(roundName: string): string {
  const name = /^раунд\s/i.test(roundName) ? roundName : `Раунд «${roundName}»`;
  return `${name} завершено`;
}
