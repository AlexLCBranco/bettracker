export const LIST_FILES: string[]
export function changedFiles(base: string, cwd?: string): string[] | null
export function needsDeploy(files: string[] | null): boolean
export function startDeploy(hook: string | undefined, fetchFn?: (url: string, init?: RequestInit) => Promise<{ ok: boolean; status: number }>): Promise<void>
