import {
  Bell,
  BookOpen,
  Bot,
  CalendarPlus,
  ChevronDown,
  Clock3,
  Crown,
  DollarSign,
  FileCheck,
  FileSearch,
  GraduationCap,
  LayoutDashboard,
  Lightbulb,
  LogIn,
  LogOut,
  Mail,
  Menu,
  Mic,
  Moon,
  Palette,
  PenLine,
  PlayCircle,
  Settings,
  Shield,
  Sun,
  Trophy,
  Upload,
  Users,
  UserRound,
  UserPlus,
  X,
  Zap,
  type LucideIcon
} from 'lucide-react';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { rapidKeysEnabled } from '../features';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { api, publicApi, unwrap } from '../api/client';
import { NotificationDialog } from '../components/NotificationDialog';
import { FloatingRobot } from '../components/FloatingRobot';
import { SEO, getSeoByPath } from '../components/SEO';
import { communityInviteDismissedKey } from '../utils/community';
import { useAuthStore } from '../store/authStore';
import type { AppNotification, SubscriptionResponse, UiSettings, User } from '../types';
import { applyStudentSkin, getStoredStudentSkin, STUDENT_SKIN_KEY, UI_SETTINGS_UPDATED_EVENT, type StudentSkin } from '../utils/theme';
import { userHasRole } from '../utils/roles';
import { getStoredTheme, setStudentTheme, THEME_UPDATED_EVENT } from '../utils/theme';

type LayoutLink = {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
};

const pricingLink: LayoutLink = { to: '/app/renewal', label: 'Bảng giá', icon: CalendarPlus };

const studentLinks: LayoutLink[] = [
  { to: '/app/tests/parts', label: 'Luyện tập theo part', icon: BookOpen },
  ...(rapidKeysEnabled ? [{ to: '/app/rapid-keys', label: 'Luyện Key cấp tốc', icon: Zap }] : []),
  { to: '/app/mock-tests', label: 'Thi thử', icon: FileCheck },
  { to: '/app/history', label: 'Lịch sử', icon: Clock3 },
  { to: '/app/lessons', label: 'Tài liệu', icon: Lightbulb },
  { to: '/app/video-lessons', label: 'Bài giảng video', icon: PlayCircle },
  { to: '/app/predictions', label: 'Đề Key Dự Đoán', icon: FileSearch }
];

const studentMoreLinks: LayoutLink[] = [
  { to: '/leaderboard', label: 'Bảng xếp hạng', icon: Trophy },
  { to: '/app/exam-services', label: 'Đăng ký thi & Tra điểm', icon: CalendarPlus },
  { to: '/app/vocabulary', label: 'Từ vựng', icon: BookOpen },
  { to: '/learning-materials', label: 'Tài liệu học tập', icon: BookOpen },
  { to: '/app/referral', label: 'Mã giới thiệu', icon: UserPlus },
  { to: '/app/ai-practice', label: 'Tạo đề AI', icon: Bot },
  { to: '/app/writing-bank', label: 'Kho đề Writing', icon: PenLine },
  { to: '/app/speaking-bank', label: 'Kho đề Speaking', icon: Mic },
  { to: '/app/contact', label: 'Liên hệ', icon: Mail },
  { to: '/app/settings', label: 'Cài đặt', icon: Settings }
];

const adminLinks: LayoutLink[] = [
  { to: '/admin', label: 'Tổng quan', icon: Shield, end: true },
  { to: '/admin/users', label: 'Người dùng', icon: Users },
  { to: '/admin/content', label: 'Nội dung', icon: BookOpen },
  { to: '/admin/lessons', label: 'Bài học', icon: GraduationCap },
  { to: '/admin/videos', label: 'Quản lý video', icon: PlayCircle },
  { to: '/admin/learning-materials', label: 'Tài liệu học tập', icon: BookOpen },
  { to: '/admin/mock-tests', label: 'Thi thử', icon: FileCheck },
  { to: '/admin/leaderboard', label: 'Bảng xếp hạng', icon: Trophy },
  { to: '/admin/predictions', label: 'Dự đoán đề', icon: FileSearch },
  ...(rapidKeysEnabled ? [{ to: '/admin/rapid-keys', label: 'Quản lý Học Key cấp tốc', icon: Zap }] : []),
  { to: '/admin/revenue', label: 'Doanh thu', icon: DollarSign },
  { to: '/admin/discounts', label: 'Mã giảm giá', icon: DollarSign },
  { to: '/admin/notifications', label: 'Thông báo', icon: Bell }
];

const adminMoreLinks: LayoutLink[] = [
  { to: '/admin/vocabulary', label: 'Từ vựng', icon: BookOpen },
  { to: '/admin/withdrawals', label: 'Rút hoa hồng', icon: DollarSign },
  { to: '/admin/ai-usage', label: 'Chấm AI', icon: Bot },
  { to: '/admin/writing-bank', label: 'Kho đề Writing', icon: PenLine },
  { to: '/admin/speaking-bank', label: 'Kho đề Speaking', icon: Mic },
  { to: '/admin/appearance', label: 'Giao diện', icon: Palette },
  { to: '/admin/media', label: 'Media', icon: Upload }
];



export function AppLayout() {
  const { user, logout } = useAuthStore();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [visibleNavCount, setVisibleNavCount] = useState(0);
  const [headerHeight, setHeaderHeight] = useState(64);
  const desktopNavRef = useRef<HTMLElement>(null);
  const desktopNavContentRef = useRef<HTMLDivElement>(null);
  const headerRowRef = useRef<HTMLDivElement>(null);
  const brandRef = useRef<HTMLAnchorElement>(null);
  const headerActionsRef = useRef<HTMLDivElement>(null);
  const [subscription, setSubscription] = useState<SubscriptionResponse | null>(null);
  const [navHidden, setNavHidden] = useState(false);
  const [studentSkin, setStudentSkin] = useState<StudentSkin>(getStoredStudentSkin);
  const [theme, setTheme] = useState(getStoredTheme);

  useEffect(() => {
    const syncTheme = () => setTheme(getStoredTheme());
    window.addEventListener(THEME_UPDATED_EVENT, syncTheme);
    window.addEventListener('storage', syncTheme);
    return () => {
      window.removeEventListener(THEME_UPDATED_EVENT, syncTheme);
      window.removeEventListener('storage', syncTheme);
    };
  }, []);
  const accountMenuRef = useRef<HTMLDivElement>(null);
  const moreMenuRef = useRef<HTMLDivElement>(null);
  const lastScrollYRef = useRef(0);
  const navigate = useNavigate();
  const location = useLocation();
  const isAuthenticated = Boolean(user);
  const proExpiry = user?.proExpiresAt ? Date.parse(user.proExpiresAt) : 0;
  const [now, setNow] = useState(() => Date.now());
  const proDays = proExpiry > now ? Math.ceil((proExpiry - now) / 86400000) : 0;
  useEffect(() => {
    if (!proExpiry) return;
    const refresh = () => setNow(Date.now());
    refresh();
    const timer = window.setInterval(refresh, 60000);
    return () => window.clearInterval(timer);
  }, [proExpiry]);
  const isAdmin = userHasRole(user, 'ADMIN');
  const allMainLinks = isAdmin ? adminLinks : studentLinks;
  const mainLinks = allMainLinks.slice(0, visibleNavCount);
  const moreLinks = [...allMainLinks.slice(visibleNavCount), ...(isAdmin ? adminMoreLinks : studentMoreLinks)];
  const mobileLinks = isAdmin ? [...adminLinks, ...adminMoreLinks] : [...studentLinks, pricingLink, ...studentMoreLinks];
  const hasActiveMoreLink = moreLinks.some((link) => (
    link.end ? location.pathname === link.to : location.pathname.startsWith(link.to)
  ));
  const isExamMode = !isAdmin && /^\/app\/tests\/\d+/.test(location.pathname);
  const rapidParams = new URLSearchParams(location.search);
  const rapidPosition = Number(rapidParams.get('luyen'));
  const isRapidPractice = !isAdmin && /^\/app\/rapid-keys\/?$/.test(location.pathname)
    && Number.isSafeInteger(rapidPosition) && rapidPosition > 0
    || (!isAdmin && /^\/app\/rapid-keys\/\d+\/?$/.test(location.pathname));
  const mockScreen = new URLSearchParams(location.search).get('screen');
  const isMockTestMode = !isAdmin && location.pathname.startsWith('/app/mock-tests') && Boolean(mockScreen) && mockScreen !== 'select';
  const seo = getSeoByPath(location.pathname, Boolean(isAdmin));

  useEffect(() => {
    const nav = desktopNavRef.current;
    const content = desktopNavContentRef.current;
    const row = headerRowRef.current;
    const brand = brandRef.current;
    const actions = headerActionsRef.current;
    if (!nav || !content || !row || !brand || !actions) return;
    const update = () => {
      // Measure the actual rendered text, including browser zoom and loaded fonts.
      setHeaderHeight(row.getBoundingClientRect().height);
      if (!nav.getClientRects().length) return;
      const rowStyle = getComputedStyle(row);
      const gap = parseFloat(rowStyle.columnGap) || 0;
      const contentGap = parseFloat(getComputedStyle(content).columnGap) || 0;
      const available = row.clientWidth - parseFloat(rowStyle.paddingLeft) - parseFloat(rowStyle.paddingRight)
        - brand.getBoundingClientRect().width - actions.getBoundingClientRect().width - gap * 2;
      const widths = Array.from(content.children).map((child) => child.getBoundingClientRect().width);
      let used = widths[widths.length - 1] + 8;
      let count = 0;
      for (const width of widths.slice(0, -1)) {
        if (used + width + contentGap + 2 > available) break;
        used += width + contentGap + 2;
        count += 1;
      }
      setVisibleNavCount(count);
    };
    const observer = new ResizeObserver(update);
    observer.observe(nav);
    observer.observe(content);
    observer.observe(row);
    observer.observe(brand);
    observer.observe(actions);
    update();
    return () => observer.disconnect();
  }, [isAdmin, isExamMode, isMockTestMode, isRapidPractice]);

  useEffect(() => {
    if (!isAuthenticated || isAdmin) {
      setSubscription(null);
      return;
    }

    let mounted = true;
    unwrap<SubscriptionResponse>(api.get('/payments/subscription/me'))
      .then((data) => {
        if (mounted) setSubscription(data);
      })
      .catch(() => {
        if (mounted) setSubscription(null);
      });

    return () => {
      mounted = false;
    };
  }, [isAuthenticated, isAdmin, user?.accessExpiresAt, user?.proExpiresAt]);

  useEffect(() => {
    if (isAdmin) {
      applyStudentSkin('default');
      setStudentSkin('default');
      return;
    }

    let mounted = true;
    let inFlight = false;
    const cachedSkin = getStoredStudentSkin();
    applyStudentSkin(cachedSkin);
    setStudentSkin(cachedSkin);
    const syncSettings = async () => {
      if (inFlight || document.visibilityState === 'hidden') return;
      inFlight = true;
      try {
        const settings = await unwrap<UiSettings>(publicApi.get('/ui-settings', { headers: { 'Cache-Control': 'no-cache' } }));
        if (!mounted) return;
        const nextSkin = settings.studentSkin ?? 'default';
        applyStudentSkin(nextSkin);
        setStudentSkin(nextSkin);
        window.localStorage.setItem(STUDENT_SKIN_KEY, nextSkin);      } catch {
        // Keep the last applied admin setting during temporary network failures.
      } finally {
        inFlight = false;
      }
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === STUDENT_SKIN_KEY) void syncSettings();
    };
    const initial = window.setTimeout(syncSettings, 0);
    const timer = window.setInterval(syncSettings, 30_000);
    window.addEventListener('focus', syncSettings);
    window.addEventListener('storage', onStorage);
    window.addEventListener(UI_SETTINGS_UPDATED_EVENT, syncSettings);
    document.addEventListener('visibilitychange', syncSettings);

    return () => {
      mounted = false;
      window.clearTimeout(initial);
      window.clearInterval(timer);
      window.removeEventListener('focus', syncSettings);
      window.removeEventListener('storage', onStorage);
      window.removeEventListener(UI_SETTINGS_UPDATED_EVENT, syncSettings);
      document.removeEventListener('visibilitychange', syncSettings);
    };
  }, [isAdmin]);

  useEffect(() => {
    setAccountMenuOpen(false);    setMoreMenuOpen(false);
    setMobileMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!accountMenuOpen && !moreMenuOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (!accountMenuRef.current?.contains(event.target as Node)) {
        setAccountMenuOpen(false);
      }
      if (!moreMenuRef.current?.contains(event.target as Node)) {
        setMoreMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [accountMenuOpen, moreMenuOpen]);

  useEffect(() => {
    const handleScroll = () => {
      if (window.matchMedia('(max-width: 767px)').matches) {
        if (navHidden) setNavHidden(false);
        lastScrollYRef.current = window.scrollY;
        return;
      }

      const currentScrollY = window.scrollY;
      const lastScrollY = lastScrollYRef.current;
      const movedEnough = Math.abs(currentScrollY - lastScrollY) > 8;

      if (!movedEnough) return;

      setNavHidden(currentScrollY > lastScrollY && currentScrollY > 90);
      lastScrollYRef.current = currentScrollY;
    };

    lastScrollYRef.current = window.scrollY;
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [navHidden]);

  useEffect(() => {
    if (mobileMenuOpen || accountMenuOpen || moreMenuOpen) {
      setNavHidden(false);
    }
  }, [accountMenuOpen, mobileMenuOpen, moreMenuOpen]);

  const signOut = async () => {
    setMobileMenuOpen(false);
    setAccountMenuOpen(false);
    sessionStorage.removeItem(communityInviteDismissedKey);
    if (user) sessionStorage.removeItem(`${communityInviteDismissedKey}:${user.email}`);
    await logout();
    navigate('/');
  };

  if (isExamMode || isMockTestMode) {
    return (
      <>
        <SEO {...seo} />
        <Outlet />
      </>
    );
  }

  return (
    <div className={`${isAdmin ? '' : `student-shell ${theme === 'dark' ? 'student-night' : 'student-light'}`} ${location.pathname === '/app/tests/parts' ? 'parts-design-shell' : ''} ${!isAdmin && location.pathname.startsWith('/app/lessons') ? 'lessons-light-shell' : ''} min-h-screen bg-sky-50 text-navy`}>
      <SEO {...seo} />
      {!isAdmin && studentSkin === 'halloween' && <HalloweenDecor />}

      {!isRapidPractice && <header className={`aptis-site-header fixed inset-x-0 top-0 z-40 border-b border-brand-700 bg-navy shadow-[0_8px_28px_rgba(13,42,75,0.18)] backdrop-blur-xl transition-transform duration-300 ease-out ${navHidden ? '-translate-y-full' : 'translate-y-0'}`}>
        <div ref={headerRowRef} className="mx-auto flex h-16 w-full items-center gap-2 px-4 sm:px-6 lg:px-6">
          <Link ref={brandRef} to={isAdmin ? '/admin' : '/'} className="header-brand flex shrink-0 items-center gap-2 text-white">
            <span className="grid h-10 w-10 place-items-center rounded-xl border border-brand-100 bg-white shadow-soft">
              <img src="/brand/lingomaster-logo.svg" alt="Aptis Lingo" className="h-7 w-7 rounded-lg" />
            </span>
            <span className="mobile-wordmark hidden whitespace-nowrap text-base font-extrabold tracking-tight xl:inline 2xl:text-lg">Aptis Lingo</span>
          </Link>

          <nav ref={desktopNavRef} className="relative hidden min-w-0 flex-1 items-center justify-center xl:flex" aria-label="Điều hướng chính">
            <div ref={desktopNavContentRef} aria-hidden="true" className="pointer-events-none invisible absolute left-0 top-0 flex w-max items-center gap-0.5">
              {allMainLinks.map((link) => <span key={link.to} className={`inline-flex h-10 shrink-0 items-center whitespace-nowrap px-2 text-[11px] 2xl:text-[12px] ${isAdmin ? 'font-extrabold' : 'font-black'}`}>{link.label}</span>)}
              <div className="flex shrink-0 items-center gap-0.5 whitespace-nowrap text-[11px] font-extrabold 2xl:text-[12px]">
                {!isAdmin && <span className="px-2">{pricingLink.label}</span>}
                <span className="inline-flex h-10 items-center gap-1 px-2">Tính năng<ChevronDown size={15} /></span>
              </div>
            </div>
            <div className="flex w-max shrink-0 items-center gap-0.5">
            {mainLinks.map((link) => (
              <TopNavLink key={link.to} link={link} />
            ))}
            {!isAdmin && <TopNavLink link={pricingLink} />}
            {moreLinks.length > 0 && (
              <div className="relative" ref={moreMenuRef}>
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen((open) => !open);                    setAccountMenuOpen(false);
                  }}
                  className={`header-more-button inline-flex h-10 items-center justify-center gap-1 whitespace-nowrap rounded-xl px-2 text-[11px] font-extrabold transition 2xl:text-[12px] ${
                    moreMenuOpen || hasActiveMoreLink
                      ? 'bg-brand-50 text-brand-700 shadow-soft'
                      : 'text-navy hover:bg-brand-50 hover:text-brand-700'
                  }`}
                  aria-label="Mở menu tính năng"
                  aria-expanded={moreMenuOpen}
                  aria-haspopup="menu"
                >
                  Tính năng
                  <ChevronDown size={15} className={`transition-transform ${moreMenuOpen ? 'rotate-180' : ''}`} />
                </button>
                {moreMenuOpen && (
                  <div className="more-menu-panel absolute right-0 top-full z-50 mt-3 grid max-h-[calc(100dvh-5rem)] w-56 gap-1 overflow-y-auto rounded-xl border border-brand-100 bg-white p-2 shadow-lift">
                    {moreLinks.map((link) => (
                      <TopMoreNavLink key={link.to} link={link} onClick={() => setMoreMenuOpen(false)} />
                    ))}
                  </div>
                )}
              </div>
            )}
            </div>
          </nav>

          <div ref={headerActionsRef} className="header-actions ml-auto flex shrink-0 items-center gap-2">
            {!isAdmin && (
              <button
                type="button"
                onClick={() => setStudentTheme(theme === 'dark' ? 'light' : 'dark')}
                className="header-icon-button grid h-10 w-10 shrink-0 place-items-center rounded-full text-navy transition hover:bg-brand-50"
                title={theme === 'dark' ? 'Chuyển giao diện sáng' : 'Chuyển giao diện tối'}
                aria-label={theme === 'dark' ? 'Chuyển giao diện sáng' : 'Chuyển giao diện tối'}
                aria-pressed={theme === 'dark'}
              >
                {theme === 'dark' ? <Sun size={19} /> : <Moon size={19} />}
              </button>
            )}
            {!isAuthenticated && <Link to="/login" className="mobile-sign-in rounded-lg bg-brand-600 px-3 py-2 text-xs font-bold text-white sm:hidden">Đăng nhập</Link>}
            {!isAdmin && (
              <>
              {!proDays && subscription?.active && <SubscriptionBadge subscription={subscription} />}
              <Link to="/app/renewal" className="hidden h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-accent-orange px-3.5 text-[11px] font-extrabold text-white shadow-[0_10px_24px_rgba(248,145,21,0.24)] transition hover:-translate-y-0.5 hover:shadow-lift md:inline-flex">
                <Crown size={15} />
                {proDays ? `Pro còn ${proDays} ngày` : 'Nâng cấp'}
              </Link>
              </>
            )}
            <NotificationBell user={user} hasPaidSubscription={Boolean(subscription?.proActive)} />
            {isAuthenticated ? (
              <>
                <div className="relative" ref={accountMenuRef}>
                  <button
                    type="button"
                    onClick={() => {
                      setAccountMenuOpen((open) => !open);                    }}
                    className="grid h-10 w-10 place-items-center rounded-full bg-[#9b6f63] text-sm font-extrabold text-white shadow-soft ring-2 ring-white transition hover:scale-105 hover:ring-brand-100"
                    title="Tài khoản"
                    aria-label="Mở menu tài khoản"
                    aria-expanded={accountMenuOpen}
                  >
                    {user?.avatarUrl ? (
                      <img src={user.avatarUrl} alt="" className="h-10 w-10 rounded-full object-cover" referrerPolicy="no-referrer" />
                    ) : (
                      user?.fullName?.[0]?.toUpperCase() ?? 'B'
                    )}
                  </button>
                  {accountMenuOpen && (
                    <div className="account-menu-panel absolute right-0 top-full z-50 mt-3 w-64 overflow-hidden rounded-2xl border border-brand-100 bg-white p-2 text-left shadow-lift">
                      <div className="border-b border-brand-100 px-3 py-3">
                        <p className="truncate text-sm font-extrabold text-navy">{user?.fullName ?? 'Học viên'}</p>
                        <p className="mt-1 truncate text-xs font-semibold text-slate-500">{user?.email}</p>
                      </div>
                      <Link
                        to={isAdmin ? '/admin' : '/app/settings'}
                        className="account-menu-link mt-2 flex h-10 items-center gap-2 rounded-xl px-3 text-sm font-bold text-slate-700 transition hover:bg-brand-50 hover:text-brand-700"
                      >
                        <UserRound size={17} />
                        Profile
                      </Link>
                      <button
                        type="button"
                        onClick={signOut}
                        className="account-menu-logout flex h-10 w-full items-center gap-2 rounded-xl px-3 text-sm font-bold text-red-600 transition hover:bg-red-50"
                      >
                        <LogOut size={17} />
                        Đăng xuất
                      </button>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="hidden items-center gap-2 sm:flex">
                <Link to="/login" className="header-login-link inline-flex h-10 items-center gap-1.5 rounded-lg px-3 text-xs font-extrabold text-navy transition hover:bg-brand-50 hover:text-brand-700">
                  <LogIn size={15} /> Đăng nhập
                </Link>
                <Link to="/register" className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-brand-600 px-3.5 text-xs font-extrabold text-white shadow-soft transition hover:bg-brand-700">
                  <UserPlus size={15} /> Đăng ký
                </Link>
              </div>
            )}
            <button
              className="grid h-10 w-10 shrink-0 place-items-center rounded-lg text-brand-700 transition hover:bg-brand-50 xl:hidden"
              onClick={() => setMobileMenuOpen((open) => !open)}
              aria-label={mobileMenuOpen ? 'Đóng menu' : 'Mở menu'}
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X size={22} /> : <Menu size={22} />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="mobile-menu-panel border-t border-brand-100 bg-white px-4 py-3 shadow-soft xl:hidden">
            <nav className="mx-auto grid max-w-[720px] gap-1">
              {mobileLinks.map((link) => (
                <MobileNavLink key={link.to} link={link} onClick={() => setMobileMenuOpen(false)} />
              ))}
              {(proDays > 0 || subscription?.active) && (
                <div className="mt-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-extrabold text-emerald-700">
                  {proDays ? `Pro còn ${proDays} ngày` : `Còn ${subscription?.daysLeft} ngày sử dụng`}
                </div>
              )}
              <div className="mt-2 grid grid-cols-2 gap-2 border-t border-brand-100 pt-3 sm:hidden">
                {isAuthenticated ? (
                  <>
                    <Link to={isAdmin ? '/admin' : '/app/settings'} onClick={() => setMobileMenuOpen(false)} className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-brand-200 text-sm font-extrabold text-brand-700">
                      <UserRound size={17} /> Profile
                    </Link>
                    <button onClick={signOut} className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-brand-200 text-sm font-extrabold text-red-600">
                      <LogOut size={17} /> Đăng xuất
                    </button>
                  </>
                ) : (
                  <>
                    <Link to="/login" onClick={() => setMobileMenuOpen(false)} className="header-login-link inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-brand-200 text-sm font-extrabold text-navy">
                      <LogIn size={17} /> Đăng nhập
                    </Link>
                    <Link to="/register" onClick={() => setMobileMenuOpen(false)} className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-brand-600 text-sm font-extrabold text-white">
                      <UserPlus size={17} /> Đăng ký
                    </Link>
                  </>
                )}
              </div>
            </nav>
          </div>
        )}
      </header>}

      <main className={`min-h-screen ${isRapidPractice ? 'pb-4' : 'pb-20'}`} style={{ paddingTop: isRapidPractice ? 0 : headerHeight }}>
        <div className={`mx-auto ${isRapidPractice
          ? 'w-full bg-white'
          : 'max-w-[1800px] px-4 py-6 sm:px-6 sm:py-8 lg:px-10'}${!isRapidPractice && !isAdmin && !['/', '/app', '/app/', '/app/video-lessons', '/app/video-lessons/'].includes(location.pathname) ? ' student-page-content' : ''}`}>
          <Suspense fallback={<div className="student-page-loading" role="status">Đang tải trang...</div>}>
            <Outlet />
          </Suspense>
        </div>
      </main>
      {!isAdmin && !/^\/app\/rapid-keys(?:\/|$)/.test(location.pathname) && <FloatingRobot />}
      {!isAdmin && !isRapidPractice && <nav className="mobile-bottom-nav" aria-label="Điều hướng chính trên điện thoại">
        {[
          { to: '/', label: 'Trang chủ', icon: LayoutDashboard, active: location.pathname === '/' },
          { to: '/app/tests/parts', label: 'Theo part', icon: BookOpen, active: location.pathname.startsWith('/app/tests') },
          { to: '/app/mock-tests', label: 'Thi thử', icon: FileCheck, active: location.pathname.startsWith('/app/mock-tests') },
          { to: '/app/renewal', label: 'Bảng giá', icon: CalendarPlus, active: location.pathname.startsWith('/app/renewal') },
          { to: '/app/lessons', label: 'Tài liệu', icon: Lightbulb, active: location.pathname.startsWith('/app/lessons') },
          { to: isAuthenticated ? '/app/settings' : '/login', label: 'Tài khoản', icon: UserRound, active: location.pathname === '/app/settings' }
        ].map(({ to, label, icon: Icon, active }) => <Link key={label} to={to} className={active ? 'is-active' : ''} aria-current={active ? 'page' : undefined} onClick={() => setMobileMenuOpen(false)}><span><Icon size={21} /></span><span>{label}</span></Link>)}
      </nav>}
    </div>
  );
}

function HalloweenDecor() {
  return (
    <div className="halloween-global-decor" aria-hidden="true">
      <span className="halloween-global-moon" />
    </div>
  );
}

const notificationLevelStyles = {
  INFO: 'bg-blue-50 text-blue-700',
  SUCCESS: 'bg-emerald-50 text-emerald-700',
  WARNING: 'bg-amber-50 text-amber-700',
  DANGER: 'bg-rose-50 text-rose-700'
};

function SubscriptionBadge({ subscription }: { subscription: SubscriptionResponse }) {
  const date = subscription.expiresAt ? new Date(subscription.expiresAt) : null;
  const expiresLabel = date && !Number.isNaN(date.getTime())
    ? new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(date)
    : null;

  return (
    <Link
      to="/app/renewal"
      className="subscription-days-badge hidden h-10 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-xs font-extrabold shadow-soft transition hover:-translate-y-0.5 lg:inline-flex"
      title={expiresLabel ? `Hạn dùng đến ${expiresLabel}` : undefined}
    >
      <Clock3 size={15} />
      Còn {subscription.daysLeft} ngày
    </Link>
  );
}

function NotificationBell({ user, hasPaidSubscription }: { user: User | null; hasPaidSubscription: boolean }) {
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [readIds, setReadIds] = useState<number[]>(() => loadReadNotificationIds(user));
  const [selectedNotification, setSelectedNotification] = useState<AppNotification | null>(null);
  const notificationRef = useRef<HTMLDivElement>(null);
  const isAdmin = userHasRole(user, 'ADMIN');

  useEffect(() => {
    setReadIds(loadReadNotificationIds(user));
  }, [user?.email]);

  useEffect(() => {
    let mounted = true;

    unwrap<AppNotification[]>(api.get('/notifications/public'))
      .then((items) => {
        if (!mounted) return;
        setNotifications(items.filter((item) => {
          if (item.audience === 'ALL') return true;
          if (isAdmin) return item.audience === 'ADMIN';
          if (item.audience === 'STUDENT') return true;
          return item.audience === 'PAID_STUDENT' && hasPaidSubscription;
        }));
      })
      .catch(() => {
        if (mounted) setNotifications([]);
      });

    return () => {
      mounted = false;
    };
  }, [hasPaidSubscription, isAdmin]);

  useEffect(() => {
    if (!open) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (!notificationRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const unreadCount = useMemo(
    () => notifications.filter((item) => !readIds.includes(item.id)).length,
    [notifications, readIds]
  );

  function markAllRead() {
    const nextIds = Array.from(new Set([...readIds, ...notifications.map((item) => item.id)]));
    setReadIds(nextIds);
    saveReadNotificationIds(user, nextIds);
  }

  function openNotification(notification: AppNotification) {
    const nextIds = Array.from(new Set([...readIds, notification.id]));
    setReadIds(nextIds);
    saveReadNotificationIds(user, nextIds);
    setOpen(false);
    setSelectedNotification(notification);
  }

  return (
    <>
    <div className="relative" ref={notificationRef}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="header-icon-button relative grid h-10 w-10 place-items-center rounded-full text-navy transition hover:bg-brand-50 hover:text-brand-700"
        aria-label="Thông báo"
        aria-expanded={open}
        aria-controls={open ? 'header-notifications' : undefined}
      >
        <Bell size={19} />
        {unreadCount > 0 && (
          <span className="absolute right-1 top-0 grid h-5 min-w-5 place-items-center rounded-full bg-red-600 px-1 text-[11px] font-extrabold leading-none text-white">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div id="header-notifications" role="region" aria-label="Danh sách thông báo" className="fixed right-2 top-[4.5rem] z-50 flex max-h-[calc(100dvh-10rem)] w-[min(320px,calc(100vw-1rem))] flex-col overflow-hidden rounded-2xl border border-brand-100 bg-white text-left shadow-lift sm:absolute sm:right-0 sm:top-full sm:mt-3">
          <div className="flex shrink-0 items-center justify-between border-b border-brand-100 px-3.5 py-3">
            <div>
              <h2 className="text-sm font-extrabold text-navy">Thông báo</h2>
              <p className="text-xs font-semibold text-slate-500">{unreadCount} thông báo chưa đọc</p>
            </div>
            {notifications.length > 0 && (
              <button
                type="button"
                onClick={markAllRead}
                className="rounded-lg px-3 py-1.5 text-xs font-extrabold text-brand-700 transition hover:bg-brand-50"
              >
                Đã đọc
              </button>
            )}
          </div>

          <div className="min-h-0 max-h-[340px] overflow-y-auto overscroll-contain p-2">
            {notifications.length ? notifications.map((notification) => {
              const unread = !readIds.includes(notification.id);
              return (
                <button
                  type="button"
                  key={notification.id}
                  onClick={() => openNotification(notification)}
                  data-unread={unread}
                  className={`notification-menu-item w-full rounded-xl p-3 text-left transition ${unread ? 'bg-brand-50' : 'hover:bg-sky-50'}`}
                >
                  <div className="flex items-start gap-3">
                    <span className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-full ${unread ? 'bg-red-600' : 'bg-slate-300'}`} />
                    <div className="min-w-0 flex-1">
                      <div className="mb-1 flex flex-wrap items-center gap-2">
                        {notification.pinned && (
                          <span className="rounded-full bg-brand-600 px-2 py-0.5 text-[11px] font-extrabold text-white">Ghim</span>
                        )}
                        <span className={`rounded-full px-2 py-0.5 text-[11px] font-extrabold ${notificationLevelStyles[notification.level]}`}>
                          {notificationLevelLabel(notification.level)}
                        </span>
                      </div>
                      <h3 className="line-clamp-2 text-sm font-extrabold text-navy">{notification.title}</h3>
                      <p className="mt-1 line-clamp-3 whitespace-pre-line text-xs leading-5 text-slate-600">{notification.message}</p>
                      <p className="mt-2 text-[11px] font-semibold text-slate-500">{formatNotificationDate(notification.createdAt)}</p>
                    </div>
                  </div>
                </button>
              );
            }) : (
              <div className="px-4 py-8 text-center">
                <Bell className="mx-auto mb-3 text-slate-300" size={32} />
                <p className="text-sm font-bold text-slate-600">Chưa có thông báo mới</p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
    <NotificationDialog notification={selectedNotification} onClose={() => setSelectedNotification(null)} />
    </>
  );
}

function readNotificationStorageKey(user: User | null) {
  return `aptis-read-notifications:${user?.email ?? 'guest'}`;
}

function loadReadNotificationIds(user: User | null) {
  try {
    const value = window.localStorage.getItem(readNotificationStorageKey(user));
    const parsed = value ? JSON.parse(value) : [];
    return Array.isArray(parsed) ? parsed.filter((id) => Number.isFinite(id)) : [];
  } catch {
    return [];
  }
}

function saveReadNotificationIds(user: User | null, ids: number[]) {
  window.localStorage.setItem(readNotificationStorageKey(user), JSON.stringify(ids));
}

function notificationLevelLabel(level: AppNotification['level']) {
  const labels = {
    INFO: 'Thông tin',
    SUCCESS: 'Thành công',
    WARNING: 'Cảnh báo',
    DANGER: 'Khẩn cấp'
  };
  return labels[level];
}

function formatNotificationDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit'
  }).format(date);
}

function TopNavLink({ link }: { link: LayoutLink }) {
  const location = useLocation();
  const isPracticeActive = location.pathname.startsWith('/app/tests');
  const isMockTestActive = location.pathname.startsWith('/app/mock-tests');
  const isLeaderboardActive = link.to === '/leaderboard' && (
    location.pathname === '/leaderboard' || location.pathname === '/app/leaderboard'
  );

  return (
    <NavLink
      to={link.to}
      end={link.end}
      className={({ isActive }) => {
        const base = 'inline-flex h-10 items-center justify-center whitespace-nowrap text-[11px] font-extrabold transition 2xl:text-[12px]';
        const active = isActive || isLeaderboardActive || (link.to === '/app/tests/parts' && isPracticeActive) || (link.to === '/app/mock-tests' && isMockTestActive);
        return `${base} shrink-0 rounded-xl px-2 ${active ? 'bg-brand-50 text-brand-700 shadow-soft' : 'text-navy hover:bg-brand-50 hover:text-brand-700'}`;
      }}
    >
      {link.label}
    </NavLink>
  );
}

function TopMoreNavLink({ link, onClick }: { link: LayoutLink; onClick: () => void }) {
  const Icon = link.icon;

  return (
    <NavLink
      to={link.to}
      end={link.end}
      onClick={onClick}
      className={({ isActive }) => `more-menu-link flex h-10 items-center gap-2 rounded-lg px-3 text-sm font-bold transition ${
        isActive ? 'bg-orange-50 text-orange-700' : 'text-slate-700 hover:bg-slate-100 hover:text-slate-950'
      }`}
    >
      <Icon size={17} />
      <span>{link.label}</span>
    </NavLink>
  );
}

function MobileNavLink({ link, onClick }: { link: LayoutLink; onClick: () => void }) {
  const Icon = link.icon;

  return (
    <NavLink
      to={link.to}
      end={link.end}
      onClick={onClick}
      title={link.label}
      className={({ isActive }) => `flex h-11 items-center gap-3 rounded-lg px-3 text-sm font-extrabold transition ${isActive ? 'bg-brand-50 text-brand-700' : 'text-navy hover:bg-sky-100 hover:text-brand-700'}`}
    >
      <Icon size={18} />
      <span>{link.label}</span>
    </NavLink>
  );
}

