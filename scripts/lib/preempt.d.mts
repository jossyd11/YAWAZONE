export function lintFileNames(paths: string[]): { path: string; rule: string; text: string }[];
export function resolveRef(fromFile: string, ref: string): string | null;
export function checkReferences(refs: { from: string; ref: string }[], existing: Set<string>, tryExt?: string[]): { kind: 'case-mismatch' | 'missing'; from: string; ref: string; text: string }[];
export function sourceReferences(code: string): string[];
export function markupReferences(text: string): string[];
export function findBareImports(js: string): string[];
export function staticBuildProblems(indexHtml: string | null, existing: Set<string>): { kind: string; text: string }[];
export function findIceTerms(js: string): { real: string[]; lookalike: string[] };
