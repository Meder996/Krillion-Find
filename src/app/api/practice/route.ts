import { NextResponse } from 'next/server';
import { z } from 'zod';
import { localLookup } from '@/engine/knowledge';
const schema = z.object({ query: z.string().min(3).max(500) });
export async function POST(request: Request) {
 const body = schema.safeParse(await request.json().catch(() => null)); if (!body.success) return NextResponse.json({ error: 'Invalid practice request' }, { status: 400 });
 const result = localLookup(body.data.query, Date.now(), true);
 return NextResponse.json({ question: body.data.query, acceptedAnswers: Object.values(result.groups).flat().map(a => a.answer), explanation: 'Compare your answer with these locally available examples. Demo-mode answers are not exhaustive.' });
}
