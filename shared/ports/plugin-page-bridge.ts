export interface PluginPageBridge {
  send(tabId: number, message: unknown): Promise<unknown>;
}
