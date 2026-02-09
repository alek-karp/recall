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
