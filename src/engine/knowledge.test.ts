import { describe, expect, it } from 'vitest';
import { countLetters, findLocalCandidates } from './knowledge';
import { demoPrompts } from '@/data/mock-prompts';
import questionBank from '../../public/data/question-bank.json';
import countryData from '@/data/countries.json';

const cases: Array<[string, string, boolean]> = [
 ['Ackee','fruit with exactly 5 letters',true],['Mango','fruit with exactly 5 letters',true],['Peach','fruit with exactly 5 letters',true],['Lemon','fruit with exactly 5 letters',true],['Salak','fruit with exactly 5 letters',true],['Guava','fruit with exactly 5 letters',true],
 ['Chad','country with no letter e',true],['Togo','country with no letter e',true],['Mali','country with no letter e',true],['Laos','country with no letter e',true],['Fiji','country with no letter e',true],['Iraq','country with no letter e',true],['Oman','country with no letter e',true],['Qatar','country with no letter e',true],['Sudan','country with no letter e',true],['Syria','country with no letter e',true],['Cuba','country with no letter e',true],['Iran','country with no letter e',true],
 ['Embalmer','job where you wear gloves',true],['Cryogenicist','job where you wear gloves',true],['Falconer','job where you wear gloves',true],['Glassblower','job where you wear gloves',true],['Histotechnician','job where you wear gloves',true],['Beekeeper','job where you wear gloves',true],['Metallurgist','job where you wear gloves',true],['Tattooist','job where you wear gloves',true],['Stagehand','job where you wear gloves',true],['Forensic technician','job where you wear gloves',true],
 ['Alpaca','animal with two a',false],['Anaconda','animal with two a',false],['Aardvark','animal with two a',false],['Macaw','animal with two a',true],['Jaguar','animal with two a',true],['Salamander','animal with two a',false],
 ['Togo','country with exactly 4 letters',true],['Chad','country with exactly 4 letters',true],['Mali','country with exactly 4 letters',true],['Laos','country with exactly 4 letters',true],
 ['Chad','country starting with c',true],['Cuba','country starting with c',true],['Togo','country starting with c',false],
 ['Chad','country ending with d',true],['Togo','country ending with d',false],['Oman','country with no letter a',false],['Fiji','country with no letter a',true],['Qatar','country with no letter a',false],
 ['Ackee','fruit with exactly 2 e letters',true],['Mango','fruit with exactly 2 a',false],['Salak','fruit with no letter e',true],['Lemon','fruit with no letter e',false]
];

describe('deterministic answer constraints', () => {
 it.each(cases)('%s against \"%s\" => %s', (answer, query, expected) => {
  const found = findLocalCandidates(query, 300).groups;
  const actual = Object.values(found).flat().some(item => item.answer.toLowerCase() === answer.toLowerCase());
  expect(actual).toBe(expected);
 });
 it('parses number words and counts accented characters consistently', () => {
  expect(countLetters('Café')).toBe(4);
  expect(Object.values(findLocalCandidates('fruit with exactly five letters').groups).flat()).toHaveLength(6);
  expect(Object.values(findLocalCandidates('animal with two A’s').groups).flat().map(a => a.answer)).toEqual(['Macaw', 'Jaguar']);
 });
 it.each(demoPrompts)('has manually curated answers for demo prompt: $question', ({ question, answers }) => {
  const found = Object.values(findLocalCandidates(question, 300).groups).flat().map(item => item.answer.toLowerCase());
  expect(found.length).toBeGreaterThan(0);
  for (const answer of answers) expect(found).toContain(answer.toLowerCase());
 });
 it('ships 1,000 distinct question-bank prompts with valid answer previews', () => {
  expect(questionBank).toHaveLength(1000);
  expect(new Set(questionBank.map(item => item.question.toLowerCase())).size).toBe(1000);
  expect(countryData.countries.length).toBeGreaterThan(190);
  expect(countryData.license).toBe('ODbL-1.0');
  for (const item of questionBank) {
   expect(item.totalAnswers).toBeGreaterThan(0);
   const found = new Set(Object.values(findLocalCandidates(item.question, 300).groups).flat().map(answer => answer.answer.toLowerCase()));
   for (const answer of item.topAnswers) expect(found).toContain(answer.answer.toLowerCase());
  }
 });
 it('validates multiple occurrence, exclusion, repetition, required-letter, and word-count constraints', () => {
  expect(Object.values(findLocalCandidates('animal with exactly two A’s and no letter E').groups).flat().map(a => a.answer)).toEqual(['Macaw', 'Jaguar']);
  const unique = Object.values(findLocalCandidates('country with no repeated letters', 300).groups).flat().map(a => a.answer);
  expect(unique).toContain('China'); expect(unique).toContain('Iraq'); expect(unique).not.toContain('Togo');
  const twoWords = Object.values(findLocalCandidates('profession with exactly two words').groups).flat().map(a => a.answer);
  expect(twoWords).toContain('Forensic technician'); expect(twoWords).not.toContain('Surgeon');
  expect(Object.values(findLocalCandidates('Job where you wear gloves', 3).groups).flat()).toHaveLength(3);
  expect(Object.values(findLocalCandidates('fruit containing the letter g').groups).flat().map(a => a.answer)).toContain('Mango');
 });
 it('returns nothing for a no-match category and constraint', () => { expect(Object.values(findLocalCandidates('fruit with exactly 99 letters').groups).flat()).toHaveLength(0); });
});
