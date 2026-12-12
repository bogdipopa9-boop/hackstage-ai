export type ChecklistItem = { title: string; detail: string };

/** Ticks while the logo and colour are fetched (OrgThemeGen): done rows white, the current one bright, the rest dim. */
export function SetupChecklist({ items, done }: { items: ChecklistItem[]; done: number }) {
  return (
    <ol className="m-0 flex list-none flex-col p-0" aria-label="Getting your logo and colour">
      {items.map((it, i) => {
        const ok = i < done;
        const now = i === done;
        return (
          <li
            key={it.title}
            className="flex items-center gap-3.5 border-t border-[#1A1A1A] py-3.5 transition-opacity duration-300"
            style={{ opacity: ok || now ? 1 : 0.35 }}
            aria-current={now ? "step" : undefined}
          >
            <span
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-[1.5px] transition-colors"
              style={{ borderColor: ok ? "#fff" : "#3A3A3A", background: ok ? "#fff" : "transparent" }}
            >
              {ok ? (
                <svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#000" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M5 12l5 5 9-10" />
                </svg>
              ) : now ? (
                <span className="h-2 w-2 animate-pulse rounded-full bg-white" />
              ) : null}
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-[15px] font-semibold">{it.title}</div>
              <div className="truncate text-[13px] text-[#8A8A8A]">{it.detail}</div>
              <span className="sr-only">{ok ? "done" : now ? "in progress" : "waiting"}</span>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
