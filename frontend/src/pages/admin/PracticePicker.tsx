import { useEffect, useRef, useState } from 'react';
import { api, unwrap } from '../../api/client';
import { useApi } from '../../hooks/useApi';
import type { Question, Test } from '../../types';
import {
  type MockSkill, isPracticeSourceTest, normalizeExamSkill, questionBelongsToRandomPart,
  questionToMockData, randomMockPartQuota, removeVietnameseMarks
} from '../../utils/mockPractice';

type Skill = Exclude<MockSkill, 'FULL'>;
type Row = Record<string, unknown> & { practiceQuestionId: number; skill: Skill; part: number };
type Props = { title: string; skill: MockSkill; value: string; saveLabel: string; statusLabel: string; onApply: (save: boolean, mode: MockSkill, json: string, count: string, title: string) => Promise<string> };
const skills: Skill[] = ['SPEAKING', 'LISTENING', 'GRAMMAR', 'READING', 'WRITING'];

function previousRows({ value, skill }: Props): Row[] {
  try {
    const rows = JSON.parse(value);
    if (Array.isArray(rows) && rows.every(row => row?.practiceQuestionId && skills.includes(row.skill)
      && (skill === 'FULL' || row.skill === skill))) return rows;
  } catch {
    // The manual JSON editor can contain unfinished input.
  }
  return [];
}

function preview(row: Row) {
  function extract(value: unknown): string[] {
    if (Array.isArray(value)) return value.flatMap(extract);
    if (typeof value === 'string') {
      if (/^\s*[\[{]/.test(value)) {
        try { return extract(JSON.parse(value)); } catch { return []; }
      }
      return [value.trim()];
    }
    if (!value || typeof value !== 'object') return [];
    return Object.entries(value)
      .filter(([key]) => /^(topic|title|prompt[s]?|mainText|questions?|question_?\d+|content|text|instructions|items|passage|sentences|context|parts|clubs|clubName)$/i.test(key))
      .flatMap(([, child]) => extract(child));
  }
  return [...new Set(extract(row).filter(Boolean))].join(' · ').slice(0, 350) || 'Câu ' + row.practiceQuestionId;
}

export default function PracticePicker(props: Props) {
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" className="rounded-xl bg-indigo-600 px-4 py-3 font-bold text-white hover:bg-indigo-700"
      onClick={() => setOpen(true)}>Chọn câu từ Luyện theo part</button>
    {open && <PickerDialog {...props} close={() => setOpen(false)} />}
  </>;
}

function PickerDialog(props: Props & { close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { dialog.current?.showModal(); }, []);
  const [selected, setSelected] = useState(() => previousRows(props));
  const [mode, setMode] = useState(props.skill);
  const [title, setTitle] = useState(props.title);
  const [skill, setSkill] = useState<Skill>(props.skill === 'FULL' ? skills[0] : props.skill);
  const [testId, setTestId] = useState(0);
  const [part, setPart] = useState(0);
  const [search, setSearch] = useState('');
  const bank = useApi<Test[]>(() => unwrap(api.get('/tests')), []);
  const tests = bank.data?.filter(t => isPracticeSourceTest(t) && normalizeExamSkill(t.skillName) === skill) ?? [];
  const test = tests.find(t => t.id === testId) ?? tests[0];
  const source = useApi<Question[]>(() => test
    ? unwrap(api.get('/questions?testId=' + test.id)) : Promise.resolve([]), [test?.id]);

  const rows: Row[] = (source.data ?? []).filter(q => !q.draft && q.testId === test?.id).map(q => {
    const data = questionToMockData(q, skill);
    const explicit = Number(String(data.part ?? '').replace(/\D/g, ''));
    const inferred = [1, 2, 3, 4].find(p => questionBelongsToRandomPart(q, skill, p, test));
    return { ...data, skill, practiceQuestionId: q.id, part: explicit || inferred || 1 };
  });
  const normalize = (s: string) => removeVietnameseMarks(s).toLowerCase();
  const filtered = rows.filter(row => (!part || row.part === part)
    && normalize(row.practiceQuestionId + ' ' + preview(row)).includes(normalize(search.trim())));
  const remove = (id: number) => setSelected(items => items.filter(row => row.practiceQuestionId !== id));
  const error = bank.error || source.error;
  const active = selected.filter(row => mode === 'FULL' || row.skill === mode);
  const count = (s: Skill) => selected.filter(row => row.skill === s).length;
  const missing = skills.filter(s => !count(s));
  function chooseSkill(s: Skill) {
    setSkill(s);
    setTestId(0);
    setPart(0);
    setSearch('');
  }
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  async function apply(save: boolean) {
    if (saving) return;
    if (save && !title.trim()) {
      setSaveError('Vui lòng nhập tên đề trước khi lưu.');
      dialog.current?.querySelector('input')?.focus();
      return;
    }
    if (mode === 'FULL' && missing.length) return;
    if (active.length < selected.length && !confirm('Chỉ giữ các câu thuộc ' + mode + ' trong đề này?')) return;
    if (active.filter(row => row.skill === 'LISTENING' && row.part === 1).length > 13) {
      alert('Phòng thi chỉ hiển thị tối đa 13 câu Listening Part 1. Hãy bỏ bớt câu trước khi ghép đề.');
      return;
    }
    if (props.value.trim() && !previousRows(props).length && !confirm('Thay dữ liệu câu hỏi hiện có bằng các câu đã chọn?')) return;
    const sorted = [...active].sort((a, b) => skills.indexOf(a.skill) - skills.indexOf(b.skill) || a.part - b.part);
    setSaveError('');
    setSaving(true);
    const message = await props.onApply(save, mode, JSON.stringify(sorted), mode === 'FULL' ? '5 kỹ năng' : sorted.length + ' câu', title.trim());
    setSaving(false);
    if (message) setSaveError(message);
    else props.close();
  }

  return <dialog ref={dialog} onCancel={event => saving ? event.preventDefault() : props.close()}
    className="m-auto w-[94vw] max-w-4xl rounded-2xl p-5 text-slate-800 backdrop:bg-slate-900/50">
    <fieldset disabled={saving} className="min-w-0">
    <h3 className="text-lg font-bold">Chọn câu từ Luyện theo part</h3>
    <label className="mt-3 flex items-center gap-3 text-sm font-bold">
      <span className="shrink-0">Tên đề</span>
      <input className="input min-w-0 flex-1 font-normal" value={title} onChange={e => setTitle(e.target.value)}
        placeholder="Ví dụ: Full Test tháng 12 – Đề 01" />
    </label>
    <div className="my-4 flex flex-wrap items-center gap-2">
      <b className="mr-2 text-sm">Loại đề</b>
      {(['FULL', ...skills] as MockSkill[]).map(s => (
        <button key={s} type="button" aria-pressed={mode === s}
          className={`rounded-lg px-3 py-2 text-sm font-bold ${mode === s ? 'bg-indigo-600 text-white' : 'bg-slate-100 hover:bg-indigo-50'}`}
          onClick={() => { setMode(s); if (s !== 'FULL') chooseSkill(s); }}>
          {s === 'FULL' ? 'Full Test' : s[0] + s.slice(1).toLowerCase()}
        </button>
      ))}
    </div>
    {mode === 'FULL' && <div className="mb-4 rounded-xl bg-indigo-50 p-3">
      <p className="mb-2 text-sm font-semibold">Chọn câu cho từng kỹ năng · {5 - missing.length}/5 kỹ năng đã có câu</p>
      <div className="flex flex-wrap gap-2">
        {skills.map(s => <button key={s} type="button" aria-pressed={s === skill}
          className={`rounded-lg border bg-white px-3 py-2 text-xs font-bold ${s === skill ? 'border-indigo-600 text-indigo-700' : 'border-transparent'}`}
          onClick={() => chooseSkill(s)}>{s} · {count(s)}</button>)}
      </div>
    </div>}
    <div className="my-4 grid gap-2 sm:grid-cols-[2fr_1fr]">
      <select aria-label="Bài luyện" className="input min-w-0" value={test?.id ?? ''}
        onChange={e => { setTestId(Number(e.target.value)); setSearch(''); setPart(0); }}>
        {tests.map(t => <option key={t.id} value={t.id}>{t.title}</option>)}
      </select>
      <select aria-label="Part" className="input" value={part} onChange={e => setPart(Number(e.target.value))}>
        <option value={0}>Tất cả part</option>
        {[1,2,3,4].map(p => <option key={p} value={p}>Part {p}</option>)}
      </select>
    </div>
    <input className="input w-full" placeholder="Tìm theo mã câu, chủ đề, nội dung…" value={search} onChange={e => setSearch(e.target.value)} />
    <div className="my-3 grid gap-4 sm:grid-cols-[3fr_2fr]">
      <div className="max-h-[40vh] divide-y overflow-y-auto text-sm">
        {error ? <button type="button" onClick={bank.error ? bank.reload : source.reload}>Tải thất bại. Thử lại</button>
          : bank.loading || source.loading ? 'Đang tải…' : !filtered.length ? 'Không có câu phù hợp.'
          : filtered.map(row => {
            const id = row.practiceQuestionId;
            const checked = selected.some(item => item.practiceQuestionId === id);
            return <label key={id} className="flex cursor-pointer items-start gap-3 p-3 hover:bg-indigo-50">
              <input type="checkbox" checked={checked} onChange={() => checked ? remove(id) : setSelected(items => [...items, row])} />
              <span className="min-w-0 break-words"><b>Part {row.part} · #{id}</b><br />{preview(row)}</span>
            </label>;
          })}
      </div>
      <div className="max-h-[40vh] overflow-y-auto rounded-xl bg-slate-50 p-3 text-sm">
        <b>Đã chọn {active.length} câu</b>
        <p className="mt-1 text-xs text-slate-600">Mỗi nhóm câu dùng chung đề bài được tính là một mục. Hãy chọn đủ các part theo cấu trúc thi để tránh thiếu nội dung.</p>
        <p className="my-2 text-xs">Số câu gợi ý cho {skill} theo part</p>
        <div className="mb-3 flex flex-wrap gap-2">
          {Object.entries(randomMockPartQuota[skill] ?? {}).map(([p, n]) =>
            <span key={p} className="rounded bg-indigo-100 p-1 text-xs">P{p} · {selected.filter(r => r.skill === skill && r.part === Number(p)).length}/{n}</span>)}
        </div>
        {active.map(row => <button type="button" key={row.practiceQuestionId} onClick={() => remove(row.practiceQuestionId)}
          className="block w-full truncate border-t py-2 text-left hover:text-red-600" title="Bỏ câu này">
          × {row.skill} P{row.part} #{row.practiceQuestionId} · {preview(row)}
        </button>)}
      </div>
    </div>
    {saveError && <p role="alert" className="mb-2 text-sm font-bold text-red-700">{saveError}</p>}
    <div className="flex flex-wrap items-center justify-end gap-4 font-bold">
      <span className="mr-auto text-sm font-medium">Trạng thái khi lưu · {props.statusLabel}</span>
      <button type="button" onClick={props.close}>Hủy</button>
      <button type="button" disabled={!active.length || (mode === 'FULL' && missing.length > 0)}
        className="text-indigo-700 disabled:opacity-50" onClick={() => apply(false)}>Chỉnh thêm trước khi lưu</button>
      <button type="button" disabled={!active.length || (mode === 'FULL' && missing.length > 0)} className="rounded-xl bg-indigo-600 px-4 py-2 text-white disabled:opacity-50"
        onClick={() => apply(true)}>{saving ? 'Đang lưu…' : props.saveLabel}</button>
    </div>
    </fieldset>
  </dialog>;
}
