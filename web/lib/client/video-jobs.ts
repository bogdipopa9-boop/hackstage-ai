"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { JobWithOutputs } from "@/lib/data/jobs";
import type { OutputItem } from "@/lib/data/outputs";
import { api } from "./api";
import { isUnfinished } from "./job-status";
import { POLL_MS } from "./org-festival";

export type { JobWithOutputs, OutputItem };

/** Newest finished job that has an output: the featured card. */
export function featuredJob(jobs: JobWithOutputs[]): JobWithOutputs | null {
  return jobs.find((j) => j.status === "done" && j.outputs.length > 0) ?? null;
}

/**
 * Videos tab data: GET /api/festivals/:id/video-jobs once, then GET /api/video-jobs/:id every 3 s
 * for each unfinished job (spec 04). Create posts the modal answers; retry re-sends a failed job.
 */
export function useVideoJobs(festivalId: string, enabled = true) {
  const [jobs, setJobs] = useState<JobWithOutputs[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");

  const replace = useCallback((job: JobWithOutputs) => {
    setJobs((list) => (list.some((j) => j.id === job.id) ? list.map((j) => (j.id === job.id ? job : j)) : [job, ...list]));
  }, []);

  const load = useCallback(async () => {
    try {
      setJobs(await api<JobWithOutputs[]>(`/api/festivals/${festivalId}/video-jobs`));
      setStatus("ready");
    } catch {
      setStatus("error");
    }
  }, [festivalId]);

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    api<JobWithOutputs[]>(`/api/festivals/${festivalId}/video-jobs`)
      .then((list) => {
        if (!alive) return;
        setJobs(list);
        setStatus("ready");
      })
      .catch(() => alive && setStatus("error"));
    return () => {
      alive = false;
    };
  }, [festivalId, enabled]);

  const unfinishedKey = useMemo(
    () => jobs.filter((j) => isUnfinished(j.status)).map((j) => j.id).join(","),
    [jobs],
  );

  useEffect(() => {
    if (!unfinishedKey) return;
    const ids = unfinishedKey.split(",");
    const t = setInterval(() => {
      for (const id of ids) {
        api<JobWithOutputs>(`/api/video-jobs/${id}`)
          .then(replace)
          .catch(() => {
            // keep polling
          });
      }
    }, POLL_MS);
    return () => clearInterval(t);
  }, [unfinishedKey, replace]);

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

  const setOutputPublic = useCallback(
    async (output: OutputItem, isPublic: boolean) => {
      const updated = await api<OutputItem>(`/api/outputs/${output.id}`, { method: "PATCH", body: { is_public: isPublic } });
      setJobs((list) =>
        list.map((j) =>
          j.id === output.job_id ? { ...j, outputs: j.outputs.map((o) => (o.id === output.id ? { ...o, ...updated } : o)) } : j,
        ),
      );
    },
    [],
  );

  return { jobs, status, reload: load, create, retry, setOutputPublic };
}
