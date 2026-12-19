export type Tier = 'one' | 'deep' | 'rare' | 'trap';
export type SearchMode = 'instant' | 'deep';
export type Verification = 'source_verified' | 'ai_assessed' | 'demo_curated';
export type Candidate = {
  id: string; answer: string; reason: string; tier: Tier; score: number;
  confidence: 'high' | 'medium' | 'low'; verification: Verification;
  letterCount?: number; source?: string; category: string;
};
export type Constraint = { label: string; type: string; value: string | number };
export type LookupResult = {
  query: string; normalizedQuery: string; category: string; constraints: Constraint[];
  groups: Record<Tier, Candidate[]>; total: number; elapsedMs: number; cached: boolean;
  demo: boolean; warning?: string;
};
