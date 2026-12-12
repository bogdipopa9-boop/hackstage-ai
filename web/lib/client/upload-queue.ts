// Pure upload queue (spec 07 step 3): N in parallel, each file retried, progress per file,
// and it waits for the network instead of burning retries while offline.

export type TaskStatus = "queued" | "waiting" | "uploading" | "done" | "failed";

export type TaskState = {
  status: TaskStatus;
  /** 0..1 */
  progress: number;
  /** Failed attempts made while online. */
  failures: number;
  error?: string;
};

export type Uploader<T> = (task: T, onProgress: (p: number) => void) => Promise<void>;

export type QueueOptions<T> = {
  upload: Uploader<T>;
  concurrency?: number;
  /** Extra attempts after the first one. */
  retries?: number;
  onChange?: (index: number, state: TaskState) => void;
  isOnline?: () => boolean;
  waitOnline?: () => Promise<void>;
  delay?: (ms: number) => Promise<void>;
};

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export async function runQueue<T>(tasks: T[], opts: QueueOptions<T>): Promise<TaskState[]> {
  const concurrency = Math.max(1, opts.concurrency ?? 3);
  const retries = Math.max(0, opts.retries ?? 2);
  const isOnline = opts.isOnline ?? (() => true);
  const waitOnline = opts.waitOnline ?? (async () => {});
  const delay = opts.delay ?? sleep;

  const states: TaskState[] = tasks.map(() => ({ status: "queued", progress: 0, failures: 0 }));
  const update = (i: number, patch: Partial<TaskState>) => {
    states[i] = { ...states[i], ...patch };
    opts.onChange?.(i, states[i]);
  };

  let next = 0;
  const worker = async () => {
    while (next < tasks.length) {
      const i = next++;
      for (;;) {
        if (!isOnline()) {
          update(i, { status: "waiting" });
          await waitOnline();
        }
        update(i, { status: "uploading", progress: 0, error: undefined });
        try {
          await opts.upload(tasks[i], (p) => update(i, { progress: Math.max(0, Math.min(1, p)) }));
          update(i, { status: "done", progress: 1 });
          break;
        } catch (err) {
          const error = err instanceof Error ? err.message : String(err);
          if (!isOnline()) {
            // Lost the signal mid-upload: not the file's fault, try again when back.
            update(i, { status: "waiting", progress: 0, error });
            continue;
          }
          const failures = states[i].failures + 1;
          if (failures > retries) {
            update(i, { status: "failed", progress: 0, failures, error });
            break;
          }
          update(i, { status: "queued", progress: 0, failures, error });
          await delay(500 * failures);
        }
      }
    }
  };

  await Promise.all(Array.from({ length: Math.min(concurrency, tasks.length) }, worker));
  return states;
}

/** Overall 0..1 progress weighted by file size. */
export function overallProgress(items: { size: number; progress: number }[]): number {
  const total = items.reduce((a, b) => a + Math.max(1, b.size), 0);
  if (!total) return 0;
  return items.reduce((a, b) => a + Math.max(1, b.size) * b.progress, 0) / total;
}
