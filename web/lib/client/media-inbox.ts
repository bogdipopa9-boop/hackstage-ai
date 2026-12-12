"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { FestivalMediaItem } from "@/lib/data/media";
import type { MediaStatus } from "@/lib/types/db";
import { api } from "./api";
import { useRefreshWhenStale } from "./fresh-links";
import { filterToQuery, matchesFilter, type InboxFilter } from "./media-filter";

export type { FestivalMediaItem };

type Page = { items: FestivalMediaItem[]; next_cursor: string | null };

/**
 * Media inbox list: one filter at a time, keyset pages, hide/unhide via PATCH /api/media/:id.
 * Before the signed links (1 h) expire, the list reloads from its first page.
 */
export function useMediaInbox(festivalId: string) {
  const [filter, setFilter] = useState<InboxFilter>("all");
  const [reloads, setReloads] = useState(0);
  const [items, setItems] = useState<FestivalMediaItem[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error" | "more">("loading");
  // Bumped on every filter change and reload: a "Load more" page answering for an older list is dropped.
  const generation = useRef(0);
  const loadedAt = useRef(0);

  useEffect(() => {
    let alive = true;
    api<Page>(`/api/festivals/${festivalId}/media?${filterToQuery(filter)}`)
      .then((p) => {
        if (!alive) return;
        loadedAt.current = Date.now();
        setItems(p.items);
        setCursor(p.next_cursor);
        setStatus("ready");
      })
      // A failed reload keeps the clips already shown.
      .catch(() => alive && setStatus((s) => (s === "loading" ? "error" : s)));
    return () => {
      alive = false;
    };
  }, [festivalId, filter, reloads]);

  const reload = useCallback(() => {
    generation.current += 1;
    setReloads((n) => n + 1);
  }, []);

  useRefreshWhenStale(loadedAt, reload);

  const select = useCallback(
    (f: InboxFilter) => {
      if (f === filter) return;
      generation.current += 1;
      setItems([]);
      setCursor(null);
      setStatus("loading");
      setFilter(f);
    },
    [filter],
  );

  const loadMore = useCallback(async () => {
    if (!cursor) return;
    const gen = generation.current;
    setStatus("more");
    try {
      const p = await api<Page>(`/api/festivals/${festivalId}/media?${filterToQuery(filter, cursor)}`);
      if (gen !== generation.current) return;
      setItems((list) => [...list, ...p.items.filter((i) => !list.some((x) => x.id === i.id))]);
      setCursor(p.next_cursor);
      setStatus("ready");
    } catch {
      if (gen === generation.current) setStatus("ready");
    }
  }, [festivalId, filter, cursor]);

  /** Returns the previous status on success so the caller can update counts. */
  const setMediaStatus = useCallback(
    async (item: FestivalMediaItem, next: Extract<MediaStatus, "uploaded" | "hidden">) => {
      await api(`/api/media/${item.id}`, { method: "PATCH", body: { status: next } });
      const updated = { ...item, status: next };
      setItems((list) =>
        matchesFilter(updated, filter) ? list.map((i) => (i.id === item.id ? updated : i)) : list.filter((i) => i.id !== item.id),
      );
      return item.status;
    },
    [filter],
  );

  return { filter, select, items, cursor, status, loadMore, setMediaStatus };
}
