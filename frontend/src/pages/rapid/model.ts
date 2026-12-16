export const rapidApi = '/rapid-keys/lessons';
export const rapidAdminApi = rapidApi + '/admin';
export const skills = ['READING', 'LISTENING'] as const;
export const parts = [1, 2, 3, 4];
export type RapidSkill = typeof skills[number];
export const skillNames: Record<RapidSkill, string> = { READING: 'Reading', LISTENING: 'Listening' };
export const statuses = { DRAFT: 'Bản nháp', PUBLISHED: 'Đã xuất bản', HIDDEN: 'Đang ẩn', NEEDS_UPDATE: 'Cần cập nhật' };
export const priorities = { HIGH: '🔥🔥🔥 Mức 3', MEDIUM: '🔥🔥 Mức 2', LOW: '🔥 Mức 1', NONE: 'Không đánh dấu' };
export const partNames: Record<RapidSkill, string[]> = {
  READING: ['Điền từ', 'Sắp xếp câu', 'Ghép nhân vật', 'Ghép tiêu đề'],
  LISTENING: ['Trắc nghiệm', 'Ghép người nói', 'Ghép quan điểm', 'Nghe theo chủ đề'],
};
export type Status = keyof typeof statuses;
export type Priority = keyof typeof priorities;
export type Filters = { skill?: RapidSkill; part?: number; status?: Status; priority?: Priority; complete?: boolean;
  query?: string; updatedFrom?: string; updatedTo?: string; trash?: boolean };
export type Selection = { ids: number[] } | { filters: Filters };
export type Row = { id: number; revision: number; skill: RapidSkill; part: number; title: string; status: Status;
  priority: Priority; displayOrder: number; complete: boolean; examVersion: string; questionCount: number;
  updatedAt: string; deleted: boolean };
export type Stats = { lessons: number; questions: number; published: number; hidden: number; incomplete: number };
export type Listing = { rows: Row[]; total: number; stats: Stats };
export type Option = { id: string; text: string; key?: string; translation?: string; highlight?: string };
export type Prompt = { id: string; sourceId?: number; kind: 'ORDER' | 'CHOICE'; text: string; options: Option[];
  correctIds: string[]; keyEn?: string; keyVi?: string; translation?: string; evidence?: string; explanation?: string;
  mnemonic?: string; paragraphKey?: string; headingKey?: string; summary?: string; audioUrl?: string; imageUrl?: string;
  transcript?: string; transcriptTranslation?: string; highlight?: string };
export type Group = { title?: string; text?: string; summary?: string; key?: string; mnemonic?: string };
export type RapidDocument = { questions: Prompt[]; titleVi?: string; examVersion?: string; identifier?: string;
  audioUrl?: string; imageUrl?: string; instructions?: string; transcript?: string; transcriptTranslation?: string;
  keyEn?: string; keyVi?: string; mnemonic?: string; summary?: string; translation?: string; explanation?: string;
  shuffleQuestions?: boolean; shuffleOptions?: boolean; groups?: Record<string, Group> };
export type Lesson = { row: Row; document: RapidDocument };
export type Draft = Pick<Row, 'skill' | 'part' | 'title' | 'status' | 'priority' | 'displayOrder' | 'complete'> & {
  revision?: number; document: RapidDocument };
export type Progress = Record<string, boolean>;
export type Grade = { correct: boolean; progress: Progress };
export type StudyMode = 'study' | 'review' | 'quiz';
export const modes: Record<StudyMode, string> = { study: 'Học Key', review: 'Ôn nhanh', quiz: 'Kiểm tra Key' };
export const makeId = () => crypto.randomUUID?.() ?? 'key-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);

export function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Có lỗi xảy ra. Vui lòng thử lại.';
}

export function downloadCsv(text: string, name: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function mediaUrl(value?: string) {
  if (!value) return undefined;
  if (value.startsWith('/') && !value.startsWith('//') && !value.includes('\\')) return value;
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' || url.protocol === 'http:') return value;
  } catch { /* Incomplete URL in the editor. */ }
  return undefined;
}

export function shuffled<T>(items: T[]) {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index--) {
    const swap = Math.floor(Math.random() * (index + 1));
    [result[index], result[swap]] = [result[swap], result[index]];
  }
  return result;
}
