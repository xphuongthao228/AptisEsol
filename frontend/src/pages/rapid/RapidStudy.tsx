import { useMemo, useState } from 'react';
import { ReadingKeyQuiz } from './ReadingKeyQuiz';
import { errorMessage, Group, mediaUrl, Prompt, RapidDocument, RapidSkill, shuffled, StudyMode } from './model';

function Highlight({ text, phrase }: { text: string; phrase?: string }) {
  if (!phrase?.trim()) return <>{text}</>;
  const terms = phrase.split('|').map(term => term.trim()).filter(Boolean);
  if (!terms.length) return <>{text}</>;
  const escaped = terms.map(term => term.replace(/[.*+?^$${}()|[\]\\]/g, '\\$&'));
  return <>{text.split(new RegExp('(' + escaped.join('|') + ')', 'gi')).map((segment, index) =>
    index % 2 ? <mark key={index}>{segment}</mark> : segment)}</>;
}

export function KeyMedia({ audio, image }: { audio?: string; image?: string }) {
  const [failed, setFailed] = useState(false);
  return <div className="space-y-2">
    {mediaUrl(audio) && <audio key={audio} controls preload="none" className="w-full" src={mediaUrl(audio)} onError={() => setFailed(true)} />}
    {failed && <p role="alert">Không phát được audio. Kiểm tra lại đường dẫn.</p>}
    {mediaUrl(image) && <img loading="lazy" className="max-h-72 rounded-lg object-contain" src={mediaUrl(image)} alt="Hình minh họa của bài" />}
  </div>;
}

export function Notes({ entries }: { entries: [string, string | undefined][] }) {
  return <>{entries.map(([label, value]) => value?.trim() && <div key={label} className="whitespace-pre-wrap break-words">
    <strong>{label}</strong> <span>{value}</span>
  </div>)}</>;
}

export function RapidStudy({ document, mode, skill, part, title, onGrade, resultHost }: {
  document: RapidDocument; mode: StudyMode; skill: RapidSkill; part: number; title: string;
  resultHost?: HTMLDivElement | null;
  onGrade?: (id: string, answers: string[]) => Promise<boolean>;
}) {
  const prompts = useMemo(() => mode === 'quiz' && document.shuffleQuestions ? shuffled(document.questions) : document.questions,
    [document.questions, document.shuffleQuestions, mode]);
  if (mode === 'quiz' && skill === 'READING' && part === 2) {
    return <ReadingKeyQuiz key={document.keyEn} title={title} keyEn={document.keyEn} keyVi={document.keyVi}
      prompt={document.questions.find(question => question.kind === 'ORDER')} onGrade={onGrade} resultHost={resultHost} />;
  }
  const opinionGroups = skill === 'LISTENING' && part === 3 ? ['Man', 'Woman', 'Both'] : [];
  const groups = Object.entries<Group>({
    ...Object.fromEntries(opinionGroups.map(name => [name, {}])),
    ...document.groups,
  });
  const chain = document.questions.flatMap(q => q.correctIds.map(id => q.options.find(option => option.id === id)))
    .map(option => option?.key || option?.text).filter(Boolean).join(' · ');
  const showContext = document.instructions?.trim() || mediaUrl(document.audioUrl) || mediaUrl(document.imageUrl)
    || (mode !== 'quiz' && [document.identifier, document.summary, document.keyEn, document.keyVi,
      document.mnemonic, chain, document.translation, document.explanation, document.transcript].some(value => value?.trim()));
  return <section className="rapid-study space-y-4">
    {showContext && <div className="card space-y-3 p-5">
      {document.instructions && <p className="whitespace-pre-wrap">{document.instructions}</p>}
      <KeyMedia key={document.audioUrl} audio={document.audioUrl} image={document.imageUrl} />
      {mode !== 'quiz' && <Notes entries={[
        ['Key nhận diện', document.identifier], ['Tóm tắt', document.summary], ['Key tiếng Anh', document.keyEn],
        ['Key tiếng Việt', document.keyVi], ['Mẹo ghi nhớ', document.mnemonic], ['Chuỗi đáp án', chain],
        ['Bản dịch', document.translation], ['Giải thích', document.explanation],
      ]} />}
      {mode !== 'quiz' && document.transcript && <details><summary>Transcript và bản dịch</summary>
        <Notes entries={[[ 'Transcript', document.transcript ], [ 'Bản dịch', document.transcriptTranslation ]]} />
      </details>}
    </div>}
    {!!groups.length && (mode !== 'quiz' || skill === 'READING') && <div className="grid gap-3 md:grid-cols-2">
      {groups.map(([name, group]) => {
        const keys = opinionGroups.includes(name) ? document.questions.filter(q =>
          q.options.some(option => q.correctIds.includes(option.id) && option.text.toLowerCase() === name.toLowerCase()))
          .map(q => q.keyEn || q.text).join(' · ') : undefined;
        return <article key={name} className="card space-y-2 p-4">
          <h3 className="font-bold">{name}{group.title && ' · ' + group.title}</h3>
          <div className="whitespace-pre-wrap">{group.text}</div>
          {mode !== 'quiz' && <Notes entries={[[ 'Tóm tắt', group.summary ], [ 'Key', group.key ], [ 'Các câu cùng quan điểm', keys ], [ 'Mẹo', group.mnemonic ]]} />}
        </article>;
      })}
    </div>}
    {prompts.map((question, index) => <StudyQuestion key={question.id + mode} question={question} index={index} mode={mode}
      shuffle={Boolean(document.shuffleOptions)} onGrade={onGrade} />)}
    {!prompts.length && <p className="card p-5">Bài chưa có câu hỏi.</p>}
  </section>;
}

function orderChoices(correct: string[], fixedFirst: boolean): string[][] {
  if (correct.length < 2) return [];
  const swaps: [number, number][] = [];
  for (let left = fixedFirst ? 1 : 0; left < correct.length; left++) {
    for (let right = left + 1; right < correct.length; right++) swaps.push([left, right]);
  }
  const distractors = shuffled(swaps).slice(0, 3).map(([left, right]) => {
    const option = [...correct];
    [option[left], option[right]] = [option[right], option[left]];
    return option;
  });
  return distractors.length ? shuffled([correct, ...distractors]) : [];
}

function choiceLabel(index: number) {
  return index < 26 ? String.fromCharCode(65 + index) : String(index + 1);
}

function StudyQuestion({ question, index, mode, shuffle, onGrade }: {
  question: Prompt; index: number; mode: StudyMode; shuffle: boolean;
  onGrade?: (id: string, answers: string[]) => Promise<boolean>;
}) {
  const isOrder = question.kind === 'ORDER';
  const fixedFirst = isOrder && /first sentence is (?:done|given|provided)/i.test(question.text);
  const options = useMemo(() => {
    if (mode !== 'quiz' || (!shuffle && !isOrder)) return question.options;
    if (!fixedFirst) return shuffled(question.options);
    const first = question.options.find(option => option.id === question.correctIds[0]);
    return first ? [first, ...shuffled(question.options.filter(option => option.id !== first.id))] : shuffled(question.options);
  }, [question.options, question.correctIds, mode, shuffle, isOrder, fixedFirst]);
  const sequences = useMemo(() => mode === 'quiz' && isOrder ? orderChoices(question.correctIds, fixedFirst) : [],
    [mode, isOrder, question.correctIds, fixedFirst]);
  const sentenceLabels = new Map(options.map((option, i) => [option.id, choiceLabel(i)]));
  const sequenceLabel = (ids: string[]) => ids.map(id => sentenceLabels.get(id)).join(' → ');
  const [selected, setSelected] = useState<string[]>([]);
  const [result, setResult] = useState<boolean>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const correct = question.correctIds.map(id => question.options.find(option => option.id === id));
  function chooseSequence(ids: string[]) {
    setResult(undefined);
    setSelected(ids);
  }
  const update = (id: string) => {
    setResult(undefined);
    if (question.kind === 'ORDER' || question.correctIds.length > 1) {
      setSelected(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id]);
    } else setSelected([id]);
  };
  async function check() {
    setSaving(true);
    setError('');
    try {
      const expected = question.correctIds;
      const value = onGrade ? await onGrade(question.id, selected)
        : expected.length === selected.length && (question.kind === 'ORDER'
          ? expected.every((id, i) => id === selected[i]) : expected.every(id => selected.includes(id)));
      setResult(value);
    } catch (error) { setError(errorMessage(error)); }
    finally { setSaving(false); }
  }
  const notes = <div className="space-y-2">
    <ol className="space-y-1">
      {correct.map(option => option && <li key={option.id} className="font-bold">
        <Highlight text={option.text} phrase={option.highlight} />{option.key && ' · ' + option.key}{option.translation && ' · ' + option.translation}
      </li>)}
    </ol>
    <Notes entries={[[ 'Key câu hỏi', question.keyEn ], [ 'Nghĩa tiếng Việt', question.translation ],
      [ 'Key tiếng Việt', question.keyVi ], [ 'Key đoạn', question.paragraphKey ], [ 'Key tiêu đề', question.headingKey ],
      [ 'Tóm tắt', question.summary ], [ 'Giải thích', question.explanation ], [ 'Dẫn chứng', question.evidence ], [ 'Mẹo', question.mnemonic ]]} />
    {question.transcript && <details><summary>Transcript câu hỏi</summary>
      <Notes entries={[[ 'Transcript', question.transcript ], [ 'Bản dịch', question.transcriptTranslation ]]} />
    </details>}
  </div>;
  return <article className="card space-y-3 p-4 sm:p-5">
    <h3 className="whitespace-pre-wrap font-bold">{index + 1}. <Highlight text={question.text} phrase={mode === 'quiz' ? undefined : question.highlight} /></h3>
    <KeyMedia key={question.audioUrl} audio={question.audioUrl} image={question.imageUrl} />
    {mode === 'study' ? notes : mode === 'review' ? <details><summary className="cursor-pointer font-bold">Hiện đáp án và key</summary>{notes}</details> :
      <div className="space-y-3">
        {sequences.length > 0 ? <>
          <ol className="rapid-sentence-list" aria-label="Các câu cần sắp xếp">
            {options.map((option, i) => <li key={option.id}>
              <span className="rapid-choice-letter">{sentenceLabels.get(option.id)}</span>
              <span>{option.text}{fixedFirst && i === 0 && <strong className="rapid-given">Câu đầu đã cho</strong>}</span>
            </li>)}
          </ol>
          <p className="font-bold">Chọn phương án có thứ tự đúng</p>
          <div className="grid gap-2 sm:grid-cols-2" role="group" aria-label="Các phương án">
            {sequences.map((ids, i) => <button type="button" className="rapid-option" key={i}
              aria-pressed={selected === ids} disabled={saving} onClick={() => chooseSequence(ids)}>
              <span className="rapid-choice-letter">{choiceLabel(i)}</span>
              <span>{sequenceLabel(ids)}</span>
            </button>)}
          </div>
        </> : <>
          {isOrder && <p>Chọn lần lượt các câu theo thứ tự đúng.</p>}
          <div className="grid gap-2" role="group" aria-label="Các lựa chọn">
            {options.map((option, i) => <button type="button" className="rapid-option" key={option.id} aria-pressed={selected.includes(option.id)}
              disabled={saving} onClick={() => update(option.id)}>
              <span className="rapid-choice-letter">{isOrder && selected.includes(option.id) ? selected.indexOf(option.id) + 1 : choiceLabel(i)}</span>
              <span>{option.text}</span>
            </button>)}
          </div>
        </>}
        <button type="button" className="btn-primary" disabled={!selected.length || !correct.length || saving} onClick={check}>
          {saving ? 'Đang kiểm tra…' : 'Kiểm tra đáp án'}
        </button>
        {result !== undefined && <div className="rapid-quiz-result" data-correct={result} role="status">
          <strong>{result ? 'Chính xác' : 'Chưa chính xác'}</strong>
          {sequences.length > 0 && <p>Thứ tự đúng: {sequenceLabel(question.correctIds)}</p>}
          {notes}
        </div>}
        {error && <p role="alert">{error}</p>}
      </div>}
  </article>;
}
