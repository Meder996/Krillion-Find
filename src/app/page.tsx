'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Activity, ArrowDownWideNarrow, ArrowRight, Bookmark, BookOpen, Check, ChevronDown, Circle, Copy, Download, ExternalLink, Fish, Gem, History, LoaderCircle, Menu, Search, Settings, ShieldCheck, Sparkles, Target, Timer, Trash2, Waves, X, Zap } from 'lucide-react';
import type { Candidate, LookupResult, SearchMode, Tier } from '@/engine/types';
import { localLookup } from '@/engine/knowledge';
import { demoPrompts } from '@/data/mock-prompts';

const sampleQuestions = ['Country with no letter E', 'Job where you wear gloves', 'Fruit with exactly 4 letters', 'Animal with two A’s'];
const tierMeta: Record<Tier, { title: string; score: number; icon: typeof Gem; color: string; description: string }> = {
  one: { title: 'One in a Krillion', score: 100, icon: Gem, color: 'violet', description: 'The answers hiding in the deepest water' },
  deep: { title: 'Deep Cut', score: 85, icon: Target, color: 'cyan', description: 'Uncommon, but firmly on the map' },
  rare: { title: 'Rare', score: 60, icon: Circle, color: 'mint', description: 'A little further from the obvious' },
  trap: { title: 'Trap Answers', score: 15, icon: Activity, color: 'coral', description: 'Familiar picks that may be overused' }
};
type HistoryItem = { question: string; time: number; result: LookupResult };
type BankItem = { question: string; category: string; totalAnswers: number; topAnswers: Array<{ answer: string; tier: Tier; score: number }> };
type Prefs = { mode: SearchMode; compact: boolean; autoFocus: boolean; hideTraps: boolean; sort: string; oled: boolean };
const defaultPrefs: Prefs = { mode: 'instant', compact: false, autoFocus: true, hideTraps: true, sort: 'rarity', oled: false };

export default function Home() {
  const [query, setQuery] = useState('Job where you wear gloves');
  const [result, setResult] = useState<LookupResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState('');
  const [liveElapsed, setLiveElapsed] = useState(0);
  const [filter, setFilter] = useState<Tier | 'all'>('all');
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [saved, setSaved] = useState<Candidate[]>([]);
  const [prefs, setPrefs] = useState<Prefs>(defaultPrefs);
  const [panel, setPanel] = useState<'history' | 'saved' | 'settings' | 'practice' | 'bank' | null>(null);
  const [bankItems, setBankItems] = useState<BankItem[]>([]);
  const [bankSearch, setBankSearch] = useState('');
  const [bankLoadState, setBankLoadState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [focusMode, setFocusMode] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [aiConfigured, setAiConfigured] = useState(false);
  const [modelConfigured, setModelConfigured] = useState(false);
  const [activeProvider, setActiveProvider] = useState<string | null>(null);
  const [testBusy, setTestBusy] = useState(false);
  const cacheRef = useRef<Map<string, { result: LookupResult; storedAt: number }>>(new Map());
  const [practiceQuestion, setPracticeQuestion] = useState(sampleQuestions[0]);
  const [practiceAnswer, setPracticeAnswer] = useState('');
  const [practiceRevealed, setPracticeRevealed] = useState(false);
  const [toast, setToast] = useState('');
  const [expanded, setExpanded] = useState<string | null>(null);
  const [showAll, setShowAll] = useState<Record<Tier, boolean>>({ one: true, deep: true, rare: true, trap: false });
  const [sortMenu, setSortMenu] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const startedRef = useRef(0);

  useEffect(() => {
    fetch('/api/health').then(response => response.json()).then(data => { setAiConfigured(Boolean(data.aiConfigured)); setModelConfigured(Boolean(data.modelConfigured)); setActiveProvider(typeof data.provider === 'string' ? data.provider : null); }).catch(() => undefined);
    if (process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator) navigator.serviceWorker.register('/service-worker.js').catch(() => undefined);
    try {
      const h = JSON.parse(storageGet('abyssal-history') || '[]') as HistoryItem[];
      const s = JSON.parse(storageGet('abyssal-saved') || '[]') as Candidate[];
      const p = JSON.parse(storageGet('abyssal-prefs') || 'null') as Prefs | null;
      const cached = JSON.parse(storageGet('abyssal-cache') || '[]') as Array<[string, { result: LookupResult; storedAt: number }]>;
      if (Array.isArray(h)) setHistory(h.slice(0, 50)); if (Array.isArray(s)) setSaved(s); if (p) { setPrefs({ ...defaultPrefs, ...p }); setShowAll(current => ({ ...current, trap: !p.hideTraps })); }
      if (Array.isArray(cached)) cacheRef.current = new Map(cached.filter(([, value]) => Date.now() - value.storedAt < 7 * 86400000).slice(0, 40));
    } catch { /* Ignore malformed local storage and continue with defaults. */ }
    const initial = localLookup('Job where you wear gloves', Date.now(), true);
    initial.elapsedMs = 0;
    setResult(initial); setHydrated(true);
    if (storageGet('abyssal-welcome') !== 'seen') { storageSet('abyssal-welcome', 'seen'); }
  }, []);
  useEffect(() => {
    if (panel !== 'bank' || bankLoadState !== 'idle') return;
    setBankLoadState('loading');
    fetch('/data/question-bank.json').then(response => { if (!response.ok) throw new Error('Question bank could not be loaded.'); return response.json() as Promise<BankItem[]>; }).then(data => { setBankItems(data); setBankLoadState('ready'); }).catch(() => setBankLoadState('error'));
  }, [panel, bankLoadState]);
  useEffect(() => { if (hydrated) storageSet('abyssal-history', JSON.stringify(history.slice(0, 50))); }, [history, hydrated]);
  useEffect(() => { if (hydrated) storageSet('abyssal-saved', JSON.stringify(saved)); }, [saved, hydrated]);
  useEffect(() => { if (hydrated) storageSet('abyssal-prefs', JSON.stringify(prefs)); }, [prefs, hydrated]);
  useEffect(() => { document.documentElement.classList.toggle('oled-mode', prefs.oled); }, [prefs.oled]);
  useEffect(() => { if (prefs.autoFocus && !focusMode && !panel) inputRef.current?.focus(); }, [prefs.autoFocus, focusMode, panel]);

  const notify = (text: string) => { setToast(text); window.setTimeout(() => setToast(''), 1700); };
  const submit = useCallback(async (next = query, mode = prefs.mode, bypassCache = false) => {
    const clean = next.replace(/\s+/g, ' ').trim();
    if (clean.length < 3) { notify('Add a little more to search'); inputRef.current?.focus(); return; }
    abortRef.current?.abort(); abortRef.current = null; setBusy(false);
    const cacheKey = `schema-v1:${mode}:en:${clean.toLowerCase().replace(/[?.!]+$/g, '').trim()}`;
    const cached = cacheRef.current.get(cacheKey);
    if (!bypassCache && cached && Date.now() - cached.storedAt < 7 * 86400000) { const cacheStart = performance.now(); setResult({ ...cached.result, cached: true, elapsedMs: Math.max(1, Math.round(performance.now() - cacheStart)) }); setHistory(prev => [{ question: clean, time: Date.now(), result: { ...cached.result, cached: true } }, ...prev.filter(item => item.question.toLowerCase() !== clean.toLowerCase())].slice(0, 50)); setQuery(clean); setFilter('all'); notify('Loaded from your local cache'); return; }
    const controller = new AbortController(); abortRef.current = controller;
    startedRef.current = Date.now(); setLiveElapsed(0); setBusy(true); setStage('Searching and validating candidates'); setQuery(clean); setFilter('all'); setExpanded(null);
    const stageTimer = window.setInterval(() => setLiveElapsed((Date.now() - startedRef.current) / 1000), 200);
    try {
      const response = await fetch('/api/lookup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query: clean, mode, max_answers: mode === 'deep' ? 50 : 35, language: 'en' }), signal: controller.signal });
      if (!response.ok) throw new Error(response.status === 429 ? 'Too many searches in a short time. Please wait a moment.' : 'Lookup failed. Please try again.');
      const data = await response.json() as LookupResult;
      if (!controller.signal.aborted) {
        setResult(data);
        cacheRef.current.set(cacheKey, { result: data, storedAt: Date.now() });
        while (cacheRef.current.size > 40) { const oldest = cacheRef.current.keys().next().value; if (oldest) cacheRef.current.delete(oldest); else break; }
        storageSet('abyssal-cache', JSON.stringify(Array.from(cacheRef.current.entries())));
        setHistory(prev => [{ question: clean, time: Date.now(), result: data }, ...prev.filter(item => item.question.toLowerCase() !== clean.toLowerCase())].slice(0, 50));
        setStage('Complete');
      }
    } catch (error) {
      if ((error as Error).name !== 'AbortError') {
        const fallback = localLookup(clean, startedRef.current, true); setResult(fallback); setStage('Local demo results');
        notify((error as Error).message || 'Using local demo results');
      }
    } finally { window.clearInterval(stageTimer); if (abortRef.current === controller) setBusy(false); }
  }, [query, prefs.mode]);
  const cancel = () => { abortRef.current?.abort(); setBusy(false); setStage('Search cancelled'); };

  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); inputRef.current?.focus(); inputRef.current?.select(); }
      else if (event.key === '/' && !['INPUT', 'TEXTAREA'].includes((event.target as HTMLElement)?.tagName)) { event.preventDefault(); inputRef.current?.focus(); }
      else if (event.key === 'Escape') { if (sortMenu) setSortMenu(false); else if (panel) setPanel(null); else if (busy) cancel(); else if (query) setQuery(''); }
      else if (result && event.altKey && ['1', '2', '3'].includes(event.key)) {
        event.preventDefault(); const top = topPicks; if (top[Number(event.key) - 1]) copy(top[Number(event.key) - 1].answer);
      }
    };
    window.addEventListener('keydown', keydown); return () => window.removeEventListener('keydown', keydown);
  });

  const allAnswers = useMemo(() => result ? Object.values(result.groups).flat() : [], [result]);
  const topPicks = useMemo(() => [...allAnswers].sort((a, b) => (b.confidence === 'high' ? 2 : b.confidence === 'medium' ? 1 : 0) - (a.confidence === 'high' ? 2 : a.confidence === 'medium' ? 1 : 0) || b.score - a.score).slice(0, 3), [allAnswers]);
  const visibleAnswers = useMemo(() => {
    let list = filter === 'all' ? allAnswers : allAnswers.filter(item => item.tier === filter);
    if (prefs.sort === 'confidence') list = [...list].sort((a, b) => (b.confidence === 'high' ? 2 : b.confidence === 'medium' ? 1 : 0) - (a.confidence === 'high' ? 2 : a.confidence === 'medium' ? 1 : 0) || b.score - a.score);
    if (prefs.sort === 'shortest') list = [...list].sort((a, b) => a.letterCount! - b.letterCount!);
    if (prefs.sort === 'alphabetical') list = [...list].sort((a, b) => a.answer.localeCompare(b.answer));
    return list;
  }, [allAnswers, filter, prefs.sort]);
  const matchingBankItems = useMemo(() => { const term = bankSearch.trim().toLowerCase(); const matching = !term ? bankItems : bankItems.filter(item => item.question.toLowerCase().includes(term) || item.topAnswers.some(answer => answer.answer.toLowerCase().includes(term))); return { total: matching.length, items: matching.slice(0, 50) }; }, [bankItems, bankSearch]);
  const copy = async (text: string) => { try { await navigator.clipboard.writeText(text); notify('Copied!'); } catch { notify('Clipboard unavailable — select the answer to copy'); } };
  const toggleSaved = (answer: Candidate) => { setSaved(prev => prev.some(item => item.id === answer.id) ? prev.filter(item => item.id !== answer.id) : [answer, ...prev]); notify(saved.some(item => item.id === answer.id) ? 'Removed from saved' : 'Saved for later'); };
  const exportHistory = () => download('abyssal-history.json', JSON.stringify(history.map(h => ({ question: h.question, searchedAt: new Date(h.time).toISOString(), answers: Object.values(h.result.groups).flat().map(a => a.answer) })), null, 2), 'application/json');
  const exportSaved = () => download('abyssal-saved.csv', `Answer,Category,Rarity\n${saved.map(a => `"${a.answer.replaceAll('"', '""')}","${a.category}","${tierMeta[a.tier].title}"`).join('\n')}`, 'text/csv');

  return <main className={`app-shell ${focusMode ? 'focus-mode' : ''}`}>
    <div className="ambient-glow" aria-hidden="true" />
    {!focusMode && <header className="topbar">
      <a className="brand" href="#top" aria-label="Abyssal Index home"><span className="brand-mark"><Waves size={34} strokeWidth={1.6} /></span><span>Abyssal Index</span></a>
      <nav className="header-actions" aria-label="Main navigation">
        <button className="nav-action" aria-label="Open question bank" onClick={() => { setPanel('bank'); setBankSearch(''); }}><BookOpen size={18} /><span>Question bank</span></button>
        <button className="nav-action" aria-label="Search history" onClick={() => setPanel('history')}><History size={18} /><span>History</span>{history.length > 0 && <i className="nav-count">{history.length}</i>}</button>
        <button className="nav-action" aria-label="Practice" onClick={() => { setPanel('practice'); setPracticeRevealed(false); }}><Fish size={18} /><span>Practice</span></button><button className="nav-action" aria-label="Saved answers" onClick={() => setPanel('saved')}><Bookmark size={18} /><span>Saved</span></button>
        <button className="nav-action" aria-label="Settings" onClick={() => setPanel('settings')}><Settings size={19} /><span>Settings</span></button>
      </nav>
      <button className="mobile-menu" aria-label="Open history" onClick={() => setPanel('history')}><Menu size={22} /></button>
    </header>}
    {focusMode && <button className="focus-exit" onClick={() => setFocusMode(false)}><X size={16} /> Exit focus</button>}
    <section className={`hero ${result ? 'hero-results' : ''}`} id="top">
      <div className="eyebrow"><span className="live-dot" /> YOUR DEEPER TRIVIA ENGINE</div>
      <h1>Abyssal Index</h1>
      <p className="hero-subtitle">Find rare, constraint-checked answers for Krillion, Pointless &amp; more.</p>
      <form className="search-wrap" onSubmit={e => { e.preventDefault(); submit(); }}>
        <Search className="search-icon" size={25} strokeWidth={2} />
        <textarea ref={inputRef} value={query} onChange={e => setQuery(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); } }} rows={1} aria-label="Trivia question" placeholder="Paste or type a trivia prompt..." />
        {query && <button type="button" className="clear-button" aria-label="Clear question" onClick={() => { setQuery(''); inputRef.current?.focus(); }}><X size={17} /></button>}
        <button type="button" className="paste-button" onClick={async () => { try { const text = await navigator.clipboard.readText(); if (text) { setQuery(text); await submit(text); } else notify('Clipboard is empty'); } catch { notify('Allow clipboard access to paste'); }}}><span>Paste</span></button>
        <button type="submit" disabled={busy} className="enter-button">{busy ? <LoaderCircle className="spin" size={17} /> : <><span className="enter-symbol">↵</span><span>Enter</span></>}</button>
      </form>
      <div className="search-controls">
        <div className="mode-control" aria-label="Search mode">
          <button className={prefs.mode === 'instant' ? 'selected' : ''} onClick={() => setPrefs(p => ({ ...p, mode: 'instant' }))}><Zap size={13} /> Instant</button>
          <button className={prefs.mode === 'deep' ? 'selected' : ''} onClick={() => setPrefs(p => ({ ...p, mode: 'deep' }))}><Waves size={13} /> Deep research</button>
        </div>
        <span className="demo-label"><span className="demo-dot" /> {result?.demo ? 'Local demo engine' : result ? 'AI-assisted lookup' : 'Ready to search'}</span>
      </div>
      <div className="suggestions" aria-label="Example searches">{sampleQuestions.map(text => <button key={text} onClick={() => { setQuery(text); submit(text); }}>{text}</button>)}</div>
    </section>

    <section className="results-shell">
      {result && <>
        <div className="sr-only" role="status" aria-live="polite">{result.query}: {result.total} answers{result.cached ? ', loaded from cache' : ''}</div>
        <div className="results-heading">
          <div className="query-heading"><div className="query-icon"><Activity size={20} /></div><div><h2>{result.query}</h2><div className="constraint-list">{result.constraints.length ? result.constraints.map((c, i) => <span className="constraint-pill" key={`${c.type}-${i}`}><span className="pill-arrow">↗</span>{c.label}</span>) : <span className="constraint-pill"><span className="pill-arrow">↗</span>Real-world answers</span>}</div></div></div>
          <div className="result-meta"><span>{result.total} answers</span>{result.cached ? <span className="cached-mark"><Check size={13} /> Cached <button className="refresh-cache" onClick={() => submit(query, prefs.mode, true)}>Refresh</button></span> : result.elapsedMs === 0 ? <span className="preview-mark">Demo preview</span> : <span className="elapsed"><Timer size={15} />{(result.elapsedMs / 1000).toFixed(1)}s</span>}</div>
        </div>
        {busy && <div className="processing-row"><span className="sonar-mini"><i /></span><span role="status" aria-live="polite">{stage}</span><span className="processing-time">{liveElapsed.toFixed(1)}s</span><button onClick={cancel}>Cancel</button></div>}
        {result.warning && <div className="empty-result"><div className="empty-ripple"><Search size={20} /></div><div><strong role="status">No valid local matches yet</strong><p>{result.warning} We never fill the list with guesses.</p></div><button onClick={() => { setPrefs(p => ({ ...p, mode: 'deep' })); submit(query, 'deep'); }}>Try deep research <ArrowRight size={15} /></button></div>}
        {result.total > 0 && <>
          <div className="top-picks-head"><div><p className="section-kicker">CURATED FOR YOUR QUESTION</p><h3><Sparkles size={16} /> Top picks</h3></div><span className="rank-note">Confidence first <span>·</span> Rarity second</span></div>
          <div className="top-picks">{topPicks.map((answer, i) => <article className={`top-pick pick-${i + 1}`} key={answer.id}>
            <div className="pick-rank">0{i + 1}</div><div className="pick-copy"><div className="pick-title-row"><button className="answer-title" onClick={() => copy(answer.answer)}>{answer.answer}</button><button className="icon-button copy-small" aria-label={`Copy ${answer.answer}`} onClick={() => copy(answer.answer)}><Copy size={15} /></button></div><p>{answer.reason}</p><div className="pick-badges"><span className={`mini-tier ${answer.tier}`}>{tierMeta[answer.tier].title}</span><span><ShieldCheck size={12} /> {answer.confidence} confidence</span><span>{answer.verification === 'source_verified' ? 'Source verified' : answer.verification === 'ai_assessed' ? 'AI assessed' : 'Demo curated'}</span></div></div>
            <div className="rarity-score"><span>{answer.score}</span><small>EST. RARITY</small></div>
          </article>)}</div>
          <div className="answers-toolbar"><div className="filter-tabs" role="group" aria-label="Filter by rarity">{[['all', 'All'], ['one', 'One in a Krillion'], ['deep', 'Deep Cut'], ['rare', 'Rare'], ['trap', 'Traps']].map(([id, label]) => <button aria-pressed={filter === id} className={filter === id ? 'active' : ''} key={id} onClick={() => { setFilter(id as Tier | 'all'); if (id === 'trap') setShowAll(current => ({ ...current, trap: true })); }}>{label}</button>)}</div><div className="sort-area"><button className="sort-button" onClick={() => setSortMenu(!sortMenu)}><ArrowDownWideNarrow size={15} /> <span>Sort</span><ChevronDown size={13} /></button>{sortMenu && <div className="sort-menu">{[['rarity', 'Highest rarity'], ['confidence', 'Confidence'], ['shortest', 'Shortest answer'], ['alphabetical', 'A to Z']].map(([id, label]) => <button key={id} onClick={() => { setPrefs(p => ({ ...p, sort: id })); setSortMenu(false); }}>{label}{prefs.sort === id && <Check size={14} />}</button>)}</div>}</div></div>
          <div className="tier-list">{(['one', 'deep', 'rare', 'trap'] as Tier[]).map(tier => {
            const answers = visibleAnswers.filter(a => a.tier === tier); if (!answers.length || (filter !== 'all' && filter !== tier)) return null;
            const meta = tierMeta[tier], Icon = meta.icon; const collapsed = !showAll[tier];
            return <section className={`tier-section tier-${tier}`} key={tier}>
              <button className="tier-header" onClick={() => setShowAll(prev => ({ ...prev, [tier]: !prev[tier] }))} aria-expanded={!collapsed}>
                <div className="tier-icon"><Icon size={22} strokeWidth={2.1} /></div><div className="tier-name"><h3>{meta.title} <span>({meta.score})</span></h3><small>{meta.description}</small></div><div className="tier-count">{answers.length} answers</div><ChevronDown size={16} className={`tier-chevron ${collapsed ? '' : 'open'}`} />
              </button>
              {!collapsed && <div className={`answer-grid ${prefs.compact ? 'compact' : ''}`}>{answers.map(answer => <AnswerCard key={answer.id} answer={answer} saved={saved.some(s => s.id === answer.id)} expanded={expanded === answer.id} onExpand={() => setExpanded(expanded === answer.id ? null : answer.id)} onCopy={copy} onSave={() => toggleSaved(answer)} />)}</div>}
              {collapsed && <button className="collapsed-show" onClick={() => setShowAll(prev => ({ ...prev, [tier]: true }))}>Show {answers.length} answers <ChevronDown size={14} /></button>}
            </section>;
          })}</div>
        </>}
        <div className="results-footnote"><ShieldCheck size={14} /> Rarity scores are estimates, not actual Krillion player statistics. Demo answers may be AI-assessed, not independently source-verified.</div>
      </>}
    </section>
    {!focusMode && <footer className="footer"><span><span className="footer-mark"><Waves size={15} /></span>Go deeper. Find rarer.</span><span>Built for curious minds <span className="footer-dot">·</span> No account needed</span></footer>}
    {toast && <div className="toast" role="status"><Check size={15} />{toast}</div>}
    {panel && <div className="overlay" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) setPanel(null); }}><aside className={`side-panel ${panel === 'settings' ? 'settings-panel' : ''}`} role="dialog" aria-modal="true" aria-label={panelTitle(panel)}><div className="panel-heading"><div><span className="panel-kicker">ABYSSAL INDEX</span><h2>{panelTitle(panel)}</h2></div><button className="icon-button" aria-label="Close panel" onClick={() => setPanel(null)}><X size={19} /></button></div>
      {panel === 'bank' && <div className="panel-content bank-content"><p className="bank-intro">Browse 1,000 generated Krillion-style constraint prompts. Rare candidates are ranked from bundled datasets; scores are estimates, not player-frequency data.</p><label className="bank-search"><Search size={16} /><input value={bankSearch} onChange={e => setBankSearch(e.target.value)} placeholder="Search prompts or sample answers" aria-label="Search the question bank" /></label>{bankLoadState === 'loading' && <div className="bank-state"><LoaderCircle className="spin" size={18} />Loading the offline question bank…</div>}{bankLoadState === 'error' && <div className="bank-state bank-error">Question bank failed to load. <button onClick={() => setBankLoadState('idle')}>Try again</button></div>}{bankLoadState === 'ready' && <><div className="bank-results-count">Showing {matchingBankItems.items.length} of {matchingBankItems.total.toLocaleString()} matches <span>· {bankItems.length.toLocaleString()} total prompts</span></div><div className="bank-list">{matchingBankItems.items.map(item => <button className="bank-item" key={item.question} onClick={() => { setQuery(item.question); setPanel(null); submit(item.question); }}><span className="bank-item-main"><strong>{item.question}</strong><small>{item.totalAnswers} matching answers <span>·</span> estimated rare pick: {item.topAnswers[0]?.answer || '—'}</small></span><span className="bank-item-score">{item.topAnswers[0]?.score ?? '—'}<small>EST.</small></span><ArrowRight size={15} /></button>)}{matchingBankItems.total > 50 && <p className="bank-more">Refine your search to browse more than the first 50 matches.</p>}{matchingBankItems.total === 0 && <EmptyPanel icon={<Search size={20} />} title="No matching prompts" text="Try a constraint like country, fruit, 5 letters, or no E." />}</div></>}<div className="bank-attribution">Country records: <a href="https://github.com/mledoze/countries" target="_blank" rel="noreferrer">mledoze/countries</a> (ODbL-1.0). Other sample entries are locally curated. All rarity values are heuristic estimates.</div></div>}
      {panel === 'history' && <div className="panel-content"><div className="panel-tools"><span>{history.length} recent searches</span><div><button title="Export history" onClick={exportHistory}><Download size={15} /></button><button title="Clear history" onClick={() => { setHistory([]); notify('History cleared'); }}><Trash2 size={15} /></button></div></div>{history.length ? history.map((item, i) => <button className="history-item" key={`${item.time}-${i}`} onClick={() => { setQuery(item.question); setResult(item.result); setPanel(null); }}><span className="history-item-icon"><History size={16} /></span><span className="history-item-text"><strong>{item.question}</strong><small>{item.result.total} answers <span>·</span> {new Date(item.time).toLocaleString()}</small></span><ArrowRight size={15} /></button>) : <EmptyPanel icon={<History size={21} />} title="Nothing in the depths" text="Your searches will appear here automatically." />}</div>}
      {panel === 'saved' && <div className="panel-content"><div className="panel-tools"><span>{saved.length} saved answers</span><button title="Export saved answers" onClick={exportSaved}><Download size={15} /></button></div>{saved.length ? saved.map(answer => <div className="saved-item" key={answer.id}><div><strong>{answer.answer}</strong><small>{tierMeta[answer.tier].title} <span>·</span> {answer.category}</small></div><button className="icon-button" onClick={() => copy(answer.answer)} aria-label="Copy answer"><Copy size={15} /></button><button className="icon-button" onClick={() => toggleSaved(answer)} aria-label="Remove saved answer"><X size={15} /></button></div>) : <EmptyPanel icon={<Bookmark size={21} />} title="Save a good one" text="Bookmark rare answers to build your own collection." />}</div>}
      {panel === 'settings' && <div className="panel-content settings-content"><div className="settings-group"><h3>Search</h3><label className="setting-row"><span><strong>Default search mode</strong><small>Choose how much depth to explore</small></span><select value={prefs.mode} onChange={e => setPrefs(p => ({ ...p, mode: e.target.value as SearchMode }))}><option value="instant">Instant</option><option value="deep">Deep research</option></select></label><label className="setting-row"><span><strong>Answer layout</strong><small>Keep results concise</small></span><button className={`switch ${prefs.compact ? 'on' : ''}`} role="switch" aria-checked={prefs.compact} onClick={() => setPrefs(p => ({ ...p, compact: !p.compact }))}><i /></button></label><label className="setting-row"><span><strong>Collapse trap answers</strong><small>Hide likely overused answers</small></span><button className={`switch ${prefs.hideTraps ? 'on' : ''}`} role="switch" aria-checked={prefs.hideTraps} onClick={() => { const hide = !prefs.hideTraps; setPrefs(p => ({ ...p, hideTraps: hide })); setShowAll(current => ({ ...current, trap: !hide })); }}><i /></button></label><label className="setting-row"><span><strong>Focus search on open</strong><small>Ready to type right away</small></span><button className={`switch ${prefs.autoFocus ? 'on' : ''}`} role="switch" aria-checked={prefs.autoFocus} onClick={() => setPrefs(p => ({ ...p, autoFocus: !p.autoFocus }))}><i /></button></label></div><div className="settings-group"><h3>Appearance</h3><label className="setting-row"><span><strong>OLED black</strong><small>Pure black background for dark rooms</small></span><button className={`switch ${prefs.oled ? 'on' : ''}`} role="switch" aria-checked={prefs.oled} onClick={() => setPrefs(p => ({ ...p, oled: !p.oled }))}><i /></button></label><label className="setting-row"><span><strong>Focus mode</strong><small>Hide header and extra details</small></span><button className={`switch ${focusMode ? 'on' : ''}`} onClick={() => { setFocusMode(!focusMode); setPanel(null); }}><i /></button></label></div><div className="settings-group"><h3>AI configuration</h3><div className="provider-note"><div><span className="provider-icon"><Sparkles size={15} /></span><span><strong>{aiConfigured ? `${activeProvider || 'AI'} provider enabled` : 'Local demo engine'}</strong><small>{aiConfigured ? modelConfigured ? 'Server key and model configured' : 'API key set; add AI_MODEL' : 'No selected provider key detected'}</small></span></div><span className="demo-status">{aiConfigured && modelConfigured ? 'READY' : aiConfigured ? 'SETUP' : 'DEMO'}</span></div><p className="settings-note">Set a provider and server-side API key in your environment to enable AI-powered answers. Keys are never sent to the browser.</p><button className="test-connection" disabled={testBusy} onClick={async () => { setTestBusy(true); try { const r = await fetch('/api/test-connection', { method: 'POST' }); const j = await r.json(); if (!r.ok) throw new Error(j.error || 'Provider test failed'); notify(`Connected to ${j.provider} · ${j.model}`); } catch (error) { notify((error as Error).message || 'Could not test the server connection'); } finally { setTestBusy(false); } }}>{testBusy ? 'Testing provider…' : 'Test connection'} {!testBusy && <ArrowRight size={14} />}</button></div><div className="settings-group danger-zone"><h3>Data management</h3><button onClick={() => { storageRemove('abyssal-history'); storageRemove('abyssal-saved'); storageRemove('abyssal-prefs'); storageRemove('abyssal-cache'); cacheRef.current.clear(); setHistory([]); setSaved([]); setPrefs(defaultPrefs); notify('Local data reset'); }}>Reset all local data <Trash2 size={14} /></button></div></div>}
      {panel === 'practice' && <div className="panel-content practice-content"><p className="practice-intro">Try to name an answer before revealing uncommon alternatives. Practice data is stored only in this browser.</p><label className="practice-label">Pick a challenge<select value={practiceQuestion} onChange={e => { setPracticeQuestion(e.target.value); setPracticeRevealed(false); setPracticeAnswer(''); }}>{demoPrompts.map(item => <option key={item.question}>{item.question}</option>)}</select></label><form onSubmit={e => { e.preventDefault(); setPracticeRevealed(true); }}><label className="practice-label">Your answer<input value={practiceAnswer} onChange={e => setPracticeAnswer(e.target.value)} placeholder="Type an answer..." autoComplete="off" /></label><button className="practice-submit" type="submit">Check my answer <ArrowRight size={15} /></button></form>{practiceRevealed && (() => { const valid = Object.values(localLookup(practiceQuestion).groups).flat(); const accepted = valid.some(a => a.answer.toLowerCase() === practiceAnswer.trim().toLowerCase()); return <div className={`practice-feedback ${accepted ? 'success' : ''}`}><strong>{accepted ? 'Nice find — it matches a local answer.' : practiceAnswer.trim() ? 'Not in the local examples.' : 'Here are a few uncommon alternatives.'}</strong><p>Demo answers are not exhaustive; an unlisted answer may still be valid.</p><div>{valid.slice(0, 7).map(a => <button key={a.id} onClick={() => { setPracticeAnswer(a.answer); }}>{a.answer}</button>)}</div></div>; })()}</div>}
      <div className="panel-bottom">Your data stays in this browser <span>·</span> <button onClick={() => setPanel('settings')}>Privacy &amp; settings</button></div>
    </aside></div>}
  </main>;
}

function AnswerCard({ answer, saved, expanded, onExpand, onCopy, onSave }: { answer: Candidate; saved: boolean; expanded: boolean; onExpand: () => void; onCopy: (text: string) => void; onSave: () => void }) {
  return <article className={`answer-card ${expanded ? 'expanded' : ''}`}><div className="answer-card-main"><button className="answer-name" onClick={() => onCopy(answer.answer)}>{answer.answer}</button><div className="answer-card-actions"><button className={`icon-button ${saved ? 'is-saved' : ''}`} aria-label={saved ? 'Remove from saved' : 'Save answer'} onClick={onSave}><Bookmark size={15} fill={saved ? 'currentColor' : 'none'} /></button><button className="icon-button" aria-label={`Copy ${answer.answer}`} onClick={() => onCopy(answer.answer)}><Copy size={14} /></button></div></div><div className="answer-card-meta"><span>{answer.letterCount} letters</span><span className="meta-separator">·</span><span>{answer.score} rarity</span><button className="details-button" onClick={onExpand}>{expanded ? 'Less' : 'Details'} <ChevronDown size={12} /></button></div>{expanded && <div className="answer-details"><p>{answer.reason}</p><div><span><ShieldCheck size={12} /> {answer.verification === 'source_verified' ? 'Source verified' : answer.verification === 'ai_assessed' ? 'AI assessed' : 'Demo curated'}</span><span>Confidence: {answer.confidence}</span>{answer.source && <a href={answer.source} target="_blank" rel="noreferrer">Source <ExternalLink size={11} /></a>}</div></div>}</article>;
}
function EmptyPanel({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) { return <div className="empty-panel"><div>{icon}</div><strong>{title}</strong><p>{text}</p></div>; }
function panelTitle(panel: string) { return panel === 'history' ? 'Search history' : panel === 'saved' ? 'Saved answers' : panel === 'practice' ? 'Practice' : panel === 'bank' ? 'Question bank' : 'Settings'; }
function storageGet(key: string) { try { return window.localStorage.getItem(key); } catch { return null; } }
function storageSet(key: string, value: string) { try { window.localStorage.setItem(key, value); } catch { /* Private browsing or quota; app remains usable without persistence. */ } }
function storageRemove(key: string) { try { window.localStorage.removeItem(key); } catch { /* Persistence is optional. */ } }
function download(name: string, content: string, type: string) { const link = document.createElement('a'); link.href = URL.createObjectURL(new Blob([content], { type })); link.download = name; link.click(); URL.revokeObjectURL(link.href); }
