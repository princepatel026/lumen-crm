import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { api, errorMessage } from '../lib/api';

interface ApiState<T> {
  data: T | null;
  loading: boolean;
  error: string;
  reload: () => Promise<void>;
  setData: Dispatch<SetStateAction<T | null>>;
}

/** Small GET hook with stale-response protection and a silent reload for after mutations. */
export function useApi<T>(path: string | null): ApiState<T> {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState<boolean>(Boolean(path));
  const [error, setError] = useState('');
  const requestId = useRef(0);

  const load = useCallback(
    async (silent: boolean) => {
      if (!path) return;
      const id = ++requestId.current;
      if (!silent) setLoading(true);
      setError('');
      try {
        const result = await api.get<T>(path);
        if (id === requestId.current) {
          setData(result);
          setLoading(false);
        }
      } catch (err) {
        if (id === requestId.current) {
          setError(errorMessage(err));
          setLoading(false);
        }
      }
    },
    [path],
  );

  useEffect(() => {
    setData(null);
    void load(false);
    return () => {
      requestId.current += 1;
    };
  }, [load]);

  const reload = useCallback(() => load(true), [load]);

  return { data, loading, error, reload, setData };
}
