import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { errorMessage, Prompt, shuffled } from './model';

function keyOptions(keys: string[]) {
  if (keys.length < 3 || keys.length > 100) return [];
  const correct = keys.map((_, i) => i);
  const options = [correct];
  const seen = new Set([keys.join(' → ')]);
  for (let i = 0; i < 64 && options.length < 4; i++) {
    const order = shuffled(correct);
    const text = order.map(index => keys[index]).join(' → ');
    if (!seen.has(text)) {
      seen.add(text);
      options.push(order);
    }
  }
  return options.length > 1 ? shuffled(options) : [];
}

export function ReadingKeyQuiz({ title, keyEn, keyVi, prompt, onGrade, resultHost, controls }: {
  controls?: (busy: boolean) => React.ReactNode;
  title: string; keyEn?: string; keyVi?: string; prompt?: Prompt;
  resultHost?: HTMLDivElement | null;
  onGrade?: (id: string, answers: string[], keyOrder?: boolean) => Promise<boolean>;
}) {
  const keys = useMemo(() => (keyEn ?? '').split(/→|->/).map(key => key.trim()).filter(Boolean), [keyEn]);
  const options = useMemo(() => keyOptions(keys), [keys]);
  const sentences = useMemo(() => shuffled(prompt?.options ?? []), [prompt]);
  const questionText = prompt?.text.replace(/\bThe first sentence is (?:done for you|given|provided)[.!]?\s*/gi, '').trim();
  const [selected, setSelected] = useState<number[]>();
  const [result, setResult] = useState<boolean>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const resultRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (result !== undefined) resultRef.current?.focus({ preventScroll: true });
  }, [result]);

  async function choose(order: number[]) {
    if (saving || result !== undefined) return;
    setSelected(order);
    setSaving(true);
    setError('');
    try {
      const correct = order.every((index, position) => index === position);
      if (onGrade && prompt) {
        const byKey = prompt.correctIds.length !== keys.length;
        setResult(await onGrade(prompt.id, byKey ? order.map(String) : order.map(index => prompt.correctIds[index]), byKey));
      } else setResult(correct);
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  const feedback = result !== undefined && <div className={resultHost ? 'card space-y-2 p-4' : 'min-w-0 space-y-2'}>
    <div className="rapid-quiz-result" data-correct={result} role="status" tabIndex={-1} ref={resultRef}>
      <strong>{result ? 'Chính xác' : 'Chưa chính xác'}</strong>
      <p>Thứ tự đúng: {keys.join(' → ')}</p>
      {keyVi?.trim() && <p className="whitespace-pre-wrap">Nghĩa tiếng Việt: {keyVi}</p>}
    </div>
    {!controls && <button type="button" className="btn-secondary" onClick={() => {
      setSelected(undefined);
      setResult(undefined);
    }}>Làm lại</button>}
  </div>;

  return <article className="card space-y-3 p-4">
    <h2 className="text-xl font-extrabold">{title}</h2>
    <div className="rapid-key-quiz-grid">
      <div className="min-w-0 space-y-2">
        {questionText && <p className="whitespace-pre-wrap font-bold">{questionText}</p>}
        {sentences.length > 0 && <ul className="rapid-sentence-list" aria-label="Các câu trong đề bài">
          {sentences.map(sentence => <li key={sentence.id}><span className="whitespace-pre-wrap">{sentence.text}</span></li>)}
        </ul>}
      </div>
      {options.length ? <div className="min-w-0 space-y-2">
        <p>Chọn chuỗi key tiếng Anh theo đúng thứ tự.</p>
        <div className="grid gap-2" role="group" aria-label="Các chuỗi key">
          {options.map(order => {
            const selectedOption = selected === order;
            const graded = result !== undefined;
            const correctOption = graded && order.every((index, position) => index === position);
            const outcome = correctOption ? 'correct' : graded && selectedOption ? 'incorrect' : undefined;
            return <button key={order.join('-')} type="button" className="rapid-option rapid-key-choice"
              aria-pressed={selectedOption} aria-disabled={graded} data-outcome={outcome} disabled={saving} onClick={() => void choose(order)}>
              <span>{order.map(index => keys[index]).join(' → ')}
                {correctOption && <strong> · {selectedOption ? 'Bạn chọn đúng' : 'Đáp án đúng'}</strong>}
                {outcome === 'incorrect' && <strong> · Bạn đã chọn</strong>}
              </span>
            </button>;
          })}
        </div>
        {saving && <p role="status">Đang chấm…</p>}
        {error && <p role="alert">{error}</p>}
      </div> : <p>Cần từ 3 đến 100 cụm key tiếng Anh, phân cách bằng dấu → và có ít nhất hai cụm khác nhau.</p>}
    </div>
    {!resultHost && feedback}
    {controls?.(saving)}
    {resultHost && feedback && createPortal(feedback, resultHost)}
  </article>;
}
