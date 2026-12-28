import { useEffect, useState } from 'react';
import { api, goToLogin } from '../shared/api.js';

// Loads data for a path. The flag ignores a slow reply when the path has
// already changed, so old data never replaces new data.
export function useApi(path) {
  const [state, setState] = useState({ path: null, data: null, error: null });
  useEffect(() => {
    if (!path) return undefined;
    let current = true;
    api(path)
      .then((data) => { if (current) setState({ path, data, error: null }); })
      .catch((error) => {
        if (error.status === 401) goToLogin();
        else if (current) setState({ path, data: null, error });
      });
    return () => { current = false; };
  }, [path]);
  return { ...state, loading: Boolean(path) && state.path !== path };
}
