import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { findLocalCandidates, inferConstraints, localLookup, countLetters } from '@/engine/knowledge';
import type { Candidate, LookupResult, Tier } from '@/engine/types';
import { generateCandidates } from '@/lib/ai-provider';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const RequestSchema = z.object({ query: z.string().trim().min(3).max(500), mode: z.enum(['instant', 'deep']).default('instant'), max_answers: z.number().int().min(1).max(80).default(35), language: z.string().min(2).max(20).default('en') }).strict();
const tiers: Tier[] = ['one', 'deep', 'rare', 'trap'];
const limiter = new Map<string, { count: number; start: number }>();

function validateCandidate(candidate: Candidate, constraints: ReturnType<typeof inferConstraints>['constraints']) {
  const answer = candidate.answer.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const count = countLetters(candidate.answer);
  return constraints.every(c => {
    if (c.type === 'letter_count') return count === Number(c.value);
    if (c.type === 'min_letters') return count >= Number(c.value);
    if (c.type === 'max_letters') return count <= Number(c.value);
    if (c.type === 'forbidden_letter') return !answer.includes(String(c.value));
    if (c.type === 'required_letter') return answer.includes(String(c.value));
    if (c.type === 'unique_letters') { const only = answer.replace(/[^a-z]/g, ''); return new Set(only).size === only.length; }
    if (c.type === 'word_count') return candidate.answer.trim().split(/\s+/).length === Number(c.value);
    if (c.type === 'starts_with') return answer.startsWith(String(c.value));
    if (c.type === 'ends_with') return answer.endsWith(String(c.value));
    if (c.type === 'letter_occurrences') { const [letter, n] = String(c.value).split(':'); return (answer.match(new RegExp(letter, 'g')) || []).length === Number(n); }
    return true;
  });
}
function tierFor(score: number): Tier { return score >= 93 ? 'one' : score >= 75 ? 'deep' : score >= 35 ? 'rare' : 'trap'; }

export async function POST(request: NextRequest) {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0] || 'unknown'; const now = Date.now();
  const state = limiter.get(ip);
  if (state && now - state.start < 60000 && state.count >= 30) return NextResponse.json({ error: 'Rate limit reached' }, { status: 429 });
  limiter.set(ip, !state || now - state.start >= 60000 ? { count: 1, start: now } : { ...state, count: state.count + 1 });
  const parsed = RequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Invalid lookup request', details: parsed.error.flatten() }, { status: 400 });
  const started = Date.now(); const { query, mode, max_answers, language } = parsed.data;
  const { category, constraints, groups: localGroups } = findLocalCandidates(query, max_answers);
  const localTotal = Object.values(localGroups).reduce((n, group) => n + group.length, 0);
  try {
    const generated = await generateCandidates(query, mode, language, max_answers);
    if (!generated.length) return NextResponse.json(localLookup(query, started, true, max_answers));
    const groups: LookupResult['groups'] = { one: [], deep: [], rare: [], trap: [] };
    const seen = new Set<string>();
    for (const raw of generated) {
      if (Object.values(groups).reduce((count, list) => count + list.length, 0) >= max_answers) break;
      if (!raw || typeof raw !== 'object') continue;
      const value = raw as Record<string, unknown>;
      if (typeof value.answer !== 'string' || value.answer.trim().length < 1 || value.answer.length > 100) continue;
      const answer = value.answer.trim(); const key = answer.normalize('NFKC').toLocaleLowerCase(); if (seen.has(key)) continue;
      const safeScore = Math.min(100, Math.max(0, Number(value.score) || 50)); const tier = tierFor(safeScore);
      const candidate: Candidate = { id: key.replace(/[^a-z0-9]+/g, '-'), answer, reason: typeof value.reason === 'string' ? value.reason.slice(0, 240) : 'A candidate answer for this question.', category, tier, score: safeScore, confidence: ['high', 'medium', 'low'].includes(String(value.confidence)) ? value.confidence as Candidate['confidence'] : 'medium', verification: 'ai_assessed', letterCount: countLetters(answer) };
      if (!validateCandidate(candidate, constraints)) continue;
      seen.add(key); groups[tier].push(candidate);
    }
    // Include matching deterministic records for coverage, never duplicates.
    for (const tier of tiers) for (const candidate of localGroups[tier]) if (!seen.has(candidate.answer.toLowerCase()) && Object.values(groups).flat().length < max_answers) { groups[tier].push(candidate); seen.add(candidate.answer.toLowerCase()); }
    for (const tier of tiers) groups[tier].sort((a, b) => b.score - a.score);
    const total = Object.values(groups).reduce((n, group) => n + group.length, 0);
    const payload: LookupResult = { query, normalizedQuery: query.trim().replace(/\s+/g, ' ').replace(/[?.!]+$/, '').toLowerCase(), category, constraints, groups, total, elapsedMs: Math.max(1, Date.now() - started), cached: false, demo: false, warning: total ? undefined : 'No answers met all detected constraints. Try rephrasing or relaxing a constraint.' };
    return NextResponse.json(payload);
  } catch (error) {
    // In the absence of configured provider, the deterministic local database remains useful and explicitly labeled.
    const fallback = localLookup(query, started, true, max_answers);
    if (localTotal) return NextResponse.json({ ...fallback, warning: `${(error as Error).message} Showing local demo answers instead.` });
    return NextResponse.json({ ...fallback, warning: `${(error as Error).message} No local matches are available for this question.` });
  }
}
