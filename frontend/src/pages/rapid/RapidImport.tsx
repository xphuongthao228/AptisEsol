import { useState } from 'react';
import { isAxiosError } from 'axios';
import toast from 'react-hot-toast';
import { api, unwrap } from '../../api/client';
import { downloadCsv, errorMessage, parts, rapidAdminApi, RapidSkill, skillNames, skills } from './model';
import { Field } from './RapidEditor';
import { RapidDrawer } from './RapidDrawer';
import { downloadRapidTemplate } from './csvTemplate';

const mappingFields = ['id', 'revision', 'title', 'title_vi', 'skill', 'part', 'exam_version', 'identifier', 'status',
  'priority', 'fire_level', 'display_order', 'complete', 'content', 'type', 'instructions', 'summary', 'key_en', 'key_vi',
  'mnemonic', 'audio_url', 'transcript', 'transcript_translation', 'translation', 'explanation', 'image_url',
  'correct_index', 'correct_indices', 'question_id', 'answers_json', 'document_json',
  ...Array.from({ length: 6 }, (_, i) => 'answer' + (i + 1)),
  ...Array.from({ length: 4 }, (_, i) => ['statement' + (i + 1), 'correct_index_person' + (i + 1),
    'correct_index_statement' + (i + 1), 'correct_statement' + (i + 1)]).flat()];
const aliases: Record<string, string[]> = {
  id: ['lesson_id'], title: ['title_en', 'topic', 'ten_chu_de'], transcript: ['script_text', 'scripttext'],
  audio_url: ['audiourl', 'audio'], exam_version: ['version'],
};
const importModes = { ADD: 'Thêm mới', UPDATE: 'Cập nhật theo ID', UPSERT: 'Thêm mới và cập nhật', SKIP: 'Thêm mới, bỏ qua bài trùng' };
type Mode = keyof typeof importModes;
type Report = { total: number; success: number; failed: number; added: number; updated: number; skipped: number;
  orderingRows: number; headers: string[]; entries: { row: number; id?: number; title: string; action: string; error?: string }[] };

function headersOf(csv: string) {
  const input = csv.replace(/^\uFEFF/, '');
  const headers: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < input.length; i++) {
    const char = input[i];
    if (char === '"') {
      if (quoted && input[i + 1] === '"') { field += '"'; i++; }
      else quoted = !quoted;
    } else if (!quoted && (char === ',' || char === '\r' || char === '\n')) {
      headers.push(field);
      field = '';
      if (char !== ',') return headers;
    } else field += char;
  }
  if (quoted) throw new Error('Dòng tiêu đề CSV chưa đóng dấu ngoặc kép.');
  return [...headers, field];
}

export function RapidImport({ initialSkill, initialPart, onClose, onImported }: {
  initialSkill: RapidSkill; initialPart: number; onClose: () => void; onImported: (ordering: boolean) => void;
}) {
  const [file, setFile] = useState('');
  const [csv, setCsv] = useState('');
  const [headers, setHeaders] = useState<string[]>([]);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [skill, setSkill] = useState(initialSkill);
  const [part, setPart] = useState(initialPart);
  const [mode, setMode] = useState<Mode>('SKIP');
  const [overwriteMissing, setOverwriteMissing] = useState(false);
  const [publish, setPublish] = useState(false);
  const [report, setReport] = useState<Report>();
  const [busy, setBusy] = useState(false);
  const [committed, setCommitted] = useState(false);
  const [error, setError] = useState('');
  function resetPreview() { setReport(undefined); setCommitted(false); setError(''); }
  async function selectFile(file?: File) {
    if (!file || busy) return;
    resetPreview();
    setCsv('');
    setFile('');
    setHeaders([]);
    setMapping({});
    if (!file.name.toLowerCase().endsWith('.csv')) { setError('Chọn tệp có đuôi .csv.'); return; }
    if (file.size > 8_000_000) { setError('Tệp CSV tối đa 8 MB.'); return; }
    setBusy(true);
    try {
      const content = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
      const headers = headersOf(content);
      if (!headers.length || headers.every(header => !header.trim())) throw new Error('CSV thiếu tiêu đề cột.');
      setHeaders(headers);
      const detectedMapping = Object.fromEntries(mappingFields.flatMap(field => {
        const match = headers.find(header => [field, ...(aliases[field] ?? [])].includes(header.trim().toLowerCase().replace(/[ -]+/g, '_')));
        return match ? [[field, match]] : [];
      }));
      setMapping(detectedMapping);
      setFile(file.name);
      setCsv(content);
      await requestImport(content, detectedMapping, false);
    } catch (error) { setError(errorMessage(error)); }
    finally { setBusy(false); }
  }
  async function run(commit: boolean) {
    if (!csv || busy) return;
    setBusy(true);
    setError('');
    try {
      await requestImport(csv, mapping, commit);
    }
    finally { setBusy(false); }
  }
  async function requestImport(content: string, columns: Record<string, string>, commit: boolean) {
    try {
      const result = await unwrap<Report>(api.post(rapidAdminApi + '/import',
        { csv: content, mapping: columns, skill, part, mode, overwriteMissing, publish }, { params: { commit } }));
      setReport(result);
      if (commit) {
        setCommitted(true);
        onImported(result.orderingRows === result.total);
        toast.success(`Đã import ${result.success} bài`);
      }
    } catch (error) {
      setError(isAxiosError(error) && error.response?.status === 404
        ? 'Máy chủ trả về 404 cho API Import Học Key. Kiểm tra phiên bản backend và địa chỉ API của website.'
        : errorMessage(error));
    }
  }
  function errorsCsv() {
    const rows = [['Dòng CSV', 'ID', 'Chủ đề', 'Lỗi'], ...(report?.entries.filter(entry => entry.error)
      .map(entry => [entry.row, entry.id, entry.title, entry.error]) ?? [])];
    downloadCsv('\uFEFF' + rows.map(row => row.map(cell => '"' + String(cell ?? '').replace(/"/g, '""') + '"').join(',')).join('\r\n'),
      'aptis-hoc-key-loi-import.csv');
  }

  return <RapidDrawer titleId="rapid-import-title" onClose={onClose} busy={busy}>
      <header className="rapid-drawer-header">
        <div><h2 id="rapid-import-title" className="text-2xl font-extrabold">Import CSV</h2>
          <p>Tệp UTF-8 từ ngân hàng Aptis hoặc tệp xuất từ Học Key.</p></div>
        <button type="button" className="btn-secondary" onClick={onClose} disabled={busy} autoFocus>Đóng</button>
      </header>
      <div className="rapid-drawer-body space-y-4">
        <fieldset disabled={busy} className="space-y-4">
          <label className="rapid-drop" onDragOver={event => event.preventDefault()}
            onDrop={event => { event.preventDefault(); void selectFile(event.dataTransfer.files[0]); }}>
            <strong>{file || 'Kéo thả tệp CSV vào đây'}</strong>
            <span className="btn-secondary">{file ? 'Chọn tệp khác' : 'Chọn tệp CSV'}</span>
            <input className="sr-only" aria-label={file ? 'Chọn tệp CSV khác' : 'Chọn tệp CSV'} type="file" accept=".csv,text/csv"
              onChange={event => { void selectFile(event.target.files?.[0]); event.target.value = ''; }} />
          </label>
          <p className="text-sm">Cột skill và part trong tệp được ưu tiên. Bài Reading sắp xếp câu (ORDER) ghi Part 3 sẽ được xếp vào Part 2.</p>
          <label className="rapid-check"><input type="checkbox" checked={publish}
            onChange={event => { setPublish(event.target.checked); resetPreview(); }} /> Xuất bản khi nhập</label>
          <details className="rapid-field-panel">
            <summary>Tùy chọn nhập · {importModes[mode]}</summary>
            <p className="my-2 text-sm">Mức lửa trong cột fire_level từ 0 đến 3. Nếu có cột priority, hệ thống ưu tiên giá trị trong cột đó.</p>
          <div className="rapid-fields">
            <Field label="Kỹ năng mặc định"><select className="input" value={skill}
              onChange={event => { setSkill(event.target.value as RapidSkill); resetPreview(); }}>
              {skills.map(skill => <option key={skill} value={skill}>{skillNames[skill]}</option>)}
            </select></Field>
            <Field label="Part mặc định"><select className="input" value={part}
              onChange={event => { setPart(Number(event.target.value)); resetPreview(); }}>
              {parts.map(part => <option value={part} key={part}>Part {part}</option>)}
            </select></Field>
            <Field label="Chế độ"><select className="input" value={mode}
              onChange={event => { setMode(event.target.value as Mode); resetPreview(); }}>
              {Object.entries(importModes).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select></Field>
            <label className="rapid-check"><input type="checkbox" checked={overwriteMissing}
              onChange={event => { setOverwriteMissing(event.target.checked); resetPreview(); }} /> Đặt lại trường thiếu trong bài đã có</label>
          </div>
          </details>
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className="btn-secondary" onClick={() => downloadRapidTemplate(skill, part)}>Tải CSV mẫu</button>
            <p>Mẫu {skillNames[skill]} Part {part} có một bài ở trạng thái bản nháp.</p>
          </div>
          {!!headers.length && <details className="rapid-field-panel">
            <summary>Ánh xạ cột CSV ({Object.values(mapping).filter(Boolean).length} cột)</summary>
            <p className="my-2">Các cột theo tên chuẩn được nhận diện tự động. Chọn cột nguồn nếu tên cột khác.</p>
            <div className="rapid-fields">{mappingFields.map(field => <Field label={field} key={field}><select className="input" value={mapping[field] ?? ''}
              onChange={event => { setMapping(current => ({ ...current, [field]: event.target.value })); resetPreview(); }}>
              <option value="">Tự nhận diện</option>
              {headers.map((header, index) => <option key={index} value={header}>{header}</option>)}
            </select></Field>)}</div>
          </details>}
        </fieldset>
        {report && <section className="space-y-3" aria-live="polite">
          <h3 className="text-xl font-extrabold">{committed ? 'Báo cáo import' : 'Xem trước dữ liệu'}</h3>
          <div className="flex flex-wrap gap-2">
            {[[ 'Tổng', report.total ], [ 'Hợp lệ', report.success ], [ 'Lỗi', report.failed ],
              [ 'Thêm', report.added ], [ 'Cập nhật', report.updated ], [ 'Bỏ qua', report.skipped ]]
              .map(([label, value]) => <span className="rapid-pill" key={label}>{label} {value}</span>)}
          </div>
          {report.orderingRows > 0 && <p className="rounded-lg bg-sky-50 p-3 font-semibold text-sky-900">{report.orderingRows} bài sắp xếp câu được nhận diện là Reading · Part 2.</p>}
          {!!report.skipped && <p>Đã bỏ qua {report.skipped} bài trùng. Nội dung đã có được giữ nguyên.</p>}
          {!!report.failed && <button type="button" className="btn-secondary" onClick={errorsCsv}>Tải danh sách lỗi</button>}
          <div className="rapid-table-wrap max-h-80"><table className="rapid-table"><thead><tr>
            <th>Dòng dữ liệu</th><th>ID</th><th>Chủ đề</th><th>Kết quả</th>
          </tr></thead><tbody>{report.entries.slice(0, 200).map(entry => <tr key={entry.row}>
            <td>{entry.row}</td><td>{entry.id ?? '—'}</td><td>{entry.title || '—'}</td>
            <td>{entry.error || ({ ADDED: 'Thêm mới', UPDATED: 'Cập nhật', RESTORED: 'Khôi phục và nhập lại', SKIPPED: 'Bỏ qua' } as Record<string, string>)[entry.action]}</td>
          </tr>)}</tbody></table></div>
          {report.entries.length > 200 && <p>Hiển thị 200 dòng đầu. Tệp lỗi chứa toàn bộ dòng lỗi.</p>}
        </section>}
      </div>
      <footer className="rapid-drawer-footer">
        {error && <p className="rapid-error w-full" role="alert">{error}</p>}
        {committed && report ? <>
          <p className="mr-auto font-bold" role="status">
            Đã import {report.success} bài ({report.added} bài mới, {report.updated} bài cập nhật).
          </p>
          <button type="button" className="btn-primary" onClick={onClose}>Xong</button>
        </> : <>
          <button type="button" className="btn-secondary" disabled={!csv || busy} onClick={() => run(false)}>{busy ? 'Đang xử lý…' : 'Xem trước'}</button>
          <button type="button" className="btn-primary" disabled={!report?.success || busy} onClick={() => {
            if (report?.failed && !confirm(`Chỉ nhập ${report.success} bài hợp lệ và bỏ qua ${report.failed} dòng lỗi?`)) return;
            void run(true);
          }}>{report?.success ? 'Nhập ' + report.success + ' bài' : 'Xác nhận import'}</button>
        </>}
      </footer>
  </RapidDrawer>;
}
