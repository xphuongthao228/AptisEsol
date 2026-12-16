import { useEffect, useState } from 'react';
import { Archive, BookOpen, Check, ChevronLeft, ChevronRight, Download, Eye, Headphones, Plus, Search, Upload } from 'lucide-react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { api, unwrap } from '../../api/client';
import { Draft, downloadCsv, errorMessage, Filters, Lesson, Listing, partNames, parts, priorities, Priority,
  rapidAdminApi, Row, Selection, skillNames, skills, Status, statuses } from './model';
import { Field, newDraft, RapidEditor } from './RapidEditor';
import { RapidImport } from './RapidImport';
import { downloadRapidTemplate } from './csvTemplate';
import './rapid.css';

const pageSizes = [10, 20, 50, 100, 0];
const actions = {
  STATUS: 'Đổi trạng thái', PRIORITY: 'Đổi mức lửa', COMPLETE: 'Đánh dấu key', ORDER: 'Đặt thứ tự hiển thị',
  DUPLICATE: 'Nhân bản', AUDIO: 'Thay URL audio', TRASH: 'Chuyển vào thùng rác',
  RESTORE: 'Khôi phục', PURGE: 'Xóa vĩnh viễn',
};
type Action = keyof typeof actions;
const exportOptions = { filtered: 'Theo bộ lọc', all: 'Toàn bộ bài', skill: 'Theo kỹ năng',
  part: 'Theo kỹ năng và Part', selected: 'Các bài đã chọn', incomplete: 'Bài chưa hoàn thiện key' };
type ExportScope = keyof typeof exportOptions;

export function AdminRapidKeys() {
  const [filters, setFilters] = useState<Filters>({});
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(20);
  const [data, setData] = useState<Listing>();
  const [loading, setLoading] = useState(true);
  const [failure, setFailure] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [selected, setSelected] = useState<number[]>([]);
  const [selectAll, setSelectAll] = useState(false);
  const [editor, setEditor] = useState<{ form: Draft; id?: number; viewOnly: boolean }>();
  const [importOpen, setImportOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [bulkAction, setBulkAction] = useState<Action>('STATUS');
  const [bulkValue, setBulkValue] = useState('PUBLISHED');
  const [newAudio, setNewAudio] = useState('');
  const [exportScope, setExportScope] = useState<ExportScope>('filtered');
  const rows = data?.rows ?? [];
  const rowCount = data?.total ?? 0;
  const chosenCount = selectAll ? rowCount : selected.length;
  const currentSkill = filters.skill ?? 'READING';
  const currentPart = filters.part ?? 1;
  const pageCount = size ? Math.max(1, Math.ceil(rowCount / size)) : 1;

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setFailure('');
    unwrap<Listing>(api.get(rapidAdminApi, { params: { ...filters, page, size } }))
      .then(result => {
        if (!alive) return;
        if (size && page > 0 && result.rows.length === 0 && page * size >= result.total) {
          setPage(Math.max(0, Math.ceil(result.total / size) - 1));
          return;
        }
        setData(result);
      })
      .catch(error => { if (alive) { setFailure(errorMessage(error)); setData(undefined); } })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [filters, page, size, refresh]);

  function clearSelection() { setSelected([]); setSelectAll(false); }
  function applyFilters(patch: Filters) {
    setFilters(current => ({ ...current, ...patch }));
    setPage(0);
    clearSelection();
  }
  function reload() { clearSelection(); setRefresh(current => current + 1); }
  function viewTrash(trash: boolean) {
    setFilters({ trash });
    setQuery('');
    setPage(0);
    setBulkAction(trash ? 'RESTORE' : 'STATUS');
    setBulkValue(trash ? '' : 'PUBLISHED');
    clearSelection();
  }
  function selection(): Selection { return selectAll ? { filters } : { ids: selected }; }
  function selectPage(checked: boolean) {
    const ids = rows.map(row => row.id);
    if (selectAll && !checked) { clearSelection(); return; }
    setSelected(current => checked ? Array.from(new Set([...current, ...ids])) : current.filter(id => !ids.includes(id)));
  }
  async function edit(row: Row, viewOnly: boolean) {
    setBusy(true);
    try {
      const item = await unwrap<Lesson>(api.get(rapidAdminApi + '/' + row.id));
      const { revision, title, skill, part, status, priority, displayOrder, complete } = item.row;
      setEditor({ form: { revision, title, skill, part, status, priority, displayOrder, complete, document: item.document }, id: row.id, viewOnly });
    } catch (error) { toast.error(errorMessage(error)); }
    finally { setBusy(false); }
  }
  async function bulk(action: Action, target: Selection, count: number, value?: string, replacement?: string) {
    if (!count || busy) return;
    const message = `${actions[action]} ${count} bài?`;
    if (!(action === 'PRIORITY' && count === 1) && !confirm(message)) return;
    let confirmPermanent = false;
    if (action === 'PURGE') {
      confirmPermanent = window.prompt('Thao tác sẽ xóa cả tiến độ của các bài này. Nhập XÓA để xác nhận.')?.trim().toUpperCase() === 'XÓA';
      if (!confirmPermanent) return;
    }
    setBusy(true);
    try {
      const affected = await unwrap<number>(api.post(rapidAdminApi + '/bulk', {
        selection: target, action, value, replacement, confirmPermanent, expectedCount: count,
      }));
      toast.success(`Đã xử lý ${affected} bài`);
      reload();
    } catch (error) { toast.error(errorMessage(error)); }
    finally { setBusy(false); }
  }
  async function emptyTrash() {
    setBusy(true);
    try {
      const result = await unwrap<Listing>(api.get(rapidAdminApi, { params: { trash: true, size: 10 } }));
      if (!result.total) toast('Thùng rác đang trống');
      else await bulk('PURGE', { filters: { trash: true } }, result.total);
    } catch (error) { toast.error(errorMessage(error)); }
    finally { setBusy(false); }
  }
  async function exportCsv(scope: ExportScope) {
    if (scope === 'selected' && !chosenCount) { toast.error('Hãy chọn ít nhất một bài.'); return; }
    const trash = Boolean(filters.trash);
    const target: Record<Exclude<ExportScope, 'selected'>, Filters> = {
      all: { trash }, skill: { skill: currentSkill, trash }, part: { skill: currentSkill, part: currentPart, trash },
      filtered: filters, incomplete: { complete: false, trash },
    };
    setBusy(true);
    try {
      const { data } = await api.post<string>(rapidAdminApi + '/export', scope === 'selected' ? selection() : { filters: target[scope] },
        { responseType: 'text' });
      downloadCsv(data, 'aptis-hoc-key.csv');
      toast.success('Đã xuất CSV');
    } catch (error) { toast.error(errorMessage(error)); }
    finally { setBusy(false); }
  }
  const statistics = [
    ['Tổng số bài', data?.stats.lessons, BookOpen], ['Câu hỏi', data?.stats.questions, Search],
    ['Đã xuất bản', data?.stats.published, Check], ['Đang ẩn', data?.stats.hidden, Eye],
    ['Chưa hoàn thiện key', data?.stats.incomplete, Archive],
  ] as const;

  return <div className="rapid-admin">
    <aside className="rapid-sidebar card" aria-label="Ngân hàng theo Part">
      <button type="button" className="rapid-nav" aria-pressed={!filters.skill && !filters.trash}
        onClick={() => { if (filters.trash) viewTrash(false); else applyFilters({ skill: undefined, part: undefined }); }}>Toàn bộ bài</button>
      {skills.map(skill => <section key={skill}>
        <h2 className="rapid-sidebar-title">{skill === 'READING' ? <BookOpen size={16} /> : <Headphones size={16} />}{skillNames[skill]}</h2>
        {parts.map(part => <button type="button" className="rapid-nav" key={part} aria-pressed={!filters.trash && filters.skill === skill && filters.part === part}
          onClick={() => { setBulkAction('STATUS'); setBulkValue('PUBLISHED'); applyFilters({ skill, part, trash: false }); }}>
          <strong>Part {part}</strong><span>{partNames[skill][part - 1]}</span>
        </button>)}
      </section>)}
      <button type="button" className="rapid-nav" aria-pressed={Boolean(filters.trash)} onClick={() => viewTrash(true)}><Archive size={16} /> Thùng rác</button>
      <Link className="rapid-nav" to="/admin/rapid-keys/legacy">Bài cấp tốc cũ</Link>
    </aside>
    <div className="rapid-admin-main space-y-5" aria-busy={loading || busy}>
      <header className="space-y-2">
        <h1 className="text-3xl font-extrabold">Quản lý Học Key cấp tốc</h1>
        <p>{filters.trash ? 'Thùng rác' : filters.skill ? skillNames[filters.skill] + (filters.part ? ' · Part ' + filters.part + ' · ' + partNames[filters.skill][filters.part - 1] : '') : 'Ngân hàng Reading và Listening'}</p>
      </header>
      <section className="rapid-stats" aria-label="Thống kê bài Học Key">
        {statistics.map(([label, value, Icon]) => <div className="card rapid-stat" key={label}>
          <Icon size={18} aria-hidden="true" /><span>{label}</span><strong>{loading ? '…' : value ?? '—'}</strong>
        </div>)}
      </section>
      <section className="card space-y-4 p-4 sm:p-5">
        <form className="rapid-search" onSubmit={event => { event.preventDefault(); applyFilters({ query: query.trim() || undefined }); }}>
          <Field label="Tìm theo chủ đề, ID, câu hỏi hoặc đáp án">
            <input className="input w-full" type="search" value={query} onChange={event => setQuery(event.target.value)} />
          </Field>
          <button type="submit" className="btn-primary"><Search size={16} /> Tìm kiếm</button>
          <button type="button" className="btn-secondary" onClick={() => {
            setFilters({ trash: filters.trash }); setQuery(''); setPage(0); clearSelection();
          }}>Xóa bộ lọc</button>
        </form>
        <details>
          <summary className="cursor-pointer text-sm font-bold">Bộ lọc nâng cao {filters.status || filters.priority || filters.complete !== undefined || filters.updatedFrom || filters.updatedTo ? '(đang lọc)' : ''}</summary>
          <div className="rapid-filters mt-3">
          <Field label="Kỹ năng"><select className="input" value={filters.skill ?? ''} onChange={event => applyFilters({ skill: (event.target.value || undefined) as Filters['skill'] })}>
            <option value="">Tất cả</option>{skills.map(skill => <option key={skill} value={skill}>{skillNames[skill]}</option>)}
          </select></Field>
          <Field label="Part"><select className="input" value={filters.part ?? ''} onChange={event => applyFilters({ part: Number(event.target.value) || undefined })}>
            <option value="">Tất cả</option>{parts.map(part => <option key={part} value={part}>Part {part}</option>)}
          </select></Field>
          <Field label="Trạng thái"><select className="input" value={filters.status ?? ''} onChange={event => applyFilters({ status: (event.target.value || undefined) as Status })}>
            <option value="">Tất cả</option>{Object.entries(statuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select></Field>
          <Field label="Mức lửa"><select className="input" value={filters.priority ?? ''} onChange={event => applyFilters({ priority: (event.target.value || undefined) as Priority })}>
            <option value="">Tất cả</option>{Object.entries(priorities).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select></Field>
          <Field label="Tiến độ biên tập"><select className="input" value={filters.complete === undefined ? '' : String(filters.complete)}
            onChange={event => applyFilters({ complete: event.target.value ? event.target.value === 'true' : undefined })}>
            <option value="">Tất cả</option><option value="true">Đã hoàn thiện</option><option value="false">Chưa hoàn thiện</option>
          </select></Field>
          <Field label="Cập nhật từ"><input className="input" type="date" value={filters.updatedFrom ?? ''} max={filters.updatedTo}
            onChange={event => applyFilters({ updatedFrom: event.target.value || undefined })} /></Field>
          <Field label="Cập nhật đến"><input className="input" type="date" value={filters.updatedTo ?? ''} min={filters.updatedFrom}
            onChange={event => applyFilters({ updatedTo: event.target.value || undefined })} /></Field>
          </div>
        </details>
      </section>
      <section className="card overflow-hidden">
        <div className="rapid-toolbar">
          <h2 className="mr-auto text-xl font-extrabold">{filters.trash ? 'Bài đã xóa' : 'Danh sách bài'}</h2>
          {!filters.trash && <>
            <button type="button" className="btn-secondary" onClick={() => downloadRapidTemplate(currentSkill, currentPart)}><Download size={16} /> Tải CSV mẫu</button>
            <button type="button" className="btn-secondary" disabled={busy} onClick={() => setImportOpen(true)}><Upload size={16} /> Import CSV</button>
          </>}
          <select className="input rapid-auto" aria-label="Phạm vi xuất CSV" value={exportScope} onChange={event => setExportScope(event.target.value as ExportScope)}>
            {Object.entries(exportOptions).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          <button type="button" className="btn-secondary" disabled={busy} onClick={() => exportCsv(exportScope)}><Download size={16} /> Export CSV</button>
          {filters.trash ? <button type="button" className="btn-secondary" disabled={busy || loading} onClick={emptyTrash}>Dọn sạch thùng rác</button>
            : <button type="button" className="btn-primary" disabled={busy}
              onClick={() => setEditor({ form: newDraft(currentSkill, currentPart), viewOnly: false })}><Plus size={17} /> Thêm bài</button>}
        </div>
        {!!chosenCount && <div className="rapid-bulk" aria-label="Thao tác hàng loạt">
          <strong>Đã chọn {chosenCount} bài</strong>
          {!filters.trash && (['LOW', 'MEDIUM', 'HIGH', 'NONE'] as const).map(value =>
            <button type="button" className="btn-secondary" key={value} disabled={busy || loading}
              onClick={() => bulk('PRIORITY', selection(), chosenCount, value)}>{value === 'NONE' ? 'Bỏ lửa' : priorities[value]}</button>)}
          {!selectAll && rowCount > selected.length && <button type="button" className="btn-secondary" onClick={() => setSelectAll(true)}>Chọn toàn bộ {rowCount} kết quả</button>}
          <button type="button" className="btn-secondary" onClick={clearSelection}>Bỏ chọn</button>
          <select className="input rapid-auto" aria-label="Thao tác" value={bulkAction} onChange={event => {
            const action = event.target.value as Action;
            setBulkAction(action);
            setBulkValue(({ STATUS: 'PUBLISHED', PRIORITY: 'HIGH', COMPLETE: 'true', ORDER: '0' } as Partial<Record<Action, string>>)[action] ?? '');
            setNewAudio('');
          }}>
            {(filters.trash ? ['RESTORE', 'PURGE'] as Action[] : ['STATUS', 'PRIORITY', 'COMPLETE', 'ORDER', 'DUPLICATE', 'AUDIO', 'TRASH'] as Action[])
              .map(action => <option key={action} value={action}>{actions[action]}</option>)}
          </select>
          {bulkAction === 'STATUS' && <select className="input rapid-auto" aria-label="Trạng thái mới" value={bulkValue} onChange={e => setBulkValue(e.target.value)}>
            {Object.entries(statuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>}
          {bulkAction === 'PRIORITY' && <select className="input rapid-auto" aria-label="Ưu tiên mới" value={bulkValue} onChange={e => setBulkValue(e.target.value)}>
            {Object.entries(priorities).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>}
          {bulkAction === 'COMPLETE' && <select className="input rapid-auto" aria-label="Hoàn thiện key" value={bulkValue} onChange={e => setBulkValue(e.target.value)}>
            <option value="true">Đã hoàn thiện</option><option value="false">Chưa hoàn thiện</option></select>}
          {bulkAction === 'ORDER' && <input className="input rapid-auto" type="number" min="0" aria-label="Thứ tự mới" value={bulkValue} onChange={e => setBulkValue(e.target.value)} />}
          {bulkAction === 'AUDIO' && <>
            <input className="input rapid-auto" aria-label="URL audio cũ" placeholder="URL audio cũ" value={bulkValue} onChange={e => setBulkValue(e.target.value)} />
            <input className="input rapid-auto" aria-label="URL audio mới" placeholder="URL audio mới" value={newAudio} onChange={e => setNewAudio(e.target.value)} />
          </>}
          <button type="button" className="btn-primary" disabled={loading || busy ||
            (bulkAction === 'ORDER' && !/^\d+$/.test(bulkValue)) || (bulkAction === 'AUDIO' && (!bulkValue.trim() || !newAudio.trim()))}
            onClick={() => bulk(bulkAction, selection(), chosenCount, bulkValue, newAudio)}>Áp dụng</button>
          <button type="button" className="btn-secondary" disabled={busy || loading} onClick={() => exportCsv('selected')}>Xuất bài đã chọn</button>
          {!filters.trash && <button type="button" className="btn-secondary rapid-delete-selected"
            disabled={busy || loading} onClick={() => bulk('TRASH', selection(), chosenCount)}>
            Xóa {chosenCount} bài đã chọn
          </button>}
        </div>}
        {loading ? <p className="rapid-empty" role="status">Đang tải danh sách…</p> : failure ? <div className="rapid-empty" role="alert">
          <p>{failure}</p><button type="button" className="btn-secondary mt-3" onClick={reload}>Thử lại</button>
        </div> : !rows.length ? <p className="rapid-empty">{filters.trash ? 'Thùng rác không có bài phù hợp.' : 'Chưa có bài phù hợp.'}</p> :
          <div className="rapid-table-wrap"><table className="rapid-table"><thead><tr>
            <th><input type="checkbox" aria-label="Chọn tất cả bài trên trang" checked={selectAll || rows.every(row => selected.includes(row.id))}
              onChange={event => selectPage(event.target.checked)} /></th>
            <th>Chủ đề</th><th>Mức lửa</th><th>Hiển thị</th><th>Thao tác</th>
          </tr></thead><tbody>{rows.map(row => <tr key={row.id}>
            <td><input type="checkbox" aria-label={`Chọn bài ${row.id}`} checked={selectAll || selected.includes(row.id)} disabled={selectAll}
              onChange={event => setSelected(current => event.target.checked ? [...current, row.id] : current.filter(id => id !== row.id))} /></td>
            <td className="rapid-title-cell">
              <strong>{row.title}</strong>
              <p className="mt-1 text-xs">#{row.id} · {skillNames[row.skill]} Part {row.part} · {row.questionCount} câu
                {row.examVersion && ' · ' + row.examVersion}</p>
              <p className="mt-1 text-xs opacity-75">{row.complete ? 'Đã hoàn thiện key' : 'Chưa hoàn thiện key'}
                {row.updatedAt && ' · ' + new Date(row.updatedAt).toLocaleDateString('vi-VN')}</p>
            </td>
            <td>{row.deleted ? priorities[row.priority] :
              <select aria-label={'Mức lửa của ' + row.title} value={row.priority} disabled={busy || loading}
                className="rapid-pill rapid-status-select" data-tone={row.priority === 'NONE' ? 'muted' : 'fire'}
                onChange={event => bulk('PRIORITY', { ids: [row.id] }, 1, event.target.value)}>
                {(['NONE','LOW','MEDIUM','HIGH'] as const).map(level => <option key={level} value={level}>{priorities[level]}</option>)}
              </select>}</td>
            <td>{row.deleted
              ? <span className="rapid-pill">{statuses[row.status]}</span>
              : <select className="rapid-pill rapid-status-select" data-tone={row.status === 'PUBLISHED' ? 'positive' : 'muted'}
                  aria-label={`Trạng thái hiển thị của bài #${row.id}`} value={row.status} disabled={busy || loading}
                  onChange={event => {
                    const status = event.target.value;
                    if (status !== row.status) void bulk('STATUS', { ids: [row.id] }, 1, status);
                  }}>
                  {Object.entries(statuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>}</td>
            <td><div className="rapid-row-actions">
              <button type="button" disabled={busy} onClick={() => edit(row, true)}>Xem</button>
              {row.deleted ? <>
                <button type="button" disabled={busy} onClick={() => bulk('RESTORE', { ids: [row.id] }, 1)}>Khôi phục</button>
                <button type="button" disabled={busy} onClick={() => bulk('PURGE', { ids: [row.id] }, 1)}>Xóa vĩnh viễn</button>
              </> : <>
                <button type="button" disabled={busy} onClick={() => edit(row, false)}>Sửa</button>
                <button type="button" disabled={busy} onClick={() => bulk('DUPLICATE', { ids: [row.id] }, 1)}>Nhân bản</button>
                <button type="button" disabled={busy} onClick={() => bulk('TRASH', { ids: [row.id] }, 1)}>Xóa</button>
              </>}
            </div></td>
          </tr>)}</tbody></table></div>}
        <footer className="rapid-toolbar">
          <span className="mr-auto">{rowCount} bài</span>
          <Field label="Bài mỗi trang"><select className="input" value={size} onChange={event => { setSize(Number(event.target.value)); setPage(0); }}>
            {pageSizes.map(size => <option value={size} key={size}>{size || 'Toàn bộ'}</option>)}
          </select></Field>
          <button type="button" className="btn-secondary" disabled={!page || loading} aria-label="Trang trước" onClick={() => setPage(page - 1)}><ChevronLeft size={18} /></button>
          <span>Trang {page + 1}/{pageCount}</span>
          <button type="button" className="btn-secondary" disabled={page + 1 >= pageCount || loading} aria-label="Trang sau" onClick={() => setPage(page + 1)}><ChevronRight size={18} /></button>
        </footer>
      </section>
    </div>
    {editor && <RapidEditor key={editor.id ?? 'new'} initial={editor.form} id={editor.id} viewOnly={editor.viewOnly}
      onClose={() => setEditor(undefined)} onSave={() => { setEditor(undefined); reload(); }} />}
    {importOpen && <RapidImport initialSkill={currentSkill} initialPart={currentPart} onClose={() => setImportOpen(false)} onImported={ordering => {
      if (ordering) {
        setFilters({ skill: 'READING', part: 2 });
        setQuery('');
        setPage(0);
      }
      reload();
    }} />}
  </div>;
}
