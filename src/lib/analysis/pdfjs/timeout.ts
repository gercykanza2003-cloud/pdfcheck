export class TimeoutError extends Error {
  constructor(milliseconds: number) {
    super(`Délai de ${milliseconds} ms dépassé`);
    this.name = 'TimeoutError';
  }
}

/** Rejette avec `TimeoutError` si la promesse ne se résout pas à temps (le minuteur est toujours libéré). */
export function withTimeout<T>(promise: Promise<T>, milliseconds: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new TimeoutError(milliseconds)), milliseconds);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}
