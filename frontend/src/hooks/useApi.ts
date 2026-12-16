import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';

export function useApi<T>(loader: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadIndex, setReloadIndex] = useState(0);

  const reload = useCallback(() => {
    setReloadIndex((value) => value + 1);
  }, []);

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    setError(null);

    // StrictMode can clean up an effect before its first request starts.
    Promise.resolve()
      .then(() => mounted ? loader() : undefined)
      .then((value) => {
        if (mounted && value !== undefined) setData(value);
      })
      .catch((err) => {
        if (!mounted) return;

        const status = err?.response?.status;
        const message = status === 401
          ? 'Không xác thực được yêu cầu. Phiên hiện tại vẫn được giữ; vui lòng tải lại trang hoặc thử đăng nhập lại nếu lỗi lặp lại.'
          : status === 403
            ? 'Bạn không có quyền truy cập dữ liệu này.'
            : 'Chưa tải được dữ liệu. Vui lòng thử lại sau.';

        setError(message);
        if (status !== 401 && status !== 403) {
          toast.error(message, { id: `api-error-${status ?? 'network'}` });
        }
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [...deps, reloadIndex]);

  return { data, loading, error, reload, setData };
}

