import { NextResponse } from 'next/server';
import { activeModel, activeProvider, aiConfigured } from '@/lib/ai-provider';
export function GET() {
  return NextResponse.json({ status: 'ok', aiConfigured: aiConfigured(), modelConfigured: Boolean(activeModel()), provider: aiConfigured() ? activeProvider() : null, timestamp: new Date().toISOString() });
}
