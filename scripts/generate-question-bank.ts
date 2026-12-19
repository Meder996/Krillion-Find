import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { findLocalCandidates } from '../src/engine/knowledge';

const letters = 'abcdefghijklmnopqrstuvwxyz'.split('');
const numberWords = ['one', 'two', 'three', 'four'];
const occurrencePhrase = (count: number, letter: string) => count === 1 ? `one ${letter}` : `${numberWords[count - 1]} ${letter}'s`;
const subjects = [
  { noun: 'country', article: 'a' },
  { noun: 'fruit', article: 'a' },
  { noun: 'animal', article: 'an' },
  { noun: 'occupation', article: 'an' },
  { noun: 'chemical element', article: 'a' }
];
type Item = { question: string; category: string; totalAnswers: number; topAnswers: Array<{ answer: string; tier: string; score: number }> };
const buckets = new Map<string, Item[]>();
const seen = new Set<string>();
function add(subject: typeof subjects[number], family: string, question: string) {
  const normalized = question.toLowerCase().replace(/\s+/g, ' ').trim();
  if (seen.has(normalized)) return;
  const { category, groups } = findLocalCandidates(question, 300);
  const answers = Object.values(groups).flat().sort((a, b) => b.score - a.score);
  if (!answers.length) return;
  seen.add(normalized);
  const bucket = `${subject.noun}:${family}`;
  const list = buckets.get(bucket) || [];
  list.push({ question, category, totalAnswers: answers.length, topAnswers: answers.slice(0, 5).map(({ answer, tier, score }) => ({ answer, tier, score })) });
  buckets.set(bucket, list);
}

for (const subject of subjects) {
  const base = `Name ${subject.article} ${subject.noun}`;
  for (let count = 3; count <= 24; count++) {
    add(subject, 'letter-count', `${base} with exactly ${count} letters`);
    for (const letter of letters) {
      add(subject, 'count-and-exclusion', `${base} with exactly ${count} letters and no letter ${letter.toUpperCase()}`);
      add(subject, 'count-and-start', `${base} with exactly ${count} letters starting with ${letter.toUpperCase()}`);
      add(subject, 'count-and-end', `${base} with exactly ${count} letters ending with ${letter.toUpperCase()}`);
      for (let occurrence = 1; occurrence <= 3; occurrence++) {
        const char = letter.toUpperCase(); const quantity = occurrencePhrase(occurrence, char);
        add(subject, 'length-and-letter-count', `${base} with exactly ${count} letters and exactly ${quantity}`);
      }
    }
  }
  for (const letter of letters) {
    const char = letter.toUpperCase();
    add(subject, 'no-letter', `${base} with no letter ${char}`);
    add(subject, 'starts-with', `${base} starting with ${char}`);
    add(subject, 'ends-with', `${base} ending with ${char}`);
    add(subject, 'unique-letters', `${base} with no repeated letters and no letter ${char}`);
    for (let occurrence = 1; occurrence <= 4; occurrence++) {
      const quantity = occurrencePhrase(occurrence, char);
      add(subject, 'letter-count', `${base} with exactly ${quantity}`);
      for (const excluded of letters) if (excluded !== letter) {
        add(subject, 'letter-count-and-exclusion', `${base} with exactly ${quantity} and no letter ${excluded.toUpperCase()}`);
      }
    }
    for (const excluded of letters) if (excluded !== letter) {
      add(subject, 'starts-and-exclusion', `${base} starting with ${char} and no letter ${excluded.toUpperCase()}`);
      add(subject, 'ends-and-exclusion', `${base} ending with ${char} and no letter ${excluded.toUpperCase()}`);
    }
    for (const end of letters) add(subject, 'starts-and-ends', `${base} starting with ${char} and ending with ${end.toUpperCase()}`);
  }
  for (let count = 1; count <= 3; count++) {
    for (const excluded of letters) add(subject, 'word-count-and-exclusion', `${base} with exactly ${count} words and no letter ${excluded.toUpperCase()}`);
  }
}

// Interleave prompt families so the first page is varied; select only items with at least two answers when possible.
const queues = [...buckets.entries()].map(([key, items]) => ({ key, items: items.filter(item => item.totalAnswers >= 2), fallback: items, index: 0 }));
const selected: Item[] = [];
let moved = true;
while (selected.length < 1000 && moved) {
  moved = false;
  for (const queue of queues) {
    const list = queue.items.length ? queue.items : queue.fallback;
    while (queue.index < list.length && selected.some(item => item.question === list[queue.index].question)) queue.index++;
    if (queue.index < list.length && selected.length < 1000) {
      selected.push(list[queue.index++]); moved = true;
    }
  }
}
if (selected.length < 1000) throw new Error(`Only generated ${selected.length} answered questions; need 1,000.`);
const outputPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public/data/question-bank.json');
mkdirSync(path.dirname(outputPath), { recursive: true });
writeFileSync(outputPath, JSON.stringify(selected));
console.log(`Wrote ${selected.length} distinct prompts with answers to ${outputPath}`);
console.log(`Prompts by category: ${Object.entries(selected.reduce<Record<string, number>>((counts, item) => { counts[item.category] = (counts[item.category] || 0) + 1; return counts; }, {})).map(([category, count]) => `${category}=${count}`).join(', ')}`);
