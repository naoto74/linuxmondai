import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { Activity, ArrowLeft, ArrowRight, BookOpen, Check, ChevronRight, Clock3, Code2, Download, Flame, Gauge, Layers3, Moon, Search, Settings2, Sparkles, Sun, Terminal, Upload, X } from 'lucide-react'
import { DefaultScheduler, Rating } from 'ts-fsrs'
import { cards, categories } from './cards'
import { exportData, importData, loadAll, resetData, saveReview, saveSettings } from './storage'
import { DEFAULT_SETTINGS, type Card, type ReviewRecord, type Settings } from './types'
import './App.css'
const LearningChart = lazy(() => import('./LearningChart'))

type View = 'home' | 'study' | 'cards' | 'stats' | 'settings'
const labels: Record<View, string> = { home: 'ホーム', study: '学習する', cards: 'カード一覧', stats: '学習統計', settings: '設定' }
const gradeInfo = [
  { value: Rating.Again, title: 'もう一度', caption: '思い出せなかった', className: 'again' },
  { value: Rating.Hard, title: '難しい', caption: '苦労して思い出した', className: 'hard' },
  { value: Rating.Good, title: 'できた', caption: '普通に思い出せた', className: 'good' },
  { value: Rating.Easy, title: '簡単', caption: 'すぐに思い出せた', className: 'easy' },
]
const todayKey = () => new Date().toLocaleDateString('sv-SE')
const dateOf = (v: unknown) => v instanceof Date ? v : new Date(String(v ?? 0))
const localDay = (v: string) => dateOf(v).toLocaleDateString('sv-SE')
const code = (text: string) => text.split(/(`[^`]+`)/g).map((part, i) => part.startsWith('`') && part.endsWith('`') ? <code key={i}>{part.slice(1, -1)}</code> : part)

export default function App() {
  const [view, setView] = useState<View>('home')
  const [states, setStates] = useState<Map<string, any>>(new Map())
  const [reviews, setReviews] = useState<ReviewRecord[]>([])
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS)
  const [ready, setReady] = useState(false)
  const [queue, setQueue] = useState<Card[]>([])
  const [position, setPosition] = useState(0)
  const [revealed, setRevealed] = useState(false)
  const [filter, setFilter] = useState('すべて')
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<Card | null>(null)
  const [notice, setNotice] = useState('')
  const [scheduler, setScheduler] = useState<any>(null)

  const refresh = async () => { const result = await loadAll(); setStates(result.states); setReviews(result.reviews); setSettings(result.settings) }
  useEffect(() => { void (async () => { await refresh(); setReady(true) })() }, [])
  useEffect(() => { void DefaultScheduler({ version: 'FSRS-7', desiredRetention: settings.desiredRetention }).then(setScheduler) }, [settings.desiredRetention])
  useEffect(() => { document.documentElement.dataset.theme = settings.theme }, [settings.theme])
  const dueCards = useMemo(() => cards.filter((card) => { const state = states.get(card.id); return !state || dateOf(state.dueAt) <= new Date() }).sort((a, b) => {
    const aa = states.get(a.id), bb = states.get(b.id)
    if (!aa && bb) return -1; if (aa && !bb) return 1
    return dateOf(aa?.dueAt ?? 0).getTime() - dateOf(bb?.dueAt ?? 0).getTime()
  }), [states])
  const newCount = cards.filter((c) => !states.has(c.id)).length
  const overdueCount = cards.filter((c) => { const s = states.get(c.id); return s && dateOf(s.dueAt) < new Date(new Date().setHours(0,0,0,0)) }).length
  const studiedCount = new Set(reviews.map((r) => r.cardId)).size
  const todayReviews = reviews.filter((r) => localDay(r.reviewedAt) === todayKey())
  const streak = useMemo(() => { const days = new Set(reviews.map((r) => localDay(r.reviewedAt))); let n = 0; const d = new Date(); if (!days.has(todayKey())) d.setDate(d.getDate()-1); while (days.has(d.toLocaleDateString('sv-SE'))) { n++; d.setDate(d.getDate()-1) } return n }, [reviews])
  const startStudy = () => {
    const due = dueCards.filter((c) => states.has(c.id)).slice(0, settings.reviewLimit)
    const fresh = dueCards.filter((c) => !states.has(c.id)).slice(0, settings.newLimit)
    setQueue([...due, ...fresh]); setPosition(0); setRevealed(false); setView('study')
  }
  const grade = async (gradeValue: number) => {
    if (!current || !scheduler || !revealed) return
    const now = new Date()
    const old = states.get(current.id) ?? scheduler.newCard({ cardId: current.id, now })
    const result = scheduler.review({ card: old, grade: gradeValue, now })
    const record = { rating: gradeValue, reviewedAt: now.toISOString(), due: dateOf(result.card.dueAt).toISOString() }
    await saveReview(current.id, result.card, record)
    const updated = new Map(states); updated.set(current.id, result.card); setStates(updated)
    setReviews((prev) => [...prev, { cardId: current.id, ...record }])
    if (position + 1 >= queue.length) setView('home')
    else { setPosition(position + 1); setRevealed(false) }
  }
  const updateSetting = async (next: Settings) => { setSettings(next); await saveSettings(next) }
  const doExport = async () => { const data = await exportData(); const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `linux-study-${todayKey()}.json`; a.click(); URL.revokeObjectURL(a.href); setNotice('バックアップを保存しました') }
  const doImport = async (file?: File) => { if (!file) return; try { await importData(JSON.parse(await file.text())); await refresh(); setNotice('学習データを復元しました') } catch (e) { setNotice(e instanceof Error ? e.message : 'インポートに失敗しました') } }
  const doReset = async () => { if (window.confirm('学習履歴とFSRSの復習状態をすべて削除します。この操作は取り消せません。')) { await resetData(); await refresh(); setNotice('学習データを初期化しました') } }
  const matchingCards = cards.filter((card) => (filter === 'すべて' || card.category === filter) && (!query || `${card.question} ${card.answer} ${card.category} ${card.subcategory} ${card.tags.join(' ')}`.toLowerCase().includes(query.toLowerCase())))
  const lastDays = Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - (6-i)); const key = d.toLocaleDateString('sv-SE'); return { day: `${d.getMonth()+1}/${d.getDate()}`, count: reviews.filter((r) => localDay(r.reviewedAt) === key).length } })
  const current = queue[position]
  if (!ready) return <div className="loading"><Terminal /> 起動しています...</div>

  return <div className="app-shell">
    <aside className="sidebar"><div className="brand"><div className="brand-icon"><Terminal size={20}/></div><div><strong>LINUX<span>CARDS</span></strong><small>STUDY CONSOLE</small></div></div>
      <div className="nav-label">メニュー</div><nav>{(['home','study','cards','stats','settings'] as View[]).map((item) => <button key={item} className={`nav-item ${view===item?'active':''}`} onClick={() => item==='study' ? startStudy() : setView(item)}><span className="nav-symbol">{item==='home'?<Gauge/>:item==='study'?<Sparkles/>:item==='cards'?<Layers3/>:item==='stats'?<Activity/>:<Settings2/>}</span>{labels[item]}{item==='home'&&dueCards.length>0&&<span className="nav-count">{dueCards.length}</span>}</button>)}</nav>
      <div className="sidebar-bottom"><div className="streak-box"><div className="streak-flame"><Flame size={18}/></div><div><strong>{streak}日</strong><small>連続学習中</small></div><span className="streak-spark">✦</span></div><div className="offline"><span/> オフラインで利用できます</div></div>
    </aside>
    <main className="main-area"><header className="topbar"><div className="crumb"><span>Linux 学習</span><ChevronRight size={15}/><b>{labels[view]}</b></div><div className="top-actions"><span className="date-label">{new Date().toLocaleDateString('ja-JP',{year:'numeric',month:'long',day:'numeric',weekday:'short'})}</span><button className="icon-btn" aria-label="テーマ切替" onClick={() => void updateSetting({...settings,theme:settings.theme==='dark'?'light':'dark'})}>{settings.theme==='dark'?<Sun size={17}/>:<Moon size={17}/>}</button><div className="avatar">N</div></div></header>
      <div className="content">
      {view==='home'&&<>
        <section className="welcome"><div><div className="eyebrow"><span className="eyebrow-dot"/> YOUR LINUX JOURNEY</div><h1>コマンドを、<em>自分のものに。</em></h1><p>少しずつ、確実に。今日の復習から始めましょう。</p><button className="primary-btn" onClick={startStudy}><Sparkles size={17}/>今日の学習を始める<ArrowRight size={17}/></button></div><div className="welcome-art"><div className="orbit orbit-one"/><div className="orbit orbit-two"/><div className="terminal-art"><div className="terminal-dots"><i/><i/><i/></div><div className="terminal-code"><span>~</span> $ <b>learn</b> linux<br/><span>✓</span> knowledge loaded<br/><span className="cursor">▌</span></div></div><div className="art-chip chip-a"><Code2 size={14}/> command line</div><div className="art-chip chip-b">FSRS <span>7</span></div></div></section>
        <section className="metric-grid"><Metric icon={<Clock3/>} label="今日の復習" value={dueCards.length} unit="枚" tone="mint" foot={overdueCount?`${overdueCount} 枚が期限超過`:'予定どおり'} /><Metric icon={<Sparkles/>} label="未学習カード" value={newCount} unit="枚" tone="violet" foot="新しい知識に出会う"/><Metric icon={<BookOpen/>} label="学習したカード" value={studiedCount} unit={`/ ${cards.length}`} tone="blue" foot={`${Math.round(studiedCount/cards.length*100)}% のカードを学習済み`}/><Metric icon={<Activity/>} label="今日の学習" value={todayReviews.length} unit="回" tone="amber" foot={`累計 ${reviews.length} 回の復習`}/></section>
        <section className="home-grid"><div className="panel progress-panel"><div className="panel-head"><div><div className="section-kicker">YOUR PROGRESS</div><h2>学習の進み具合</h2></div><button className="text-link" onClick={() => setView('stats')}>統計を見る <ArrowRight size={14}/></button></div><div className="progress-main"><div className="progress-ring" style={{'--progress':`${studiedCount/cards.length*100}%`} as React.CSSProperties}><div><strong>{Math.round(studiedCount/cards.length*100)}<small>%</small></strong><span>習得カード</span></div></div><div className="progress-stats"><div><i className="legend-dot learned"/>学習済み<span>{studiedCount}</span></div><div><i className="legend-dot remaining"/>これから<span>{newCount}</span></div><p>学習を重ねるほど、復習の間隔が最適化されていきます。</p></div></div><div className="category-list">{categories.slice(0,5).map((cat,i)=>{const count=cards.filter(c=>c.category===cat&&states.has(c.id)).length;const total=cards.filter(c=>c.category===cat).length;return <div className="category-row" key={cat}><span className={`category-index c${i}`}>{String(i+1).padStart(2,'0')}</span><span className="category-name">{cat}</span><div className="mini-track"><i style={{width:`${count/total*100}%`}}/></div><span className="category-count">{count}/{total}</span></div>})}</div></div>
        <div className="panel recent-panel"><div className="panel-head"><div><div className="section-kicker">QUICK REVIEW</div><h2>今日の復習カード</h2></div><button className="round-link" onClick={startStudy}><ArrowRight size={16}/></button></div>{dueCards.slice(0,4).map((card,i)=><button className="review-row" key={card.id} onClick={()=>{setQueue([card]);setPosition(0);setRevealed(false);setView('study')}}><span className="review-num">{String(i+1).padStart(2,'0')}</span><span className="review-info"><b>{card.subcategory}</b><small>{card.category}</small></span><span className="review-status">{states.has(card.id)?'復習':'新規'}</span><ChevronRight size={16}/></button>)}{!dueCards.length&&<div className="empty-small"><Check/>今日は復習完了です</div>}</div></section>
        <div className="source-note">問題は添付資料の第1〜7章から作成。第8章「ファイル管理」と第9章「付録・便利コマンド」は対象外です。</div>
      </>}
      {view==='study'&&<section className="study-wrap"><button className="back-link" onClick={()=>setView('home')}><ArrowLeft size={16}/> ダッシュボードへ</button>{!current?<div className="finish-card"><div className="finish-icon"><Check/></div><div className="section-kicker">SESSION COMPLETE</div><h1>今日の学習、おつかれさま。</h1><p>復習スケジュールを更新しました。次の学習も少しずつ。</p><button className="primary-btn" onClick={()=>setView('home')}>ホームに戻る<ArrowRight size={16}/></button></div>:<><div className="study-meta"><span className="pill-category">{current.category}</span><span>{position+1} <i>/</i> {queue.length}</span></div><div className="study-progress"><i style={{width:`${(position+1)/queue.length*100}%`}}/></div><article className="flash-card"><div className="card-topline"><span><span className="live-dot"/> QUESTION</span><span>{current.subcategory}</span></div><div className="question-mark">“</div><h1>{code(current.question)}</h1>{!revealed?<div className="answer-prompt"><span>答えを思い浮かべてから進みましょう</span><button className="reveal-btn" onClick={()=>setRevealed(true)}>答えを見る <ArrowRight size={16}/></button></div>:<div className="answer-block"><div className="answer-label">ANSWER</div><div className="answer-text">{code(current.answer)}</div><p>{current.explanation}</p>{current.example&&<pre><span>$</span> {current.example}</pre>}</div>}</article>{revealed&&<div className="grade-area"><div className="grade-heading">どのくらい思い出せましたか？</div><div className="grade-grid">{gradeInfo.map((item)=><button key={item.title} className={`grade-btn ${item.className}`} onClick={()=>void grade(item.value)}><span>{item.title}</span><small>{item.caption}</small></button>)}</div><div className="fsrs-caption"><Sparkles size={13}/> 次の復習タイミングは FSRS-7 が決定します</div></div>}</>}</section>}
      {view==='cards'&&<><PageTitle kicker="CARD LIBRARY" title="カード一覧" desc={`${cards.length}枚のカードから、復習したい知識を探せます。`}/><div className="filters"><div className="search-field"><Search size={17}/><input value={query} onChange={(e)=>setQuery(e.target.value)} placeholder="コマンドやキーワードを検索"/></div><select value={filter} onChange={(e)=>setFilter(e.target.value)}><option>すべて</option>{categories.map(c=><option key={c}>{c}</option>)}</select><span className="result-count">{matchingCards.length} 件</span></div><div className="library-grid">{matchingCards.map((card)=>{const state=states.get(card.id);return <button className="library-card" key={card.id} onClick={()=>setSelected(card)}><div className="library-top"><span className="pill-category">{card.category}</span><span className={`state-label ${state?'learned-state':'new-state'}`}>{state?'学習中':'未学習'}</span></div><h3>{card.subcategory}</h3><p>{card.question}</p><div className="library-bottom"><span>出典 {card.sourceImage}</span><ChevronRight size={15}/></div></button>})}</div></>}
      {view==='stats'&&<><PageTitle kicker="LEARNING ANALYTICS" title="学習統計" desc="毎日の積み重ねを、ここで振り返りましょう。"/><div className="metric-grid stats-metrics"><Metric icon={<Activity/>} label="累計学習回数" value={reviews.length} unit="回" tone="mint" foot="これまでの復習合計"/><Metric icon={<Clock3/>} label="今日の学習" value={todayReviews.length} unit="回" tone="violet" foot={todayKey()}/><Metric icon={<BookOpen/>} label="学習済みカード" value={studiedCount} unit="枚" tone="blue" foot={`未学習 ${newCount} 枚`}/><Metric icon={<Flame/>} label="連続学習日数" value={streak} unit="日" tone="amber" foot="学習を続けよう"/></div><Suspense fallback={<div className="panel chart-panel">グラフを読み込み中...</div>}><LearningChart data={lastDays}/></Suspense><div className="panel stat-categories"><div className="panel-head"><div><div className="section-kicker">BY CATEGORY</div><h2>カテゴリー別の進捗</h2></div></div>{categories.map((cat,i)=>{const total=cards.filter(c=>c.category===cat).length;const complete=cards.filter(c=>c.category===cat&&states.has(c.id)).length;return <div className="stat-category-row" key={cat}><span className={`category-index c${i%5}`}>{String(i+1).padStart(2,'0')}</span><span>{cat}</span><div className="mini-track"><i style={{width:`${complete/total*100}%`}}/></div><b>{complete}<small> / {total}</small></b></div>})}</div></>}
      {view==='settings'&&<><PageTitle kicker="PREFERENCES" title="設定" desc="学習ペースとデータのバックアップを管理します。"/><div className="settings-grid"><div className="panel settings-panel"><div className="panel-head"><div><div className="section-kicker">DAILY LIMITS</div><h2>1日の学習上限</h2></div></div><SettingRange label="新規カード" value={settings.newLimit} min={1} max={cards.length} unit="枚" onChange={(n)=>void updateSetting({...settings,newLimit:n})}/><SettingRange label="復習カード" value={settings.reviewLimit} min={10} max={500} unit="枚" onChange={(n)=>void updateSetting({...settings,reviewLimit:n})}/><div className="setting-divider"/><div className="setting-line"><div><b>目標記憶率</b><small>FSRSが復習間隔を決める基準</small></div><select value={settings.desiredRetention} onChange={(e)=>void updateSetting({...settings,desiredRetention:Number(e.target.value)})}><option value="0.85">85%</option><option value="0.9">90%</option><option value="0.95">95%</option></select></div><div className="setting-divider"/><div className="setting-line"><div><b>表示テーマ</b><small>学習画面の明るさ</small></div><button className="secondary-btn" onClick={()=>void updateSetting({...settings,theme:settings.theme==='dark'?'light':'dark'})}>{settings.theme==='dark'?<><Sun size={15}/> ライト</>:<><Moon size={15}/> ダーク</>}</button></div></div><div className="panel settings-panel data-panel"><div className="panel-head"><div><div className="section-kicker">YOUR DATA</div><h2>学習データ</h2></div></div><p>カードの学習状態・復習履歴・設定をJSONファイルとして保存できます。</p><button className="data-action" onClick={()=>void doExport()}><span className="data-action-icon"><Download size={17}/></span><span><b>データをエクスポート</b><small>JSONバックアップをダウンロード</small></span><ChevronRight size={16}/></button><label className="data-action"><span className="data-action-icon"><Upload size={17}/></span><span><b>バックアップをインポート</b><small>JSONから学習データを復元</small></span><ChevronRight size={16}/><input type="file" accept="application/json,.json" hidden onChange={(e)=>void doImport(e.target.files?.[0])}/></label><div className="setting-divider"/><button className="danger-action" onClick={()=>void doReset()}><X size={16}/> 学習データを初期化</button><small className="danger-caption">カード一覧は残り、FSRS状態と履歴が消去されます。</small></div></div><div className="local-note"><Check size={15}/> データはこのブラウザー内（IndexedDB）に保存されます。サーバーには送信されません。</div></>}
      </div><footer>LINUX CARDS <span>•</span> Study at your own pace</footer></main>
    {selected&&<div className="modal-backdrop" onClick={()=>setSelected(null)}><div className="detail-modal" onClick={(e)=>e.stopPropagation()}><button className="modal-close" onClick={()=>setSelected(null)}><X/></button><span className="pill-category">{selected.category}</span><div className="section-kicker modal-kicker">{selected.subcategory}</div><h2>{code(selected.question)}</h2><div className="detail-answer">{code(selected.answer)}</div><p>{selected.explanation}</p>{selected.example&&<pre><span>$</span> {selected.example}</pre>}<div className="source-detail">出典: {selected.sourceImage} · {selected.sourceDescription}</div></div></div>}
    {notice&&<div className="toast" onClick={()=>setNotice('')}>{notice}<button><X size={14}/></button></div>}
  </div>
}

function Metric({icon,label,value,unit,tone,foot}:{icon:React.ReactNode;label:string;value:number;unit:string;tone:string;foot:string}){return <div className="metric-card"><div className={`metric-icon ${tone}`}>{icon}</div><span className="metric-label">{label}</span><div className="metric-value">{value}<small>{unit}</small></div><div className="metric-foot">{foot}</div></div>}
function PageTitle({kicker,title,desc}:{kicker:string;title:string;desc:string}){return <div className="page-title"><div className="section-kicker">{kicker}</div><h1>{title}</h1><p>{desc}</p></div>}
function SettingRange({label,value,min,max,unit,onChange}:{label:string;value:number;min:number;max:number;unit:string;onChange:(n:number)=>void}){return <div className="range-setting"><div><b>{label}</b><strong>{value}<small>{unit}</small></strong></div><input type="range" min={min} max={max} step={1} value={value} onChange={(e)=>onChange(Number(e.target.value))}/><div className="range-limits"><span>{min}</span><span>{max}</span></div></div>}
