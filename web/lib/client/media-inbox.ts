"use client";

import { useCallback, useEffect, useState } from "react";
import type { FestivalMediaItem } from "@/lib/data/media";
import type { MediaStatus } from "@/lib/types/db";
import { api } from "./api";
import { filterToQuery, matchesFilter, type InboxFilter } from "./media-filter";

export type { FestivalMediaItem };

type Page = { items: FestivalMediaItem[]; next_cursor: string | null };

/** Media inbox list: one filter at a time, keyset pages, hide/unhide via PATCH /api/media/:id. */
export function useMediaInbox(festivalId: string) {
  const [filter, setFilter] = useState<InboxFilter>("all");
  const [items, setItems] = useState<FestivalMediaItem[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error" | "more">("loading");

  useEffect(() => {
    let alive = true;
    api<Page>(`/api/festivals/${festivalId}/media?${filterToQuery(filter)}`)
      .then((p) => {
        if (!alive) return;
        setItems(p.items);
        setCursor(p.next_cursor);
        setStatus("ready");
      })
      .catch(() => alive && setStatus("error"));
    return () => {
      alive = false;
    };
  }, [festivalId, filter]);

  const select = useCallback(
    (f: InboxFilter) => {
      if (f === filter) return;
      setItems([]);
      setCursor(null);
      setStatus("loading");
      setFilter(f);
    },
    [filter],
  );

  const loadMore = useCallback(async () => {
    if (!cursor) return;
    setStatus("more");
    try {
      const p = await api<Page>(`/api/festivals/${festivalId}/media?${filterToQuery(filter, cursor)}`);
      setItems((list) => [...list, ...p.items.filter((i) => !list.some((x) => x.id === i.id))]);
      setCursor(p.next_cursor);
      setStatus("ready");
    } catch {
      setStatus("ready");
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
