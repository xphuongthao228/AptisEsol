import type { Question, Test } from '../types';

export type MockSkill = 'FULL' | 'LISTENING' | 'SPEAKING' | 'WRITING' | 'READING' | 'GRAMMAR';

export function normalizeExamSkill(value?: string): Exclude<MockSkill, 'FULL'> | null {
  const normalized = removeVietnameseMarks(String(value ?? '')).toUpperCase();
  if (normalized.includes('LISTENING') || normalized.includes('NGHE')) return 'LISTENING';
  if (normalized.includes('SPEAKING') || normalized.includes('NOI')) return 'SPEAKING';
  if (normalized.includes('READING') || normalized.includes('DOC')) return 'READING';
  if (normalized.includes('WRITING') || normalized.includes('VIET')) return 'WRITING';
  if (normalized.includes('GRAMMAR') || normalized.includes('NGU PHAP')) return 'GRAMMAR';
  return null;
}

export function removeVietnameseMarks(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
}

export function questionToMockData(question: Question, skill: MockSkill) {
  const metadata: Record<string, unknown> = { skill };
  if (question.topic?.trim()) metadata.topic = question.topic;
  if (question.audioUrl?.trim()) metadata.audioUrl = question.audioUrl;
  if (question.scriptText?.trim()) metadata.scriptText = question.scriptText;
  if (question.explanation?.trim()) metadata.explanation = question.explanation;
  if (question.answers?.length) metadata.answers = question.answers;

  try {
    const parsed = JSON.parse(question.content);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? { ...parsed, ...metadata }
      : { ...metadata, prompt: String(parsed ?? question.content) };
  } catch {
    return {
      ...metadata,
      prompt: question.content
    };
  }
}

export const randomMockPartQuota: Partial<Record<Exclude<MockSkill, 'FULL'>, Record<number, number>>> = {
  SPEAKING: { 1: 1, 2: 1, 3: 1, 4: 1 },
  LISTENING: { 1: 13, 2: 1, 3: 1, 4: 2 },
  READING: { 1: 5, 2: 2, 3: 1, 4: 1 },
  WRITING: { 1: 1 },
  GRAMMAR: { 1: 30 }
};

export function isPracticeSourceTest(test: Test) {
  return test.status === 'PUBLISHED' && (test.mode ?? 'PRACTICE') !== 'EXAM' && (test.questionCount ?? 0) > 0;
}


function mockPartSearchText(value: string) {
  return removeVietnameseMarks(value)
    .replace(/[_/.-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function parseMockPartNumber(value: string) {
  const match = mockPartSearchText(value).match(/\b(?:part|phan|p|set)\s*([1-5])\b/);
  return match ? Number(match[1]) : null;
}

export function questionBelongsToRandomPart(question: Question, skill: Exclude<MockSkill, 'FULL'>, part: number, test?: Test) {
  const data = questionToMockData(question, skill);
  const template = String((data as Record<string, unknown>).template ?? '').toUpperCase();
  const rawPart = String((data as Record<string, unknown>).part ?? '').trim();
  const parsedPart = rawPart ? Number(rawPart.replace(/\D+/g, '')) : NaN;
  if (Number.isFinite(parsedPart) && parsedPart === part) return true;

  if (skill === 'LISTENING') {
    const variant = String((data as Record<string, unknown>).variant ?? '').toUpperCase();
    const type = String((data as Record<string, unknown>).type ?? '').toUpperCase();
    if (part === 2 && (template === 'LISTENING_PEOPLE_MATCH' || type === 'LISTENING_PART2')) return true;
    if (part === 3 && (template === 'LISTENING_OPINION_MATCH' || type === 'LISTENING_PART3')) return true;
    if (part === 4 && (type === 'LISTENING_PART4' || (template === 'LISTENING_AUDIO_MC' && variant !== 'PART1'))) return true;
    if (part === 1 && template === 'LISTENING_AUDIO_MC' && variant === 'PART1') return true;
  }

  if (skill === 'READING') {
    const testPart = parseMockPartNumber(`${test?.title ?? ''} ${test?.description ?? ''}`);
    if (testPart !== null) return testPart === part;
    if (part === 1 && template === 'READING_GAP_FILL') return true;
    if (part === 2 && template === 'READING_SENTENCE_ORDER') return true;
    if (part === 3 && template === 'READING_FORUM_MATCH') return true;
    if (part === 4 && template === 'READING_HEADING_MATCH') return true;
    return false;
  }

  if (skill === 'GRAMMAR') return true;

  return new RegExp(`\\b(part|phan|p|set)\\s*${part}\\b|\\b${part}\\s*(/|-)`, 'i')
    .test(mockPartSearchText([test?.title, test?.description, question.topic, question.content, question.explanation].join(' ')));
}


export function randomMockDuration(skill: Exclude<MockSkill, 'FULL'>) {
  if (skill === 'SPEAKING') return 12;
  if (skill === 'LISTENING') return 40;
  if (skill === 'READING') return 35;
  if (skill === 'WRITING') return 50;
  return 25;
}

