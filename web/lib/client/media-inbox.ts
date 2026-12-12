"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { FestivalMediaItem } from "@/lib/data/media";
import type { MediaStatus } from "@/lib/types/db";
import { api } from "./api";
import { useRefreshWhenStale } from "./fresh-links";
import { inboxQuery } from "./media-filter";

export type { FestivalMediaItem };

type Page = { items: FestivalMediaItem[]; next_cursor: string | null };

/**
 * Media inbox list: every video (hidden ones included), keyset pages, hide/unhide via PATCH /api/media/:id.
 * Before the signed links (1 h) expire, the list reloads from its first page.
 */
export function useMediaInbox(festivalId: string) {
  const [reloads, setReloads] = useState(0);
  const [items, setItems] = useState<FestivalMediaItem[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error" | "more">("loading");
  // Bumped on every reload: a "Load more" page answering for an older list is dropped.
  const generation = useRef(0);
  const loadedAt = useRef(0);

  useEffect(() => {
    let alive = true;
    api<Page>(`/api/festivals/${festivalId}/media?${inboxQuery()}`)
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
  }, [festivalId, reloads]);

  const reload = useCallback(() => {
    generation.current += 1;
    setReloads((n) => n + 1);
  }, []);

  useRefreshWhenStale(loadedAt, reload);

  const loadMore = useCallback(async () => {
    if (!cursor) return;
    const gen = generation.current;
    setStatus("more");
    try {
      const p = await api<Page>(`/api/festivals/${festivalId}/media?${inboxQuery(cursor)}`);
      if (gen !== generation.current) return;
      setItems((list) => [...list, ...p.items.filter((i) => !list.some((x) => x.id === i.id))]);
      setCursor(p.next_cursor);
      setStatus("ready");
    } catch {
      if (gen === generation.current) setStatus("ready");
    }
  }, [festivalId, cursor]);

  /** Updates the tile in place (hidden clips stay listed). Returns the previous status so the caller can update counts. */
  const setMediaStatus = useCallback(
    async (item: FestivalMediaItem, next: Extract<MediaStatus, "uploaded" | "hidden">) => {
      await api(`/api/media/${item.id}`, { method: "PATCH", body: { status: next } });
      const updated = { ...item, status: next };
      setItems((list) => list.map((i) => (i.id === item.id ? updated : i)));
      return item.status;
    },
    [],
  );

  return { items, cursor, status, loadMore, setMediaStatus };
}
