import { Crown } from 'lucide-react';
import { ReactNode, useEffect, useState } from 'react';
import { isAxiosError } from 'axios';
import toast from 'react-hot-toast';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { api, unwrap } from '../api/client';
import type { SubscriptionResponse } from '../types';
import { saveSubscriptionUntil } from '../utils/subscription';

type SubscriptionGateProps = {
  children: ReactNode;
  requirePro?: boolean;
  testAccess?: boolean;
  proTitle?: string;
  proDescription?: string;
};

const DEFAULT_PRO_TITLE = 'Tính năng dành cho Pro';
const DEFAULT_PRO_DESCRIPTION = 'Tính năng này dành cho thành viên Pro. Nâng cấp tài khoản để mở khóa và tiếp tục luyện tập.';

export function SubscriptionGate({
  children,
  requirePro = false,
  testAccess = false,
  proTitle = DEFAULT_PRO_TITLE,
  proDescription = DEFAULT_PRO_DESCRIPTION
}: SubscriptionGateProps) {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [allowed, setAllowed] = useState(false);
  const [checkFailed, setCheckFailed] = useState(false);
  const [expired, setExpired] = useState(false);
  const [sessionRequired, setSessionRequired] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let mounted = true;

    setLoading(true);
    setExpired(false);
    setCheckFailed(false);
    setSessionRequired(false);
    const loadSubscription = () => unwrap<SubscriptionResponse>(api.get('/payments/subscription/me'));
    loadSubscription()
      .catch(error => {
        if (mounted && isAxiosError(error) && (!error.response || error.response.status >= 500)) {
          return loadSubscription();
        }
        throw error;
      })
      .then(subscription => {
        if (!mounted) return;
        setCheckFailed(false);
        const accessAllowed = resolveAccess(subscription, requirePro, testAccess);
        setAllowed(accessAllowed);
        setExpired(!accessAllowed && !subscription.active);
        if (subscription.active) saveSubscriptionUntil(subscription.expiresAt);
      })
      .catch(error => {
        if (!mounted) return;
        if (isAxiosError(error) && error.response?.status === 401 && (requirePro || testAccess)) {
          setSessionRequired(true);
          setAllowed(false);
          return;
        }
        setCheckFailed(true);
        setAllowed(!requirePro && !testAccess);
        setExpired(false);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [requirePro, testAccess, attempt]);

  useEffect(() => {
    if (!checkFailed && !sessionRequired) return;
    const retryWhenVisible = () => {
      if (document.visibilityState === 'visible') setAttempt(value => value + 1);
    };
    document.addEventListener('visibilitychange', retryWhenVisible);
    window.addEventListener('online', retryWhenVisible);
    return () => {
      document.removeEventListener('visibilitychange', retryWhenVisible);
      window.removeEventListener('online', retryWhenVisible);
    };
  }, [checkFailed, sessionRequired]);

  useEffect(() => {
    if (!expired || checkFailed) return;

    toast.error('Tài khoản Pro đã hết hạn. Vui lòng gia hạn để tiếp tục sử dụng.', { id: 'pro-expired' });
    const timer = window.setTimeout(() => {
      navigate('/app/renewal', { replace: true, state: { reason: 'expired' } });
    }, 1200);

    return () => window.clearTimeout(timer);
  }, [checkFailed, expired, navigate]);

  if (loading) {
    return (
      <div className="rounded-[18px] border border-brand-100 bg-white p-6 text-sm font-semibold text-slate-600 shadow-soft">
        Đang kiểm tra quyền truy cập...
      </div>
    );
  }

  if (allowed) {
    return <>{children}</>;
  }

  if (checkFailed || sessionRequired) {
    return (
      <section className="mx-auto max-w-2xl rounded-[18px] border border-amber-200 bg-white p-6 text-left shadow-soft">
        <p className="text-base font-extrabold text-slate-900">{sessionRequired
          ? 'Cần đăng nhập để tiếp tục' : 'Không kiểm tra được quyền truy cập'}</p>
        <p className="mt-2 text-sm font-semibold leading-6 text-slate-600">
          {sessionRequired ? 'Phiên đăng nhập không còn hợp lệ. Hãy đăng nhập lại để kiểm tra gói học.'
            : 'Kết nối kiểm tra gói học đang lỗi tạm thời. Bạn có thể thử lại ngay tại đây.'}
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => setAttempt(value => value + 1)}
            className="inline-flex h-11 items-center justify-center rounded-xl bg-red-600 px-5 text-sm font-extrabold text-white transition hover:bg-red-700"
          >
            Thử lại
          </button>
          <Link
            to={sessionRequired ? '/login' : '/app/renewal'}
            className="inline-flex h-11 items-center justify-center rounded-xl border border-slate-200 bg-white px-5 text-sm font-extrabold text-slate-700 transition hover:bg-slate-50"
          >
            {sessionRequired ? 'Đăng nhập lại' : 'Xem gói học'}
          </Link>
        </div>
      </section>
    );
  }

  if (expired) {
    return <ProAccessNotice title="Tài khoản Pro đã hết hạn" description="Bạn cần gia hạn tài khoản để tiếp tục dùng tính năng này. Hệ thống sẽ chuyển sang trang thanh toán." />;
  }

  if (requirePro || testAccess) {
    return <ProAccessNotice title={proTitle} description={proDescription} />;
  }

  return <Navigate to="/app/renewal" replace state={{ reason: 'expired' }} />;
}

function ProAccessNotice({ title, description }: { title: string; description: string }) {
  return (
    <section className="rounded-[18px] border border-red-200 bg-white px-6 py-12 text-center shadow-soft sm:px-10">
      <div className="mx-auto grid h-[72px] w-[72px] place-items-center rounded-full border-2 border-red-200 bg-red-50 text-red-600">
        <Crown size={34} strokeWidth={2.3} />
      </div>
      <h1 className="mt-6 text-2xl font-extrabold text-navy">{title}</h1>
      <p className="mx-auto mt-3 max-w-xl text-base leading-7 text-slate-600">{description}</p>
      <Link
        to="/app/renewal"
        className="mt-6 inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-red-600 px-8 text-sm font-extrabold text-white shadow-soft transition hover:bg-red-700"
      >
        <Crown size={18} />
        Nâng cấp Pro
      </Link>
    </section>
  );
}

function resolveAccess(subscription: SubscriptionResponse, requirePro: boolean, testAccess: boolean) {
  if (subscription.proActive) return true;
  return !requirePro && !testAccess;
}


