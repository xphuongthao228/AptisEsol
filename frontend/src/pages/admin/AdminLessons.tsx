import { BookOpen, Pencil, Plus, RotateCcw, Save, Search, Trash2, UploadCloud } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { api, unwrap } from '../../api/client';
import type { LessonResourceType, SkillType } from '../../types';
import { ListeningTipsEditor } from './ListeningTipsEditor';

type LessonStatus = 'PUBLISHED' | 'DRAFT' | 'ARCHIVED';

type AdminLesson = {
  id: number;
  skill: SkillType;
  title: string;
  summary: string;
  content: string;
  status: LessonStatus;
  updatedAt: string;
  resourceType: LessonResourceType;
  resourceUrl: string | null;
  partLabel: string | null;
};

type LessonForm = {
  id: number | null;
  skill: SkillType;
  title: string;
  summary: string;
  content: string;
  status: LessonStatus;
  resourceType: LessonResourceType;
  resourceUrl: string;
  partLabel: string;
};

const emptyForm: LessonForm = {
  id: null,
  skill: 'LISTENING',
  title: '',
  summary: '',
  content: '',
  status: 'PUBLISHED',
  resourceType: 'TIP',
  resourceUrl: '',
  partLabel: ''
};

const skillLabels: Record<SkillType, string> = {
  LISTENING: 'Listening',
  SPEAKING: 'Speaking',
  READING: 'Reading',
  WRITING: 'Writing',
  GRAMMAR: 'Grammar'
};

const resourceTypeLabels: Record<LessonResourceType, string> = {
  TIP: 'Mẹo học',
  VIDEO: 'Video',
  DOCUMENT: 'Tài liệu'
};

function apiErrorMessage(error: any, fallback: string) {
  const message = error?.response?.data?.message ?? error?.response?.data?.errors?.[0] ?? error?.message;
  const status = error?.response?.status;
  return message ? `${fallback}: ${message}` : `${fallback}${status ? ` Vui lòng thử lại.` : ''}`;
}

export function AdminLessons() {
  const [lessons, setLessons] = useState<AdminLesson[]>([]);
  const [form, setForm] = useState<LessonForm>(emptyForm);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    loadLessons();
  }, []);

  async function loadLessons() {
    try {
      setLoading(true);
      setLessons(await unwrap<AdminLesson[]>(api.get('/lessons')));
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Không tải được danh sách bài học'));
    } finally {
      setLoading(false);
    }
  }

  const filteredLessons = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    if (!keyword) return lessons;
    return lessons.filter((lesson) =>
      [lesson.title, lesson.summary, lesson.content, lesson.resourceUrl, skillLabels[lesson.skill], resourceTypeLabels[lesson.resourceType ?? 'TIP']]
        .join(' ')
        .toLowerCase()
        .includes(keyword)
    );
  }, [lessons, query]);

  function resetForm() {
    setForm(emptyForm);
  }

  async function saveLesson() {
    if (!form.title.trim()) {
      toast.error('Vui lòng nhập tiêu đề');
      return;
    }

    if (form.resourceType !== 'TIP' && !form.resourceUrl.trim()) {
      toast.error(form.resourceType === 'VIDEO' ? 'Vui lòng nhập link video' : 'Vui lòng nhập link tài liệu');
      return;
    }

    const payload = {
      skill: form.skill,
      title: form.title.trim(),
      summary: form.summary.trim(),
      content: form.content.trim(),
      status: form.status,
      resourceType: form.resourceType,
      resourceUrl: form.resourceUrl.trim(),
      partLabel: form.partLabel.trim()
    };

    try {
      setSaving(true);
      const saved = form.id
        ? await unwrap<AdminLesson>(api.put(`/lessons/${form.id}`, payload))
        : await unwrap<AdminLesson>(api.post('/lessons', payload));

      setLessons((current) => form.id
        ? current.map((lesson) => (lesson.id === saved.id ? saved : lesson))
        : [saved, ...current]);
      setForm(emptyForm);
      toast.success(form.id ? 'Đã cập nhật bài học' : 'Đã tạo bài học mới');
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Không lưu được bài học'));
    } finally {
      setSaving(false);
    }
  }

  function editLesson(lesson: AdminLesson) {
    setForm({
      id: lesson.id,
      skill: lesson.skill,
      title: lesson.title,
      summary: lesson.summary ?? '',
      content: lesson.content,
      status: lesson.status,
      resourceType: lesson.resourceType ?? 'TIP',
      resourceUrl: lesson.resourceUrl ?? '',
      partLabel: lesson.partLabel ?? ''
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function deleteLesson(id: number) {
    if (!confirm('Xóa bài học này?')) return;
    try {
      await unwrap(api.delete(`/lessons/${id}`));
      setLessons((current) => current.filter((lesson) => lesson.id !== id));
      if (form.id === id) setForm(emptyForm);
      toast.success('Đã xóa bài học');
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Không xóa được bài học'));
    }
  }

  async function importLessonsCsv(file: File | undefined) {
    if (!file) return;
    const formData = new FormData();
    formData.append('file', file);
    try {
      const imported = await unwrap<AdminLesson[]>(api.post('/lessons/import-csv', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      }));
      setLessons((current) => [...imported, ...current]);
      toast.success(`Đã import ${imported.length} bài học/tài liệu`);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Không import được bài học/tài liệu từ CSV'));
    }
  }

  return (
    <div className="space-y-6">
      <section>
        <p className="text-sm font-bold uppercase tracking-[0.18em] text-brand-600">Admin</p>
        <h1 className="mt-2 text-3xl font-extrabold text-navy">Quản lý bài học</h1>
        <p className="mt-2 text-slate-600">Tạo và cập nhật nội dung bài học cho học viên.</p>
      </section>

      <ListeningTipsEditor />
      <section className="grid gap-6 xl:grid-cols-[460px_1fr]">
        <div className="card p-6">
          <div className="mb-5 flex items-center gap-3">
            <div className="grid h-11 w-11 place-items-center rounded-xl bg-brand-50 text-brand-700">
              <BookOpen size={22} />
            </div>
            <div>
              <h2 className="text-xl font-extrabold">{form.id ? 'Sửa bài học' : 'Tạo bài học'}</h2>
              <p className="text-sm text-slate-600">Nội dung này được lưu vào backend.</p>
            </div>
          </div>

          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-2">
                <span className="text-sm font-bold text-slate-700">Kỹ năng</span>
                <select
                  className="input"
                  value={form.skill}
                  onChange={(event) => setForm((current) => ({ ...current, skill: event.target.value as SkillType }))}
                >
                  {Object.entries(skillLabels).map(([value, label]) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </select>
              </label>
              <label className="space-y-2">
                <span className="text-sm font-bold text-slate-700">Trạng thái</span>
                <select
                  className="input"
                  value={form.status}
                  onChange={(event) => setForm((current) => ({ ...current, status: event.target.value as LessonStatus }))}
                >
                  <option value="PUBLISHED">Đang hiện</option>
                  <option value="DRAFT">Bản nháp</option>
                  <option value="ARCHIVED">Lưu trữ</option>
                </select>
              </label>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-2">
                <span className="text-sm font-bold text-slate-700">Loại học liệu</span>
                <select
                  className="input"
                  value={form.resourceType}
                  onChange={(event) => setForm((current) => ({ ...current, resourceType: event.target.value as LessonResourceType }))}
                >
                  <option value="TIP">{resourceTypeLabels.TIP}</option>
                  <option value="DOCUMENT">{resourceTypeLabels.DOCUMENT}</option>
                  {form.id && form.resourceType === 'VIDEO' && <option value="VIDEO">Video</option>}
                </select>
              </label>
              <label className="space-y-2">
                <span className="text-sm font-bold text-slate-700">Nhãn phần</span>
                <input
                  className="input"
                  value={form.partLabel}
                  onChange={(event) => setForm((current) => ({ ...current, partLabel: event.target.value }))}
                  placeholder="VD: Phần 1"
                />
              </label>
            </div>

            <label className="space-y-2">
              <span className="text-sm font-bold text-slate-700">{form.resourceType === 'VIDEO' ? 'Link video' : 'Link tài liệu'}</span>
              <input
                className="input"
                value={form.resourceUrl}
                onChange={(event) => setForm((current) => ({ ...current, resourceUrl: event.target.value }))}
                placeholder={form.resourceType === 'VIDEO' ? 'Dán đường dẫn video' : 'Dán đường dẫn Google Drive, PDF hoặc tài liệu'}
              />
            </label>

            <label className="space-y-2">
              <span className="text-sm font-bold text-slate-700">Tiêu đề</span>
              <input
                className="input"
                value={form.title}
                onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))}
                placeholder="VD: Cách nghe bắt keyword Part 1"
              />
            </label>

            <label className="space-y-2">
              <span className="text-sm font-bold text-slate-700">Mô tả ngắn</span>
              <textarea
                className="input min-h-[90px]"
                value={form.summary}
                onChange={(event) => setForm((current) => ({ ...current, summary: event.target.value }))}
                placeholder="Tóm tắt bài học..."
              />
            </label>

            <label className="space-y-2">
              <span className="text-sm font-bold text-slate-700">Nội dung bài học</span>
              <textarea
                className="input min-h-[180px]"
                value={form.content}
                onChange={(event) => setForm((current) => ({ ...current, content: event.target.value }))}
                placeholder="Nhập nội dung chi tiết..."
              />
            </label>

            <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
              <button type="button" className="btn-primary justify-center" onClick={saveLesson} disabled={saving}>
                {form.id ? <Save size={18} /> : <Plus size={18} />}
                {saving ? 'Đang lưu...' : form.id ? 'Cập nhật' : 'Lưu bài học'}
              </button>
              <button type="button" className="btn-secondary justify-center" onClick={resetForm}>
                <RotateCcw size={18} />
                Làm mới
              </button>
            </div>
          </div>
        </div>

        <div className="card overflow-hidden">
          <div className="border-b border-brand-100 p-5">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <h2 className="text-xl font-extrabold">Danh sách bài học</h2>
                <p className="text-sm text-slate-600">{lessons.length} bài học</p>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <label className="btn-primary h-11 cursor-pointer justify-center px-4">
                  <UploadCloud size={18} />
                  Upload CSV
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    className="hidden"
                    onChange={(event) => {
                      importLessonsCsv(event.target.files?.[0]);
                      event.target.value = '';
                    }}
                  />
                </label>
                <label className="flex h-11 w-full items-center gap-3 rounded-xl border border-brand-100 bg-white px-4 text-slate-500 lg:w-[320px]">
                  <Search size={18} />
                  <input
                    className="w-full bg-transparent text-sm text-slate-700 outline-none"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Tìm bài học..."
                  />
                </label>
              </div>
            </div>
          </div>

          <div className="max-h-[720px] space-y-3 overflow-y-auto p-5">
            {loading ? (
              <div className="rounded-2xl border border-brand-100 p-10 text-center font-bold text-slate-600">
                Đang tải bài học...
              </div>
            ) : filteredLessons.length > 0 ? filteredLessons.map((lesson) => (
              <article key={lesson.id} className="rounded-2xl border border-brand-100 p-4">
                <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-brand-50 px-3 py-1 text-xs font-extrabold text-brand-700">
                        {skillLabels[lesson.skill]}
                      </span>
                      <span className={`rounded-full px-3 py-1 text-xs font-extrabold ${
                        lesson.status === 'PUBLISHED' ? 'bg-green-50 text-green-700' : 'bg-sky-100 text-slate-600'
                      }`}>
                        {lesson.status === 'PUBLISHED' ? 'Đang hiện' : lesson.status === 'DRAFT' ? 'Bản nháp' : 'Lưu trữ'}
                      </span>
                      <span className="rounded-full bg-sky-100 px-3 py-1 text-xs font-extrabold text-slate-700">
                        {resourceTypeLabels[lesson.resourceType ?? 'TIP']}
                      </span>
                      {lesson.partLabel && (
                        <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-extrabold text-amber-700">
                          {lesson.partLabel}
                        </span>
                      )}
                    </div>
                    <h3 className="mt-3 text-lg font-extrabold text-navy">{lesson.title}</h3>
                    {lesson.summary && <p className="mt-2 text-sm leading-6 text-slate-600">{lesson.summary}</p>}
                    {lesson.resourceUrl && <p className="mt-2 max-w-[560px] truncate text-xs font-semibold text-brand-600">{lesson.resourceUrl}</p>}
                    <p className="mt-3 text-xs font-semibold text-slate-500">
                      Cập nhật: {new Date(lesson.updatedAt).toLocaleString('vi-VN')}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button type="button" className="btn-secondary h-11 px-4" onClick={() => editLesson(lesson)}>
                      <Pencil size={17} />
                    </button>
                    <button type="button" className="btn-secondary h-11 px-4 text-red-600" onClick={() => deleteLesson(lesson.id)}>
                      <Trash2 size={17} />
                    </button>
                  </div>
                </div>
              </article>
            )) : (
              <div className="rounded-2xl border border-dashed border-brand-100 p-10 text-center">
                <p className="font-extrabold text-slate-700">Chưa có bài học nào</p>
                <p className="mt-2 text-sm text-slate-600">Tạo bài học đầu tiên từ form bên trái.</p>
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}



