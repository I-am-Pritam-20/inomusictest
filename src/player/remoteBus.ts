// The playback service (notification / lock-screen buttons) and the UI live in
// the same JS runtime while the app is open, so a tiny module-level bus is
// enough for "Next/Previous pressed on the notification" to reach the UI.

export type RemoteCommand = 'next' | 'previous';
type Handler = (command: RemoteCommand) => void;

const handlers = new Set<Handler>();

export const remoteBus = {
  on(handler: Handler): () => void {
    handlers.add(handler);
    return () => {
      handlers.delete(handler);
    };
  },
  emit(command: RemoteCommand): void {
    handlers.forEach((h) => h(command));
  },
};
