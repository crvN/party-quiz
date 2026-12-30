export type Answer = { text: string; note: string | null };
export type Question = { price: number; text: string; answer: Answer };
export type Category = { name: string; questions: Question[] };
export type Round = { name: string; categories: Category[] };
export type Final = { hint: string; question: string; answer: Answer };
export type QuestionSet = { rounds: Round[]; final: Final };

/** A mistake in the file, worded for its author. Lines count from 1. */
export type QuestionSetError = { line: number; reason: string };

export type ParseResult =
  | { ok: true; questionSet: QuestionSet }
  | { ok: false; errors: QuestionSetError[] };

/**
 * Reads a question set and collects every mistake in it, so the author can fix them in one go.
 * The reasons never quote the file: the TV shows them to everyone in the room.
 */
export function parseQuestionSet(source: string): ParseResult {
  // Reading another encoding as UTF-8 leaves this character in place of letters, on every line.
  const unreadable = source.indexOf('\uFFFD');
  if (unreadable !== -1) {
    const line = source.slice(0, unreadable).split('\n').length;
    return { ok: false, errors: [{ line, reason: 'Файл збережено не в UTF-8' }] };
  }
  return new Reader().read(source);
}

const noAnswer: Answer = { text: '', note: null };

/**
 * After a mistake the reader goes on as if the line were right, so that one slip
 * does not cause a list of errors. What it has built is used only without errors.
 */
class Reader {
  private readonly errors: QuestionSetError[] = [];
  private readonly rounds: (Round & { line: number })[] = [];
  private readonly emptyCategories = new Map<Category, number>();
  private final: (Final & { line: number }) | null = null;
  private inFinal = false;
  /** The question whose answer has not been read yet. */
  private unanswered: { line: number; target: { answer: Answer } } | null = null;
  /** An unknown line was probably a question, so an answer after it is not one more mistake. */
  private afterUnknownLine = false;
  private categoryInFinal = false;

  read(source: string): ParseResult {
    let lastLine = 1;
    source.split('\n').forEach((raw, index) => {
      const text = raw.trim();
      if (!text) return;
      lastLine = index + 1;
      this.readLine(lastLine, text);
    });
    this.finish(lastLine);

    if (this.errors.length > 0 || !this.final) {
      return { ok: false, errors: this.errors.toSorted((a, b) => a.line - b.line) };
    }
    const { hint, question, answer } = this.final;
    const rounds = this.rounds.map(({ name, categories }) => ({ name, categories }));
    return { ok: true, questionSet: { rounds, final: { hint, question, answer } } };
  }

  private report(line: number, reason: string) {
    this.errors.push({ line, reason });
  }

  private readLine(line: number, text: string) {
    if (text.startsWith('=')) return this.readAnswer(line, text.slice(1).trim());

    const heading = /^(##?)(?!#)(.*)$/.exec(text);
    if (heading) {
      const name = heading[2]!.trim();
      const isCategory = heading[1] === '##';
      this.expectAnswered();
      if (/^фінал:?$/i.test(name)) {
        if (isCategory) this.report(line, 'Фінал починається з одного #');
        return this.startFinal(line);
      }
      return isCategory ? this.readCategory(line, name) : this.readRound(line, name);
    }

    const colon = text.indexOf(':');
    if (colon === -1) return this.readUnknown(line, text);
    const label = text.slice(0, colon).trim();
    const value = text.slice(colon + 1).trim();
    if (this.inFinal) this.readFinalLine(line, label, value);
    else this.readQuestion(line, label, value);
  }

  private readUnknown(line: number, text: string) {
    const isPriced = !this.inFinal && /^\d+\s/.test(text);
    if (isPriced) this.expectAnswered();
    if (!this.categoryInFinal) {
      this.report(line, isPriced ? 'Після ціни немає двокрапки' : 'Незрозумілий рядок');
    }
    this.afterUnknownLine = true;
    const category = this.rounds.at(-1)?.categories.at(-1);
    if (category) this.emptyCategories.delete(category);
  }

  private readRound(line: number, name: string) {
    if (!name) this.report(line, 'Раунд без назви');
    if (this.inFinal && this.final) this.report(this.final.line, 'Фінал має бути останнім');
    this.inFinal = false;
    this.categoryInFinal = false;
    this.rounds.push({ line, name, categories: [] });
  }

  private readCategory(line: number, name: string) {
    if (!name) this.report(line, 'Категорія без назви');
    if (this.inFinal) {
      this.categoryInFinal = true;
      return this.report(line, 'У фіналі немає категорій');
    }
    if (this.rounds.length === 0) {
      this.report(line, 'Категорія поза раундом');
      this.rounds.push({ line, name: '', categories: [] });
    }
    const category = { name, questions: [] };
    this.rounds.at(-1)!.categories.push(category);
    this.emptyCategories.set(category, line);
  }

  private readQuestion(line: number, label: string, text: string) {
    this.expectAnswered();
    const price = /^[1-9]\d*$/.test(label) ? Number(label) : NaN;
    if (!Number.isSafeInteger(price)) {
      this.report(line, 'Неправильна ціна: потрібне ціле число, більше за 0');
    }
    if (!text) this.report(line, 'Порожнє питання');

    if (this.rounds.length === 0) this.rounds.push({ line, name: '', categories: [] });
    const { categories } = this.rounds.at(-1)!;
    if (categories.length === 0) {
      this.report(line, 'Питання поза категорією');
      categories.push({ name: '', questions: [] });
    }
    const category = categories.at(-1)!;
    const question = { price, text, answer: noAnswer };
    category.questions.push(question);
    this.emptyCategories.delete(category);
    this.unanswered = { line, target: question };
  }

  private startFinal(line: number) {
    if (this.final) this.report(line, 'Фінал може бути лише один');
    this.finishFinal();
    this.final = { line, hint: '', question: '', answer: noAnswer };
    this.inFinal = true;
  }

  private readFinalLine(line: number, label: string, value: string) {
    const final = this.final!;
    const name = label.toLowerCase();
    if (name === 'натяк') {
      if (final.hint) this.report(line, 'Натяк може бути лише один');
      if (!value) this.report(line, 'Порожній натяк');
      final.hint = value || label;
    } else if (name === 'питання') {
      this.expectAnswered();
      if (final.question) this.report(line, 'Питання у фіналі може бути лише одне');
      if (!value) this.report(line, 'Порожнє питання');
      final.question = value || label;
      this.unanswered = { line, target: final };
    } else this.readUnknown(line, value);
  }

  private readAnswer(line: number, value: string) {
    if (!this.unanswered) {
      if (!this.afterUnknownLine) this.report(line, 'Відповідь без питання');
      this.afterUnknownLine = false;
      return;
    }
    const answer = splitNote(value);
    if (!answer.text) this.report(line, 'Порожня відповідь');
    // Left alone, the note would stay in the answer, which the TV shows.
    if (value.split('(').length > value.split(')').length) this.report(line, 'Дужку не закрито');
    this.unanswered.target.answer = answer;
    this.unanswered = null;
  }

  private expectAnswered() {
    this.afterUnknownLine = false;
    if (this.unanswered) this.report(this.unanswered.line, 'Питання без відповіді');
    this.unanswered = null;
  }

  private finish(lastLine: number) {
    this.expectAnswered();
    this.finishFinal();
    if (!this.final) this.report(lastLine, 'Немає фіналу');
    if (this.rounds.length === 0) this.report(1, 'Немає жодного раунду');
    for (const { line, categories } of this.rounds) {
      if (categories.length === 0) this.report(line, 'Порожній раунд');
    }
    for (const line of this.emptyCategories.values()) this.report(line, 'Порожня категорія');
  }

  private finishFinal() {
    if (!this.final) return;
    if (!this.final.hint) this.report(this.final.line, 'У фіналі немає натяку');
    if (!this.final.question) this.report(this.final.line, 'У фіналі немає питання');
  }
}

/** The note is the last pair of brackets, set off by a space; it may hold one more level of them and end with a full stop. */
function splitNote(value: string): Answer {
  const match = /^(.*?)(?:^|\s)\(((?:[^()]|\([^()]*\))*)\)\.?$/.exec(value);
  if (!match) return { text: value, note: null };
  return { text: match[1]!.trim(), note: match[2]!.trim() || null };
}
