import { useMemo, useState } from 'react';
import { AptisPaper, AudioBar, QuestionCounter, RunnerBottomBar } from '../student/PracticeRunner';
import { ReadingKeyQuiz } from './ReadingKeyQuiz';
import { KeyMedia, Notes } from './RapidStudy';
import { errorMessage, Lesson, mediaUrl, Prompt, shuffled } from './model';

export type PracticeNavigation = {
  position: number;
  total: number;
  move: (position: number) => void;
};

type Props = {
  lesson: Lesson;
  nav: PracticeNavigation;
  grade: (id: string, answers: string[], keyOrder?: boolean) => Promise<boolean>;
  done: number;
};

export function RapidPractice(props: Props) {
  const [attempt, setAttempt] = useState(0);
  return <Attempt key={attempt} {...props} reset={() => setAttempt(n => n + 1)} />;
}

function Attempt({ lesson, nav, grade, done, reset }: Props & { reset: () => void }) {
  const { document: doc, row } = lesson;
  const { position, total, move } = nav;
  const reading = row.skill === 'READING';
  const keyOrder = reading && row.part === 2;
  const dropdown = reading || row.part === 2 || row.part === 3;
  const prompts = useMemo(() => (doc.shuffleQuestions ? shuffled(doc.questions) : doc.questions)
    .map(q => ({ ...q, options: doc.shuffleOptions || q.kind === 'ORDER' ? shuffled(q.options) : q.options })), [doc]);
  const [answers, setAnswers] = useState<Record<string, string[]>>({});
  const [results, setResults] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const complete = prompts.length > 0 && prompts.every(q => results[q.id] !== undefined);

  async function submitAnswer(id: string, selected: string[]) {
    if (busy || results[id] !== undefined) return;
    setBusy(true);
    setError('');
    try {
      const correct = await grade(id, selected);
      setResults(current => ({ ...current, [id]: correct }));
    } catch (e) {
      setAnswers(current => ({ ...current, [id]: [] }));
      setError(errorMessage(e) + ' Hãy chọn lại đáp án.');
    } finally { setBusy(false); }
  }

  function select(q: Prompt, id: string) {
    const current = answers[q.id] ?? [];
    const multi = q.kind === 'ORDER' || q.correctIds.length > 1;
    const selected = !id ? [] : !multi ? [id] : current.includes(id)
      ? current.filter(item => item !== id) : [...current, id];
    setAnswers({ ...answers, [q.id]: selected });
    if (selected.length && selected.length === q.correctIds.length) void submitAnswer(q.id, selected);
  }

  function controls(saving: boolean) {
    return <RunnerBottomBar currentIndex={position - 1} totalQuestions={total} busy={saving}
      onReset={reset} onBack={() => move(position - 1)} onNext={() => move(position + 1)}
      onFinish={position === total ? () => move(0) : undefined}
      showCheck={false} />;
  }

  const groups = Object.entries(doc.groups ?? {});
  return <AptisPaper classic>
    <div className="flex flex-wrap items-center justify-between gap-x-3 pt-3">
      <QuestionCounter current={position} total={total} />
      <span className="mb-3 text-sm font-semibold text-green-700" role="status">Đã trả lời đúng {done}/{keyOrder ? 1 : prompts.length} câu</span>
    </div>
    {doc.instructions && <p className="mb-3 whitespace-pre-wrap">{doc.instructions}</p>}
    {mediaUrl(doc.audioUrl) && <AudioBar audioUrl={doc.audioUrl} />}
    {doc.imageUrl && <KeyMedia image={doc.imageUrl} />}
    {keyOrder ? <ReadingKeyQuiz title={row.title} keyEn={doc.keyEn} keyVi={doc.keyVi}
      prompt={doc.questions.find(q => q.kind === 'ORDER')} onGrade={grade} controls={controls} /> : <>
      <h2 className="mb-3 text-lg font-extrabold">{row.title}</h2>
      <div className={reading && groups.length ? 'grid items-start gap-4 lg:grid-cols-2' : ''}>
        {reading && groups.length > 0 && <div className="space-y-3">
          {groups.map(([name, group]) => <article key={name} className="rounded-lg border border-slate-200 p-4">
            <h3 className="mb-2 font-bold">{name}{group.title && ' · ' + group.title}</h3>
            <p className="whitespace-pre-wrap leading-7">{group.text}</p>
          </article>)}
        </div>}
        <div className="practice-listening-card min-w-0 space-y-4 rounded-lg bg-[#eee] p-4 sm:p-5">
          {prompts.map((q, index) => {
            const selected = answers[q.id] ?? [];
            const result = results[q.id];
            const checked = result !== undefined;
            const multi = q.kind === 'ORDER' || q.correctIds.length > 1;
            const correct = q.correctIds.map(id => q.options.find(o => o.id === id));
            const label = (index + 1) + '. ' + q.text;
            return <article key={q.id} className="space-y-2 text-sm">
              {mediaUrl(q.audioUrl) && <AudioBar audioUrl={q.audioUrl} />}
              {q.imageUrl && <KeyMedia image={q.imageUrl} />}
              <div className={dropdown && !multi ? 'grid items-center gap-2 md:grid-cols-[minmax(0,1fr)_minmax(160px,38%)]' : 'space-y-2'}>
                <p className="whitespace-pre-wrap leading-6">{label}</p>
                {dropdown && !multi ? <select aria-label={label} disabled={busy || checked}
                  className={'min-h-10 w-full min-w-0 rounded-md border px-2 font-semibold disabled:opacity-100 ' +
                    (!checked ? 'border-slate-300 bg-white' : result ? 'border-green-500 bg-green-50 text-green-800' : 'border-red-500 bg-red-50 text-red-800')}
                  value={selected[0] ?? ''} onChange={e => select(q, e.target.value)}>
                  <option value="">Chọn đáp án</option>
                  {q.options.map(o => <option key={o.id} value={o.id}>{o.text}</option>)}
                </select> : <div className="space-y-1.5">
                  {q.kind === 'ORDER' && <p>Chọn lần lượt các câu theo thứ tự đúng.</p>}
                  {q.options.map(o => {
                    const chosen = selected.includes(o.id);
                    const color = checked && q.kind !== 'ORDER' && q.correctIds.includes(o.id)
                      ? 'border-green-500 bg-green-50 text-green-800' : checked && chosen && !result
                        ? 'border-red-500 bg-red-50 text-red-700' : 'border-transparent';
                    return <label key={o.id} className={'practice-listening-radio-option flex min-h-10 items-center gap-3 rounded-lg border px-3 py-1.5 sm:min-h-0 sm:w-fit ' + color}>
                      <input type={multi ? 'checkbox' : 'radio'} className="h-4 w-4 shrink-0 accent-brand-600"
                        disabled={busy || checked} name={q.id} checked={chosen} onChange={() => select(q, o.id)} />
                      {q.kind === 'ORDER' && chosen && <b>{selected.indexOf(o.id) + 1}.</b>}{o.text}
                    </label>;
                  })}
                </div>}
              </div>
              {checked && <div role="status" className={'space-y-1 rounded-lg p-3 ' + (result ? 'bg-green-50 text-green-900' : 'bg-red-50 text-red-900')}>
                <strong>{result ? 'Chính xác' : 'Chưa chính xác'} · {correct.map(o => [o?.text, o?.key, o?.translation].filter(Boolean).join(' · ')).join(' → ')}</strong>
                <Notes entries={[['Key', q.keyEn], ['Nghĩa', q.translation], ['Key tiếng Việt', q.keyVi],
                  ['Key đoạn', q.paragraphKey], ['Key tiêu đề', q.headingKey], ['Tóm tắt', q.summary],
                  ['Giải thích', q.explanation], ['Dẫn chứng', q.evidence], ['Mẹo', q.mnemonic]]} />
                {q.transcript && <details><summary>Transcript câu hỏi</summary><Notes entries={[['Transcript', q.transcript], ['Bản dịch', q.transcriptTranslation]]} /></details>}
              </div>}
            </article>;
          })}
          {!prompts.length && <p>Bài chưa có câu hỏi.</p>}
        </div>
      </div>
      {error && <p role="alert" className="mt-3 text-red-700">{error}</p>}
      {complete && <div className="mt-4 space-y-2">
        <Notes entries={[['Key', doc.keyEn], ['Key tiếng Việt', doc.keyVi], ['Mẹo', doc.mnemonic], ['Giải thích', doc.explanation], ['Bản dịch', doc.translation]]} />
        {doc.transcript && <details><summary>Transcript và bản dịch</summary><Notes entries={[['Transcript', doc.transcript], ['Bản dịch', doc.transcriptTranslation]]} /></details>}
      </div>}
      {controls(busy)}
    </>}
  </AptisPaper>;
}
