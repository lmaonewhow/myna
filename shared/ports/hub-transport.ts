export interface HubTransport {
  connect(): Promise<void>;
  send(message: unknown): boolean;
  close(): void;
  onMessage(listener: (message: any) => void): void;
  onConnection(listener: (connected: boolean) => void): void;
}
