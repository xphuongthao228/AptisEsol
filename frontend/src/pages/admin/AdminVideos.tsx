import { ArrowDown, ArrowUp, Trash2 } from 'lucide-react';
import { useState } from 'react';
import toast from 'react-hot-toast';
import { api, unwrap } from '../../api/client';
import { useApi } from '../../hooks/useApi';
import type { Lesson } from '../../types';

export default function AdminVideos() {
  const { data, loading, error, reload } = useApi(() => unwrap<Lesson[]>(api.get('/lessons')));
  const [busy, setBusy] = useState(false);
  const videos = (data ?? []).filter(v => v.resourceType === 'VIDEO' && v.status === 'PUBLISHED');

  async function save(request: () => Promise<unknown>, message: string, failure = 'Không lưu được video. Vui lòng thử lại.') {
    if (busy) return;
    setBusy(true);
    try {
      await request();
      toast.success(message);
      reload();
    } catch {
      toast.error(failure);
    } finally {
      setBusy(false);
    }
  }

  function removeVideo(video: Lesson, position: number) {
    if (!window.confirm(`Xóa video số ${position} “${video.title}” (${video.skill}) khỏi danh sách bài giảng?\nVideo tại đường dẫn gốc vẫn được giữ nguyên.`)) return;
    void save(() => api.delete('/lessons/' + video.id), 'Đã xóa video', 'Không xóa được video. Vui lòng thử lại.');
  }

  function move(id: number, position: number) {
    return save(() => api.put('/lessons/' + id + '/position', null, { params: { position } }), 'Đã đổi vị trí');
  }

  if (loading && !data) return <p>Đang tải video…</p>;
  if (error) return <button onClick={reload}>Tải lại danh sách video</button>;
  return <div className="space-y-6">
    <h1 className="text-3xl font-extrabold text-navy">Quản lý video</h1>
    <fieldset disabled={busy || loading} className="grid min-w-0 items-start gap-6 xl:grid-cols-[360px_1fr]">
      <form key={videos.length} className="card space-y-4 p-5" onSubmit={event => {
        event.preventDefault();
        const fields = new FormData(event.currentTarget);
        const title = String(fields.get('title')).trim();
        const resourceUrl = String(fields.get('url')).trim();
        if (!title || !/^https?:\/\//i.test(resourceUrl)) {
          toast.error('Hãy nhập tiêu đề và đường dẫn HTTP hoặc HTTPS.');
          return;
        }
        void save(() => api.post('/lessons', {
          title, resourceUrl, skill: fields.get('skill'), resourceType: 'VIDEO', status: 'PUBLISHED'
        }, { params: { position: fields.get('position') } }), 'Đã đăng video');
      }}>
        <h2 className="text-xl font-bold">Đăng video mới</h2>
        <label className="block font-semibold">Tiêu đề
          <input className="input mt-1" name="title" required maxLength={255} />
        </label>
        <label className="block font-semibold">Đường dẫn video
          <input className="input mt-1" name="url" type="url" required placeholder="https://…" />
          <span className="text-sm font-normal text-slate-500">YouTube, Vimeo hoặc liên kết trực tiếp đến tệp video.</span>
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="font-semibold">Kỹ năng
            <select className="input mt-1" name="skill" required defaultValue="">
              <option disabled value="">Chọn kỹ năng</option>
              {['Listening', 'Speaking', 'Reading', 'Writing', 'Grammar'].map(s =>
                <option key={s} value={s.toUpperCase()}>{s}</option>)}
            </select>
          </label>
          <label className="font-semibold">Vị trí
            <input className="input mt-1" type="number" name="position" min={1} max={videos.length + 1} defaultValue={videos.length + 1} required />
          </label>
        </div>
        <button className="w-full rounded-xl bg-brand-600 p-3 font-bold text-white">Đăng video</button>
      </form>
      <section className="card min-w-0 p-5">
        <h2 className="text-xl font-bold">Video đã đăng ({videos.length})</h2>
        <p className="mb-4 text-sm text-slate-600">Chọn số thứ tự hoặc dùng mũi tên. Thay đổi được lưu ngay cho học viên.</p>
        <ol className="divide-y">
          {videos.map((v, i) => <li key={v.id} className="flex items-center gap-3 py-3">
            <select aria-label={'Vị trí của ' + v.title} className="rounded-lg border p-2" value={i + 1}
              onChange={event => move(v.id, Number(event.target.value))}>
              {videos.map((_, j) => <option key={j}>{j + 1}</option>)}
            </select>
            <div className="min-w-0 flex-1">
              <h3 className="break-words font-bold">{v.title}</h3>
              <span className="text-xs text-slate-500">{v.skill}</span>
            </div>
            <div className="flex">
              <button className="rounded-lg p-2 hover:bg-slate-100 disabled:opacity-30" disabled={!i}
                aria-label={'Đưa lên ' + v.title} onClick={() => move(v.id, i)}><ArrowUp size={18} /></button>
              <button className="rounded-lg p-2 hover:bg-slate-100 disabled:opacity-30" disabled={i === videos.length - 1}
                aria-label={'Đưa xuống ' + v.title} onClick={() => move(v.id, i + 2)}><ArrowDown size={18} /></button>
              <button type="button" className="flex items-center gap-1 rounded-lg p-2 text-sm font-semibold text-red-600 hover:bg-red-50"
                aria-label={`Xóa video ${i + 1} – ${v.title}`} title="Xóa video" onClick={() => removeVideo(v, i + 1)}>
                <Trash2 size={17} /><span className="hidden sm:inline">Xóa</span>
              </button>
            </div>
          </li>)}
        </ol>
        {!videos.length && <p>Chưa có video nào.</p>}
      </section>
    </fieldset>
  </div>;
}
