export type RoleName = 'ADMIN' | 'STUDENT';
export type SkillType = 'LISTENING' | 'SPEAKING' | 'READING' | 'WRITING' | 'GRAMMAR';
export type QuestionType = 'SINGLE_CHOICE' | 'MULTIPLE_CHOICE' | 'TEXT' | 'AUDIO' | 'SPEAKING';
export type TestMode = 'PRACTICE' | 'EXAM';
export type LessonResourceType = 'TIP' | 'VIDEO' | 'DOCUMENT';
export type AiScoringUsageType = 'WRITING' | 'SPEAKING' | 'SPEAKING_FULL_TEST' | 'SPEAKING_PART4_SAMPLE' | 'LINGO_CHAT';

export interface ApiResponse<T> {
  success: boolean;
  message: string;
  data: T;
  errors: unknown;
  timestamp: string;
}

export interface User {
  id: number;
  email: string;
  fullName: string;
  roles: RoleName[];
  enabled: boolean;
  proExpiresAt: string | null;
  accessExpiresAt: string | null;
  lastSeenAt: string | null;
  createdAt: string;
  avatarUrl: string | null;
}

export interface AiScoringUsage {
  id: number;
  userId: number;
  fullName: string;
  email: string;
  usageType: AiScoringUsageType;
  usageDate: string;
  usageCount: number;
  updatedAt: string;
}

export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  user: User;
}

export interface OtpResponse {
  emailSent: boolean;
  devOtp: string | null;
}

export interface HeartbeatResponse {
  visitorId: string;
  onlineCount: number;
  user: User | null;
}

export interface Skill {
  id: number;
  type: SkillType;
  name: string;
  description: string;
}

export interface Lesson {
  id: number;
  skill: SkillType;
  title: string;
  summary: string;
  content: string;
  status: string;
  updatedAt: string;
  resourceType: LessonResourceType;
  resourceUrl: string | null;
  partLabel: string | null;
}

export interface Test {
  id: number;
  skillId: number;
  skillName: string;
  title: string;
  description: string;
  durationMinutes: number;
  status: string;
  mode: TestMode;
  featured: boolean;
  fireLevel?: number;
  questionCount: number;
}

export interface Answer {
  id: number;
  content: string;
  correct: boolean;
  sortOrder: number;
}

export interface Question {
  draft?: boolean;
  id: number;
  testId: number;
  type: QuestionType;
  content: string;
  topic: string;
  audioUrl: string;
  scriptText: string;
  explanation: string;
  points: number;
  sortOrder: number;
  featured: boolean;
  fireLevel?: number;
  answers: Answer[];
}

export interface Submission {
  id: number;
  testId: number;
  testTitle: string;
  skillName: string;
  totalScore: number;
  maxScore: number;
  createdAt: string;
  answers: SubmissionAnswer[];
}

export interface SubmissionAnswer {
  id: number;
  questionId: number;
  questionNumber: number;
  questionContent: string;
  topic: string | null;
  selectedAnswer: string | null;
  textAnswer: string | null;
  correctAnswer: string | null;
  correct: boolean;
  score: number;
  explanation: string | null;
}

export interface MockTestResult {
  id: number;
  mockTestId: string;
  title: string;
  skill: string;
  score: number;
  maxScore: number;
  cefrLevel: string | null;
  resultJson: string;
  createdAt: string;
}

export interface LeaderboardRow {
  rank: number;
  userId: number;
  fullName: string;
  score: number;
  correctAnswers: number;
  submissions: number;
  latestSubmissionAt: string | null;
}

export interface LeaderboardSettings {
  examDate: string | null;
  examAt: string | null;
}

export type StudentTheme = 'light' | 'dark' | 'auto';
export type StudentSkin = 'default' | 'halloween' | 'mid_autumn' | 'tet';

export interface UiSettings {
  studentTheme: StudentTheme;
  studentSkin: StudentSkin;
}

export interface Progress {
  skillId: number;
  skillName: string;
  completedTests: number;
  bestScore: number;
}

export type PaymentStatus = 'PENDING' | 'PAID' | 'FAILED';

export interface PaymentOrder {
  id: number;
  userEmail: string;
  fullName: string;
  packageLabel: string;
  days: number;
  amount: number;
  paymentCode: string;
  status: PaymentStatus;
  bankId: string;
  accountNo: string;
  accountName: string;
  qrUrl: string;
  createdAt: string;
  paidAt: string | null;
}

export interface RevenueSummary {
  totalRevenue: number;
  thisMonthRevenue: number;
  transactions: number;
  customers: number;
}

export interface SubscriptionResponse {
  active: boolean;
  proActive: boolean;
  expiresAt: string | null;
  daysLeft: number;
}

export type NotificationAudience = 'ALL' | 'STUDENT' | 'PAID_STUDENT' | 'ADMIN';
export type NotificationLevel = 'INFO' | 'SUCCESS' | 'WARNING' | 'DANGER';

export interface AppNotification {
  id: number;
  title: string;
  message: string;
  audience: NotificationAudience;
  level: NotificationLevel;
  active: boolean;
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
}

