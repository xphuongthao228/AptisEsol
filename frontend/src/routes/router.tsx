import { lazy } from 'react';
import { rapidKeysEnabled } from '../features';
import { createBrowserRouter, Link, Navigate } from 'react-router-dom';
import { AppLayout } from '../layouts/AppLayout';
import { RouteError } from './RouteError';
const Vocabulary = lazy(() => import('../pages/student/Vocabulary').then(m => ({ default: m.Vocabulary })));
const AdminVocabulary = lazy(() => import('../pages/admin/AdminVocabulary').then(m => ({ default: m.AdminVocabulary })));
const Blog = lazy(() => import('../pages/student/Blog').then(m => ({ default: m.Blog })));
const BlogDetail = lazy(() => import('../pages/student/Blog').then(m => ({ default: m.BlogDetail })));
const LegacyBlogRedirect = lazy(() => import('../pages/student/Blog').then(m => ({ default: m.LegacyBlogRedirect })));
const ForgotPassword = lazy(() => import('../pages/auth/ForgotPassword').then((module) => ({ default: module.ForgotPassword })));
const Login = lazy(() => import('../pages/auth/Login').then((module) => ({ default: module.Login })));
const Register = lazy(() => import('../pages/auth/Register').then((module) => ({ default: module.Register })));
const VerifyEmail = lazy(() => import('../pages/auth/VerifyEmail').then((module) => ({ default: module.VerifyEmail })));
const OAuth2Callback = lazy(() => import('../pages/auth/OAuth2Callback').then((module) => ({ default: module.OAuth2Callback })));
const CombineSpeaking = lazy(() => import('../pages/student/CombineSpeaking').then((module) => ({ default: module.CombineSpeaking })));
const AdminAppearance = lazy(() => import('../pages/admin/AdminAppearance').then((module) => ({ default: module.AdminAppearance })));
const AdminAiUsage = lazy(() => import('../pages/admin/AdminAiUsage').then((module) => ({ default: module.AdminAiUsage })));
const AdminContent = lazy(() => import('../pages/admin/AdminContent').then((module) => ({ default: module.AdminContent })));
const AdminDashboard = lazy(() => import('../pages/admin/AdminDashboard').then((module) => ({ default: module.AdminDashboard })));
const AdminVideos = lazy(() => import('../pages/admin/AdminVideos'));
const AdminLessons = lazy(() => import('../pages/admin/AdminLessons').then((module) => ({ default: module.AdminLessons })));
const AdminMedia = lazy(() => import('../pages/admin/AdminMedia').then((module) => ({ default: module.AdminMedia })));
const AdminLearningMaterials = lazy(() => import('../pages/admin/AdminLearningMaterials').then((module) => ({ default: module.AdminLearningMaterials })));
const AdminMockTests = lazy(() => import('../pages/admin/AdminMockTests').then((module) => ({ default: module.AdminMockTests })));
const AdminNotifications = lazy(() => import('../pages/admin/AdminNotifications').then((module) => ({ default: module.AdminNotifications })));
const AdminPredictions = lazy(() => import('../pages/admin/AdminPredictions').then((module) => ({ default: module.AdminPredictions })));
const AdminRapidKeys = lazy(() => import('../pages/rapid/AdminRapidKeys').then((module) => ({ default: module.AdminRapidKeys })));
const AdminDiscounts = lazy(() => import('../pages/admin/AdminDiscounts').then(module => ({default:module.AdminDiscounts})));
const AdminRevenue = lazy(() => import('../pages/admin/AdminRevenue').then((module) => ({ default: module.AdminRevenue })));
const AdminWithdrawals = lazy(() => import('../pages/admin/AdminWithdrawals').then((module) => ({ default: module.AdminWithdrawals })));
const AdminUsers = lazy(() => import('../pages/admin/AdminUsers').then((module) => ({ default: module.AdminUsers })));
const AdminWritingBank = lazy(() => import('../pages/admin/AdminWritingBank').then((module) => ({ default: module.AdminWritingBank })));
const Dashboard = lazy(() => import('../pages/student/Dashboard').then((module) => ({ default: module.Dashboard })));
const AiPracticeDashboard = lazy(() => import('../pages/student/AiPracticeDashboard').then((module) => ({ default: module.AiPracticeDashboard })));
const Contact = lazy(() => import('../pages/student/Contact').then((module) => ({ default: module.Contact })));
const ExamServices = lazy(() => import('../pages/student/ExamServices').then((module) => ({ default: module.ExamServices })));
const ExamStrategy = lazy(() => import('../pages/student/ExamStrategy').then((module) => ({ default: module.ExamStrategy })));
const Donate = lazy(() => import('../pages/student/Donate').then((module) => ({ default: module.Donate })));
const ExamHistory = lazy(() => import('../pages/student/ExamHistory').then((module) => ({ default: module.ExamHistory })));
const Leaderboard = lazy(() => import('../pages/student/Leaderboard').then((module) => ({ default: module.Leaderboard })));
const VideoLessons = lazy(() => import('../pages/student/VideoLessons'));
const Lessons = lazy(() => import('../pages/student/Lessons').then((module) => ({ default: module.Lessons })));
const MockTests = lazy(() => import('../pages/student/MockTests').then((module) => ({ default: module.MockTests })));
const PracticeRunner = lazy(() => import('../pages/student/PracticeRunner').then((module) => ({ default: module.PracticeRunner })));
const Predictions = lazy(() => import('../pages/student/Predictions').then((module) => ({ default: module.Predictions })));
const StudentRapidKeys = lazy(() => import('../pages/rapid/StudentRapidKeys').then((module) => ({ default: module.StudentRapidKeys })));
const StudentRapidLesson = lazy(() => import('../pages/rapid/StudentRapidKeys').then((module) => ({ default: module.StudentRapidLesson })));
const Renewal = lazy(() => import('../pages/student/Renewal').then((module) => ({ default: module.Renewal })));
const Referral = lazy(() => import('../pages/student/Referral').then((module) => ({ default: module.Referral })));
const Settings = lazy(() => import('../pages/student/Settings').then((module) => ({ default: module.Settings })));
const WritingBank = lazy(() => import('../pages/student/WritingBank').then((module) => ({ default: module.WritingBank })));
const SpeakingBank = lazy(() => import('../pages/student/SpeakingBank').then((module) => ({ default: module.SpeakingBank })));
const SkillPartQuestions = lazy(() => import('../pages/student/Tests').then((module) => ({ default: module.SkillPartQuestions })));
const SkillQuestionParts = lazy(() => import('../pages/student/Tests').then((module) => ({ default: module.SkillQuestionParts })));
const TestPartMenu = lazy(() => import('../pages/student/Tests').then((module) => ({ default: module.TestPartMenu })));
import { ProtectedRoute } from './ProtectedRoute';
import { SubscriptionGate } from './SubscriptionGate';

export const router = createBrowserRouter([
  { path: '*', element: <main className="min-h-screen grid place-content-center gap-5 p-8 text-center"><h1 className="text-3xl font-bold">404 â€” Không tìm thấy trang</h1><p>Đường dẫn này không tồn tại hoặc đã được thay đổi.</p><Link to="/" className="btn-primary">Về trang chủ</Link></main> },
  { path: '/', element: <AppLayout />, errorElement: <RouteError />, children: [
    { index: true, element: <Dashboard /> },
    { path: 'learning-materials', element: <Blog /> },
    { path: 'blog', element: <Navigate to="/learning-materials" replace /> },
    { path: 'blog/:id', element: <LegacyBlogRedirect /> },
    { path: 'learning-materials/:id', element: <BlogDetail /> },
    { path: 'leaderboard', element: <Leaderboard /> }
  ] },
  { path: '/login', element: <Login /> },
  { path: '/forgot-password', element: <ForgotPassword /> },
  { path: '/register', element: <Register /> },
  { path: '/verify-email', element: <VerifyEmail /> },
  { path: '/oauth2/callback', element: <OAuth2Callback /> },
  { path: '/app', element: <AppLayout />, errorElement: <RouteError />, children: [
    { index: true, element: <Navigate to="/" replace /> },
    { path: 'ai-practice', element: <AiPracticeDashboard /> },
    { path: 'lessons', element: <Lessons /> },
    { path: 'video-lessons', element: <VideoLessons /> },
    { path: 'exam-strategy', element: <ExamStrategy /> },
    { path: 'leaderboard', element: <Leaderboard /> },
    { path: 'lessons/:skillType', element: <Lessons /> },
    { path: 'lessons/:skillType/:tipSlug', element: <Lessons /> },
    { path: 'tests', element: <Navigate to="/app/tests/parts" replace /> },
    { path: 'mock-tests', element: <MockTests /> },
    { path: 'vocabulary', element: <Vocabulary /> },
    { path: 'writing-bank', element: <SubscriptionGate requirePro><WritingBank /></SubscriptionGate> },
    { path: 'speaking-bank', element: <SubscriptionGate requirePro><SpeakingBank /></SubscriptionGate> },
    { path: 'combine-speaking', element: <CombineSpeaking /> },
    { path: 'history', element: <ProtectedRoute role="STUDENT" />, children: [
      { index: true, element: <ExamHistory /> }
    ] },
    { path: 'exams', element: <Navigate to="/app/mock-tests" replace /> },
    {
      path: 'predictions',
      element: (
        <SubscriptionGate
          requirePro
          proTitle="Cần nâng cấp để xem Key Dự Đoán"
          proDescription="Key Dự Đoán cập nhật hằng ngày dành cho tài khoản Pro. Nâng cấp để xem nội dung mới nhất."
        >
          <Predictions />
        </SubscriptionGate>
      )
    },
    ...(rapidKeysEnabled ? [{
      path: 'rapid-keys',
      element: (
        <SubscriptionGate
          requirePro
          proTitle="Cần nâng cấp để luyện Key cấp tốc"
          proDescription="Luyện Key cấp tốc dành cho tài khoản Pro còn hạn."
        >
          <StudentRapidKeys />
        </SubscriptionGate>
      )
    },
    { path: 'rapid-keys/legacy', element: <SubscriptionGate requirePro><Predictions key="rapid-keys" rapidKey /></SubscriptionGate> },
    { path: 'rapid-keys/:id', element: <SubscriptionGate requirePro><StudentRapidLesson /></SubscriptionGate> },
    ] : [{ path: 'rapid-keys/*', element: <Navigate to="/" replace /> }]),
    { path: 'renewal', element: <Renewal /> },
    { path: 'referral', element: <ProtectedRoute role="STUDENT" />, children: [
      { index: true, element: <Referral /> }
    ] },
    { path: 'donate', element: <Donate /> },
    { path: 'contact', element: <Contact /> },
    { path: 'exam-services', element: <ExamServices /> },
    {
      element: <ProtectedRoute role="STUDENT" />,
      children: [
        {
          path: 'tests/questions/:skillType',
          element: (
            <SubscriptionGate
              requirePro
              proTitle="Cần nâng cấp để luyện theo part"
              proDescription="Luyện đề theo part là tính năng Pro. Nâng cấp tài khoản để mở khóa và luyện đầy đủ từng kỹ năng."
            >
              <SkillQuestionParts />
            </SubscriptionGate>
          )
        },
        {
          path: 'tests/questions/:skillType/part/:part',
          element: (
            <SubscriptionGate
              requirePro
              proTitle="Cần nâng cấp để luyện theo part"
              proDescription="Luyện đề theo part là tính năng Pro. Nâng cấp tài khoản để mở khóa và luyện đầy đủ từng kỹ năng."
            >
              <SkillPartQuestions />
            </SubscriptionGate>
          )
        },
        {
          path: 'tests/parts',
          element: (
            <SubscriptionGate
              requirePro
              proTitle="Cần nâng cấp để luyện theo part"
              proDescription="Luyện đề theo part là tính năng Pro. Nâng cấp tài khoản để mở khóa và luyện đầy đủ từng kỹ năng."
            >
              <TestPartMenu />
            </SubscriptionGate>
          )
        },
        { path: 'tests/sets', element: <Navigate to="/app/mock-tests" replace /> },
        { path: 'tests/sets/:skillType', element: <Navigate to="/app/mock-tests" replace /> },
        { path: 'exams/:id', element: <Navigate to="/app/mock-tests" replace /> },
        { path: 'tests/:id', element: <SubscriptionGate requirePro><PracticeRunner /></SubscriptionGate> },
        { path: 'settings', element: <Settings /> }
      ]
    }
  ] },
  {
    element: <ProtectedRoute role="ADMIN" />,
    children: [{ path: '/admin', element: <AppLayout />, errorElement: <RouteError />, children: [
      { index: true, element: <AdminDashboard /> },
      { path: 'users', element: <AdminUsers /> },
      { path: 'content', element: <AdminContent /> },
      { path: 'lessons', element: <AdminLessons /> },
      { path: 'videos', element: <AdminVideos /> },
      { path: 'blog', element: <Navigate to="/admin/learning-materials" replace /> },
      { path: 'learning-materials', element: <AdminLearningMaterials /> },
      { path: 'mock-tests', element: <AdminMockTests /> },
      { path: 'vocabulary', element: <AdminVocabulary /> },
      { path: 'leaderboard', element: <Leaderboard /> },
      { path: 'predictions', element: <AdminPredictions /> },
      ...(rapidKeysEnabled ? [
        { path: 'rapid-keys', element: <AdminRapidKeys /> },
        { path: 'rapid-keys/legacy', element: <AdminPredictions key="rapid-keys" rapidKey /> },
      ] : [{ path: 'rapid-keys/*', element: <Navigate to="/admin" replace /> }]),
      { path: 'revenue', element: <AdminRevenue /> },
      { path: 'withdrawals', element: <AdminWithdrawals /> },
      { path: 'discounts', element: <AdminDiscounts /> },
      { path: 'ai-usage', element: <AdminAiUsage /> },
      { path: 'writing-bank', element: <AdminWritingBank /> },
      { path: 'speaking-bank', element: <AdminWritingBank key="speaking" skill="speaking" /> },
      { path: 'notifications', element: <AdminNotifications /> },
      { path: 'appearance', element: <AdminAppearance /> },
      { path: 'media', element: <AdminMedia /> }
    ] }]
  }
]);

