import { useState } from 'react';
import toast from 'react-hot-toast';
import { api } from '../../api/client';
import { useApi } from '../../hooks/useApi';
import { listeningTipsPath, loadListeningTips, type ListeningQ15Topic, type ListeningQ15Variant } from '../../utils/listeningTips';

export function ListeningTipsEditor() {
  const [opened, setOpened] = useState(false);
  return (
    <details className="card p-5" onToggle={event => { if (event.currentTarget.open) setOpened(true); }}>
      <summary className="cursor-pointer font-extrabold text-brand-700">Chỉnh sửa bảng mẹo Listening · Câu 15</summary>
      {opened && <Editor />}
    </details>
  );
}

const emptyVariant = (speaker?: ListeningQ15Variant['speaker']): ListeningQ15Variant => ({ speaker, key: '', note: '' });
const normalizeKey = (key: string) => key.toUpperCase().replace(/[\s-]/g, '').split('').join(' - ');

function Editor() {
  const { data, loading, error, reload, setData } = useApi(loadListeningTips);
  const [index, select] = useState(0);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [removed, setRemoved] = useState<({ row: ListeningQ15Variant; position: number } | undefined)[]>([]);
  if (loading) return <p className="mt-4">Đang tải…</p>;
  if (!data || error) return (
    <div role="alert" className="mt-4 rounded-xl bg-amber-50 p-4 text-sm text-amber-900">
      <p>Không tải được bảng Listening. Kiểm tra kết nối và phiên bản backend trước khi sửa bảng.</p>
      <button type="button" className="mt-2 font-bold underline" onClick={reload}>Tải lại bảng</button>
    </div>
  );

  const topics = data;
  const current = topics[index];
  const undo = removed[index];
  function dropRow(position: number) {
    setRemoved(topics.map((_, i) => i === index
      ? { row: current.variants[position], position }
      : removed[i]));
    update({ variants: current.variants.filter((_, i) => i !== position) });
  }
  function restoreRow() {
    if (!undo || current.variants.length !== 1) return;
    const speaker = undo.row.speaker === 'Nam' ? 'Nữ' : 'Nam';
    const variants: ListeningQ15Variant[] = [{ ...current.variants[0], speaker }];
    variants.splice(undo.position, 0, undo.row);
    update({ variants });
    setRemoved(removed.map((entry, i) => i === index ? undefined : entry));
  }
  function change(next: ListeningQ15Topic[]) {
    setData(next);
    setDirty(true);
  }
  function update(patch: Partial<ListeningQ15Topic>) {
    change(topics.map((item, i) => i === index ? { ...item, ...patch } : item));
  }
  function add() {
    change([...topics, { topic: '', subtitle: '', variants: [emptyVariant('Nam'), emptyVariant('Nữ')] }]);
    select(topics.length);
  }
  function remove() {
    if (!window.confirm('Xóa chủ đề ' + (current.topic || 'mới') + ' khỏi bảng?')) return;
    setRemoved(removed.filter((_, i) => i !== index));
    change(topics.filter((_, i) => i !== index));
    select(Math.max(0, index - 1));
  }
  async function save() {
    const rows = topics.map(t => ({ ...t, topic: t.topic.trim(), variants: t.variants.map(v => ({ ...v, key: normalizeKey(v.key) })) }));
    const invalid = rows.findIndex(t => !t.topic || t.variants.some(v => !v.note.trim() || !/^[BMW]( - [BMW]){3}$/.test(v.key)));
    if (invalid >= 0) {
      select(invalid);
      toast.error('Chủ đề ' + (invalid + 1) + ' cần tên, mẹo nhớ và 4 ký tự B, M hoặc W cho mỗi đáp án.');
      return;
    }
    setSaving(true);
    try {
      await api.put(listeningTipsPath, { topics: rows });
      setData(rows);
      setDirty(false);
      toast.success('Đã cập nhật bảng Listening cho học viên.');
    } catch {
      toast.error('Không lưu được bảng. Các thay đổi vẫn còn ở đây, hãy thử lại.');
    } finally {
      setSaving(false);
    }
  }
  return (
    <fieldset disabled={saving} className="mt-5 min-w-0 space-y-4 text-sm">
      <div className="flex flex-wrap items-center gap-3">
        <select className="input min-w-0 flex-1" aria-label="Chọn chủ đề" value={index} onChange={e => select(Number(e.target.value))}>
          {topics.map((t, i) => <option key={i} value={i}>{i + 1}. {t.topic || 'Chủ đề mới'}</option>)}
        </select>
        <button type="button" className="font-bold text-brand-700" disabled={topics.length >= 200} onClick={add}>+ Thêm chủ đề</button>
        <button type="button" className="font-bold text-red-600 disabled:opacity-40" disabled={topics.length === 1} onClick={remove}>Xóa chủ đề</button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label>Topic<input className="input" maxLength={250} value={current.topic} onChange={e => update({ topic: e.target.value })} /></label>
        <label>Nghĩa tiếng Việt<input className="input" maxLength={250} value={current.subtitle ?? ''} onChange={e => update({ subtitle: e.target.value })} /></label>
      </div>
      {undo && current.variants.length === 1 && (
        <div role="status" className="flex flex-wrap items-center gap-3 rounded-xl bg-brand-50 px-4 py-3 text-brand-800">
          <span>Đã bỏ dòng {undo.row.speaker}.</span>
          <button type="button" className="font-bold underline" onClick={restoreRow}>Hoàn tác</button>
        </div>
      )}
      {current.variants.map((v, i) => {
        const patch = (values: Partial<ListeningQ15Variant>) => update({ variants: current.variants.map((item, j) => i === j ? { ...item, ...values } : item) });
        return (
          <div key={i} className="space-y-3 rounded-xl border border-slate-200 p-4">
            <div className="flex flex-wrap items-end gap-4">
              <label>Giọng đọc đầu tiên
                <select className="input" value={v.speaker ?? ''} onChange={e => {
                  const speaker = e.target.value === 'Nam' ? 'Nam' : e.target.value === 'Nữ' ? 'Nữ' : undefined;
                  if (current.variants.length === 1) patch({ speaker });
                  else update({ variants: current.variants.map((item, j) => ({ ...item, speaker: i === j ? speaker : speaker === 'Nam' ? 'Nữ' : 'Nam' })) });
                }}>
                  <option>Nam</option><option>Nữ</option>
                  {current.variants.length === 1 && <option value="">Dùng chung</option>}
                </select>
              </label>
              <label>Key (4 ký tự B, M, W)
                <input className="input font-mono" placeholder="B - M - W - B" value={v.key} onChange={e => patch({ key: e.target.value })} onBlur={() => patch({ key: normalizeKey(v.key) })} />
              </label>
              {current.variants.length > 1 && <button type="button" className="pb-3 text-red-600" onClick={() => dropRow(i)}>Bỏ dòng {v.speaker}</button>}
            </div>
            <label className="block">Mẹo nhớ<textarea className="input" rows={2} maxLength={2000} value={v.note} onChange={e => patch({ note: e.target.value })} /></label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label>Cảnh báo (nếu có)<input className="input" maxLength={500} value={v.warning ?? ''} onChange={e => patch({ warning: e.target.value })} /></label>
              <label>Nhãn ghi chú (nếu có)<input className="input" maxLength={500} value={v.badge ?? ''} onChange={e => patch({ badge: e.target.value })} /></label>
            </div>
          </div>
        );
      })}
      {current.variants.length === 1 && <button type="button" className="font-bold text-brand-700" onClick={() => {
        const speaker = current.variants[0].speaker || 'Nam';
        setRemoved(removed.map((entry, i) => i === index ? undefined : entry));
        update({ variants: [{ ...current.variants[0], speaker }, emptyVariant(speaker === 'Nam' ? 'Nữ' : 'Nam')] });
      }}>+ Thêm giọng thứ hai</button>}
      <div className="flex flex-wrap items-center gap-4">
        <button type="button" className="rounded-xl bg-brand-600 px-5 py-3 font-bold text-white disabled:opacity-50" disabled={!dirty} onClick={save}>{saving ? 'Đang lưu…' : 'Lưu bảng'}</button>
        {dirty && <button type="button" onClick={() => {
          if (window.confirm('Bỏ mọi thay đổi chưa lưu?')) { select(0); setDirty(false); setRemoved([]); reload(); }
        }}>Hủy thay đổi</button>}
        <span>{topics.length} chủ đề · {dirty ? 'Có thay đổi chưa lưu' : 'Đã tải bảng'}</span>
      </div>
    </fieldset>
  );
}
