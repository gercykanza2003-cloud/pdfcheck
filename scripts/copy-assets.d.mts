/** Types du script de génération des assets (utilisé par next.config.ts). */
export const WORKER_FILE: string;
export function copyAssets(): Promise<void>;
export function assetsAreCurrent(): Promise<boolean>;
export function ensureAssets(): Promise<'current' | 'generated'>;
