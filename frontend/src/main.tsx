import React, { Suspense, useEffect } from 'react';
import ReactDOM from 'react-dom/client';
import toast, { Toaster } from 'react-hot-toast';
import { RouterProvider } from 'react-router-dom';
import { api, unwrap } from './api/client';
import { router } from './routes/router';
import { registerServiceWorker } from './pwa';
import './styles.css';
import './mobile.css';
import './student-night.css';
import type { HeartbeatResponse } from './types';
import { useAuthStore } from './store/authStore';
import { applyThemePreference } from './utils/theme';

const VISITOR_ID_KEY = 'aptis-esol-visitor-id';

applyThemePreference();
registerServiceWorker();

function OnlineHeartbeat() {
  const accessToken = useAuthStore((state) => state.accessToken);
  const setUser = useAuthStore((state) => state.setUser);

  useEffect(() => {
    const onSessionReplaced = () => {
      void router.navigate('/login', { replace: true });
      toast.error('Tài khoản đã đăng nhập trên thiết bị khác. Thiết bị này đã được đăng xuất.', {
        id: 'session-replaced',
        duration: 6000
      });
    };
    window.addEventListener('aptis:session-replaced', onSessionReplaced);
    return () => window.removeEventListener('aptis:session-replaced', onSessionReplaced);
  }, []);

  useEffect(() => {
    if (!accessToken) return;
    // Keep session validation separate: the presence endpoint also accepts guests.
    function poll(request: () => Promise<void>, interval: number) {
      let pending = false;
      let lastStart = -Infinity;
      const run = async () => {
        if (pending || document.hidden || !navigator.onLine || performance.now() - lastStart < 3000) return;
        pending = true;
        lastStart = performance.now();
        try {
          await request();
        } catch {
          // Auth errors are handled by the interceptor. Retry transient failures on the next tick.
        } finally {
          pending = false;
        }
      };
      // Allow StrictMode's initial cleanup to cancel the first scheduled call.
      const initial = window.setTimeout(run, 0);
      const timer = window.setInterval(run, interval);
      window.addEventListener('focus', run);
      window.addEventListener('online', run);
      document.addEventListener('visibilitychange', run);
      return () => {
        window.clearTimeout(initial);
        window.clearInterval(timer);
        window.removeEventListener('focus', run);
        window.removeEventListener('online', run);
        document.removeEventListener('visibilitychange', run);
      };
    }

    const stopChecking = poll(async () => {
      await api.get('/auth/me');
    }, 15_000);
    const stopHeartbeat = poll(async () => {
      const visitorId = window.localStorage.getItem(VISITOR_ID_KEY);
      const response = await unwrap<HeartbeatResponse>(api.post('/auth/heartbeat', { visitorId }));
      if (useAuthStore.getState().accessToken !== accessToken) return;
      window.localStorage.setItem(VISITOR_ID_KEY, response.visitorId);
      if (response.user) setUser(response.user);
    }, 30_000);

    return () => {
      stopChecking();
      stopHeartbeat();
    };
  }, [accessToken, setUser]);

  return null;
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <OnlineHeartbeat />
    <Suspense fallback={<div role="status" className="p-8 text-center">Đang tải trang...</div>}><RouterProvider router={router} /></Suspense>
    <Toaster
      position="top-right"
      toastOptions={{
        style: {
          width: 'min(420px, calc(100vw - 32px))',
          maxWidth: 'calc(100vw - 32px)',
          overflowWrap: 'anywhere'
        }
      }}
    />
  </React.StrictMode>
);

