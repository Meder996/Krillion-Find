import { NextResponse } from 'next/server';
import { z } from 'zod';
import { countLetters, inferConstraints } from '@/engine/knowledge';
const schema = z.object({ query: z.string().min(1).max(500), answers: z.array(z.string().max(100)).max(100) });
export async function POST(request: Request) {
 const body = schema.safeParse(await request.json().catch(() => null));
 if (!body.success) return NextResponse.json({ error: 'Invalid validation request' }, { status: 400 });
 const { constraints } = inferConstraints(body.data.query);
 const results = body.data.answers.map(answer => {
  const text = answer.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); const letters = countLetters(answer);
  const checks = constraints.map(c => ({ constraint: c.label, passed: c.type === 'letter_count' ? letters === Number(c.value) : c.type === 'min_letters' ? letters >= Number(c.value) : c.type === 'max_letters' ? letters <= Number(c.value) : c.type === 'forbidden_letter' ? !text.includes(String(c.value)) : c.type === 'required_letter' ? text.includes(String(c.value)) : c.type === 'unique_letters' ? (() => { const letters = text.replace(/[^a-z]/g, ''); return new Set(letters).size === letters.length; })() : c.type === 'word_count' ? answer.trim().split(/\s+/).length === Number(c.value) : c.type === 'starts_with' ? text.startsWith(String(c.value)) : c.type === 'ends_with' ? text.endsWith(String(c.value)) : c.type === 'letter_occurrences' ? (() => { const [char, n] = String(c.value).split(':'); return (text.match(new RegExp(char, 'g')) || []).length === Number(n); })() : true }));
  return { answer, letterCount: letters, valid: checks.every(c => c.passed), checks };
 });
 return NextResponse.json({ results });
}
