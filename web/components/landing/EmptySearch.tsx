/** Search with no results (States). */
export function EmptySearch({ query, onClear }: { query: string; onClear: () => void }) {
  return (
    <div className="mt-[120px] flex flex-col items-center gap-2.5 px-5 text-center">
      <div className="text-[22px] font-bold">No festivals match &ldquo;{query.trim()}&rdquo;</div>
      <div className="text-[15px] leading-[1.45] text-[#9A9A9A]">
        Only festivals that joined CROWDCUT show up here. Tell yours about it.
      </div>
      <button
        type="button"
        onClick={onClear}
        className="mt-3.5 flex h-11 items-center rounded-xl bg-white px-[18px] text-[15px] font-semibold text-black"
      >
        Clear search
      </button>
    </div>
  );
}
