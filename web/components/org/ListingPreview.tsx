import { FestivalBlock } from "@/components/landing/FestivalBlock";
import { SECTION_LABEL } from "./styles";

/** "How it shows on the home list": the real landing block, inert. */
export function ListingPreview({
  name,
  city,
  startsOn,
  endsOn,
  coverUrl,
}: {
  name: string;
  city: string;
  startsOn: string;
  endsOn: string;
  coverUrl: string | null;
}) {
  const today = "2027-01-01";
  return (
    <div className="flex flex-col gap-3">
      <div className={SECTION_LABEL}>HOW IT SHOWS ON THE HOME LIST</div>
      <div className="rounded-3xl border border-[#1F1F1F] bg-[#0C0C0C] p-4">
        <div inert className="pointer-events-none">
          <FestivalBlock
            expanded
            festival={{
              id: "preview",
              slug: "preview",
              name: name.trim() || "Your festival",
              city: city.trim() || "City",
              starts_on: startsOn || today,
              ends_on: endsOn || startsOn || today,
              cover_url: coverUrl,
              lat: null,
              lng: null,
            }}
          />
        </div>
      </div>
    </div>
  );
}
