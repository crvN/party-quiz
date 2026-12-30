import { expect, test } from 'vitest';
import { parseQuestionSet } from './questionSet.js';

// No view shows questions or notes yet, so this test reads the parsed set itself.
test('keeps rounds of any size, English text and notes from a file saved on Windows', () => {
  const source = [
    '\uFEFF# Round one',
    '## IT',
    '50: What does "URL: address" mean?',
    '= Uniform Resource Locator (accept: web address)',
    '## Кіно',
    '100: Хто зіграв Нео?',
    '= Кіану Рівз   (досить прізвища (Рівз))',
    '1000: Який фільм вийшов 1999 року?',
    '= Матриця (1999) (рік не обовʼязковий)',
    '# Раунд 2',
    '## Код',
    '7: Як викликати f?',
    '= f(x)',
    '# Фінал',
    'Натяк: Космос',
    'Питання: Яка планета найменша?',
    '= Меркурій (Mercury).',
    '',
  ].join('\r\n');

  expect(parseQuestionSet(source)).toEqual({
    ok: true,
    questionSet: {
      rounds: [
        {
          name: 'Round one',
          categories: [
            {
              name: 'IT',
              questions: [
                {
                  price: 50,
                  text: 'What does "URL: address" mean?',
                  answer: { text: 'Uniform Resource Locator', note: 'accept: web address' },
                },
              ],
            },
            {
              name: 'Кіно',
              questions: [
                {
                  price: 100,
                  text: 'Хто зіграв Нео?',
                  answer: { text: 'Кіану Рівз', note: 'досить прізвища (Рівз)' },
                },
                {
                  price: 1000,
                  text: 'Який фільм вийшов 1999 року?',
                  answer: { text: 'Матриця (1999)', note: 'рік не обовʼязковий' },
                },
              ],
            },
          ],
        },
        {
          name: 'Раунд 2',
          categories: [
            {
              name: 'Код',
              questions: [
                { price: 7, text: 'Як викликати f?', answer: { text: 'f(x)', note: null } },
              ],
            },
          ],
        },
      ],
      final: {
        hint: 'Космос',
        question: 'Яка планета найменша?',
        answer: { text: 'Меркурій', note: 'Mercury' },
      },
    },
  });
});
