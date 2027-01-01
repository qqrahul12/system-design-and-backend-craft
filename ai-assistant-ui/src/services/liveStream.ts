import { openEventStream } from './apiClient';

/**
 * One listener on a shared event stream.
 *
 * Browsers allow six connections per server, over all tabs together. So listeners in one tab share a
 * connection per path, and a hidden tab gives its connections back.
 */
export interface LiveStream {
  onopen: (() => void) | null;
  onerror: (() => void) | null;
  /** Connected again after a gap. Events sent meanwhile are lost, so load the data again. */
  onresume: (() => void) | null;
  addEventListener(name: string, listener: (event: MessageEvent) => void): void;
  close(): void;
}

interface Listener extends LiveStream {
  handlers: Map<string, ((event: MessageEvent) => void)[]>;
}

class Connection {
  readonly listeners = new Set<Listener>();
  isOpen = false;
  private source: EventSource | null = null;
  private names = new Set<string>();
  private hadGap = false;

  constructor(private readonly path: string) {}

  connect() {
    if (this.source) return;
    const source = openEventStream(this.path);
    this.source = source;
    this.names.clear();
    source.onopen = () => {
      const resumed = this.hadGap;
      this.isOpen = true;
      this.hadGap = false;
      this.listeners.forEach((l) => {
        l.onopen?.();
        if (resumed) l.onresume?.();
      });
    };
    source.onerror = () => this.lost();
    this.listeners.forEach((l) => l.handlers.forEach((_, name) => this.listen(name)));
  }

  disconnect() {
    this.source?.close();
    this.source = null;
  }

  lost() {
    this.isOpen = false;
    this.hadGap = true;
    this.listeners.forEach((l) => l.onerror?.());
  }

  listen(name: string) {
    if (!this.source || this.names.has(name)) return;
    this.names.add(name);
    this.source.addEventListener(name, (event) =>
      this.listeners.forEach((l) => l.handlers.get(name)?.forEach((handle) => handle(event as MessageEvent)))
    );
  }
}

const connections = new Map<string, Connection>();

function pause() {
  connections.forEach((c) => {
    c.disconnect();
    c.lost();
  });
}

function onVisibilityChange() {
  if (document.hidden) pause();
  else connections.forEach((c) => c.connect());
}

/** The server decides who may see what when a stream opens, so a change of user needs new connections. */
export function restartLiveStreams() {
  pause();
  if (!document.hidden) connections.forEach((c) => c.connect());
}

/** The caller must close it. */
export function openLiveStream(path: string): LiveStream {
  if (connections.size === 0) document.addEventListener('visibilitychange', onVisibilityChange);
  const connection = connections.get(path) ?? new Connection(path);
  connections.set(path, connection);

  const listener: Listener = {
    onopen: null,
    onerror: null,
    onresume: null,
    handlers: new Map(),
    addEventListener(name, handler) {
      listener.handlers.set(name, [...(listener.handlers.get(name) ?? []), handler]);
      connection.listen(name);
    },
    close() {
      if (!connection.listeners.delete(listener) || connection.listeners.size > 0) return;
      connection.disconnect();
      connections.delete(path);
      if (connections.size === 0) document.removeEventListener('visibilitychange', onVisibilityChange);
    },
  };
  connection.listeners.add(listener);
  if (!document.hidden) connection.connect();
  if (connection.isOpen) queueMicrotask(() => connection.listeners.has(listener) && listener.onopen?.());
  return listener;
}
