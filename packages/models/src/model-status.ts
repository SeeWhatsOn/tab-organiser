/** Whether a model can be used now. Every provider reports this same shape. */
export type ModelStatus =
  | { state: 'ready' }
  /** Works once the user agrees to a one-time download. */
  | { state: 'downloadable' }
  | { state: 'downloading' }
  /** `message` tells the user what is wrong and how to fix it. */
  | { state: 'unavailable'; message: string; helpUrl?: string };

/** Receives download progress as a whole percentage, 0 to 100. */
export type OnProgress = (percent: number) => void;
