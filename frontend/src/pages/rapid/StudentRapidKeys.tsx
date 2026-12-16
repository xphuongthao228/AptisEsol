import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { BookOpen, ChevronLeft, ChevronRight, Headphones, Zap } from 'lucide-react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api, unwrap } from '../../api/client';
import { errorMessage, Grade, Lesson, Listing, partNames, parts, priorities, Progress, rapidApi, RapidSkill,
  skillNames, skills } from './model';
import { AppTopbar } from '../student/PracticeRunner';
import { PracticeNavigation, RapidPractice } from './RapidPractice';
import './rapid.css';

const LESSONS_PER_PAGE = 20;
const practicePriorities = ['', 'HIGH', 'MEDIUM', 'LOW', 'NONE'] as const;

function QuestionStrip({ listing, position, page, move }: {
  listing: Listing; position: number; page: number; move: (number: number) => void;
}) {
  const strip = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: true, end: true });
  useLayoutEffect(() => {
    const el = strip.current!;
    function update() {
      const start = el.scrollLeft < 1;
      const end = el.scrollLeft + el.clientWidth >= el.scrollWidth - 1;
      setEdges(old => old.start === start && old.end === end ? old : { start, end });
    }
    function reveal() {
      const current = el.querySelector<HTMLElement>('[aria-current="step"]');
      if (current) el.scrollLeft = current.offsetLeft - (el.clientWidth - current.offsetWidth) / 2;
      update();
    }
    reveal();
    const observer = new ResizeObserver(reveal);
    observer.observe(el);
    el.addEventListener('scroll', update);
    return () => { observer.disconnect(); el.removeEventListener('scroll', update); };
  }, [position, listing.total]);

  function scroll(direction: number) {
    const el = strip.current!;
    el.scrollBy({ left: direction * Math.max(32, el.clientWidth - 40), behavior: 'smooth' });
  }

  return <nav aria-label="Chọn câu hỏi" className="flex items-center gap-1 py-1">
    {(!edges.start || !edges.end) && <button type="button" aria-label="Cuộn sang trái" disabled={edges.start} onClick={() => scroll(-1)}>
      <ChevronLeft size={18} />
    </button>}
    <div ref={strip} className="relative flex min-w-0 flex-1 gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {Array.from({ length: listing.total }, (_, index) => {
        const number = index + 1;
        const entry = listing.rows[index - page * LESSONS_PER_PAGE];
        return <button key={number} type="button" aria-current={position === number ? 'step' : undefined}
          title={entry?.title ?? 'Câu ' + number} onClick={() => move(number)}
          className={'grid h-7 min-w-7 shrink-0 place-items-center rounded-md border px-1 text-xs font-extrabold ' +
            (position === number ? 'border-brand-600 bg-brand-600 text-white' : 'border-brand-100 bg-sky-50 text-slate-700 hover:border-brand-300')}>
          {number}
        </button>;
      })}
    </div>
    {(!edges.start || !edges.end) && <button type="button" aria-label="Cuộn sang phải" disabled={edges.end} onClick={() => scroll(1)}>
      <ChevronRight size={18} />
    </button>}
  </nav>;
}

export function StudentRapidKeys() {
  const [params, setParams] = useSearchParams();
  const skill: RapidSkill = params.get('skill') === 'LISTENING' ? 'LISTENING' : 'READING';
  const requestedPart = Number(params.get('part'));
  const part = parts.includes(requestedPart) ? requestedPart : 1;
  const priority = practicePriorities.find(value => value === params.get('priority')) ?? '';
  const requestedPosition = Number(params.get('luyen'));
  const position = Number.isSafeInteger(requestedPosition) && requestedPosition > 0 ? requestedPosition : 0;
  const page = position ? Math.floor((position - 1) / LESSONS_PER_PAGE) : 0;
  const scope = [skill, part, priority, page].join(':');
  const [response, setResponse] = useState<{ scope: string; listing?: Listing; error?: string }>();
  const listing = response?.scope === scope ? response.listing : undefined;
  const error = response?.scope === scope ? response.error : undefined;
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let alive = true;
    setResponse(undefined);
    unwrap<Listing>(api.get(rapidApi, { params: { skill, part, page, priority: priority || undefined } }))
      .then(result => { if (alive) setResponse({ scope, listing: result }); })
      .catch(error => { if (alive) setResponse({ scope, error: errorMessage(error) }); });
    return () => { alive = false; };
  }, [skill, part, page, priority, retry, scope]);

  function move(next: number) {
    if (!position && next > 0) setRetry(value => value + 1);
    const nextParams = { skill, part: String(part) };
    setParams(next > 0 ? { ...nextParams, luyen: String(next), ...(priority ? { priority } : {}) } : nextParams);
    window.scrollTo(0, 0);
  }

  if (position) {
    const row = listing?.rows[(position - 1) % LESSONS_PER_PAGE];
    return <div className="rapid-student practice-runner-light-mode min-h-screen bg-white text-navy">
      <AppTopbar context={skillNames[skill] + ' · Part ' + part + ' · Key cấp tốc'} exitLabel="Thoát luyện tập" onExit={() => move(0)} />
      <div className="min-w-0 px-4 pt-2 sm:px-5">
        <div className="question-navigator mb-2 min-w-0 rounded-lg border border-brand-100 bg-white px-3 py-1 shadow-soft">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-bold">
            <div className="flex items-center gap-2">
              Chọn câu hỏi <span className="text-xs text-brand-600">{listing && !row ? 0 : position}/{listing?.total ?? '…'}</span>
              <span className="hidden sm:inline">{row && priorities[row.priority]}</span>
            </div>
            <label className="flex items-center gap-2 text-xs">Bộ lọc
              <select className="min-h-8 rounded-lg border border-brand-100 bg-white px-2 font-bold" value={priority}
                onChange={event => setParams({ skill, part: String(part), luyen: '1', priority: event.target.value })}>
                {practicePriorities.map(value => <option key={value} value={value}>{value ? priorities[value] : 'Tất cả'}</option>)}
              </select>
            </label>
          </div>
          {listing && listing.total > 0 && <QuestionStrip listing={listing} position={position} page={page} move={move} />}
        </div>
      </div>
      {error ? <div role="alert" className="card rapid-empty"><p>{error}</p>
        <button type="button" className="btn-secondary mt-3" onClick={() => setRetry(value => value + 1)}>Thử lại</button></div> :
        !listing ? <p className="card rapid-empty" role="status">Đang tải bài luyện…</p> :
        !row ? <div className="card rapid-empty">
          <p role="status">{listing.total ? 'Bài này không còn trong lượt luyện.' : priority
            ? 'Chưa có bài phù hợp với bộ lọc ' + priorities[priority] + '.'
            : 'Part này chưa có bài đã xuất bản.'}</p>
          {!listing.total && priority ?
          <button type="button" className="btn-primary mt-3" onClick={() => setParams({ skill, part: String(part), luyen: '1' })}>
            Xem tất cả bài
          </button> :
          <button type="button" className="btn-secondary mt-3" onClick={() => move(listing.total ? 1 : 0)}>
            {listing.total ? 'Về bài đầu' : 'Chọn Part'}
          </button>}
        </div> : <RapidLessonContent key={row.id} id={String(row.id)} nav={{ position, total: listing.total, move }} />}
    </div>;
  }

  return <div className="rapid-student space-y-5">
    <header className="card rapid-hero">
      <span className="rapid-hero-icon"><Zap size={25} /></span>
      <div><h1 className="text-3xl font-extrabold md:text-4xl">Luyện Key cấp tốc</h1>
        <p className="mt-2">Kiểm tra Key theo Part bằng câu hỏi Aptis.</p></div>
      <Link to="/app/rapid-keys/legacy" className="btn-secondary">Bài cấp tốc cũ</Link>
    </header>
    <section className="card space-y-4 p-5">
      <div className="flex flex-wrap gap-2" aria-label="Kỹ năng">{skills.map(value =>
        <button key={value} type="button" className="btn-secondary" aria-pressed={value === skill}
          onClick={() => setParams({ skill: value, part: '1' })}>
          {value === 'READING' ? <BookOpen size={17} /> : <Headphones size={17} />}{skillNames[value]}
        </button>)}</div>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4" aria-label="Part">{parts.map(value =>
        <button key={value} type="button" className="rapid-nav" aria-pressed={value === part}
          onClick={() => setParams({ skill, part: String(value) })}>
          <strong>Part {value}</strong><span>{partNames[skill][value - 1]}</span>
        </button>)}</div>
    </section>
    {error ? <div role="alert" className="card rapid-empty"><p>{error}</p>
      <button type="button" className="btn-secondary mt-3" onClick={() => setRetry(current => current + 1)}>Thử lại</button></div> :
      !listing ? <p className="card rapid-empty" role="status">Đang tải bài Học Key…</p> :
      !listing.total ? <p className="card rapid-empty">Part này chưa có bài Học Key đã xuất bản.</p> :
      <section className="card flex flex-wrap items-center justify-between gap-4 p-5">
        <div className="space-y-1">
          <h2 className="text-xl font-extrabold">{skillNames[skill]} Part {part} · {partNames[skill][part - 1]}</h2>
          <p>{listing.total} bài · {listing.stats.questions} câu hỏi</p>
        </div>
        <button type="button" className="btn-primary" onClick={() => move(1)}>Luyện tập</button>
      </section>}
  </div>;
}

export function StudentRapidLesson() {
  const { id } = useParams();
  if (!id) return null;
  return <RapidLessonContent key={id} id={id} />;
}

function RapidLessonContent({ id, nav }: { id: string; nav?: PracticeNavigation }) {
  const navigate = useNavigate();
  const [lesson, setLesson] = useState<Lesson>();
  const [progress, setProgress] = useState<Progress>({});
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let alive = true;
    setLesson(undefined);
    setProgress({});
    setError('');
    Promise.all([
      unwrap<Lesson>(api.get(rapidApi + '/' + id)),
      unwrap<Progress>(api.get(rapidApi + '/' + id + '/progress')),
    ]).then(([lesson, saved]) => { if (alive) { setLesson(lesson); setProgress(saved); } })
      .catch(error => { if (alive) setError(errorMessage(error)); });
    return () => { alive = false; };
  }, [id, retry]);
  async function grade(questionId: string, answerIds: string[], keyOrder = false) {
    const graded = await unwrap<Grade>(api.post(rapidApi + '/' + id + '/progress', { questionId, answerIds, keyOrder }));
    setProgress(current => ({ ...graded.progress, ...Object.fromEntries(Object.keys(current).filter(id => current[id]).map(id => [id, true])) }));
    return graded.correct;
  }
  const readingKeyQuiz = lesson?.row.skill === 'READING' && lesson.row.part === 2;
  const orderPrompt = readingKeyQuiz ? lesson.document.questions.find(q => q.kind === 'ORDER') : undefined;
  const done = readingKeyQuiz ? Number(Boolean(orderPrompt && progress[orderPrompt.id]))
    : lesson?.document.questions.filter(q => progress[q.id]).length ?? 0;
  const exit = () => navigate(lesson ? '/app/rapid-keys?skill=' + lesson.row.skill + '&part=' + lesson.row.part : '/app/rapid-keys');
  return <div className={nav ? '' : 'rapid-student practice-runner-light-mode min-h-screen bg-white text-navy'}>
    {!nav && <AppTopbar context="Luyện Key cấp tốc" exitLabel="Chọn Part" onExit={exit} />}
    {error ? <div role="alert" className="card rapid-empty"><p>{error}</p>
      <button type="button" className="btn-secondary mt-3" onClick={() => setRetry(current => current + 1)}>Thử lại</button></div> :
      !lesson ? <p className="card rapid-empty" role="status">Đang tải bài Học Key…</p> :
        <RapidPractice lesson={lesson} done={done} grade={grade} nav={nav ?? { position: 1, total: 1, move: exit }} />}
  </div>;
}
