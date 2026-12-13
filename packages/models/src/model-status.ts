/** What is wrong with a model and how the user can fix it. */
export type ModelProblem = { message: string; help?: { label: string; url: string } };

/** Whether a model can be used now. Every provider reports this same shape. */
export type ModelStatus =
  | { state: 'ready' }
  /** Works once the user agrees to a one-time download. */
  | { state: 'downloadable' }
  | { state: 'downloading' }
  | ({ state: 'unavailable' } & ModelProblem);

/** Receives download progress as a whole percentage, 0 to 100. */
export type OnProgress = (percent: number) => void;
