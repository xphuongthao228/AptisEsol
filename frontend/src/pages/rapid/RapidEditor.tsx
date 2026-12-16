import { ChangeEvent, ReactNode, useEffect, useRef, useState } from 'react';
import { useBeforeUnload, useBlocker } from 'react-router-dom';
import toast from 'react-hot-toast';
import { api, unwrap } from '../../api/client';
import { Draft, errorMessage, Group, Lesson, makeId, mediaUrl, modes, Option, partNames, parts, priorities, Prompt,
  rapidAdminApi, RapidDocument, RapidSkill, skillNames, skills, Status, statuses, StudyMode } from './model';
import { KeyMedia, RapidStudy } from './RapidStudy';
import { RapidDrawer } from './RapidDrawer';

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="rapid-field"><span>{label}</span>{children}</label>;
}

function TextField({ label, value, onChange, area = false }: {
  label: string; value?: string; onChange: (value: string) => void; area?: boolean;
}) {
  return <Field label={label}>{area
    ? <textarea rows={3} className="input" value={value ?? ''} onChange={event => onChange(event.target.value)} />
    : <input className="input" value={value ?? ''} onChange={event => onChange(event.target.value)} />}</Field>;
}

export function newDraft(skill: RapidSkill, part: number): Draft {
  return { skill, part, title: '', status: 'DRAFT', priority: 'NONE', displayOrder: 0, complete: false, document: { questions: [] } };
}

const groupsFor = (skill: RapidSkill, part: number) => {
  if (skill === 'READING' && part === 3) return ['A', 'B', 'C', 'D'];
  if (skill === 'LISTENING' && part === 2) return ['Person 1', 'Person 2', 'Person 3', 'Person 4'];
  if (skill === 'LISTENING' && part === 3) return ['Man', 'Woman', 'Both'];
  return [];
};

const commonNotes: [keyof RapidDocument, string][] = [
  ['summary', 'Tóm tắt nội dung'], ['keyEn', 'Key tiếng Anh'], ['keyVi', 'Key tiếng Việt'],
  ['mnemonic', 'Mẹo và chuỗi key ghi nhớ'], ['translation', 'Bản dịch'], ['explanation', 'Giải thích'],
];

export function RapidEditor({ initial, id, viewOnly, onClose, onSave }: {
  initial: Draft; id?: number; viewOnly: boolean; onClose: () => void; onSave: () => void;
}) {
  const [form, setForm] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<StudyMode | ''>(viewOnly ? 'study' : '');
  const [device, setDevice] = useState('desktop');
  const [selected, setSelected] = useState<string[]>([]);
  const [failure, setFailure] = useState('');
  const [imageBusy, setImageBusy] = useState(false);
  const dirty = !viewOnly && JSON.stringify(form) !== JSON.stringify(initial);
  const allowExit = useRef(false);
  const blocker = useBlocker(() => dirty && !allowExit.current);
  useEffect(() => {
    if (blocker.state !== 'blocked') return;
    if (window.confirm('Bạn có thay đổi chưa lưu. Rời trang chỉnh sửa?')) blocker.proceed();
    else blocker.reset();
  }, [blocker]);
  useBeforeUnload(event => {
    if (dirty && !allowExit.current) { event.preventDefault(); event.returnValue = ''; }
  });
  const doc = form.document;
  const questions = doc.questions;
  const reading = form.skill === 'READING';
  const ordering = reading && form.part === 2;
  const sharedChoices = (!reading && form.part === 2) || (reading && form.part === 4);
  const fixedChoices = (reading && form.part === 3) || (!reading && form.part === 3);
  const questionLabel = partNames[form.skill][form.part - 1];
  const groupNames = groupsFor(form.skill, form.part);
  const setDoc = (patch: Partial<RapidDocument>) => setForm(current => ({ ...current, document: { ...current.document, ...patch } }));
  const setFormField = <K extends keyof Draft>(field: K, value: Draft[K]) => setForm(current => ({ ...current, [field]: value }));
  function close() {
    if (!dirty || confirm('Hủy các thay đổi chưa lưu?')) onClose();
  }
  function addQuestion() {
    const seed = fixedChoices ? (reading ? ['A', 'B', 'C', 'D'] : ['Man', 'Woman', 'Both']) : [];
    const options = seed.map(text => ({ id: text, text }));
    const existing = sharedChoices ? questions.find(question => !question.sourceId)?.options : undefined;
    const person = !reading && form.part === 2 && questions.length < 4 ? 'Person ' + (questions.length + 1) : '';
    setDoc({ questions: [...questions, { id: makeId(), kind: ordering ? 'ORDER' : 'CHOICE',
      text: ordering ? 'Sắp xếp các câu theo đúng thứ tự' : person, options: existing ?? options, correctIds: [] }] });
  }
  function updateQuestion(id: string, next: Prompt) {
    const previous = questions.find(question => question.id === id);
    const retained = new Set(next.options.map(option => option.id));
    setDoc({ questions: questions.map(q => {
      if (q.id === id) return next;
      if (!sharedChoices || !previous || q.sourceId !== previous.sourceId || next.options === previous.options
        || (q.options !== previous.options && !sameIds(q.options, previous.options))) return q;
      return { ...q, options: next.options, correctIds: q.correctIds.filter(answer => retained.has(answer)) };
    }) });
  }
  function removeQuestions(ids: string[]) {
    if (!ids.length || !confirm(`Bỏ ${ids.length} câu hỏi khỏi bài Học Key này?`)) return;
    setDoc({ questions: questions.filter(question => !ids.includes(question.id)) });
    setSelected(current => current.filter(value => !ids.includes(value)));
  }
  function addFromSource(source: RapidDocument) {
    const ids = new Set(questions.map(question => question.id));
    const next = source.questions.filter(question => !ids.has(question.id)).map(question => {
      const { questions: _, groups: __, ...notes } = source;
      return { ...notes, ...question };
    });
    if (!next.length) { toast.error('Câu hỏi từ nguồn này đã có trong bài.'); return; }
    setDoc({ instructions: doc.instructions || source.instructions, groups: { ...source.groups, ...doc.groups },
      questions: [...questions, ...next] });
    toast.success(`Đã gắn ${next.length} câu vào bài`);
  }
  function selectPart(skill: RapidSkill, part: number) {
    if (form.part === part && form.skill === skill) return;
    if (questions.some(q => q.sourceId) && !confirm('Đổi ngân hàng Part sẽ bỏ các câu đang liên kết. Tiếp tục?')) return;
    setForm(current => ({ ...current, skill, part, document: {
      ...current.document, questions: current.document.questions.filter(q => !q.sourceId),
    } }));
  }
  async function uploadImage(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) { toast.error('Hãy chọn tệp hình ảnh.'); return; }
    setImageBusy(true);
    try {
      const payload = new FormData();
      payload.append('file', file);
      const result = await unwrap<{ id: number; sourceUrl?: string }>(api.post('/media/upload', payload));
      const apiBase = import.meta.env.VITE_API_URL ?? '/api';
      setDoc({ imageUrl: result.sourceUrl || apiBase.replace(/\/$/, '') + '/' + 'media/' + result.id });
      toast.success('Đã tải ảnh lên');
    } catch (error) { toast.error(errorMessage(error)); }
    finally { setImageBusy(false); }
  }
  async function save(status: Status) {
    setFailure('');
    const urls = [doc.audioUrl, doc.imageUrl, ...questions.flatMap(q => [q.audioUrl, q.imageUrl])];
    const invalid = questions.find(q => !q.text.trim() || q.options.some(o => !o.text.trim()) ||
      q.correctIds.some(id => !q.options.some(o => o.id === id)) ||
      (q.kind === 'ORDER' && q.options.length !== q.correctIds.length) || (status === 'PUBLISHED' && !q.correctIds.length));
    if (!form.title.trim() || form.title.length > 255) { setFailure('Tên chủ đề bắt buộc và tối đa 255 ký tự.'); return; }
    if (!Number.isInteger(form.displayOrder) || form.displayOrder < 0) { setFailure('Thứ tự hiển thị phải là số nguyên từ 0.'); return; }
    if (urls.some(url => url && !mediaUrl(url))) { setFailure('URL audio hoặc hình ảnh không hợp lệ.'); return; }
    if (status === 'PUBLISHED' && !questions.length) { setFailure('Cần thêm ít nhất một câu hỏi trước khi xuất bản.'); return; }
    if (invalid) { setFailure('Kiểm tra nội dung, lựa chọn và đáp án của câu ' + (questions.indexOf(invalid) + 1) + '.'); return; }
    if (status === 'PUBLISHED' && !reading && (form.part === 2 || form.part === 3)) {
      const issue = matchingIssue(questions, form.part);
      if (issue) { setFailure(issue); return; }
    }
    setBusy(true);
    try {
      const payload = { ...form, status };
      await unwrap<Lesson>(id ? api.put(rapidAdminApi + '/' + id, payload) : api.post(rapidAdminApi, payload));
      allowExit.current = true;
      toast.success(status === 'PUBLISHED' ? 'Đã lưu và xuất bản' : 'Đã lưu bài Học Key');
      onSave();
    } catch (error) { setFailure(errorMessage(error)); }
    finally { setBusy(false); }
  }

  return <RapidDrawer titleId="rapid-editor-title" onClose={close} busy={busy}>
      <header className="rapid-drawer-header">
        <div><h2 id="rapid-editor-title" className="text-2xl font-extrabold">{viewOnly ? 'Xem bài' : id ? 'Chỉnh sửa bài' : 'Thêm bài Học Key'}</h2>
          <p>{skillNames[form.skill]} · Part {form.part} · {questionLabel}{id ? ' · #' + id : ''}</p></div>
        <button type="button" className="btn-secondary" autoFocus onClick={close} disabled={busy}>Đóng</button>
      </header>
      <div className="rapid-drawer-body space-y-5">
        <div className="flex flex-wrap gap-2">
          {!viewOnly && <button type="button" className="btn-secondary" aria-pressed={!preview} onClick={() => setPreview('')}>Chỉnh sửa</button>}
          {(Object.keys(modes) as StudyMode[]).map(mode => <button type="button" className="btn-secondary" key={mode}
            aria-pressed={preview === mode} onClick={() => setPreview(mode)}>{modes[mode]}</button>)}
        </div>
        {preview ? <>
          <div className="flex gap-2">
            <button type="button" className="btn-secondary" aria-pressed={device === 'desktop'} onClick={() => setDevice('desktop')}>Máy tính</button>
            <button type="button" className="btn-secondary" aria-pressed={device === 'mobile'} onClick={() => setDevice('mobile')}>Điện thoại</button>
          </div>
          <div className={device === 'mobile' ? 'rapid-phone' : ''}>
            <h3 className="mb-3 text-xl font-bold">{form.title || 'Bài Học Key'} {doc.titleVi && ' · ' + doc.titleVi}</h3>
            <RapidStudy document={doc} mode={preview} skill={form.skill} part={form.part} title={form.title || 'Bài Học Key'} />
          </div>
        </> : <>
          <fieldset disabled={busy} className="space-y-5">
            <div className="rapid-fields">
              <TextField label="Tên chủ đề tiếng Anh" value={form.title} onChange={value => setFormField('title', value)} />
              <TextField label="Tên chủ đề tiếng Việt" value={doc.titleVi} onChange={titleVi => setDoc({ titleVi })} />
              <Field label="Kỹ năng"><select className="input" value={form.skill} onChange={event => selectPart(event.target.value as RapidSkill, form.part)}>
                {skills.map(skill => <option key={skill} value={skill}>{skillNames[skill]}</option>)}
              </select></Field>
              <Field label="Part"><select className="input" value={form.part} onChange={event => selectPart(form.skill, Number(event.target.value))}>
                {parts.map(part => <option key={part} value={part}>Part {part} · {partNames[form.skill][part - 1]}</option>)}
              </select></Field>
              <TextField label="Phiên bản đề" value={doc.examVersion} onChange={examVersion => setDoc({ examVersion })} />
              <TextField label={reading ? 'Key nhận diện đề' : 'Dấu hiệu nhận diện bài nghe'} value={doc.identifier} onChange={identifier => setDoc({ identifier })} />
              <Field label="Mức lửa"><select className="input" value={form.priority} onChange={event => setFormField('priority', event.target.value as Draft['priority'])}>
                {Object.entries(priorities).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select></Field>
              <Field label="Thứ tự hiển thị"><input type="number" min="0" className="input" value={form.displayOrder}
                onChange={event => setFormField('displayOrder', Number(event.target.value))} /></Field>
              <Field label="Trạng thái"><select className="input" value={form.status} onChange={event => setFormField('status', event.target.value as Status)}>
                {Object.entries(statuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select></Field>
              <label className="rapid-check"><input type="checkbox" checked={form.complete}
                onChange={event => setFormField('complete', event.target.checked)} /> Đã hoàn thiện key</label>
            </div>

            <details className="rapid-field-panel" open>
              <summary>Thông tin ôn tập</summary>
              <div className="rapid-fields mt-3">
                <TextField label={ordering ? 'Tóm tắt câu chuyện / lời dẫn' : 'Nội dung chung / hướng dẫn'} value={doc.instructions}
                  onChange={instructions => setDoc({ instructions })} area />
                {commonNotes.map(([field, label]) => <TextField key={field} label={label} value={doc[field] as string | undefined}
                  onChange={value => setDoc({ [field]: value })} area />)}
              </div>
            </details>

            <details className="rapid-field-panel">
              <summary>Audio, transcript và ảnh</summary>
              <div className="rapid-fields mt-3">
                <TextField label="URL audio" value={doc.audioUrl} onChange={audioUrl => setDoc({ audioUrl })} />
                <TextField label="URL ảnh" value={doc.imageUrl} onChange={imageUrl => setDoc({ imageUrl })} />
                <TextField label="Transcript" value={doc.transcript} onChange={transcript => setDoc({ transcript })} area />
                <TextField label="Bản dịch transcript" value={doc.transcriptTranslation} onChange={transcriptTranslation => setDoc({ transcriptTranslation })} area />
                <Field label={imageBusy ? 'Đang tải ảnh…' : 'Tải ảnh lên'}><input type="file" accept="image/*" disabled={imageBusy} onChange={uploadImage} /></Field>
                {(doc.audioUrl || doc.imageUrl) && <div>
                  <KeyMedia key={doc.audioUrl} audio={doc.audioUrl} image={doc.imageUrl} />
                  {mediaUrl(doc.audioUrl) && <a className="font-bold underline" href={doc.audioUrl} target="_blank" rel="noreferrer">Mở URL audio để kiểm tra</a>}
                </div>}
              </div>
            </details>

            {!!groupNames.length && <details className="rapid-field-panel" open>
              <summary>{reading ? 'Nội dung bốn nhân vật' : form.part === 2 ? 'Bốn người nói' : 'Quan điểm Man, Woman và Both'}</summary>
              <div className="grid gap-3 pt-3 md:grid-cols-2">{groupNames.map(name => {
                const group = doc.groups?.[name] ?? {};
                const change = (field: keyof Group, value: string) => setDoc({ groups: { ...doc.groups, [name]: { ...group, [field]: value } } });
                return <div className="rapid-field-panel space-y-2" key={name}>
                  <h3 className="font-extrabold">{name}</h3>
                  <TextField label="Tiêu đề nhận diện" value={group.title} onChange={value => change('title', value)} />
                  <TextField label={reading ? 'Đoạn văn' : 'Nội dung / dẫn chứng'} value={group.text} onChange={value => change('text', value)} area />
                  <TextField label="Tóm tắt" value={group.summary} onChange={value => change('summary', value)} />
                  <TextField label="Key đặc trưng" value={group.key} onChange={value => change('key', value)} />
                  <TextField label="Mẹo ghi nhớ" value={group.mnemonic} onChange={value => change('mnemonic', value)} />
                </div>;
              })}</div>
            </details>}

            <SourcePicker key={form.skill + form.part} skill={form.skill} part={form.part} onAdd={addFromSource} />
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xl font-extrabold">Câu hỏi · {questionLabel} ({questions.length})</h3>
                <div className="flex flex-wrap gap-2">
                  {questions.length > 0 && <button type="button" className="btn-secondary"
                    onClick={() => setSelected(selected.length === questions.length ? [] : questions.map(q => q.id))}>
                    {selected.length === questions.length ? 'Bỏ chọn tất cả' : 'Chọn tất cả câu'}
                  </button>}
                  {!!selected.length && <button type="button" className="btn-secondary" onClick={() => removeQuestions(selected)}>Bỏ {selected.length} câu</button>}
                  <button type="button" className="btn-primary" onClick={addQuestion}>Thêm câu hỏi</button>
                </div>
              </div>
              <div className="flex flex-wrap gap-4">
                <label className="rapid-check"><input type="checkbox" checked={Boolean(doc.shuffleQuestions)}
                  onChange={event => setDoc({ shuffleQuestions: event.target.checked })} /> Xáo trộn câu hỏi khi kiểm tra</label>
                <label className="rapid-check"><input type="checkbox" checked={Boolean(doc.shuffleOptions)}
                  onChange={event => setDoc({ shuffleOptions: event.target.checked })} /> Xáo trộn lựa chọn khi kiểm tra</label>
              </div>
              {sharedChoices && <p>Chỉnh danh sách lựa chọn dùng chung từ một câu. Các câu cùng nhóm cập nhật lựa chọn và giữ đáp án theo ID.</p>}
              {questions.map((question, index) => <QuestionEditor key={question.id} index={index} question={question}
                reading={reading} part={form.part} fixed={fixedChoices} selected={selected.includes(question.id)}
                select={checked => setSelected(current => checked ? [...current, question.id] : current.filter(value => value !== question.id))}
                onChange={next => updateQuestion(question.id, next)} onDelete={() => removeQuestions([question.id])} />)}
            </section>
          </fieldset>
        </>}
        {failure && <p className="rapid-error" role="alert">{failure}</p>}
      </div>
      {!viewOnly && <footer className="rapid-drawer-footer">
        <button type="button" className="btn-secondary" disabled={busy || imageBusy} onClick={() => save('DRAFT')}>Lưu bản nháp</button>
        <button type="button" className="btn-secondary" disabled={busy || imageBusy} onClick={() => save(form.status)}>Lưu thay đổi</button>
        <button type="button" className="btn-primary" disabled={busy || imageBusy} onClick={() => save('PUBLISHED')}>{busy ? 'Đang lưu…' : 'Lưu và xuất bản'}</button>
      </footer>}
  </RapidDrawer>;
}

function sameIds(first: Option[], second: Option[]) {
  return first.length === second.length && first.every(option => second.some(other => option.id === other.id));
}

function matchingIssue(questions: Prompt[], part: number) {
  const groups = new Map<number | undefined, Prompt[]>();
  questions.forEach(question => groups.set(question.sourceId, [...(groups.get(question.sourceId) ?? []), question]));
  for (const group of groups.values()) {
    if (group.length !== 4) return part === 2 ? 'Mỗi nhóm cần đúng 4 người nói.' : 'Mỗi nhóm cần đúng 4 phát biểu.';
    if (group.some(question => question.correctIds.length !== 1)) return 'Mỗi câu ghép cần đúng một đáp án.';
    if (part === 2) {
      const shared = group[0].options;
      if (shared.length !== 6 || group.some(question => !sameIds(shared, question.options))) return 'Bốn người nói phải dùng chung 6 lựa chọn.';
      if (new Set(group.map(question => question.correctIds[0])).size !== 4) return 'Mỗi đáp án chỉ được dùng cho một người nói.';
    } else if (group.some(question => question.options.length !== 3 ||
      ['man', 'woman', 'both'].some(name => !question.options.some(option => option.text.trim().toLowerCase() === name)))) {
      return 'Lựa chọn phải là Man, Woman và Both.';
    }
  }
  return '';
}

function QuestionEditor({ question, index, reading, part, fixed, selected, select, onChange, onDelete }: {
  question: Prompt; index: number; reading: boolean; part: number; fixed: boolean; selected: boolean;
  select: (value: boolean) => void; onChange: (question: Prompt) => void; onDelete: () => void;
}) {
  const dragging = useRef<string>();
  const ordering = question.kind === 'ORDER';
  const initiallyOpen = useRef(ordering || !question.text);
  const list = ordering ? question.correctIds.flatMap(id => question.options.filter(option => option.id === id))
    .concat(question.options.filter(option => !question.correctIds.includes(option.id))) : question.options;
  const patch = (value: Partial<Prompt>) => onChange({ ...question, ...value });
  const changeOption = (id: string, value: Partial<Option>) => patch({ options: question.options.map(o => o.id === id ? { ...o, ...value } : o) });
  function reorder(id: string, target: string) {
    const ids = list.map(item => item.id);
    const start = ids.indexOf(id);
    const end = ids.indexOf(target);
    if (start < 0 || end < 0 || start === end) return;
    ids.splice(end, 0, ids.splice(start, 1)[0]);
    patch({ correctIds: ids });
  }
  function addOption() {
    const id = makeId();
    patch({ options: [...question.options, { id, text: '' }],
      correctIds: ordering ? [...list.map(option => option.id), id] : question.correctIds });
  }
  const promptLabel = reading && part === 4 ? 'Đoạn văn' : !reading && part === 3 ? 'Phát biểu' :
    !reading && part === 2 ? 'Tên người nói' : reading && part === 1 ? 'Câu văn / chỗ trống' : 'Nội dung câu hỏi';
  return <article className="rapid-field-panel">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <label className="rapid-check"><input type="checkbox" checked={selected} onChange={event => select(event.target.checked)} />
        Câu {index + 1}{question.sourceId ? ' · Nguồn #' + question.sourceId : ''}</label>
      <button type="button" className="btn-secondary" onClick={onDelete}>Bỏ câu</button>
    </div>
    <details className="mt-2" open={initiallyOpen.current}>
      <summary className="cursor-pointer break-words font-bold">{question.text.slice(0, 110) || 'Nhập nội dung câu hỏi'}</summary>
      <div className="mt-3 space-y-3">
        <TextField label={promptLabel} value={question.text} onChange={text => patch({ text })} area />
        <div className="rapid-fields">
          <TextField label="Key câu hỏi" value={question.keyEn} onChange={keyEn => patch({ keyEn })} />
          <TextField label="Key tiếng Việt" value={question.keyVi} onChange={keyVi => patch({ keyVi })} />
          <TextField label="Cụm từ tô nổi bật (phân cách bằng |)" value={question.highlight} onChange={highlight => patch({ highlight })} />
          <TextField label="Nghĩa tiếng Việt" value={question.translation} onChange={translation => patch({ translation })} />
          <TextField label="Dẫn chứng" value={question.evidence} onChange={evidence => patch({ evidence })} area />
          <TextField label="Giải thích" value={question.explanation} onChange={explanation => patch({ explanation })} area />
          <TextField label="Tóm tắt" value={question.summary} onChange={summary => patch({ summary })} />
          <TextField label="Mẹo ghi nhớ" value={question.mnemonic} onChange={mnemonic => patch({ mnemonic })} />
          {reading && part === 4 && <>
            <TextField label="Key nhận diện đoạn" value={question.paragraphKey} onChange={paragraphKey => patch({ paragraphKey })} />
            <TextField label="Key nhận diện tiêu đề" value={question.headingKey} onChange={headingKey => patch({ headingKey })} />
          </>}
          {!reading && <>
            <TextField label="URL audio câu hỏi" value={question.audioUrl} onChange={audioUrl => patch({ audioUrl })} />
            <TextField label="Transcript câu hỏi" value={question.transcript} onChange={transcript => patch({ transcript })} area />
            <TextField label="Bản dịch transcript" value={question.transcriptTranslation} onChange={transcriptTranslation => patch({ transcriptTranslation })} area />
            {question.audioUrl && <KeyMedia key={question.audioUrl} audio={question.audioUrl} />}
          </>}
          <TextField label="URL ảnh câu hỏi" value={question.imageUrl} onChange={imageUrl => patch({ imageUrl })} />
        </div>
        <h4 className="font-bold">{ordering ? 'Câu văn theo thứ tự đúng (kéo thả hoặc dùng nút lên/xuống)' :
          reading && part === 4 ? 'Danh sách tiêu đề' : 'Lựa chọn và đáp án đúng'}</h4>
        {list.map((option, i) => <div className="rapid-option-edit" key={option.id}
          onDragOver={event => { if (ordering) event.preventDefault(); }}
          onDrop={event => { event.preventDefault(); if (ordering && dragging.current) reorder(dragging.current, option.id); }}>
          <div className="flex flex-wrap items-center gap-2">
            {ordering ? <>
              <span className="rapid-drag font-extrabold" draggable onDragStart={event => {
                dragging.current = option.id; event.dataTransfer.setData('text/plain', option.id);
              }} onDragEnd={() => { dragging.current = undefined; }}>⠿ {i + 1}</span>
              <button type="button" className="btn-secondary" disabled={!i} onClick={() => reorder(option.id, list[i - 1].id)}>Lên</button>
              <button type="button" className="btn-secondary" disabled={i === list.length - 1} onClick={() => reorder(option.id, list[i + 1].id)}>Xuống</button>
            </> : <label className="rapid-check"><input type="checkbox" checked={question.correctIds.includes(option.id)}
              onChange={event => patch({ correctIds: event.target.checked
                ? (fixed || part === 2 || (reading && part === 4) ? [option.id] : [...question.correctIds, option.id])
                : question.correctIds.filter(id => id !== option.id) })} /> Đáp án đúng</label>}
            {!fixed && <button type="button" className="btn-secondary" onClick={() => patch({
              options: question.options.filter(o => o.id !== option.id), correctIds: question.correctIds.filter(id => id !== option.id),
            })}>Bỏ lựa chọn</button>}
          </div>
          <div className="rapid-fields">
            {fixed ? <strong>{option.text}</strong> : <TextField label={ordering ? 'Câu văn' : 'Lựa chọn'} value={option.text} onChange={text => changeOption(option.id, { text })} />}
            <TextField label={ordering ? 'Key đầu câu' : 'Key đáp án rút gọn'} value={option.key} onChange={key => changeOption(option.id, { key })} />
            <TextField label={ordering ? 'Key nội dung (cụm từ tô nổi bật)' : 'Cụm từ nhận diện'} value={option.highlight} onChange={highlight => changeOption(option.id, { highlight })} />
            <TextField label="Nghĩa tiếng Việt" value={option.translation} onChange={translation => changeOption(option.id, { translation })} />
          </div>
        </div>)}
        {!fixed && <button type="button" className="btn-secondary" onClick={addOption}>{ordering ? 'Thêm câu văn' : 'Thêm lựa chọn'}</button>}
      </div>
    </details>
  </article>;
}

function SourcePicker({ skill, part, onAdd }: { skill: RapidSkill; part: number; onAdd: (doc: RapidDocument) => void }) {
  const [query, setQuery] = useState('');
  const [tests, setTests] = useState<{ id: number; title: string }[]>();
  const [testId, setTestId] = useState<number>();
  const [source, setSource] = useState<Array<{ id: number; topic: string; content: string; document?: RapidDocument; error?: string }>>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  async function findTests() {
    setLoading(true);
    setError('');
    setSource(undefined);
    setTests(undefined);
    setTestId(undefined);
    try {
      setTests(await unwrap(api.get(rapidAdminApi + '/source', { params: { skill, query } })));
    } catch (error) { setError(errorMessage(error)); }
    finally { setLoading(false); }
  }
  async function load(id: number) {
    setTestId(id);
    setLoading(true);
    setError('');
    setSource(undefined);
    try {
      setSource(await unwrap(api.get(rapidAdminApi + '/source/' + id, { params: { skill, part } })));
    } catch (error) { setError(errorMessage(error)); }
    finally { setLoading(false); }
  }
  return <details className="rapid-field-panel">
    <summary>Gắn từ ngân hàng đề Aptis</summary>
    <div className="mt-3 flex flex-wrap items-end gap-2">
      <TextField label="Tên hoặc ID bài luyện gốc" value={query} onChange={setQuery} />
      <button type="button" className="btn-secondary" disabled={loading} onClick={findTests}>{loading ? 'Đang tải…' : 'Tìm bài luyện'}</button>
    </div>
    {tests && <div className="mt-3">
      {!tests.length ? <p>Không tìm thấy bài luyện phù hợp.</p> : <Field label="Chọn bài nguồn">
        <select className="input" value={testId ?? ''} disabled={loading} onChange={event => { if (event.target.value) void load(Number(event.target.value)); }}>
          <option value="">Chọn trong {tests.length} kết quả</option>
          {tests.map(test => <option key={test.id} value={test.id}>#{test.id} · {test.title}</option>)}
        </select>
      </Field>}
    </div>}
    {error && <p role="alert" className="rapid-error">{error}</p>}
    {source?.length === 0 && <p className="py-2">Bài gốc không có câu hỏi thuộc kỹ năng này.</p>}
    {source?.map(item => <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t py-2" key={item.id}>
      <span>#{item.id} · {item.topic || item.document?.questions[0]?.text?.slice(0, 65) || item.content.slice(0, 65)}</span>
      {item.document ? <button type="button" onClick={() => onAdd(item.document!)} className="btn-secondary">Gắn {item.document.questions.length} câu</button>
        : <span>{item.error}</span>}
    </div>)}
  </details>;
}
