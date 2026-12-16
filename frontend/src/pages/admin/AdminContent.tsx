import { Flames, FireSelect, fireLevel } from '../../components/FireLevel';
import { FormEvent, useMemo, useRef, useState } from 'react';
import type { Dispatch, ReactNode, SetStateAction } from 'react';
import toast from 'react-hot-toast';
import { BookOpen, Download, Layers, ListChecks, MessageCircle, Mic, Pencil, Play, Plus, Trash2, UploadCloud, Volume2, Wand2 } from 'lucide-react';
import { api, unwrap } from '../../api/client';
import { useApi } from '../../hooks/useApi';
import type { Question, QuestionType, Skill, SkillType, Test, TestMode } from '../../types';

type Tab = 'skills' | 'tests' | 'questions';
type TestStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
type QuestionImportResult = { questions: Question[]; tests?: Test[] };

const skillTypes: SkillType[] = ['LISTENING', 'SPEAKING', 'READING', 'WRITING', 'GRAMMAR'];
const questionTypes: QuestionType[] = ['SINGLE_CHOICE', 'MULTIPLE_CHOICE', 'TEXT', 'AUDIO', 'SPEAKING'];
const statuses: TestStatus[] = ['DRAFT', 'PUBLISHED', 'ARCHIVED'];
const testModes: Array<{ value: TestMode; label: string }> = [
  { value: 'PRACTICE', label: 'Luyện tập theo part' }
];

export function AdminContent() {
  const [tab, setTab] = useState<Tab>('skills');
  const { data: skills, setData: setSkills } = useApi<Skill[]>(() => unwrap(api.get('/skills')), []);
  const { data: tests, setData: setTests } = useApi<Test[]>(() => unwrap(api.get('/tests')), []);
  const practiceTests = useMemo(() => (tests ?? []).filter((test) => (test.mode ?? 'PRACTICE') !== 'EXAM'), [tests]);
  const [selectedTestId, setSelectedTestId] = useState('');
  const { data: questions, setData: setQuestions, loading: loadingQuestions } = useApi<Question[]>(
    () => selectedTestId ? unwrap(api.get(`/questions?testId=${selectedTestId}`)) : Promise.resolve([]),
    [selectedTestId]
  );

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold">Quản lý nội dung</h1>
        <p className="mt-1 text-sm text-slate-600">Quản lý kỹ năng, full test, bài luyện, câu hỏi và đáp án từ API backend.</p>
      </div>

      <div className="card flex flex-wrap gap-2 p-2">
        <TabButton active={tab === 'skills'} icon={<Layers size={18} />} label="Kỹ năng" onClick={() => setTab('skills')} />
        <TabButton active={tab === 'tests'} icon={<BookOpen size={18} />} label="Bài luyện" onClick={() => setTab('tests')} />
        <TabButton active={tab === 'questions'} icon={<ListChecks size={18} />} label="Câu hỏi" onClick={() => setTab('questions')} />
      </div>

      {tab === 'skills' && <SkillsPanel skills={skills ?? []} setSkills={setSkills} />}
      {tab === 'tests' && <TestsPanel skills={skills ?? []} tests={practiceTests} setTests={setTests} />}
      {tab === 'questions' && (
        <QuestionsPanel
          tests={practiceTests}
          setTests={setTests}
          selectedTestId={selectedTestId}
          setSelectedTestId={setSelectedTestId}
          questions={questions ?? []}
          setQuestions={setQuestions}
          loading={loadingQuestions}
        />
      )}
    </div>
  );
}

function TabButton({ active, icon, label, onClick }: { active: boolean; icon: ReactNode; label: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className={`inline-flex h-10 items-center gap-2 rounded-lg px-4 text-sm font-semibold ${active ? 'bg-brand-600 text-white' : 'text-slate-700 hover:bg-sky-50'}`}>
      {icon}{label}
    </button>
  );
}

function SkillsPanel({ skills, setSkills }: { skills: Skill[]; setSkills: Dispatch<SetStateAction<Skill[] | null>> }) {
  const [editing, setEditing] = useState<Skill | null>(null);
  const [type, setType] = useState<SkillType>('LISTENING');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  function fill(skill: Skill) {
    setEditing(skill);
    setType(skill.type);
    setName(skill.name);
    setDescription(skill.description ?? '');
  }

  function reset() {
    setEditing(null);
    setType('LISTENING');
    setName('');
    setDescription('');
    setErrorMessage('');
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    setErrorMessage('');
    try {
      const payload = { type, name: name.trim(), description: description.trim() };
      if (!payload.name) {
        const message = 'Hãy nhập tên kỹ năng';
        setErrorMessage(message);
        toast.error(message);
        return;
      }
      setSaving(true);
      const saved = editing
        ? await unwrap<Skill>(api.put(`/skills/${editing.id}`, payload))
        : await unwrap<Skill>(api.post('/skills', payload));
      const exists = skills.some((item) => item.id === saved.id);
      setSkills(exists ? skills.map((item) => item.id === saved.id ? saved : item) : [saved, ...skills]);
      reset();
      toast.success(editing || exists ? 'Đã cập nhật kỹ năng' : 'Đã tạo kỹ năng');
    } catch (error: any) {
      const status = error?.response?.status;
      const apiMessage = error?.response?.data?.message;
      const message = status === 403
        ? 'Không lưu được: tài khoản hiện tại không có quyền ADMIN. Hãy đăng nhập bằng tài khoản quản trị.'
        : status === 400
          ? `Không lưu được: ${apiMessage ?? 'dữ liệu chưa hợp lệ'}`
          : `Không lưu được kỹ năng. Vui lòng thử lại.`;
      setErrorMessage(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  }

  async function remove(skill: Skill) {
    if (!window.confirm(`Xóa kỹ năng ${skill.name}?`)) return;
    await api.delete(`/skills/${skill.id}`);
    setSkills(skills.filter((item) => item.id !== skill.id));
    toast.success('Đã xóa kỹ năng');
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[360px_1fr]">
      <section className="card p-5">
        <h2 className="text-xl font-semibold">{editing ? 'Sửa kỹ năng' : 'Tạo kỹ năng'}</h2>
        <form onSubmit={save} className="mt-5 space-y-4">
          <select className="input" value={type} onChange={(e) => setType(e.target.value as SkillType)}>
            {skillTypes.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Tên kỹ năng" required />
          <textarea className="input min-h-28 py-3" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Mô tả" />
          {errorMessage && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">{errorMessage}</div>}
          <div className="flex gap-2">
            <button className="btn-primary flex-1" disabled={saving}><Plus size={18} />{saving ? 'Đang lưu...' : 'Lưu'}</button>
            {editing && <button type="button" className="btn-secondary" onClick={reset}>Hủy</button>}
          </div>
        </form>
      </section>

      <section className="card overflow-hidden">
        <table className="w-full text-left text-sm">
          <thead className="bg-sky-50 text-xs uppercase text-slate-600"><tr><th className="p-4">Kỹ năng</th><th className="p-4">Type</th><th className="p-4 text-right">Thao tác</th></tr></thead>
          <tbody>
            {skills.map((skill) => (
              <tr className="border-t border-brand-100" key={skill.id}>
                <td className="p-4"><p className="font-semibold">{skill.name}</p><p className="text-slate-600">{skill.description}</p></td>
                <td className="p-4"><span className="rounded-full bg-brand-50 px-2 py-1 text-xs font-semibold text-brand-700">{skill.type}</span></td>
                <td className="p-4">
                  <div className="flex justify-end gap-2">
                    <button className="btn-secondary h-9 px-3" onClick={() => fill(skill)}><Pencil size={16} /></button>
                    <button className="btn-secondary h-9 px-3 text-red-600" onClick={() => remove(skill)}><Trash2 size={16} /></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}

function TestsPanel({ skills, tests, setTests }: { skills: Skill[]; tests: Test[]; setTests: Dispatch<SetStateAction<Test[] | null>> }) {
  const [editing, setEditing] = useState<Test | null>(null);
  const [skillId, setSkillId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [durationMinutes, setDurationMinutes] = useState(30);
  const [status, setStatus] = useState<TestStatus>('PUBLISHED');
  const [mode, setMode] = useState<TestMode>('PRACTICE');
  const [level, setLevel] = useState(0);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [selectedTestIds, setSelectedTestIds] = useState<number[]>([]);
  const allSelected = tests.length > 0 && selectedTestIds.length === tests.length;

  function fill(test: Test) {
    setEditing(test);
    setSkillId(String(test.skillId));
    setTitle(test.title);
    setDescription(test.description ?? '');
    setDurationMinutes(test.durationMinutes);
    setStatus(test.status as TestStatus);
    setMode(test.mode ?? 'PRACTICE');
    setLevel(fireLevel(test));
  }

  function reset() {
    setEditing(null);
    setSkillId('');
    setTitle('');
    setDescription('');
    setDurationMinutes(30);
    setStatus('PUBLISHED');
    setMode('PRACTICE');
    setLevel(0);
    setErrorMessage('');
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    setErrorMessage('');

    if (!skillId) {
      const message = 'Hãy chọn kỹ năng trước khi lưu.';
      setErrorMessage(message);
      toast.error(message);
      return;
    }

    if (!title.trim()) {
      const message = 'Hãy nhập tên bài luyện.';
      setErrorMessage(message);
      toast.error(message);
      return;
    }

    try {
      setSaving(true);
      const payload = {
        skillId: Number(skillId),
        title: title.trim(),
        description: description.trim(),
        durationMinutes,
        status,
        mode: 'PRACTICE' as TestMode,
        featured: level > 0, fireLevel: level
      };
      const saved = editing
        ? await unwrap<Test>(api.put(`/tests/${editing.id}`, payload))
        : await unwrap<Test>(api.post('/tests', payload));
      setTests(editing ? tests.map((item) => item.id === saved.id ? saved : item) : [saved, ...tests]);
      reset();
      toast.success(editing ? 'Đã cập nhật bài luyện' : 'Đã tạo bài luyện');
    } catch (error: any) {
      const message = apiErrorMessage(error, editing ? 'Không cập nhật được bài luyện' : 'Không tạo được bài luyện');
      setErrorMessage(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  }

  async function remove(test: Test) {
    if (!window.confirm(`Xóa bài ${test.title}?`)) return;
    try {
      await unwrap(api.delete(`/tests/${test.id}`));
      setTests(tests.filter((item) => item.id !== test.id));
      setSelectedTestIds((current) => current.filter((id) => id !== test.id));
      toast.success('Đã xóa bài luyện');
    } catch (error: any) {
      toast.error(apiErrorMessage(error, 'Không xóa được bài luyện'));
    }
  }

  function toggleSelectedTest(testId: number) {
    setSelectedTestIds((current) =>
      current.includes(testId)
        ? current.filter((id) => id !== testId)
        : [...current, testId]
    );
  }

  function toggleAllTests() {
    setSelectedTestIds(allSelected ? [] : tests.map((test) => test.id));
  }

  async function removeSelectedTests() {
    if (!selectedTestIds.length) return;
    if (!window.confirm(`Xóa ${selectedTestIds.length} bài luyện đã chọn?`)) return;
    try {
      await Promise.all(selectedTestIds.map((testId) => unwrap(api.delete(`/tests/${testId}`))));
      const selectedSet = new Set(selectedTestIds);
      setTests(tests.filter((item) => !selectedSet.has(item.id)));
      setSelectedTestIds([]);
      toast.success(`Đã xóa ${selectedSet.size} bài luyện`);
    } catch (error: any) {
      toast.error(apiErrorMessage(error, 'Không xóa được các bài luyện đã chọn'));
    }
  }

  async function toggleFeatured(test: Test, nextLevel: number) {
    const payload = {
      skillId: test.skillId,
      title: test.title,
      description: test.description,
      durationMinutes: test.durationMinutes,
      status: test.status as TestStatus,
      mode: 'PRACTICE' as TestMode,
      featured: nextLevel > 0, fireLevel: nextLevel
    };
    try {
      const saved = await unwrap<Test>(api.put(`/tests/${test.id}`, payload));
      setTests(tests.map((item) => item.id === saved.id ? saved : item));
      if (editing?.id === saved.id) setLevel(fireLevel(saved));
      toast.success(saved.featured ? 'Đã đánh dấu đề quan trọng' : 'Đã bỏ đánh dấu quan trọng');
    } catch (error: any) {
      toast.error(apiErrorMessage(error, 'Không cập nhật trạng thái quan trọng'));
    }
  }

  async function importTestsCsv(file: File | undefined) {
    if (!file) return;
    const lowerName = file.name.toLowerCase();
    if (!lowerName.endsWith('.csv') && !lowerName.endsWith('.zip')) {
      toast.error('File upload phải là .csv hoặc .zip');
      return;
    }
    const formData = new FormData();
    formData.append('file', file);
    try {
      const imported = await unwrap<Test[]>(api.post('/tests/import-csv', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      }));
      setTests([...imported, ...tests]);
      toast.success(`Đã import ${imported.length} bài luyện`);
    } catch (error: any) {
      toast.error(apiErrorMessage(error, 'Không import được bài luyện từ file'));
    }
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[360px_1fr]">
      <section className="card p-5">
        <h2 className="text-xl font-semibold">{editing ? 'Sửa bài luyện' : 'Tạo bài luyện'}</h2>
        <form onSubmit={save} className="mt-5 space-y-4">
          <select className="input" value={skillId} onChange={(e) => setSkillId(e.target.value)} required>
            <option value="">Chọn kỹ năng</option>
            {skills.map((skill) => <option key={skill.id} value={skill.id}>{skill.name}</option>)}
          </select>
          <select className="input" value={mode} onChange={(e) => setMode(e.target.value as TestMode)}>
            {testModes.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
          </select>
          <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Tên bài luyện" required />
          <textarea className="input min-h-24 py-3" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Mô tả" />
          <input className="input" type="number" min={1} value={durationMinutes} onChange={(e) => setDurationMinutes(Number(e.target.value))} />
          <select className="input" value={status} onChange={(e) => setStatus(e.target.value as TestStatus)}>
            {statuses.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
          <FireSelect value={level} onChange={setLevel} />
          {errorMessage && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">{errorMessage}</div>}
          <div className="flex gap-2">
            <button className="btn-primary flex-1" disabled={saving}><Plus size={18} />{saving ? 'Đang lưu...' : 'Lưu'}</button>
            {editing && <button type="button" className="btn-secondary" onClick={reset}>Hủy</button>}
          </div>
        </form>
      </section>

      <section className="space-y-3">
        <div className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="font-extrabold">Import bài luyện</h3>
            <p className="text-sm text-slate-600">Upload CSV hoặc ZIP ở đây để thêm bài luyện theo part.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {tests.length > 0 && (
              <label className="btn-secondary cursor-pointer justify-center">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-brand-200 text-brand-600"
                  checked={allSelected}
                  onChange={toggleAllTests}
                />
                Chọn tất cả
              </label>
            )}
            {selectedTestIds.length > 0 && (
              <button type="button" className="btn-secondary justify-center text-red-600" onClick={removeSelectedTests}>
                <Trash2 size={18} />
                Xóa đã chọn ({selectedTestIds.length})
              </button>
            )}
            <label className="btn-primary cursor-pointer justify-center">
              <UploadCloud size={18} />
              Upload CSV/ZIP
              <input
                type="file"
                accept=".csv,.zip,text/csv,application/zip"
                className="hidden"
                onChange={(event) => {
                  importTestsCsv(event.target.files?.[0]);
                  event.target.value = '';
                }}
              />
            </label>
          </div>
        </div>
        {tests.map((test) => (
          <div className="card p-4" key={test.id}>
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
              <div className="flex gap-3">
                <input
                  type="checkbox"
                  className="mt-1 h-5 w-5 shrink-0 rounded border-brand-200 text-brand-600"
                  checked={selectedTestIds.includes(test.id)}
                  onChange={() => toggleSelectedTest(test.id)}
                  aria-label={`Chọn ${test.title}`}
                />
                <div>
                <p className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase text-brand-600">
                  <span>{test.skillName} | {test.status} | LUYỆN THEO PART</span>
                  {test.featured && <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-1 text-amber-700"><Flames level={fireLevel(test)} /> Quan trọng</span>}
                </p>
                <h3 className="mt-1 font-semibold">{test.title}</h3>
                <p className="mt-1 text-sm text-slate-600">{test.description}</p>
                <p className="mt-2 text-xs text-slate-600">{test.durationMinutes} phút</p>
                </div>
              </div>
              <div className="flex gap-2">
                <FireSelect label="Mức" value={fireLevel(test)} onChange={value => toggleFeatured(test, value)} />
                <button className="btn-secondary h-9 px-3" onClick={() => fill(test)}><Pencil size={16} /></button>
                <button className="btn-secondary h-9 px-3 text-red-600" onClick={() => remove(test)}><Trash2 size={16} /></button>
              </div>
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}

function QuestionsPanel({ tests, setTests, selectedTestId, setSelectedTestId, questions, setQuestions, loading }: {
  tests: Test[];
  setTests: Dispatch<SetStateAction<Test[] | null>>;
  selectedTestId: string;
  setSelectedTestId: (value: string) => void;
  questions: Question[];
  setQuestions: Dispatch<SetStateAction<Question[] | null>>;
  loading: boolean;
}) {
  const selectedTest = useMemo(() => tests.find((test) => String(test.id) === selectedTestId), [tests, selectedTestId]);
  const [editing, setEditing] = useState<Question | null>(null);
  const [draft, setDraft] = useState(false);
  const [changingStatus, setChangingStatus] = useState<number | null>(null);
  const [type, setType] = useState<QuestionType>('SINGLE_CHOICE');
  const [content, setContent] = useState('');
  const [topic, setTopic] = useState('');
  const [audioUrl, setAudioUrl] = useState('');
  const [scriptText, setScriptText] = useState('');
  const [explanation, setExplanation] = useState('');
  const [points, setPoints] = useState(5);
  const [sortOrder, setSortOrder] = useState(1);
  const [level, setLevel] = useState(0);
  const [answer1, setAnswer1] = useState('');
  const [answer2, setAnswer2] = useState('');
  const [answer3, setAnswer3] = useState('');
  const [answer4, setAnswer4] = useState('');
  const [correctIndexes, setCorrectIndexes] = useState<number[]>([1]);
  const [selectedQuestionIds, setSelectedQuestionIds] = useState<number[]>([]);
  const selectedTemplate = parseTemplateContent(content);
  const editingReading = editing && ['READING_GAP_FILL', 'READING_SENTENCE_ORDER'].includes(selectedTemplate?.template ?? '');
  const editorRef = useRef<HTMLElement>(null);
  const selectedTemplateName = selectedTemplate ? getTemplateName(content) : '';
  const answerValues = [answer1, answer2, answer3, answer4];
  const answerSetters = [setAnswer1, setAnswer2, setAnswer3, setAnswer4];
  const hasAnswerChoices = type !== 'TEXT' && type !== 'SPEAKING' && !selectedTemplate;
  const multipleCorrect = type === 'MULTIPLE_CHOICE';
  const allSelected = questions.length > 0 && selectedQuestionIds.length === questions.length;
  const displayedQuestions = useMemo(
    () => [...questions].sort((a, b) => fireLevel(b) - fireLevel(a) || a.sortOrder - b.sortOrder),
    [questions]
  );

  function fill(question: Question) {
    requestAnimationFrame(() => editorRef.current?.scrollIntoView({ block: 'start' }));
    setEditing(question);
    setDraft(Boolean(question.draft));
    setType(question.type);
    setContent(question.content);
    setTopic(question.topic ?? '');
    setAudioUrl(question.audioUrl ?? '');
    setScriptText(question.scriptText ?? '');
    setExplanation(question.explanation ?? '');
    setPoints(question.points);
    setSortOrder(question.sortOrder);
    setLevel(fireLevel(question));
    setAnswer1(question.answers[0]?.content ?? '');
    setAnswer2(question.answers[1]?.content ?? '');
    setAnswer3(question.answers[2]?.content ?? '');
    setAnswer4(question.answers[3]?.content ?? '');
    const nextCorrectIndexes = question.answers
      .map((answer, index) => answer.correct ? index + 1 : 0)
      .filter((index) => index > 0);
    setCorrectIndexes(nextCorrectIndexes.length ? nextCorrectIndexes : [1]);
  }

  function reset() {
    setEditing(null);
    setType('SINGLE_CHOICE');
    setDraft(false);
    setContent('');
    setTopic('');
    setAudioUrl('');
    setScriptText('');
    setExplanation('');
    setPoints(5);
    setSortOrder(1);
    setLevel(0);
    setAnswer1('');
    setAnswer2('');
    setAnswer3('');
    setAnswer4('');
    setCorrectIndexes([1]);
  }

  function updateType(nextType: QuestionType) {
    setType(nextType);
    if (nextType === 'TEXT' || nextType === 'SPEAKING') {
      setCorrectIndexes([]);
      return;
    }
    setCorrectIndexes((current) => current.length ? [current[0]] : [1]);
  }

  function toggleCorrectAnswer(index: number) {
    const answerIndex = index + 1;
    setCorrectIndexes((current) => {
      if (!multipleCorrect) return [answerIndex];
      return current.includes(answerIndex)
        ? current.filter((item) => item !== answerIndex)
        : [...current, answerIndex].sort((a, b) => a - b);
    });
  }

  function setTemplateContent(template: string, data: Record<string, unknown>) {
    setContent(JSON.stringify({ template, ...data }, null, 2));
  }

  function applyTemplate(template: 'listening_mc' | 'listening_opinion' | 'listening_people' | 'reading_gap' | 'reading_order' | 'reading_forum' | 'speaking_picture' | 'speaking_sample' | 'writing_short' | 'writing_chat') {
    reset();
    setType('TEXT');
    setPoints(10);
    if (template === 'listening_mc') {
      setTemplateContent('LISTENING_AUDIO_MC', {
        total: 1,
        topic: '',
        playsRemaining: '',
        audioUrl: '',
        groups: [{ prompt: '', options: [] }]
      });
    }
    if (template === 'listening_opinion') {
      setTemplateContent('LISTENING_OPINION_MATCH', {
        total: 1,
        topic: '',
        instructions: '',
        audioUrl: '',
        options: [],
        statements: []
      });
    }
    if (template === 'listening_people') {
      setTemplateContent('LISTENING_PEOPLE_MATCH', {
        total: 1,
        topic: '',
        instructions: '',
        audioUrl: '',
        options: [],
        rows: []
      });
    }
    if (template === 'reading_gap') {
      setTemplateContent('READING_GAP_FILL', {
        total: 1,
        topic: '',
        instructions: '',
        before: '',
        after: '',
        options: [],
        rows: []
      });
    }
    if (template === 'reading_order') {
      setTemplateContent('READING_SENTENCE_ORDER', {
        total: 1,
        topic: '',
        instructions: '',
        sentences: []
      });
    }
    if (template === 'reading_forum') {
      setTemplateContent('READING_FORUM_MATCH', {
        total: 1,
        topic: '',
        leftTitle: '',
        opinions: [],
        questions: [],
        options: []
      });
    }
    if (template === 'speaking_picture') {
      setTemplateContent('SPEAKING_PICTURE', {
        total: 1,
        title: '',
        imageUrl: '',
        tabs: [],
        prompt: '',
        sample: ''
      });
    }
    if (template === 'speaking_sample') {
      setTemplateContent('SPEAKING_SAMPLE_TABLE', {
        total: 1,
        title: '',
        question: '',
        sample: '',
        explanation: []
      });
    }
    if (template === 'writing_short') {
      setTemplateContent('WRITING_TEXTAREA', { total: 1, title: '', instructions: '', prompts: [] });
    }
    if (template === 'writing_chat') {
      setTemplateContent('WRITING_TEXTAREA', { total: 1, title: '', instructions: '', prompts: [] });
    }
    toast.success('Đã chọn template. Hãy nhập nội dung câu hỏi.');
  }
  function downloadCsvTemplate() {
    const csv = [
      'type,topic,audio_url,script_text,content,explanation,points,sort_order,featured,fire_level,answer1,answer2,answer3,answer4,answer5,answer6,correct_index_person1,correct_index_person2,correct_index_person3,correct_index_person4',
      '"MATCHING_4_PEOPLE","Protect the environment","https://example.com/audio/listening-part2.mp3","Person A transcript...\n\nPerson B transcript...\n\nPerson C transcript...\n\nPerson D transcript...","Four people are discussing their views on Protect the environment. Complete the sentences. Use each answer only once. You will not need two of the answers.","Person 1: Does not use commercial cleaning products | Person 2: Give away used items | Person 3: Buy environmentally friendly products | Person 4: Reuse containers for storing food",5,1,true,1,"Does not use commercial cleaning products","Give away used items","Buy environmentally friendly products","Reuse containers for storing food","Plant trees in the backyard","Use solar panels for electricity",1,2,3,4'
    ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'aptis-question-template.csv';
    link.click();
    URL.revokeObjectURL(url);
  }

  async function exportPartCsv() {
    if (!selectedTest || loading) return;
    try {
      // Fetch this part explicitly so a recent selection cannot export stale questions.
      const items = await unwrap<Question[]>(api.get(`/questions?testId=${selectedTest.id}`));
      if (!items.length) {
        toast.error('Part này chưa có câu hỏi để xuất');
        return;
      }
      const answerCount = Math.max(4, ...items.map((question) => question.answers.length));
      const headers = [
        'type', 'topic', 'audio_url', 'script_text', 'content', 'explanation',
        'points', 'sort_order', 'featured', 'fire_level',
        ...Array.from({ length: answerCount }, (_, index) => `answer${index + 1}`),
        'correct_index', 'correct_indices', 'answers_json'
      ];
      const rows = [...items].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id).map((question) => {
        const answers = [...question.answers].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
        const correctIndices = answers.flatMap((answer, index) => answer.correct ? [index + 1] : []);
        return [
          question.type, question.topic, question.audioUrl, question.scriptText, question.content,
          question.explanation, question.points, question.sortOrder, question.featured, fireLevel(question),
          ...Array.from({ length: answerCount }, (_, index) => answers[index]?.content ?? ''),
          correctIndices[0] ?? '', correctIndices.join('|'), JSON.stringify(answers)
        ];
      });
      const escapeCell = (value: unknown) => `"${String(value ?? '').replace(/"/g, '""')}"`;
      const csv = [headers, ...rows].map((row) => row.map(escapeCell).join(',')).join('\r\n');
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
      const link = document.createElement('a');
      link.href = url;
      const filename = selectedTest.title.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-').trim() || 'part';
      link.download = `${filename}-${selectedTest.id}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast.success(`Đã xuất ${items.length} câu hỏi của ${selectedTest.title}`);
    } catch (error: any) {
      toast.error(apiErrorMessage(error, 'Không xuất được dữ liệu part'));
    }
  }

  async function importCsv(file: File | undefined) {
    if (!selectedTestId) {
      toast.error('Hãy chọn bài luyện trước khi import CSV');
      return;
    }
    if (!file) {
      toast.error('Hãy chọn file CSV');
      return;
    }
    if (!file.name.toLowerCase().endsWith('.csv')) {
      toast.error('File upload phải là file .csv');
      return;
    }

    try {
      let nextQuestions = questions;
      if (questions.length > 0) {
        const replaceExisting = window.confirm(`Bài này đang có ${questions.length} câu hỏi. Bấm OK để xóa câu cũ rồi import lại, hoặc Cancel để import thêm vào cuối.`);
        if (replaceExisting) {
          for (const question of questions) {
            await unwrap(api.delete(`/questions/${question.id}`));
          }
          nextQuestions = [];
          setQuestions([]);
          setSelectedQuestionIds([]);
        }
      }
      const form = new FormData();
      form.append('file', file);
      const result = await unwrap<QuestionImportResult | Question[]>(api.post(`/questions/import-csv?testId=${selectedTestId}`, form));
      const imported = Array.isArray(result) ? result : result.questions;
      const importedTests = Array.isArray(result) ? [] : (result.tests ?? []);
      if (importedTests.length > 0) {
        setTests((current) => [...importedTests, ...(current ?? [])]);
      } else {
        setQuestions([...nextQuestions, ...imported]);
      }
      setSelectedQuestionIds([]);
      toast.success(importedTests.length > 0
        ? `Đã tách ${importedTests.length} bài Writing`
        : `Đã import ${imported.length} câu hỏi`);
    } catch (error: any) {
      toast.error(apiErrorMessage(error, 'Không upload được câu hỏi từ CSV'));
    }
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!selectedTestId) {
      toast.error('Hãy chọn bài luyện trước');
      return;
    }
    if (selectedTemplate?.template === 'READING_GAP_FILL') {
      const rows = selectedTemplate.rows ?? [];
      if (!rows.length) return toast.error('Hãy thêm ít nhất một chỗ trống.');
      for (const [i, row] of rows.entries()) {
        const options = getReadingGapOptions(selectedTemplate, row);
        if (options.length < 2 || options.some(option => !option.trim()) ||
            !options.includes(gapAnswer(selectedTemplate, i))) {
          toast.error(`Chỗ trống ${i + 1} cần ít nhất hai lựa chọn có nội dung và một đáp án đúng.`);
          return;
        }
      }
    }
    if (selectedTemplate?.template === 'READING_SENTENCE_ORDER') {
      const { display, order, valid } = readingOrder(selectedTemplate);
      if (!valid || order.length < 2 || display.some(s => !s.trim()) || new Set(display.map(s => s.trim())).size !== display.length) {
        toast.error('Cần ít nhất hai câu khác nhau, không để trống và mỗi câu phải có trong đáp án.');
        return;
      }
    }
    const rawAnswers = answerValues
      .map((answer, index) => ({ content: answer.trim(), originalIndex: index + 1 }))
      .filter((answer) => answer.content);
    if (hasAnswerChoices && rawAnswers.length < 2) {
      toast.error('Vui láng nhập ít nhất 2 đáp án');
      return;
    }
    if (hasAnswerChoices && !rawAnswers.some((answer) => correctIndexes.includes(answer.originalIndex))) {
      toast.error('Vui láng chọn ít nhất một đáp án dùng');
      return;
    }
    const payloadAnswers = hasAnswerChoices
      ? rawAnswers.map((answer, index) => ({
        content: answer.content,
        correct: correctIndexes.includes(answer.originalIndex),
        sortOrder: index + 1
      }))
      : editing?.answers.map((answer) => ({
        content: answer.content,
        correct: answer.correct,
        sortOrder: answer.sortOrder
      })) ?? [];
    const payload = {
      testId: Number(selectedTestId),
      type,
      content,
      topic,
      audioUrl,
      scriptText,
      explanation,
      points,
      sortOrder,
      featured: level > 0, fireLevel: level,
      draft,
      answers: payloadAnswers
    };
    try {
      const saved = editing
        ? await unwrap<Question>(api.put(`/questions/${editing.id}`, payload))
        : await unwrap<Question>(api.post('/questions', payload));
      setQuestions(editing ? questions.map((item) => item.id === saved.id ? saved : item) : [...questions, saved]);
      reset();
      toast.success(editing ? 'Đã cập nhật câu hỏi' : 'Đã tạo câu hỏi');
    } catch (error: any) {
      toast.error(apiErrorMessage(error, editing ? 'Không cập nhật được câu hỏi' : 'Không tạo được câu hỏi'));
    }
  }

  async function changeVisibility(question: Question, nextDraft: boolean) {
    setChangingStatus(question.id);
    try {
      const saved = await unwrap<Question>(api.put('/questions/' + question.id + '/draft', null, { params: { draft: nextDraft } }));
      setQuestions(current => current?.map(item => item.id === saved.id ? saved : item) ?? null);
      if (editing?.id === saved.id) setDraft(Boolean(saved.draft));
      toast.success(saved.draft ? 'Đã ẩn câu hỏi khỏi bài luyện' : 'Đã hiển thị câu hỏi cho học viên');
    } catch (error: any) {
      toast.error(apiErrorMessage(error, 'Không đổi được trạng thái câu hỏi'));
    } finally {
      setChangingStatus(null);
    }
  }

  async function updateQuestionLevels(level: number, ids = selectedQuestionIds) {
    const selectedQuestions = questions.filter(question => ids.includes(question.id));
    if (!selectedQuestions.length) return;
    setChangingStatus(selectedQuestions[0].id);
    const results = await Promise.allSettled(
      selectedQuestions.map(question =>
        unwrap<Question>(api.put('/questions/' + question.id + '/fire-level', null, { params: { level } }))
      )
    );
    setChangingStatus(null);
    const updatedQuestions = results
      .filter((result): result is PromiseFulfilledResult<Question> => result.status === 'fulfilled')
      .map((result) => result.value);

    if (updatedQuestions.length) {
      const updatedById = new Map(updatedQuestions.map((question) => [question.id, question]));
      if (editing && updatedById.has(editing.id)) setLevel(fireLevel(updatedById.get(editing.id)!));
      setQuestions(current => current?.map(question => updatedById.get(question.id) ?? question) ?? null);
    }

    if (updatedQuestions.length === selectedQuestions.length) {
      toast.success(level ? `Đã đánh dấu ${updatedQuestions.length} câu hỏi` : `Đã bỏ đánh dấu ${updatedQuestions.length} câu hỏi`);
    } else if (updatedQuestions.length > 0) {
      toast.error(`Đã cập nhật ${updatedQuestions.length}/${selectedQuestions.length} câu hỏi`);
    } else {
      toast.error(level ? 'Không đánh dấu được câu hỏi' : 'Không bỏ đánh dấu được câu hỏi');
    }
  }

  async function remove(question: Question) {
    if (!window.confirm('Xóa câu hỏi này?')) return;
    try {
      await unwrap(api.delete(`/questions/${question.id}`));
      setQuestions(questions.filter((item) => item.id !== question.id));
      setSelectedQuestionIds(selectedQuestionIds.filter((id) => id !== question.id));
      toast.success('Đã xóa câu hỏi');
    } catch (error: any) {
      toast.error(apiErrorMessage(error, 'Không xóa được câu hỏi'));
    }
  }

  function toggleQuestion(questionId: number) {
    setSelectedQuestionIds((ids) => ids.includes(questionId)
      ? ids.filter((id) => id !== questionId)
      : [...ids, questionId]);
  }

  function toggleAllQuestions() {
    setSelectedQuestionIds(allSelected ? [] : questions.map((question) => question.id));
  }

  async function removeSelectedQuestions() {
    if (!selectedQuestionIds.length) {
      toast.error('Hãy chọn câu hỏi cần xóa');
      return;
    }
    if (!window.confirm(`Xóa ${selectedQuestionIds.length} câu hỏi đã chọn?`)) return;

    const idsToDelete = [...selectedQuestionIds];
    const deletedIds: number[] = [];
    try {
      for (const questionId of idsToDelete) {
        await unwrap(api.delete(`/questions/${questionId}`));
        deletedIds.push(questionId);
      }
      setQuestions(questions.filter((question) => !deletedIds.includes(question.id)));
      setSelectedQuestionIds([]);
      toast.success(`Đã xóa ${deletedIds.length} câu hỏi`);
    } catch (error: any) {
      if (deletedIds.length) {
        setQuestions(questions.filter((question) => !deletedIds.includes(question.id)));
        setSelectedQuestionIds(idsToDelete.filter((questionId) => !deletedIds.includes(questionId)));
      }
      toast.error(apiErrorMessage(error, 'Không xóa được các câu hỏi đã chọn'));
    }
  }

  return (
    <div className="grid gap-5 xl:grid-cols-[640px_1fr]">
      <section ref={editorRef} className="card scroll-mt-24 p-5">
        <h2 className="text-xl font-semibold">{editing ? 'Sửa câu hỏi' : 'Tạo câu hỏi'}</h2>
        <div className="mt-5 space-y-4">
          <select className="input" value={selectedTestId} onChange={(e) => { setSelectedTestId(e.target.value); setSelectedQuestionIds([]); reset(); }} required>
            <option value="">Chọn bài luyện</option>
            {tests.map((test) => <option key={test.id} value={test.id}>{test.title}</option>)}
          </select>
          <label className="block space-y-2">
            <span className="text-sm font-bold text-slate-700">Trạng thái câu hỏi</span>
            <select className="input" value={draft ? 'draft' : 'visible'} onChange={event => setDraft(event.target.value === 'draft')}>
              <option value="visible">Hiển thị cho học viên</option>
              <option value="draft">Bản nháp – chỉ quản trị viên xem được</option>
            </select>
          </label>
          {!editingReading && <>
          <div className="grid gap-3 md:grid-cols-2">
            <label className="space-y-2">
              <span className="text-sm font-bold text-slate-700">Loại câu hỏi</span>
              <select className="input" value={type} onChange={(event) => updateType(event.target.value as QuestionType)}>
                {questionTypes.map((questionType) => (
                  <option key={questionType} value={questionType}>{questionType}</option>
                ))}
              </select>
            </label>
            <div className="rounded-xl border border-brand-100 bg-sky-50 px-4 py-3 text-sm leading-6 text-slate-700">
              {hasAnswerChoices
                ? multipleCorrect
                  ? 'Câu nhiều đáp án: tick tất cả đáp án đúng.'
                  : 'Câu một đáp án: chọn dùng một đáp án dùng.'
                : 'Câu tự luận/speaking không cần nhập đáp án trắc nghiệm.'}
            </div>
          </div>
          <div className="rounded-xl border border-brand-100 bg-sky-50 p-3">
            <div className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-700"><Wand2 size={17} />Tạo nhanh bằng template Aptis</div>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
              <button type="button" className="btn-secondary h-12 px-4 text-sm" onClick={() => applyTemplate('listening_mc')}>Listening radio</button>
              <button type="button" className="btn-secondary h-12 px-4 text-sm" onClick={() => applyTemplate('listening_opinion')}>Listening dropdown</button>
              <button type="button" className="btn-secondary h-12 px-4 text-sm" onClick={() => applyTemplate('listening_people')}>Listening person</button>
              <button type="button" className="btn-secondary h-12 px-4 text-sm" onClick={() => applyTemplate('reading_gap')}>Reading gap</button>
              <button type="button" className="btn-secondary h-12 px-4 text-sm" onClick={() => applyTemplate('reading_order')}>Reading order</button>
              <button type="button" className="btn-secondary h-12 px-4 text-sm" onClick={() => applyTemplate('reading_forum')}>Reading forum</button>
              <button type="button" className="btn-secondary h-12 px-4 text-sm" onClick={() => applyTemplate('speaking_picture')}>Speaking picture</button>
              <button type="button" className="btn-secondary h-12 px-4 text-sm" onClick={() => applyTemplate('speaking_sample')}>Speaking mẫu</button>
              <button type="button" className="btn-secondary h-12 px-4 text-sm" onClick={() => applyTemplate('writing_short')}>Writing form</button>
              <button type="button" className="btn-secondary h-12 px-4 text-sm" onClick={() => applyTemplate('writing_chat')}>Writing chat</button>
            </div>
          </div>
          <div className="rounded-xl border border-blue-100 bg-blue-50 p-3">
            <div className="mb-3 text-sm font-bold text-slate-700">Tạo hàng loạt bằng CSV</div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn-secondary h-9 px-3 text-xs" onClick={downloadCsvTemplate}><Download size={15} />Tải CSV mẫu</button>
              <label className="btn-primary h-9 cursor-pointer px-3 text-xs">
                <UploadCloud size={15} />Upload CSV
                <input className="hidden" type="file" accept=".csv,text/csv" onChange={(e) => importCsv(e.target.files?.[0])} />
              </label>
            </div>
            <p className="mt-2 text-xs text-slate-600">Listening Part 2 theo template dùng type MATCHING_4_PEOPLE, answer1-6 và correct_index_person1-4. Nếu bài đã có câu hỏi, upload sẽ hỏi xóa câu cũ trước khi import.</p>
          </div>
          </>}
          <form onSubmit={save} className="space-y-4">
            <FireSelect value={level} onChange={setLevel} />
            <div className="grid gap-3 md:grid-cols-2">
              <input className="input" value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="Topic / Chủ đề" />
              {!editingReading && <input className="input" value={audioUrl} onChange={(e) => setAudioUrl(e.target.value)} placeholder="Link audio nghe" />}
            </div>
            {!editingReading && <textarea className="input min-h-24 py-3" value={scriptText} onChange={(e) => setScriptText(e.target.value)} placeholder="Script nghe / transcript audio" />}
            {editingReading && <div className="flex gap-2">
              <button className="btn-primary" type="submit">Lưu câu hỏi #{editing.sortOrder}</button>
              <button className="btn-secondary" type="button" onClick={reset}>Hủy</button>
            </div>}
            {selectedTemplate ? (
              <div className="space-y-4">
                <div className="rounded-xl border border-brand-100 bg-blue-50 p-3">
                  <p className="text-sm font-bold text-navy">Đã chọn template: {selectedTemplateName}</p>
                  <p className="mt-1 text-xs text-slate-600">Nhập các mục bên dưới, xem trước câu hỏi, rồi bấm Lưu câu hỏi.</p>
                </div>
                <TemplateEditor data={selectedTemplate} onChange={(next) => setContent(JSON.stringify(next, null, 2))} />
                {selectedTemplate.template === 'READING_GAP_FILL' && editing ? <details><summary className="cursor-pointer font-bold">Xem trước câu hỏi</summary>
                  <TemplatePreview data={selectedTemplate} /></details> : <TemplatePreview data={selectedTemplate} />}
                <input type="hidden" value={content} required />
              </div>
            ) : (
              <textarea className="input min-h-28 py-3" value={content} onChange={(e) => setContent(e.target.value)} placeholder="Nội dung câu hỏi" required />
            )}
            <textarea className="input min-h-20 py-3" value={explanation} onChange={(e) => setExplanation(e.target.value)} placeholder="Giải thích / gợi ý" />
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-2">
                <span className="text-sm font-bold text-slate-700">Điểm câu hỏi</span>
                <input className="input" type="number" min={1} value={points} onChange={(e) => setPoints(Number(e.target.value))} placeholder="VD: 2" />
              </label>
              <label className="space-y-2">
                <span className="text-sm font-bold text-slate-700">Thứ tự hiển thị</span>
                <input className="input" type="number" min={1} value={sortOrder} onChange={(e) => setSortOrder(Number(e.target.value))} placeholder="VD: 1" />
              </label>
            </div>
            {hasAnswerChoices && (
              <div className="space-y-3 rounded-xl border border-brand-100 bg-sky-50 p-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-extrabold text-navy">Đáp án trắc nghiệm</p>
                    <p className="text-xs text-slate-600">Nhập đáp án và chọn ý đáp án đúng tương ứng.</p>
                  </div>
                  <span className="rounded-full bg-white px-3 py-1 text-xs font-bold text-slate-600">
                    {multipleCorrect ? 'Nhiều đáp án đúng' : 'Một đáp án đúng'}
                  </span>
                </div>
                {answerValues.map((value, index) => {
                  const selected = correctIndexes.includes(index + 1);
                  return (
                    <div className={`grid gap-2 rounded-xl border p-3 transition md:grid-cols-[1fr_150px] ${selected ? 'border-green-300 bg-green-50' : 'border-brand-100 bg-white'}`} key={index}>
                      <input className="input bg-white" value={value} onChange={(e) => answerSetters[index](e.target.value)} placeholder={`Đáp án ${index + 1}`} />
                      <label className={`flex h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border px-3 text-sm font-bold ${selected ? 'border-green-500 bg-green-600 text-white' : 'border-brand-100 bg-white text-slate-700 hover:border-brand-200'}`}>
                        <input
                          type={multipleCorrect ? 'checkbox' : 'radio'}
                          name="correct-answer"
                          className="h-4 w-4"
                          checked={selected}
                          onChange={() => toggleCorrectAnswer(index)}
                        />
                        Đáp án đúng
                      </label>
                    </div>
                  );
                })}
              </div>
            )}
            <div className="flex gap-2">
              <button className="btn-primary flex-1" disabled={!selectedTestId}><Plus size={18} />Lưu câu hỏi</button>
              {editing && <button type="button" className="btn-secondary" onClick={reset}>Hủy</button>}
            </div>
          </form>
        </div>
      </section>

      <section className="space-y-3">
        <div className="card p-4">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <p className="text-sm text-slate-600">Bài đang chọn</p>
              <h3 className="font-semibold">{selectedTest?.title ?? 'Chưa chọn bài luyện'}</h3>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn-secondary h-9 px-3 text-xs disabled:opacity-50" onClick={exportPartCsv} disabled={!selectedTest || loading}>
                <Download size={15} />Xuất CSV part
              </button>
              <button type="button" className="btn-secondary h-9 px-3 text-xs" onClick={toggleAllQuestions} disabled={!questions.length}>
                {allSelected ? 'Bỏ chọn tất cả' : 'Chọn tất cả'}
              </button>
              {[1, 2, 3, 0].map(value => <button key={value} type="button" className="btn-secondary h-9 px-3 text-xs disabled:opacity-50" onClick={() => updateQuestionLevels(value)} disabled={changingStatus !== null || !selectedQuestionIds.length}>
                {value ? <Flames level={value} /> : "Bỏ đánh dấu"} ({selectedQuestionIds.length})
              </button>)}
              <button type="button" className="btn-secondary h-9 px-3 text-xs text-red-600 disabled:opacity-50" onClick={removeSelectedQuestions} disabled={!selectedQuestionIds.length}>
                <Trash2 size={15} />Xóa đã chọn ({selectedQuestionIds.length})
              </button>
            </div>
          </div>
        </div>
        {loading && <div className="card p-5 text-sm text-slate-600">Đang tải câu hỏi...</div>}
        {displayedQuestions.map((question) => {
          const template = parseTemplateContent(question.content);
          const templateName = template ? getTemplateName(question.content) : '';
          const topicLabel = getQuestionTopicLabel(question, template, selectedTest, templateName);
          const questionTitle = getQuestionPreview(question, templateName, selectedTest);
          return (
            <div className={`card p-4 ${selectedQuestionIds.includes(question.id) ? 'border-brand-300 ring-2 ring-brand-100' : ''}`} key={question.id}>
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                <div className="flex gap-3">
                  <input
                    className="mt-1 h-5 w-5 rounded border-slate-300 text-brand-600 focus:ring-brand-600"
                    type="checkbox"
                    checked={selectedQuestionIds.includes(question.id)}
                    onChange={() => toggleQuestion(question.id)}
                  />
                  <div>
                    <p className="text-xs font-semibold text-brand-600">
                      #{question.sortOrder} | {questionTitle} | {question.points} điểm
                    </p>
                    <select
                      aria-label={'Trạng thái câu hỏi ' + questionTitle}
                      disabled={changingStatus !== null}
                      value={question.draft ? 'draft' : 'visible'}
                      onChange={event => changeVisibility(question, event.target.value === 'draft')}
                      className={'mr-2 mt-2 cursor-pointer rounded-full border px-3 py-1 text-xs font-bold disabled:opacity-60 ' +
                        (question.draft ? 'border-slate-300 bg-slate-100 text-slate-700' : 'border-green-200 bg-green-50 text-green-800')}
                    >
                      <option value="visible">Hiển thị</option>
                      <option value="draft">Bản nháp</option>
                    </select>
                    <select
                      aria-label={'Mức lửa của câu hỏi ' + questionTitle}
                      disabled={changingStatus !== null}
                      value={fireLevel(question)}
                      onChange={event => updateQuestionLevels(Number(event.target.value), [question.id])}
                      className={'mt-2 cursor-pointer rounded-full border px-3 py-1 text-xs font-bold disabled:opacity-60 ' +
                        (fireLevel(question) ? 'border-amber-200 bg-amber-100 text-amber-800' : 'border-slate-300 bg-slate-50 text-slate-600')}
                    >
                      <option value={0}>Không đánh dấu</option>
                      {[1, 2, 3].map(level => <option key={level} value={level}>{'🔥'.repeat(level)} Mức {level}</option>)}
                    </select>
                    {topicLabel && <p className="mt-1 text-xs font-bold uppercase text-slate-600">{topicLabel}</p>}
                    <h3 className="mt-1 font-semibold">{questionTitle}</h3>
                    {template?.instructions && <p className="mt-1 line-clamp-2 text-xs text-slate-600">{template.instructions}</p>}
                    {(question.audioUrl || template?.audioUrl) && <p className="mt-1 truncate text-xs text-blue-600">Audio: {question.audioUrl || template?.audioUrl}</p>}
                    {(question.scriptText || template?.scriptText) && <p className="mt-1 line-clamp-2 text-xs text-slate-600">Script: {question.scriptText || template?.scriptText}</p>}
                    {!template && (
                      <div className="mt-3 space-y-2">
                        {question.answers.map((answer) => (
                          <p className={`rounded-lg border px-3 py-2 text-sm ${answer.correct ? 'border-green-200 bg-green-50 text-green-700' : 'border-brand-100 text-slate-700'}`} key={answer.id}>{answer.content}</p>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex gap-2">
                  <button type="button" className="btn-secondary h-9 px-3" onClick={() => fill(question)}><Pencil size={16} /></button>
                  <button type="button" className="btn-secondary h-9 px-3 text-red-600" onClick={() => remove(question)}><Trash2 size={16} /></button>
                </div>
              </div>
            </div>
          );
        })}
        {selectedTestId && !loading && questions.length === 0 && <div className="card p-5 text-sm text-slate-600">Bài này chưa có câu hỏi.</div>}
      </section>
    </div>
  );
}

function getTemplateName(content: string) {
  try {
    const parsed = JSON.parse(content);
    const names: Record<string, string> = {
      LISTENING_AUDIO_MC: 'Listening radio',
      LISTENING_OPINION_MATCH: 'Listening dropdown',
      LISTENING_PEOPLE_MATCH: 'Listening person',
      READING_GAP_FILL: 'Reading gap',
      READING_SENTENCE_ORDER: 'Reading order',
      READING_FORUM_MATCH: 'Reading forum',
      READING_HEADING_MATCH: 'Reading heading match',
      SPEAKING_PICTURE: 'Speaking picture',
      SPEAKING_PART1: 'Speaking Part 1',
      SPEAKING_PART2: 'Speaking Part 2',
      SPEAKING_PART3: 'Speaking Part 3',
      SPEAKING_PART4: 'Speaking Part 4',
      SPEAKING_SAMPLE_TABLE: 'Speaking mẫu',
      WRITING_CLUB_COLLECTION: 'Writing practice clubs',
      WRITING_TEXTAREA: 'Writing'
    };
    return parsed?.template ? names[parsed.template] ?? parsed.template : '';
  } catch {
    return '';
  }
}

function formatTopicLabel(topic: string) {
  const cleaned = cleanTopicName(topic);
  return cleaned ? `Topic: ${cleaned}` : '';
}

function getQuestionTopicLabel(question: Question, template: TemplateData | null, selectedTest?: Test, templateName = '') {
  const topic = getDisplayTopic(question, template, selectedTest, templateName);

  return topic ? `Topic: ${topic}` : '';
}

function cleanTopicName(value?: string) {
  return (value ?? '').replace(/^topic:\s*/i, '').trim();
}

function isTemplateLabelName(value: string, templateName: string) {
  const cleaned = value.trim().toLowerCase();
  return cleaned === templateName.trim().toLowerCase()
    || cleaned === 'template'
    || cleaned.startsWith('template:');
}

function getDisplayTopic(question: Question, template: TemplateData | null, selectedTest?: Test, templateName = '') {
  return [
    question.topic,
    template?.topic,
    template?.title,
    selectedTest?.title,
    selectedTest?.description
  ].map((value) => cleanTopicName(value))
    .find((value) => value && !isTemplateLabelName(value, templateName))
    ?? '';
}

function getQuestionPreview(question: Question, templateName: string, selectedTest?: Test) {
  const template = parseTemplateContent(question.content);
  if (!template) return question.content;

  return getDisplayTopic(question, template, selectedTest, templateName) || 'Chưa đặt tên topic';
}

type TemplateData = Record<string, any> & { template: string };

function parseTemplateContent(content: string): TemplateData | null {
  try {
    const parsed = JSON.parse(content);
    return parsed?.template ? parsed : null;
  } catch {
    return null;
  }
}

function getReadingGapParts(row: any) {
  if (typeof row === 'string') {
    const [start = '', end = ''] = row.split('___');
    return [start, end];
  }
  return [row?.questionStart ?? row?.start ?? row?.before ?? '', row?.questionEnd ?? row?.end ?? row?.after ?? ''];
}

function getReadingGapOptions(data: TemplateData, row: any): string[] {
  if (Array.isArray(row?.answerOptions)) return row.answerOptions;
  if (Array.isArray(row?.options)) return row.options;
  return data.options ?? [];
}

function gapAnswer(data: TemplateData, index: number): string {
  const row = data.rows[index];
  return data.correctAnswers?.length ? data.correctAnswers[index] ?? '' : row?.correctAnswer ?? row?.correct ?? '';
}

function GapRows({ data, onChange }: { data: TemplateData; onChange: (next: TemplateData) => void }) {
  const rows: any[] = data.rows ?? [];
  const answers = rows.map((_, i) => gapAnswer(data, i));

  function update(i: number, start: string, end: string, options: string[], correct: string) {
    const row = rows[i];
    const next = typeof row === 'string' ? {} : { ...row };
    next.questionStart = start;
    next.questionEnd = end;
    next.answerOptions = options;
    next.correctAnswer = correct;
    if ('correct' in next) next.correct = correct;
    if ('options' in next) next.options = options;
    for (const key of ['start', 'before']) if (key in next) next[key] = start;
    for (const key of ['end', 'after']) if (key in next) next[key] = end;
    answers[i] = correct;
    onChange({ ...data, rows: rows.map((item, j) => i === j ? next : item), correctAnswers: answers });
  }

  return <>
    {rows.map((row, i) => {
      const [start, end] = getReadingGapParts(row);
      const options = getReadingGapOptions(data, row);
      const correct = answers[i];
      function changeOptions(values: string[]) {
        const index = options.indexOf(correct);
        const answer = values.length === options.length && index >= 0 ? values[index] : values.includes(correct) ? correct : '';
        update(i, start, end, values, answer);
      }
      return <fieldset key={i} className="min-w-0 space-y-3 rounded-xl border border-brand-100 bg-sky-50 p-3">
        <legend className="px-2 font-bold text-brand-700">Chỗ trống {i + 1}</legend>
        <AdminInput label="Phần trước chỗ trống" value={start} onChange={v => update(i, v, end, options, correct)} />
        <AdminInput label="Phần sau chỗ trống" value={end} onChange={v => update(i, start, v, options, correct)} />
        <p className="text-sm font-semibold">Tích vào đáp án đúng</p>
        {options.map((option, j) => <div key={j} className="flex items-center gap-2">
          <input type="radio" name={'gap-' + i} aria-label={`Chọn đáp án ${j + 1} cho chỗ trống ${i + 1}`}
            disabled={!option.trim()} checked={!!correct && option === correct}
            onChange={() => update(i, start, end, options, option)} />
          <input className="input min-w-0" aria-label={`Lựa chọn ${j + 1} của chỗ trống ${i + 1}`} value={option}
            onChange={e => changeOptions(options.map((v, k) => k === j ? e.target.value : v))} />
          <button type="button" aria-label="Xóa lựa chọn" className="p-2 text-red-600"
            onClick={() => changeOptions(options.filter((_, k) => k !== j))}><Trash2 size={16} /></button>
        </div>)}
        <div className="flex flex-wrap justify-between gap-2 text-sm font-bold">
          <button type="button" className="text-brand-700" onClick={() => changeOptions([...options, ''])}>+ Thêm lựa chọn</button>
          <button type="button" className="text-red-600" onClick={() => onChange({ ...data,
            rows: rows.filter((_, j) => j !== i), correctAnswers: answers.filter((_, j) => j !== i)
          })}>Xóa chỗ trống</button>
        </div>
      </fieldset>;
    })}
    <button type="button" className="btn-secondary" onClick={() => onChange({ ...data,
      rows: [...rows, { questionStart: '', questionEnd: '', answerOptions: ['', '', ''], correctAnswer: '' }],
      correctAnswers: [...answers, '']
    })}>+ Thêm chỗ trống</button>
  </>;
}

function readingOrder(data: TemplateData) {
  const display: string[] = data.displaySentences?.length ? data.displaySentences : data.sentences ?? [];
  const answers: string[] = data.correctSentences?.length ? data.correctSentences :
    data.correctOrder?.length ? data.correctOrder : data.sentences ?? [];
  const remaining = display.map((_, i) => i);
  const order = answers.map(sentence => {
    const match = remaining.findIndex(i => display[i] === sentence);
    return match < 0 ? -1 : remaining.splice(match, 1)[0];
  });
  return { display, order, valid: !remaining.length && !order.includes(-1) };
}

function SentenceOrderEditor({ data, onChange }: { data: TemplateData; onChange: (next: TemplateData) => void }) {
  const { display, order, valid } = readingOrder(data);
  function update(values: string[], indices: number[], removed = -1) {
    const sentences = values.filter((_, i) => i !== removed);
    const correctSentences = indices.map(i => values[i]);
    const next = { ...data, sentences, displaySentences: sentences, correctSentences } as TemplateData;
    if ('correctOrder' in data) next.correctOrder = correctSentences;
    for (const key of ['translations', 'translationMap', 'vietnameseTranslations', 'viTranslations']) {
      if (Array.isArray(data[key])) next[key] = indices.map(i => data[key][order.indexOf(i)] ?? '');
    }
    onChange(next);
  }

  function move(from: number, to: number) {
    const indices = [...order];
    indices.splice(to, 0, indices.splice(from, 1)[0]);
    update(display, indices);
  }

  if (!valid) return <div className="space-y-2">
    <p className="text-amber-800">Đáp án cũ không khớp với đề bài. Kiểm tra trước khi lập lại thứ tự.</p>
    <ol>{(data.correctSentences?.length ? data.correctSentences : data.correctOrder ?? data.sentences ?? []).map(
      (s: string, i: number) => <li key={i}>{i + 1}. {s}</li>)}</ol>
    <button type="button" className="btn-secondary" onClick={() => update(display, display.map((_, i) => i))}>Dùng danh sách đề bài để xếp lại</button>
  </div>;

  return <>
    <h3 className="font-bold">Các câu trong đề bài</h3>
    {display.map((sentence, i) => <div key={i} className="flex items-center gap-2">
      <span className="font-bold text-brand-700">{i + 1}</span>
      <textarea className="input min-h-16 flex-1 py-2 text-sm" aria-label={`Câu đề bài ${i + 1}`} value={sentence}
        onChange={e => update(display.map((s, j) => j === i ? e.target.value : s), order)} />
      <button type="button" aria-label={`Xóa câu ${i + 1}`} className="p-2 text-red-600" onClick={() => {
        update(display, order.filter(j => j !== i), i);
      }}><Trash2 size={16} /></button>
    </div>)}
    <button type="button" className="btn-secondary" onClick={() => update([...display, ''], [...order, display.length])}>+ Thêm câu</button>
    <section className="space-y-2 rounded-xl border border-green-200 bg-green-50 p-3">
      <h3 className="font-bold text-green-900">Thứ tự đáp án đúng</h3>
      <p className="text-sm">Dùng mũi tên để xếp từ trên xuống. Thứ tự đề bài giữ nguyên.</p>
      {order.map((index, rank) => <div key={index} className="flex items-center gap-2 rounded-lg border bg-white p-2 text-sm">
        <strong className="text-green-700">{rank + 1}.</strong>
        <span className="min-w-0 flex-1 break-words">{display[index] || 'Chưa nhập câu'}</span>
        <button type="button" className="p-2 text-xl disabled:opacity-25" aria-label={`Đưa đáp án ${rank + 1} lên`}
          disabled={rank === 0} onClick={() => move(rank, rank - 1)}>↑</button>
        <button type="button" className="p-2 text-xl disabled:opacity-25" aria-label={`Đưa đáp án ${rank + 1} xuống`}
          disabled={rank === order.length - 1} onClick={() => move(rank, rank + 1)}>↓</button>
      </div>)}
    </section>
  </>;
}

function TemplateEditor({ data, onChange }: { data: TemplateData; onChange: (data: TemplateData) => void }) {
  function patch(key: string, value: unknown) {
    onChange({ ...data, [key]: value });
  }

  function list(value: unknown) {
    return Array.isArray(value) ? value.join('\n') : '';
  }

  function listValue(value: string) {
    const rows = value.split(/\r?\n/).map((item) => item.trim());
    return rows.every((item) => !item) ? [] : rows;
  }

  function commonFields(extra?: ReactNode) {
    return (
      <div className="space-y-3 rounded-xl border border-brand-100 bg-white p-3">
        <div className="grid grid-cols-2 gap-3">
          <AdminInput label="Tổng số câu" value={String(data.total ?? '')} onChange={(value) => patch('total', Number(value) || 1)} />
          <AdminInput label="Topic / Title" value={data.topic ?? data.title ?? ''} onChange={(value) => data.title !== undefined ? patch('title', value) : patch('topic', value)} />
        </div>
        {extra}
      </div>
    );
  }

  if (data.template === 'LISTENING_AUDIO_MC') {
    const prompts = (data.groups ?? []).map((group: any) => group.prompt).join('\n');
    const options = (data.groups ?? []).map((group: any) => (group.options ?? []).join(' | ')).join('\n');
    const correctAnswers = (data.groups ?? []).map((group: any) => group.correctAnswer ?? '').join('\n');
    function updateGroups(nextPrompts = prompts, nextOptions = options, nextCorrectAnswers = correctAnswers) {
      const promptRows = listValue(nextPrompts);
      const optionRows = nextOptions.split('\n');
      const correctRows = nextCorrectAnswers.split('\n');
      patch('groups', promptRows.map((prompt, index) => ({
        prompt,
        options: (optionRows[index] ?? '').split('|').map((item: string) => item.trim()).filter(Boolean),
        correctAnswer: (correctRows[index] ?? '').trim()
      })));
    }
    return commonFields(
      <>
        <AdminInput label="Số lần nghe" value={data.playsRemaining ?? ''} onChange={(value) => patch('playsRemaining', value)} />
        <AdminInput label="Link audio nghe" value={data.audioUrl ?? ''} onChange={(value) => patch('audioUrl', value)} />
        <AdminTextarea label="Script / transcript nghe" value={data.scriptText ?? data.script ?? ''} onChange={(value) => patch('scriptText', value)} />
        <AdminTextarea label="Câu hỏi con - mỗi dòng 1 câu" value={prompts} onChange={(value) => updateGroups(value, options, correctAnswers)} />
        <AdminTextarea label="Các lựa chọn - mỗi dòng ứng với 1 câu, ngăn cách bằng dấu |" value={options} onChange={(value) => updateGroups(prompts, value, correctAnswers)} />
        <AdminTextarea label="Đáp án đúng - mỗi dòng ứng với 1 câu hỏi con" value={correctAnswers} onChange={(value) => updateGroups(prompts, options, value)} />
      </>
    );
  }

  if (data.template === 'LISTENING_OPINION_MATCH' || data.template === 'LISTENING_PEOPLE_MATCH') {
    const rowKey = data.template === 'LISTENING_PEOPLE_MATCH' ? 'rows' : 'statements';
    return commonFields(
      <>
        <AdminInput label="Link audio nghe" value={data.audioUrl ?? ''} onChange={(value) => patch('audioUrl', value)} />
        <AdminTextarea label="Script / transcript nghe" value={data.scriptText ?? data.script ?? ''} onChange={(value) => patch('scriptText', value)} />
        <AdminTextarea label="Hướng dẫn" value={data.instructions ?? ''} onChange={(value) => patch('instructions', value)} />
        <AdminTextarea label={data.template === 'LISTENING_PEOPLE_MATCH' ? 'Nhãn dòng: Person 1...' : 'Statements - mỗi dòng 1 ý'} value={list(data[rowKey])} onChange={(value) => patch(rowKey, listValue(value))} />
        <AdminTextarea label="Lựa chọn dropdown - mỗi dòng 1 đáp án" value={list(data.options)} onChange={(value) => patch('options', listValue(value))} />
      </>
    );
  }

  if (data.template === 'READING_GAP_FILL') {
    return commonFields(
      <>
        <AdminTextarea label="Hướng dẫn" value={data.instructions ?? ''} onChange={(value) => patch('instructions', value)} />
        <AdminTextarea label="Nội dung trước câu hỏi" value={data.before ?? ''} onChange={(value) => patch('before', value)} />
        <GapRows data={data} onChange={onChange} />
        <AdminTextarea label="Nội dung sau câu hỏi" value={data.after ?? ''} onChange={(value) => patch('after', value)} />
      </>
    );
  }

  if (data.template === 'READING_SENTENCE_ORDER') {
    return commonFields(
      <>
        <AdminTextarea label="Hướng dẫn" value={data.instructions ?? ''} onChange={(value) => patch('instructions', value)} />
        <SentenceOrderEditor data={data} onChange={onChange} />
      </>
    );
  }

  if (data.template === 'READING_FORUM_MATCH') {
    return commonFields(
      <>
        <AdminTextarea label="Mô tả cột trái" value={data.leftTitle ?? ''} onChange={(value) => patch('leftTitle', value)} />
        <AdminTextarea label="Opinions A-D - mỗi dòng 1 ý" value={list(data.opinions)} onChange={(value) => patch('opinions', listValue(value))} />
        <AdminTextarea label="Câu hỏi cột phải - mỗi dòng 1 câu" value={list(data.questions)} onChange={(value) => patch('questions', listValue(value))} />
        <AdminTextarea label="Lựa chọn dropdown" value={list(data.options)} onChange={(value) => patch('options', listValue(value))} />
      </>
    );
  }

  if (data.template === 'READING_HEADING_MATCH') {
    return commonFields(
      <>
        <AdminTextarea label="Đoạn văn - mỗi dòng 1 đoạn" value={list(data.paragraphs)} onChange={(value) => patch('paragraphs', listValue(value))} />
        <AdminTextarea label="Heading dropdown - mỗi dòng 1 lựa chọn" value={list(data.options)} onChange={(value) => patch('options', listValue(value))} />
        <AdminTextarea label="Đáp án đúng - mỗi dòng ứng với 1 đoạn" value={list(data.correctAnswers)} onChange={(value) => patch('correctAnswers', listValue(value))} />
        <AdminTextarea label="Mẹo làm bài" value={data.tips ?? ''} onChange={(value) => patch('tips', value)} />
      </>
    );
  }

  if (data.template === 'SPEAKING_PICTURE') {
    return commonFields(
      <>
        <AdminInput label="Image URL" value={data.imageUrl ?? ''} onChange={(value) => patch('imageUrl', value)} />
        <AdminTextarea label="Tabs - mỗi dòng 1 tab" value={list(data.tabs)} onChange={(value) => patch('tabs', listValue(value))} />
        <AdminTextarea label="Prompt" value={data.prompt ?? ''} onChange={(value) => patch('prompt', value)} />
        <AdminTextarea label="Sample answer" value={data.sample ?? ''} onChange={(value) => patch('sample', value)} />
      </>
    );
  }

  if (data.template === 'SPEAKING_SAMPLE_TABLE') {
    return commonFields(
      <>
        <AdminTextarea label="Câu hỏi" value={data.question ?? ''} onChange={(value) => patch('question', value)} />
        <AdminTextarea label="Đáp án mẫu" value={data.sample ?? ''} onChange={(value) => patch('sample', value)} />
        <AdminTextarea label="Giải thích - mỗi dòng 1 ý" value={list(data.explanation)} onChange={(value) => patch('explanation', listValue(value))} />
      </>
    );
  }

  if (data.template === 'WRITING_TEXTAREA') {
    return commonFields(
      <>
        <AdminTextarea label="Hướng dẫn" value={data.instructions ?? ''} onChange={(value) => patch('instructions', value)} />
        <AdminTextarea label="Prompts - mỗi dòng 1 ý trả lời" value={list(data.prompts)} onChange={(value) => patch('prompts', listValue(value))} />
      </>
    );
  }

  if (data.template === 'WRITING_CLUB_COLLECTION') {
    return (
      <div className="rounded-xl border border-brand-100 bg-white p-3 text-sm text-slate-700">
        Template Writing Practice gồm {data.clubs?.length ?? 0} club. Bạn nên sửa dữ liệu bằng file CSV nguồn rồi upload lại để tránh lệch cấu trúc 4 phần.
      </div>
    );
  }

  return null;
}

function AdminInput({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-bold text-slate-700">{label}</span>
      <input className="input" value={value} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}

function AdminTextarea({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-bold text-slate-700">{label}</span>
      <textarea className="input min-h-24 py-3 text-sm" value={value} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}

function forumPreviewText(text = '') {
  // Only render bold spans. All other markup stays escaped by React.
  let bold = false;
  return text.split(/(<\/?strong\b[^>]*>|&lt;\/?strong&gt;)/gi).map((part, index) => {
    if (index % 2) {
      bold = !/^(?:<|&lt;)\//i.test(part);
      return null;
    }
    return bold ? <strong key={index}>{part}</strong> : part;
  });
}

function TemplatePreview({ data }: { data: TemplateData }) {
  return (
    <div className="rounded-xl border border-brand-100 bg-white p-3">
      <div className="mb-3 text-sm font-bold text-slate-700">Xem trước câu hỏi</div>
      <div className="max-h-[620px] overflow-auto rounded-lg border border-brand-100 bg-white">
        <AdminTemplateRenderer data={data} />
      </div>
    </div>
  );
}

function AdminTemplateRenderer({ data }: { data: TemplateData }) {
  if (data.template === 'LISTENING_AUDIO_MC') {
    return (
      <PreviewPaper>
        <PreviewQuestionCounter total={data.total} />
        <PreviewAudioBar text={data.playsRemaining} audioUrl={data.audioUrl} />
        <div className="rounded bg-[#eeeeee] p-5">
          <h2 className="mb-5 text-lg font-extrabold">Topic: {data.topic}</h2>
          <div className="space-y-5">
            {(data.groups ?? []).map((group: any, groupIndex: number) => (
              <div key={groupIndex}>
                <p className="mb-3">{group.prompt}</p>
                {(group.options ?? []).map((option: string) => <label className="mb-2 flex items-center gap-2 text-sm" key={option}><input type="radio" readOnly />{option}</label>)}
                {group.correctAnswer ? <p className="mt-2 text-xs font-bold text-green-700">Đáp án đúng: {group.correctAnswer}</p> : null}
              </div>
            ))}
          </div>
        </div>
        <PreviewButton />
      </PreviewPaper>
    );
  }

  if (data.template === 'LISTENING_OPINION_MATCH' || data.template === 'LISTENING_PEOPLE_MATCH') {
    const rows = data.template === 'LISTENING_PEOPLE_MATCH' ? data.rows : data.statements;
    return (
      <PreviewPaper>
        <PreviewQuestionCounter total={data.total} />
        <PreviewAudioBar text={data.playsRemaining ?? '2 of 2 plays remaining'} audioUrl={data.audioUrl} />
        <div className="rounded bg-[#eeeeee] p-5">
          <h2 className="mb-4 text-lg font-extrabold">Topic: {data.topic}</h2>
          <p className="mb-5 text-sm">{data.instructions}</p>
          <div className="space-y-3">
            {(rows ?? []).map((row: string, index: number) => <div className="grid gap-2 md:grid-cols-[1fr_190px]" key={row}><span className="text-sm">{data.template === 'LISTENING_PEOPLE_MATCH' ? row : `${index + 1}. ${row}`}</span><PreviewSelect options={data.options ?? []} /></div>)}
          </div>
        </div>
        <PreviewButton />
      </PreviewPaper>
    );
  }

  if (data.template === 'READING_GAP_FILL') {
    return (
      <PreviewPaper>
        <h1 className="mb-4 text-2xl font-extrabold">Reading Question <PreviewNumber /> of {data.total}</h1>
        <p className="mb-4 text-sm">{data.instructions}</p>
        <p className="mb-4 whitespace-pre-line text-sm">{data.before}</p>
        <div className="space-y-3">
          {(data.rows ?? []).map((row: any, index: number) => {
            const parts = getReadingGapParts(row);
            return <div className="rounded border border-slate-300 bg-white p-3 text-sm" key={`${parts[0]}-${index}`}>{parts[0]}<PreviewSelect options={getReadingGapOptions(data, row)} compact />{parts[1]}</div>;
          })}
        </div>
        <p className="mt-5 whitespace-pre-line text-sm">{data.after}</p>
      </PreviewPaper>
    );
  }

  if (data.template === 'READING_SENTENCE_ORDER') {
    return (
      <PreviewPaper>
        <h1 className="mb-3 text-xl font-extrabold">Reading Question <PreviewNumber /> of {data.total}</h1>
        <h2 className="mb-4 text-xl font-bold text-red-600">Topic: {data.topic}</h2>
        <p className="mb-4 text-sm font-semibold">{data.instructions}</p>
        <div className="space-y-2">{readingOrder(data).display.map((sentence, i) => <div className="rounded border border-slate-300 p-3 text-sm" key={i}>{sentence}</div>)}</div>
      </PreviewPaper>
    );
  }

  if (data.template === 'READING_FORUM_MATCH') {
    return (
      <PreviewPaper>
        <h1 className="mb-3 text-2xl font-extrabold">Reading Question 4 (1/{data.total})</h1>
        <h2 className="mb-4 text-xl font-bold text-red-600">Topic: {forumPreviewText(data.topic ?? '')}</h2>
        <div className="grid gap-5 lg:grid-cols-2">
          <div>
            <p className="mb-3 text-sm font-bold">{forumPreviewText(data.leftTitle ?? '')}</p>
            {(data.opinions ?? []).map((item: string, i: number) =>
              <p className="mb-3 text-sm" key={i}>{forumPreviewText(item)}</p>)}
          </div>
          <div className="space-y-3">{(data.questions ?? []).map((item: string, i: number) =>
            <div className="grid grid-cols-[1fr_90px] gap-2 text-sm" key={i}>
              <span>{forumPreviewText(item)}</span>
              <PreviewSelect options={data.options ?? []} compact />
            </div>)}</div>
        </div>
      </PreviewPaper>
    );
  }

  if (data.template === 'READING_HEADING_MATCH') {
    const options = (data.options ?? []).filter(Boolean);
    return (
      <PreviewPaper>
        <h1 className="mb-3 text-2xl font-extrabold">Reading question 5 (1/{data.total})</h1>
        <h2 className="mb-4 text-xl font-bold text-red-600">TOPIC: {data.topic}</h2>
        <div className="mb-5 flex gap-2">
          <button type="button" className="rounded bg-slate-600 px-3 py-2 text-sm font-semibold text-white">Xem nội dung</button>
          <button type="button" className="rounded bg-slate-600 px-3 py-2 text-sm font-semibold text-white">Xem mẹo</button>
        </div>
        <div className="space-y-3">
          {(data.paragraphs ?? []).map((_paragraph: string, index: number) => (
            <div className="grid grid-cols-[28px_1fr] items-center gap-2" key={index}>
              <span className="text-sm">{index + 1}.</span>
              <PreviewSelect options={options} />
            </div>
          ))}
        </div>
      </PreviewPaper>
    );
  }

  if (data.template === 'SPEAKING_PICTURE') {
    return (
      <PreviewPaper>
        <div className="mx-auto max-w-[620px] rounded-xl bg-white shadow-soft">
          <div className="border-b p-4 font-bold">Speak question <PreviewNumber /> / {data.total}</div>
          <div className="p-4">
            <img className="mx-auto h-56 w-full max-w-[420px] rounded object-cover" src={data.imageUrl} alt="Speaking prompt" />
            <div className="mt-4 grid grid-cols-3 gap-2">{(data.tabs ?? []).map((tab: string) => <button type="button" className="rounded border border-brand-100 py-2 text-xs" key={tab}>{tab}</button>)}</div>
            <div className="mt-4 flex items-center justify-between"><h2 className="font-bold">{data.prompt}</h2><button type="button" className="rounded-full bg-red-500 px-4 py-2 text-xs font-bold text-white"><Mic className="mr-1 inline" size={14} />Record</button></div>
            <div className="mt-4 rounded border bg-sky-50 p-4 text-sm italic text-slate-500">Your speech will appear here...</div>
            <button type="button" className="mt-4 w-full rounded border border-brand-600 py-2 text-sm text-brand-600"><MessageCircle className="mr-1 inline" size={14} />Sample Answer</button>
          </div>
        </div>
      </PreviewPaper>
    );
  }

  if (data.template === 'SPEAKING_SAMPLE_TABLE') {
    return (
      <PreviewPaper>
        <h1 className="mb-4 text-xl font-extrabold">{data.title}</h1>
        <div className="border"><div className="grid grid-cols-[44px_1fr_120px] bg-sky-50 font-bold"><div className="border-r p-2">#</div><div className="border-r p-2">Câu hỏi</div><div className="p-2">Đáp án mẫu</div></div><div className="grid grid-cols-[44px_1fr_120px] border-t"><div className="border-r p-2">1</div><div className="border-r p-2">{data.question}</div><div className="p-2"><button type="button" className="rounded bg-brand-600 px-3 py-2 text-xs text-white">Xem đáp án</button></div></div><div className="border-l-4 border-brand-600 bg-blue-50 p-4 text-sm">{data.sample}</div></div>
      </PreviewPaper>
    );
  }

  if (data.template === 'WRITING_TEXTAREA') {
    return (
      <PreviewPaper>
        <h1 className="mb-4 text-2xl font-extrabold">{data.title}</h1>
        <p className="mb-5 text-sm font-semibold">{data.instructions}</p>
        {(data.prompts ?? []).map((prompt: string) => <div className="mb-5" key={prompt}><p className="mb-2 text-sm">{prompt}</p><textarea className="min-h-20 w-full rounded border border-slate-300" readOnly /><p className="mt-1 text-right text-sm text-slate-600">Word Count: 0</p></div>)}
        <button type="button" className="rounded bg-cyan-500 px-4 py-2 text-sm text-white">Xem đáp án</button>
      </PreviewPaper>
    );
  }

  if (data.template === 'WRITING_CLUB_COLLECTION') {
    const palette = ['bg-amber-400 text-navy', 'bg-emerald-700 text-white', 'bg-red-500 text-white', 'bg-sky-500 text-navy', 'bg-brand-600 text-white'];
    return (
      <PreviewPaper>
        <h1 className="mb-6 text-center text-3xl font-normal">{data.title ?? 'Writing Practice'}</h1>
        <div className="grid gap-3 md:grid-cols-3">
          {(data.clubs ?? []).slice(0, 12).map((club: any, index: number) => (
            <button type="button" className={`h-10 rounded px-3 text-sm font-semibold ${palette[index % palette.length]}`} key={`${club.clubName}-${index}`}>{club.clubName}</button>
          ))}
        </div>
        {(data.clubs?.length ?? 0) > 12 && <p className="mt-4 text-center text-sm text-slate-600">... và {(data.clubs.length - 12)} club khác</p>}
      </PreviewPaper>
    );
  }

  return null;
}

function PreviewPaper({ children }: { children: ReactNode }) {
  return <div className="min-w-[680px] bg-white p-5 text-navy">{children}</div>;
}

function PreviewQuestionCounter({ total }: { total?: number }) {
  return <h1 className="mb-4 text-xl font-extrabold">Question <span className="mx-2 inline-flex min-w-10 justify-center border-b border-red-500">1</span> of {total ?? 1}</h1>;
}

function PreviewAudioBar({ text, audioUrl }: { text?: string; audioUrl?: string }) {
  return (
    <div className="mb-4 flex min-h-12 items-center justify-between gap-4 rounded bg-[#ef2620] px-5 py-2 text-white">
      {audioUrl ? (
        <audio className="h-9 max-w-[360px] flex-1" controls src={audioUrl} />
      ) : (
        <div className="flex items-center gap-4"><Play size={16} fill="currentColor" /><Volume2 size={16} /><div className="h-1.5 w-28 rounded-full bg-white" /></div>
      )}
      <span className="text-xs font-bold">{text ?? '2 of 2 plays remaining'}</span>
    </div>
  );
}

function PreviewNumber() {
  return <span className="inline-flex min-w-14 justify-center rounded border border-slate-300 px-3 py-1 text-base">1</span>;
}

function PreviewSelect({ options, compact }: { options: string[]; compact?: boolean }) {
  return <select className={`rounded border border-slate-300 bg-white px-2 py-2 text-sm ${compact ? 'w-full' : 'w-full'}`} value="" onChange={() => undefined}><option value="">-- Select --</option>{options.map((item) => <option key={item}>{item}</option>)}</select>;
}

function PreviewButton() {
  return <button type="button" className="mt-4 rounded bg-brand-600 px-4 py-2 text-sm font-semibold text-white">Show paragraph</button>;
}

function apiErrorMessage(error: any, fallback: string) {
  const status = error?.response?.status;
  const message = error?.response?.data?.message;
  const errors = error?.response?.data?.errors;

  if (status === 403) {
    return `${fallback}: tài khoản hiện tại không có quyền ADMIN. Hãy đăng nhập bằng tài khoản quản trị rồi thử lại.`;
  }

  if (status === 401) {
    return `${fallback}: phiên đăng nhập không còn hợp lệ. Hãy đăng nhập lại bằng tài khoản admin rồi thử lại.`;
  }

  if (errors && typeof errors === 'object') {
    const detail = Object.entries(errors)
      .map(([field, value]) => `${field}: ${String(value)}`)
      .join(', ');
    if (detail) return `${fallback}: ${detail}`;
  }

  if (message) return `${fallback}: ${message}`;
  if (status) return `${fallback} Vui lòng thử lại.`;
  return fallback;
}



