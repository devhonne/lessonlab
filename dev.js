// Starts the API server and the Vite page server together.
import concurrently from 'concurrently';

const { result } = concurrently([
  { name: 'server', command: 'node --watch-path=server --watch-path=shared server/index.js' },
  { name: 'client', command: 'node node_modules/vite/bin/vite.js' },
], { killOthersOn: ['failure', 'success'] });
result.catch(() => { process.exitCode = 1; });
