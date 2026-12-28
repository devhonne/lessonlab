// 1s, 2s, 4s and so on, up to a minute. The random part stops many
// devices from all trying again at the same moment.
export function retryDelay(failures, random = Math.random) {
  const delay = Math.min(60_000, 1000 * 2 ** Math.max(0, failures - 1));
  return Math.round(delay * (0.75 + random() * 0.25));
}
