import { NextRequest, NextResponse } from 'next/server';
import { testAiConnection } from '@/lib/ai-provider';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const attempts = new Map<string, { count: number; start: number }>();
export async function POST(request: NextRequest) {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0] || 'unknown'; const now = Date.now(); const current = attempts.get(ip);
  if (current && now - current.start < 60000 && current.count >= 5) return NextResponse.json({ ok: false, error: 'Connection test rate limit reached.' }, { status: 429 });
  attempts.set(ip, !current || now - current.start >= 60000 ? { count: 1, start: now } : { ...current, count: current.count + 1 });
  try { return NextResponse.json(await testAiConnection()); }
  catch (error) {
    const message = (error as Error).message || 'AI provider test failed.';
    const status = message.includes('No API key') || message.includes('Set AI_MODEL') ? 503 : 502;
    return NextResponse.json({ ok: false, error: message }, { status });
  }
}
