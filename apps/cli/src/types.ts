export interface RepoRef {
  owner: string;
  repo: string;
}

export interface CommitRef {
  sha: string;
  date: string;
  message: string;
}

export interface PullRequestRef {
  number: number;
  title: string;
  body: string;
  url: string;
  filesChangedCount?: number;
  additions?: number;
  deletions?: number;
}

export interface FileChangeEvent {
  commit: CommitRef;
  pr?: PullRequestRef;
  prComments?: string[];
}

export interface FileHistoryBundle {
  repo: RepoRef;
  filePath: string;
  events: FileChangeEvent[];
}

/** Reduced history payload intended for downstream LLM processing. */
export type FilteredHistoryBundle = FileHistoryBundle;

export type DecisionStatus = "active" | "replaced" | "abandoned" | "unknown";

export type DecisionConfidence = "high" | "medium" | "low";

export interface DecisionEvidence {
  label: string;
  url: string;
}

export interface DecisionItem {
  date: string;
  title: string;
  reason: string;
  tradeoff?: string;
  status: DecisionStatus;
  confidence: DecisionConfidence;
  evidence: DecisionEvidence[];
  scope?: string;
  notes?: string;
}

export interface DecisionTimeline {
  decisions: DecisionItem[];
}
