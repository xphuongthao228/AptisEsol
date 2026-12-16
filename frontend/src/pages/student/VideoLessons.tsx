import { ArrowRight, CheckCircle2, GraduationCap, Lock, MessageCircle, Play, PlayCircle } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api, unwrap } from '../../api/client';
import { useApi } from '../../hooks/useApi';
import { useAuthStore } from '../../store/authStore';
import type { Lesson, SubscriptionResponse } from '../../types';
import { userHasRole } from '../../utils/roles';
import './video-lessons.css';

export default function VideoLessons() {
  const user = useAuthStore((state) => state.user);
  const { data, loading, error, reload } = useApi(() => unwrap<Lesson[]>(api.get('/lessons')));
  const { data: subscription, loading: checkingAccess } = useApi(
    () => user ? unwrap<SubscriptionResponse>(api.get('/payments/subscription/me')).catch(() => null) : Promise.resolve(null),
    [user?.id, user?.proExpiresAt]
  );
  const lessons = (data ?? []).filter((lesson) => lesson.status === 'PUBLISHED' && lesson.resourceType === 'VIDEO');
  const [lessonId, setLessonId] = useState<number | null>(null);
  const index = Math.max(0, lessons.findIndex((lesson) => lesson.id === lessonId));
  const selected = lessons[index];
  const hasAccess = userHasRole(user, 'ADMIN') || subscription?.proActive === true;

  return (
    <section className="video-course">
      <h1 className="sr-only">Bài giảng video</h1>
      <div className="video-course-groups" aria-label="Nhóm bài giảng">
        <strong>Aptis <span>{lessons.length}</span></strong>
      </div>
      {loading ? <p role="status">Đang tải bài giảng…</p> : error ? (
        <p>Chưa tải được bài giảng. <button type="button" onClick={reload}>Thử lại</button></p>
      ) : selected ? (
        <CourseWorkspace
          key={user?.id ?? 'guest'} lessons={lessons} index={index}
          selected={selected} select={setLessonId} hasAccess={hasAccess} checkingAccess={Boolean(user) && checkingAccess}
          storageKey={`aptis-video-completed:${user?.id ?? 'guest'}`}
        />
      ) : <p>Chưa có bài giảng Aptis.</p>}
    </section>
  );
}

function CourseWorkspace({ lessons, index, selected, select, hasAccess, checkingAccess, storageKey }: {
  lessons: Lesson[];
  index: number;
  selected: Lesson;
  select: (id: number) => void;
  hasAccess: boolean;
  checkingAccess: boolean;
  storageKey: string;
}) {
  const [completed, setCompleted] = useState<number[]>(() => {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '[]');
      return Array.isArray(saved) ? saved.filter((id): id is number => Number.isSafeInteger(id)) : [];
    } catch {
      return [];
    }
  });
  const count = lessons.filter((lesson) => completed.includes(lesson.id)).length;
  const isComplete = completed.includes(selected.id);
  const next = lessons[index + 1];

  function toggleCompleted() {
    const updated = isComplete ? completed.filter((id) => id !== selected.id) : [...completed, selected.id];
    setCompleted(updated);
    try {
      localStorage.setItem(storageKey, JSON.stringify(updated));
    } catch {
      // Keep progress available in the current session when browser storage is unavailable.
    }
  }

  return (
    <div className="video-course-grid">
      <div className="video-course-main">
        <div className="video-course-player">
          {checkingAccess && !hasAccess ? <p role="status">Đang kiểm tra quyền xem…</p> : hasAccess ? (
            <LessonPlayer key={selected.id} lesson={selected} />
          ) : (
            <>
              <div className="video-course-placeholder" aria-hidden="true">
                <strong>{selected.title}</strong><span /><span /><span />
              </div>
              <div className="video-course-lock">
                <span className="video-course-lock-icon"><Lock size={19} /></span>
                <p className="video-course-kicker">Nội dung nâng cấp</p>
                <h2>{selected.title}</h2>
                <p>Mở gói Aptis Pro để xem bài này và toàn bộ bài giảng.</p>
                <Link className="video-course-button secondary" to="/leaderboard"><GraduationCap size={17} /> Xem kết quả học viên</Link>
                <Link className="video-course-button" to="/app/renewal">Xem gói Pro <ArrowRight size={17} /></Link>
              </div>
            </>
          )}
        </div>
        <div className="video-course-details">
          <div>
            <p className="video-course-kicker">Bài {index + 1}/{lessons.length} · Aptis</p>
            <h2>{selected.title}</h2>
          </div>
          <div className="video-course-actions">
            <Link to="/app/contact" className="video-course-button secondary"><MessageCircle size={17} /> Nhắn admin</Link>
            {hasAccess && <button type="button" className="video-course-button secondary" aria-pressed={isComplete} onClick={toggleCompleted}><CheckCircle2 size={17} /> {isComplete ? 'Đã hoàn thành' : 'Đánh dấu đã học'}</button>}
            {next && <button type="button" className="video-course-button" onClick={() => select(next.id)}>Bài tiếp theo <ArrowRight size={17} /></button>}
          </div>
        </div>
      </div>
      <aside className="video-course-list" aria-label="Danh sách bài">
        <div className="video-course-list-heading">
          <h2>Danh sách bài</h2>
          <p>Aptis · {lessons.length} bài</p>
        </div>
        <div className="video-course-progress">
          <div><span>Tiến độ</span><span><strong>{count}</strong>/{lessons.length} hoàn thành</span></div>
          <progress aria-label="Tiến độ học" value={count} max={lessons.length} />
        </div>
        {!hasAccess && !checkingAccess && (
          <div className="video-course-upgrade">
            <div><Lock size={19} /><div><strong>Mở khóa trọn bộ bài giảng</strong><p>{lessons.length} bài cần Aptis Pro</p></div></div>
            <Link className="video-course-button" to="/app/renewal">Xem gói Pro <ArrowRight size={16} /></Link>
          </div>
        )}
        <ol className="video-course-items">
          {lessons.map((lesson) => {
            const LessonIcon = !hasAccess ? Lock : completed.includes(lesson.id) ? CheckCircle2 : PlayCircle;
            return (
              <li key={lesson.id}>
                <button type="button" aria-current={selected.id === lesson.id ? 'true' : undefined} onClick={() => select(lesson.id)}>
                  <span className="video-course-item-icon"><LessonIcon size={18} /></span>
                  <span>
                    <strong>{lesson.title}</strong>
                    {!hasAccess && !checkingAccess && <small className="video-course-badge">Nâng cấp</small>}
                    <small>{[lesson.skill, lesson.partLabel].filter(Boolean).join(' · ')}</small>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </aside>
    </div>
  );
}

function LessonPlayer({ lesson }: { lesson: Lesson }) {
  const [started, setStarted] = useState(false);
  const { data, loading, error, reload } = useApi(() => unwrap<Lesson>(api.get(`/lessons/${lesson.id}`)), [lesson.id]);
  if (loading) return <p role="status">Đang tải video…</p>;
  if (error) return <p>Chưa mở được video. <button type="button" onClick={reload}>Thử lại</button></p>;
  const url = parseVideoUrl(data?.resourceUrl);
  if (!url) return <p>{data?.summary || 'Bài giảng này chưa có đường dẫn video.'}</p>;

  const embed = getEmbedUrl(url);
  const youtube = embed?.startsWith('https://www.youtube-nocookie.com/');
  if (youtube && !started) {
    return (
      <button type="button" className="video-course-cover" onClick={() => setStarted(true)}>
        <span>Aptis Lingo</span>
        <strong>{lesson.title}</strong>
        <small>{[lesson.skill, lesson.partLabel].filter(Boolean).join(' · ')}</small>
        <b><Play size={18} fill="currentColor" /> Phát bài giảng</b>
      </button>
    );
  }
  return (
    <div className="video-course-playback">
      {embed ? <iframe title={lesson.title} src={youtube ? `${embed}?autoplay=1&playsinline=1&rel=0` : embed} allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen /> :
        /\.(mp4|webm|ogv|m4v)$/i.test(url.pathname) ? <video controls preload="metadata" playsInline src={url.href} aria-label={lesson.title} /> :
        <a href={url.href} target="_blank" rel="noreferrer" className="video-course-button">Mở video trong tab mới <ArrowRight size={16} /></a>}
    </div>
  );
}

function parseVideoUrl(value?: string | null) {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`);
    return url.protocol === 'https:' ? url : null;
  } catch {
    return null;
  }
}

function getEmbedUrl(url: URL) {
  const [, kind, segment, fileId] = url.pathname.split('/');
  if (['youtu.be', 'youtube.com', 'www.youtube.com', 'm.youtube.com', 'www.youtube-nocookie.com'].includes(url.hostname)) {
    const id = url.hostname === 'youtu.be' ? kind : url.searchParams.get('v') || segment;
    if (id && /^[\w-]{11}$/.test(id)) return `https://www.youtube-nocookie.com/embed/${id}`;
  }
  if (url.hostname === 'drive.google.com') {
    const id = kind === 'file' && segment === 'd' ? fileId : url.searchParams.get('id');
    if (id && /^[\w-]+$/.test(id)) return `https://drive.google.com/file/d/${id}/preview`;
  }
  if (['vimeo.com', 'player.vimeo.com'].includes(url.hostname)) {
    const id = kind === 'video' ? segment : kind;
    if (id && /^\d+$/.test(id)) return `https://player.vimeo.com/video/${id}`;
  }
  return null;
}
