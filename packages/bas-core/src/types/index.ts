export interface SkillMetadata {
  readonly name: string;
  readonly description: string;
  readonly version: string;
  readonly category?: string;
  readonly tags?: readonly string[];
}

export interface SkillEntry {
  readonly name: string;
  readonly path: string;
  readonly description: string;
  readonly hasScripts: boolean;
  readonly hasReferences: boolean;
  readonly metadata: SkillMetadata;
}

export interface SkillCatalog {
  readonly entries: readonly SkillEntry[];
}

export interface SkillScript {
  readonly filename: string;
  readonly source: string;
}

export interface SkillDocument {
  readonly metadata: SkillMetadata;
  readonly body: string;
  readonly scripts: readonly SkillScript[];
  readonly references: readonly string[];
  readonly assets: readonly string[];
}

export type ValidationLevel = 'error' | 'warn';

export interface ValidationIssue {
  readonly level: ValidationLevel;
  readonly path: string;
  readonly message: string;
}

export interface ValidationReport {
  readonly ok: boolean;
  readonly issues: readonly ValidationIssue[];
}

export interface InstalledSkillManifest {
  readonly name: string;
  readonly installedAt: string;
  readonly integrity: { readonly digest: string };
}

export interface TraceEntry {
  readonly step: string;
  readonly ts: number;
  readonly durationMs: number;
  readonly data?: unknown;
}

export type McpContentType = 'text' | 'json' | 'error';

export interface McpContent {
  readonly type: McpContentType;
  readonly data: unknown;
}

export interface RuntimeRunResult {
  readonly status: 'completed' | 'failed' | 'awaiting-input';
  readonly skillUsed: string | null;
  readonly result: { readonly content: readonly McpContent[] };
  readonly trace: readonly TraceEntry[];
  readonly error?: { readonly code: string; readonly message: string };
}
