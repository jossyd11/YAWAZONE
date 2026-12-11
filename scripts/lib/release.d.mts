export const EXIT_CODES: Record<number, string>;
export const LIMITS: { fileCountMax: number; uncompressedBytesMax: number; fileBytesMax: number; pathBytesMax: number; initialDownloadWarnBytes: number; initialJsGzipBudget: number };
export interface Finding { release: string | null; check: string; checkVersion: string; state: string; certainty: 'certain' | 'heuristic'; fault: 'game' | 'platform' | 'unknown'; evidence: { observed: string; file?: string; request?: string; frame?: string }; fix: string; verify: string; retry: string; retryAfterSeconds?: number }
export type Parsed =
  | { kind: 'unreadable'; findings: Finding[]; message: string }
  | { kind: 'error'; code: string; message: string; next: string | null; retry: string | null; retryAfterSeconds: number | null; findings: Finding[] }
  | { kind: 'result'; ok: boolean; files: number; bytes: number; findings: Finding[]; raw: unknown };
export function parseCliJson(text: string): Parsed;
export function classifyFinding(f: Finding): { action: 'platform-retry' | 'wait' | 'fix-game' | 'read-evidence'; editAllowed: boolean; text: string };
export function errorAdvice(err: { code: string; next?: string | null; retry?: string | null; retryAfterSeconds?: number | null }, exitCode: number): { action: string; text: string };
export function stripHash(s: string): string;
export function findingKey(f: Finding): string;
export function splitKnown(findings: Finding[], known: { key: string; note?: string; row?: string }[]): { accepted: { finding: Finding; note?: string; row?: string }[]; fresh: Finding[] };
export interface SizeReport { files: number; bytes: number; byExt: Record<string, { files: number; bytes: number }>; largest: { path: string; bytes: number }[]; rows: { name: string; value: number; limit: number; ok: boolean; soft?: boolean }[]; hardOk: boolean }
export function sizeReport(entries: { path: string; bytes: number }[], extra?: { initialBytes?: number; initialJsGzip?: number }): SizeReport;
export function renderReport(r: SizeReport, ctx: { when: string; commit: string; cli: string; ready: boolean; steps: { name: string; ok: boolean; detail: string }[]; findings?: { check: string; where: string; decision: string }[] }): string;
