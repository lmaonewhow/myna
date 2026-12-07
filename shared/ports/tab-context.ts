export interface BrowserTabContext {
  tabId: number;
  url: string;
  title: string;
}

export interface TabContextSource {
  getCurrentTab(): Promise<BrowserTabContext | null>;
  onChange(listener: () => void): () => void;
}
