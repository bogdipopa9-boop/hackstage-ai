"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { JobWithOutputs } from "@/lib/data/jobs";
import type { OutputItem } from "@/lib/data/outputs";
import { api, ApiClientError } from "./api";
import { useRefreshWhenStale } from "./fresh-links";
import { isUnfinished, stopsPolling } from "./job-status";
import { POLL_MS } from "./org-festival";

export type { JobWithOutputs, OutputItem };

/** Newest finished job that has an output: the featured card. */
export function featuredJob(jobs: JobWithOutputs[]): JobWithOutputs | null {
  return jobs.find((j) => j.status === "done" && j.outputs.length > 0) ?? null;
}

/** Jobs to poll: unfinished ones, minus those whose polling answered a 4xx. */
export function pollIds(jobs: Pick<JobWithOutputs, "id" | "status">[], stopped: readonly string[]): string[] {
  return jobs.filter((j) => isUnfinished(j.status) && !stopped.includes(j.id)).map((j) => j.id);
}

/**
 * Videos tab data: GET /api/festivals/:id/video-jobs once, then GET /api/video-jobs/:id every 3 s
 * for each unfinished job (spec 04). Create posts the modal answers; retry re-sends a failed job.
 * The whole list reloads before its signed links (1 h) expire.
 */
export function useVideoJobs(festivalId: string, enabled = true) {
  const [jobs, setJobs] = useState<JobWithOutputs[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [stopped, setStopped] = useState<string[]>([]);
  const loadedAt = useRef(0);

  const replace = useCallback((job: JobWithOutputs) => {
    setJobs((list) => (list.some((j) => j.id === job.id) ? list.map((j) => (j.id === job.id ? job : j)) : [job, ...list]));
  }, []);

  const fetchAll = useCallback(async () => {
    const list = await api<JobWithOutputs[]>(`/api/festivals/${festivalId}/video-jobs`);
    loadedAt.current = Date.now();
    return list;
  }, [festivalId]);

  /** Reload (fresh signed links); a failed reload keeps the list already shown. */
  const load = useCallback(async () => {
    try {
      setJobs(await fetchAll());
      setStopped([]);
      setStatus("ready");
    } catch {
      setStatus((s) => (s === "ready" ? s : "error"));
    }
  }, [fetchAll]);

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    fetchAll()
      .then((list) => {
        if (!alive) return;
        setJobs(list);
        setStatus("ready");
      })
      .catch(() => alive && setStatus("error"));
    return () => {
      alive = false;
    };
  }, [fetchAll, enabled]);

  useRefreshWhenStale(loadedAt, load, enabled);

  const pollKey = useMemo(() => pollIds(jobs, stopped).join(","), [jobs, stopped]);

  useEffect(() => {
    if (!pollKey) return;
    const ids = pollKey.split(",");
    const t = setInterval(() => {
      for (const id of ids) {
        api<JobWithOutputs>(`/api/video-jobs/${id}`)
          .then(replace)
          .catch((err) => {
            // 4xx (gone, not yours, signed out) will not fix itself; anything else: keep polling.
            if (err instanceof ApiClientError && stopsPolling(err.status)) {
              setStopped((s) => (s.includes(id) ? s : [...s, id]));
            }
          });
      }
    }, POLL_MS);
    return () => clearInterval(t);
  }, [pollKey, replace]);

  const create = useCallback(
    async (body: { kind: string; options: Record<string, unknown> }) => {
      const job = await api<JobWithOutputs>(`/api/festivals/${festivalId}/video-jobs`, { method: "POST", body });
      replace(job);
      return job;
    },
    [festivalId, replace],
  );

  const retry = useCallback(
    async (jobId: string) => {
      setStopped((s) => s.filter((id) => id !== jobId));
      setJobs((list) => list.map((j) => (j.id === jobId ? { ...j, status: "queued", error: null, progress: null } : j)));
      try {
        replace(await api<JobWithOutputs>(`/api/videos/${jobId}/retry`, { method: "POST" }));
      } catch {
        const fresh = await api<JobWithOutputs>(`/api/video-jobs/${jobId}`).catch(() => null);
        if (fresh) replace(fresh);
        throw new Error("retry failed");
      }
    },
    [replace],
  );

  /**
   * Only `is_public` is taken from the answer: its fresh signed URL would swap the featured
   * player's source and restart playback (links are refreshed by the stale reload instead).
   */
  const setOutputPublic = useCallback(async (output: OutputItem, isPublic: boolean) => {
    const updated = await api<OutputItem>(`/api/outputs/${output.id}`, { method: "PATCH", body: { is_public: isPublic } });
    setJobs((list) =>
      list.map((j) =>
        j.id === output.job_id
          ? { ...j, outputs: j.outputs.map((o) => (o.id === output.id ? { ...o, is_public: updated.is_public } : o)) }
          : j,
      ),
    );
  }, []);

  return { jobs, status, reload: load, create, retry, setOutputPublic };
}
