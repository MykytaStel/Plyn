import { describe, expect, it } from 'vitest';
import { continuesAfterAbbreviation } from './abbreviations';

describe('continuesAfterAbbreviation', () => {
  it.each([
    ['у м.', 'Київ'],
    ['Ask Dr.', 'Smith'],
    ['газети, т.', 'д. та інше'],
    ['газети, т.', 'ін. речі'],
    ['VIII ст. н.', 'е. було'],
    ['tools, e.', 'g. a saw'],
    ['I.', 'E. that']
  ])('"%s" + "%s" is one sentence', (prev, next) => {
    expect(continuesAfterAbbreviation(prev, next)).toBe(true);
  });

  it.each([
    ['Take vitamin E.', 'Every day'],
    ['Це кінець.', 'Новий'],
    ['газети, т.', 'Далі'],
    ['letter i.', 'Then'],
    ['', 'Text']
  ])('"%s" + "%s" are two sentences', (prev, next) => {
    expect(continuesAfterAbbreviation(prev, next)).toBe(false);
  });
});
