import type { InPhase, Score, TvCategory, TvView } from '@party-quiz/game';

type Props = { view: InPhase<TvView, 'board'> };

export function Board({ view }: Props) {
  const { roundName, categories, players, chooser } = view;
  // Every column has the rows of the longest one, so the prices line up across the board.
  const rowCount = Math.max(...categories.map(({ questions }) => questions.length));

  return (
    <div className="flex min-h-0 w-full flex-1 gap-[2cqw]">
      <div className="flex min-w-0 flex-1 gap-[0.5cqw]">
        {/* The board of a round never changes its order, so the position identifies a category. */}
        {categories.map((category, index) => (
          <Category
            key={index}
            category={category}
            rowCount={rowCount}
            nameSize={nameSize(category.name, categories.length)}
          />
        ))}
      </div>
      <aside className="flex w-[25%] flex-col gap-[1.5cqw]">
        <h1>
          <span className="block text-[1.6cqw] text-slate-300">{roundName} · Обирає</span>{' '}
          <span className="block text-[2.6cqw] leading-tight font-bold break-words text-amber-300">
            {chooser}
          </span>
        </h1>
        <Scores players={players} chooser={chooser} />
      </aside>
    </div>
  );
}

type CategoryProps = { category: TvCategory; rowCount: number; nameSize: string };

function Category({ category: { name, questions }, rowCount, nameSize }: CategoryProps) {
  const finished = questions.every(({ played }) => played);

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-[0.5cqw]">
      <h2
        className={`flex h-[8cqw] items-center justify-center rounded-[0.6cqw] bg-slate-800 px-[0.3cqw] text-center leading-tight font-bold ${
          finished ? 'opacity-40' : ''
        }`}
        style={{ fontSize: nameSize }}
      >
        <span className="max-w-full break-words">{name}</span>
      </h2>
      <ul
        aria-label={name}
        className="grid min-h-0 flex-1 gap-[0.5cqw]"
        style={{
          gridTemplateRows: `repeat(${rowCount}, minmax(0, 1fr))`,
          maxHeight: `${rowCount * 11.5}cqw`,
        }}
      >
        {questions.map(({ price, played }, index) => (
          <li
            key={index}
            className={`flex items-center justify-center rounded-[0.6cqw] text-[3.2cqw] font-bold ${
              played ? 'bg-slate-900' : 'bg-indigo-700 text-amber-300'
            }`}
          >
            {!played && price}
          </li>
        ))}
      </ul>
    </div>
  );
}

type ScoresProps = { players: Score[]; chooser: string };

function Scores({ players, chooser }: ScoresProps) {
  const leadersFirst = players.toSorted((a, b) => b.score - a.score);

  return (
    <ol aria-label="Рахунок">
      {leadersFirst.map(({ name, score }) => (
        <li
          key={name}
          className="flex items-baseline justify-between gap-[1cqw] border-t border-slate-700 py-[0.35cqw]"
        >
          <span
            className={`min-w-0 truncate text-[1.65cqw] ${name === chooser ? 'text-amber-300' : ''}`}
          >
            {name}
          </span>
          <span className="text-[2.2cqw] font-bold tabular-nums">{score}</span>
        </li>
      ))}
    </ol>
  );
}

/** Fewer categories leave room for bigger names. A long word gets smaller instead of breaking. */
function nameSize(name: string, categoryCount: number): string {
  const longestWord = Math.max(...name.split(' ').map((word) => word.length));
  // All widths are in hundredths of the screen: the columns share 66 of them.
  const columnWidth = 66 / categoryCount - 0.6;
  // A bold letter takes about 0.63 of its size.
  const fittingWord = columnWidth / (longestWord * 0.63);
  return `${Math.min(2.8, 11.4 / categoryCount, fittingWord)}cqw`;
}
