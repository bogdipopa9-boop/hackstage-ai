// Artists (added 12 Dec 2026): line-up helpers, website extraction (stubbed Firecrawl + Claude),
// picker carousel math, organizer editor helpers, the fan's choice in the media store, and the
// artist check when clips are registered.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  tables: {} as Record<string, Record<string, unknown> | null>,
  updates: [] as { table: string; values: Record<string, unknown> }[],
  inserts: [] as { table: string; rows: Record<string, unknown>[] }[],
}));

// Chainable stand-in for the Supabase admin client: maybeSingle() returns tables[table], awaiting a
// query gives count 0, insert/update are recorded.
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: (table: string) => {
      const chain: Record<string, unknown> = {};
      const self = () => chain;
      Object.assign(chain, {
        select: self,
        eq: self,
        in: self,
        delete: self,
        maybeSingle: async () => ({ data: db.tables[table] ?? null, error: null }),
        then: (ok: (v: unknown) => unknown, fail?: (e: unknown) => unknown) =>
          Promise.resolve({ count: 0, data: null, error: null }).then(ok, fail),
        insert: async (rows: Record<string, unknown>[]) => {
          db.inserts.push({ table, rows });
          return { error: null };
        },
        update: (values: Record<string, unknown>) => ({
          eq: async () => {
            db.updates.push({ table, values });
            return { error: null };
          },
        }),
      });
      return chain;
    },
  }),
}));
vi.mock("@/lib/storage", async (orig) => ({
  ...(await orig<typeof import("@/lib/storage")>()),
  createSignedUpload: async (_bucket: string, path: string) => ({ path, token: "t", signed_url: `https://s/${path}` }),
}));

const sdk = vi.hoisted(() => ({ create: vi.fn(), opts: [] as unknown[] }));
vi.mock("@anthropic-ai/sdk", () => ({
  default: class {
    messages = { create: sdk.create };
    constructor(opts: unknown) {
      sdk.opts.push(opts);
    }
  },
}));

import type Anthropic from "@anthropic-ai/sdk";
import {
  ArtistInputSchema,
  ArtistListSchema,
  artistCount,
  artistId,
  buildArtists,
  filterArtists,
  findArtist,
  MAX_ARTISTS,
  mergeArtists,
  parseArtists,
  type Artist,
} from "@/lib/artists";
import {
  extractArtists,
  imageInPage,
  lineupScore,
  pageImages,
  pageLinks,
  pickFromSrcset,
  pickLineupUrl,
  promptPage,
  runArtistExtraction,
  toArtists,
  type ScrapedPage,
} from "@/lib/theme/artists";
import { cardLook, centeredIndex, cardOffset, keyTarget, lookFilter, lookTransform } from "@/lib/client/artist-carousel";
import { addArtistName, artistsPatch, isDirty, removeArtist, withFound } from "@/lib/client/artists-editor";
import { useMediaStore, withArtist, type MediaItem } from "@/lib/client/media-store";
import { registerMedia } from "@/lib/data/submissions";
import { DEMO_FESTIVALS } from "@/lib/demo/festivals";
import demoData from "@/lib/demo/festivals.json";

const A = (id: string, name: string, image_url: string | null = null): Artist => ({ id, name, image_url });

beforeEach(() => {
  db.tables = {};
  db.updates = [];
  db.inserts = [];
  sdk.create.mockReset();
  sdk.opts = [];
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

// ---------------------------------------------------------------- lib/artists

describe("buildArtists", () => {
  it("trims, drops empty names, keeps https photos only, builds slug ids in order", () => {
    const list = buildArtists([
      { name: "  DJ   Snake " , image_url: "https://x.test/dj.jpg" },
      { name: "   " },
      { name: "Theo Rose", image_url: "http://x.test/theo.jpg" },
      { name: "ȘATRA B.E.N.Z.", image_url: "javascript:alert(1)" },
    ]);
    expect(list).toEqual([
      A("dj-snake", "DJ Snake", "https://x.test/dj.jpg"),
      A("theo-rose", "Theo Rose"),
      A("satra-b-e-n-z", "ȘATRA B.E.N.Z."),
    ]);
  });
  it("removes case-insensitive duplicates (first wins, a later copy can add the missing photo)", () => {
    const list = buildArtists([{ name: "Puya" }, { name: "PUYA", image_url: "https://x.test/p.jpg" }, { name: "puya" }]);
    expect(list).toEqual([A("puya", "Puya", "https://x.test/p.jpg")]);
  });
  it("makes ids unique (-2) and falls back to 'artist' for names without letters or digits", () => {
    const list = buildArtists([{ name: "DJ Snake" }, { name: "DJ-Snake" }, { name: "★★★" }, { name: "¿?" }]);
    expect(list.map((a) => a.id)).toEqual(["dj-snake", "dj-snake-2", "artist", "artist-2"]);
    expect(ArtistListSchema.safeParse(list).success).toBe(true);
  });
  it("cuts names at 80 characters and caps the list at 200", () => {
    const [long] = buildArtists([{ name: "x".repeat(120) }]);
    expect(long.name).toHaveLength(80);
    const many = buildArtists(Array.from({ length: 250 }, (_, i) => ({ name: `Act ${i}` })));
    expect(many).toHaveLength(MAX_ARTISTS);
    expect(many.at(-1)!.name).toBe("Act 199");
  });
  it("artistId adds to the taken set", () => {
    const taken = new Set(["idk"]);
    expect(artistId("IDK", taken)).toBe("idk-2");
    expect(taken.has("idk-2")).toBe(true);
  });
});

describe("mergeArtists / parseArtists / findArtist", () => {
  it("merge keeps the existing order and ids and appends new names", () => {
    const existing = [A("rava", "RAVA"), A("idk", "IDK")];
    const merged = mergeArtists(existing, [{ name: "idk", image_url: "https://x.test/i.jpg" }, { name: "Pitbull" }]);
    expect(merged).toEqual([A("rava", "RAVA"), A("idk", "IDK", "https://x.test/i.jpg"), A("pitbull", "Pitbull")]);
  });
  it("parse returns [] for null / non-arrays and keeps only valid entries with unique ids", () => {
    expect(parseArtists(null)).toEqual([]);
    expect(parseArtists({ a: 1 })).toEqual([]);
    const raw = [
      A("yeat", "Yeat"),
      { id: "Bad Id", name: "X", image_url: null },
      { id: "x", name: "X", image_url: "http://insecure.test/x.jpg" },
      { id: "y", name: "", image_url: null },
      A("yeat", "Yeat again"),
      A("swae-lee", "Swae Lee", "https://x.test/s.webp"),
    ];
    expect(parseArtists(raw)).toEqual([A("yeat", "Yeat"), A("swae-lee", "Swae Lee", "https://x.test/s.webp")]);
  });
  it("findArtist by id, null for unknown or empty", () => {
    const list = [A("yeat", "Yeat")];
    expect(findArtist(list, "yeat")?.name).toBe("Yeat");
    expect(findArtist(list, "nope")).toBeNull();
    expect(findArtist(list, null)).toBeNull();
    expect(findArtist(list, "")).toBeNull();
  });
});

describe("filterArtists (picker search)", () => {
  const list = [A("satra-b-e-n-z", "ȘATRA B.E.N.Z."), A("dj-snake", "DJ Snake"), A("grasu-xxl", "GRASU XXL")];
  it("is accent-, case- and punctuation-insensitive", () => {
    expect(filterArtists(list, "satra").map((a) => a.id)).toEqual(["satra-b-e-n-z"]);
    expect(filterArtists(list, "benz").map((a) => a.id)).toEqual(["satra-b-e-n-z"]);
    expect(filterArtists(list, "dj  SNAKE").map((a) => a.id)).toEqual(["dj-snake"]);
    expect(filterArtists(list, "djsnake").map((a) => a.id)).toEqual(["dj-snake"]);
    expect(filterArtists(list, "zzz")).toEqual([]);
  });
  it("an empty query returns everything", () => {
    expect(filterArtists(list, "  ")).toHaveLength(3);
  });
});

describe("schemas and labels", () => {
  it("ArtistInputSchema wants a name and an optional https photo", () => {
    expect(ArtistInputSchema.safeParse({ name: "Yeat" }).success).toBe(true);
    expect(ArtistInputSchema.safeParse({ name: "Yeat", image_url: null }).success).toBe(true);
    expect(ArtistInputSchema.safeParse({ name: "Yeat", image_url: "https://x.test/y.jpg" }).success).toBe(true);
    expect(ArtistInputSchema.safeParse({ name: "Yeat", image_url: "http://x.test/y.jpg" }).success).toBe(false);
    expect(ArtistInputSchema.safeParse({ name: "  " }).success).toBe(false);
    expect(ArtistInputSchema.safeParse({ name: "x".repeat(81) }).success).toBe(false);
  });
  it("ArtistListSchema rejects duplicate ids", () => {
    expect(ArtistListSchema.safeParse([A("a", "A"), A("a", "B")]).success).toBe(false);
  });
  it("artistCount", () => {
    expect(artistCount(0)).toBe("No artists yet");
    expect(artistCount(1)).toBe("1 artist");
    expect(artistCount(42)).toBe("42 artists");
  });
});

describe("demo festivals' line-ups", () => {
  const raw = demoData.festivals as { slug: string; artists: unknown[] }[];
  it("every entry is valid, https and its id is the slug of its name", () => {
    for (const f of raw) {
      const parsed = parseArtists(f.artists);
      expect(parsed).toHaveLength(f.artists.length);
      expect(buildArtists(parsed.map(({ name, image_url }) => ({ name, image_url })))).toEqual(parsed);
      for (const a of parsed) expect(a.image_url).toMatch(/^https:\/\//);
    }
  });
  it("Beach, Please! and Untold have line-ups; Electric Castle has none (not readable on its site)", () => {
    const count = Object.fromEntries(DEMO_FESTIVALS.map((f) => [f.slug, f.artists.length]));
    expect(count).toEqual({ "beach-please": 5, untold: 17, "electric-castle": 0 });
  });
});

// ---------------------------------------------------------------- lib/theme/artists (pure parts)

describe("picking the line-up page", () => {
  const home = new URL("https://fest.test/");
  it("scores line-up > artists > program, ignores other sites, files, the homepage and one-artist pages", () => {
    const score = (url: string, text = "") => lineupScore({ url, text }, home);
    expect(score("/line-up")).toBeGreaterThan(score("/artists"));
    expect(score("/artists")).toBeGreaterThan(score("/program"));
    expect(score("https://other.test/lineup", "Line-up")).toBe(0);
    expect(score("/lineup.pdf", "Line-up")).toBe(0);
    expect(score("/#lineup", "Line-up")).toBe(0);
    expect(score("/artists/123456")).toBe(0);
    expect(score("/tickets", "Tickets")).toBe(0);
    expect(score("https://www.fest.test/ro/artisti")).toBeGreaterThan(0);
    expect(score("/2027", "LINE-UP")).toBeGreaterThan(0);
  });
  it("picks the best link (shorter URL on a tie) or null", () => {
    const links = [
      { url: "/program", text: "Program" },
      { url: "https://fest.test/en/line-up#top", text: "Line-up" },
      { url: "/artists/9f8e7d6c5b4a3", text: "DJ Snake" },
      { url: "https://instagram.com/fest", text: "Line-up" },
    ];
    expect(pickLineupUrl("https://fest.test", links)).toBe("https://fest.test/en/line-up");
    expect(pickLineupUrl("https://fest.test", [{ url: "/b/line-up", text: "" }, { url: "/line-up", text: "" }])).toBe(
      "https://fest.test/line-up",
    );
    expect(pickLineupUrl("https://fest.test", [{ url: "/tickets", text: "Tickets" }])).toBeNull();
    expect(pickLineupUrl("not a url", links)).toBeNull();
  });
  it("pageLinks reads markdown links with text (not images) plus Firecrawl's link list", () => {
    const links = pageLinks({
      markdown: "[Line-up](/line-up) ![Poster](/poster.jpg) [![DJ](/dj.jpg) Artists](https://fest.test/artists)",
      links: ["https://fest.test/faq"],
    });
    expect(links).toEqual([
      { url: "/line-up", text: "Line-up" },
      { url: "https://fest.test/artists", text: "Artists" },
      { url: "https://fest.test/faq", text: "" },
    ]);
  });
});

const lineupPage: ScrapedPage = {
  url: "https://fest.test/line-up",
  markdown: [
    "## Line-up 2027",
    "![DJ Snake](https://cdn.fest.test/dj-snake.jpg)",
    "DJ Snake",
    "![logo](https://fest.test/logo.svg)",
    "IDK",
  ].join("\n"),
  html:
    '<ul><li><img src="https://cdn.fest.test/dj-snake.jpg" alt="DJ Snake">DJ Snake</li>' +
    '<li><img srcset="/img/idk-320.webp 320w, /img/idk-640.webp 640w, /img/idk-1280.webp 1280w" alt="IDK">IDK</li>' +
    '<li><img src="data:image/png;base64,AAAA"><img src="http://insecure.test/x.jpg"><img data-src="/img/rava.webp&amp;v=2" alt="RAVA"></li></ul>',
  links: [],
};

describe("images on the page", () => {
  it("pickFromSrcset takes the smallest candidate of at least 600 px, else the largest", () => {
    expect(pickFromSrcset("a.jpg 320w, b.jpg 640w, c.jpg 1280w")).toBe("b.jpg");
    expect(pickFromSrcset("a.jpg 1x, b.jpg 2x")).toBe("b.jpg");
    expect(pickFromSrcset("a.jpg 100w, b.jpg 300w")).toBe("b.jpg");
    expect(pickFromSrcset("")).toBeUndefined();
  });
  it("pageImages: markdown first, then HTML-only images; https only, no svg/data, no duplicates", () => {
    const images = pageImages(lineupPage);
    expect(images.map((i) => i.url)).toEqual([
      "https://cdn.fest.test/dj-snake.jpg",
      "https://fest.test/img/idk-640.webp",
      "https://fest.test/img/rava.webp&v=2",
    ]);
    expect(images[0].label).toBe("DJ Snake");
    expect(images[1].label).toContain('alt="IDK"');
  });
  it("finds photos wrapped in links ([![photo](src) Name](href)) and numbers them in the prompt", () => {
    const page = { url: "https://fest.test/artists", markdown: "[![Yeat](/img/yeat.webp) Yeat](/artists/yeat)", html: "" };
    const images = pageImages(page);
    expect(images).toEqual([{ url: "https://fest.test/img/yeat.webp", label: "Yeat" }]);
    expect(promptPage(page, images)).toBe("[[image 1: Yeat] Yeat](/artists/yeat)");
  });
  it("imageInPage only accepts https URLs written in the page (absolute, &amp; or same-origin relative)", () => {
    expect(imageInPage("https://cdn.fest.test/dj-snake.jpg", lineupPage)).toBe(true);
    expect(imageInPage("https://fest.test/img/idk-640.webp", lineupPage)).toBe(true);
    expect(imageInPage("https://fest.test/img/rava.webp&v=2", lineupPage)).toBe(true);
    expect(imageInPage("https://cdn.fest.test/invented.jpg", lineupPage)).toBe(false);
    expect(imageInPage("https://other.test/img/idk-640.webp", lineupPage)).toBe(false);
    expect(imageInPage("http://insecure.test/x.jpg", lineupPage)).toBe(false);
  });
  it("promptPage numbers the images and lists the HTML-only ones after the text", () => {
    const text = promptPage(lineupPage, pageImages(lineupPage));
    expect(text).toContain("[image 1: DJ Snake]");
    expect(text).not.toContain("logo.svg");
    expect(text).toContain("Images found only in the HTML:");
    expect(text).toMatch(/\[image 2\] alt="IDK"/);
    expect(text).toMatch(/\[image 3\] alt="RAVA"/);
  });
  it("toArtists maps image numbers back to page URLs and drops numbers that point nowhere", () => {
    const images = [...pageImages(lineupPage), { url: "https://cdn.fest.test/invented.jpg", label: "" }];
    const out = toArtists(
      { artists: [{ name: "DJ Snake", image: 1 }, { name: "IDK", image: 2 }, { name: "Ghost", image: 4 }, { name: "Nope", image: 99 }, { name: "dj snake", image: null }] },
      images,
      lineupPage,
    );
    expect(out).toEqual([
      A("dj-snake", "DJ Snake", "https://cdn.fest.test/dj-snake.jpg"),
      A("idk", "IDK", "https://fest.test/img/idk-640.webp"),
      A("ghost", "Ghost"),
      A("nope", "Nope"),
    ]);
  });
});

// ---------------------------------------------------------------- extractArtists (stubbed)

const homePage: ScrapedPage = {
  url: "https://fest.test/",
  markdown: "# Fest 2027\n[Tickets](/tickets) [Line-up](/line-up) [Program](/program)",
  html: "",
  links: ["https://fest.test/line-up", "https://instagram.com/fest"],
};

function fakeClient(response: unknown) {
  const create = vi.fn(async () => response);
  return { client: { messages: { create } } as unknown as Pick<Anthropic, "messages">, create };
}

const toolAnswer = (input: unknown) => ({
  content: [
    { type: "text", text: "Saving the line-up." },
    { type: "tool_use", id: "t1", name: "save_lineup", input },
  ],
});

describe("extractArtists", () => {
  const pages: Record<string, ScrapedPage | null> = {
    "https://fest.test": homePage,
    "https://fest.test/line-up": lineupPage,
  };
  const scrape = vi.fn(async (url: string) => pages[url] ?? null);
  beforeEach(() => scrape.mockClear());

  it("reads the homepage, follows the line-up link and returns Claude's list with page photos only", async () => {
    const { client, create } = fakeClient(
      toolAnswer({ artists: [{ name: "DJ Snake", image: 1 }, { name: "IDK", image: 2 }, { name: "Made Up", image: 42 }] }),
    );
    const out = await extractArtists("https://fest.test", { scrape, client, festivalName: "Fest" });
    expect(scrape.mock.calls.map((c) => c[0])).toEqual(["https://fest.test", "https://fest.test/line-up"]);
    expect(out).toEqual([
      A("dj-snake", "DJ Snake", "https://cdn.fest.test/dj-snake.jpg"),
      A("idk", "IDK", "https://fest.test/img/idk-640.webp"),
      A("made-up", "Made Up"),
    ]);
    const params = (create.mock.calls[0] as unknown[])[0] as Record<string, unknown> & {
      tools: { name: string; strict?: boolean }[];
      messages: { content: string }[];
    };
    expect(params.tool_choice).toEqual({ type: "auto" });
    expect(params.tools[0]).toMatchObject({ name: "save_lineup", strict: true });
    expect(params.messages[0].content).toContain('the music festival "Fest"');
    expect(params.messages[0].content).toContain("[image 1: DJ Snake]");
  });
  it("uses the homepage when there is no line-up link or that page fails", async () => {
    const { client } = fakeClient(toolAnswer({ artists: [{ name: "Yeat", image: null }] }));
    const noLink = vi.fn(async () => ({ ...homePage, markdown: "# Fest", links: [] }));
    expect(await extractArtists("https://fest.test", { scrape: noLink, client })).toEqual([A("yeat", "Yeat")]);
    expect(noLink).toHaveBeenCalledTimes(1);
    const lineupDown = vi.fn(async (url: string) => (url === "https://fest.test" ? homePage : null));
    expect(await extractArtists("https://fest.test", { scrape: lineupDown, client })).toEqual([A("yeat", "Yeat")]);
    expect(lineupDown).toHaveBeenCalledTimes(2);
  });
  it("returns [] when the site can't be read, Claude doesn't call the tool, answers badly or fails", async () => {
    const ok = fakeClient(toolAnswer({ artists: [] }));
    expect(await extractArtists("https://down.test", { scrape: async () => null, client: ok.client })).toEqual([]);
    expect(ok.create).not.toHaveBeenCalled();
    const text = fakeClient({ content: [{ type: "text", text: "No line-up here." }] });
    expect(await extractArtists("https://fest.test", { scrape, client: text.client })).toEqual([]);
    const bad = fakeClient(toolAnswer({ artists: "DJ Snake" }));
    expect(await extractArtists("https://fest.test", { scrape, client: bad.client })).toEqual([]);
    const failing = { messages: { create: vi.fn(async () => Promise.reject(new Error("timeout"))) } };
    expect(
      await extractArtists("https://fest.test", { scrape, client: failing as unknown as Pick<Anthropic, "messages"> }),
    ).toEqual([]);
  });
  it("returns [] without any network call when ANTHROPIC_API_KEY is missing", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    const spy = vi.fn(async () => homePage);
    expect(await extractArtists("https://fest.test", { scrape: spy })).toEqual([]);
    expect(spy).not.toHaveBeenCalled();
  });
});

describe("runArtistExtraction (Firecrawl + Claude stubbed at fetch / SDK level)", () => {
  type Body = { url: string; formats: string[]; onlyMainContent: boolean; timeout: number };
  const firecrawl = (pages: Record<string, ScrapedPage>) => {
    const calls: { body: Body; headers: Record<string, string>; signal: unknown }[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init: { body: string; headers: Record<string, string>; signal: unknown }) => {
        const body = JSON.parse(init.body) as Body;
        calls.push({ body, headers: init.headers, signal: init.signal });
        const page = pages[body.url];
        if (!page) return new Response("nope", { status: 500 });
        return Response.json({
          success: true,
          data: { markdown: page.markdown, html: page.html, links: page.links, metadata: { url: page.url } },
        });
      }),
    );
    return calls;
  };
  beforeEach(() => {
    vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
    vi.stubEnv("FIRECRAWL_API_KEY", "fc-key");
  });

  it("merges what it finds into the saved line-up (existing ids stay) and reports how many", async () => {
    db.tables.festivals = { id: "f1", name: "Fest", website_url: "https://fest.test", artists: [A("dj-snake", "DJ Snake")] };
    const calls = firecrawl({ "https://fest.test": homePage, "https://fest.test/line-up": lineupPage });
    sdk.create.mockResolvedValue(toolAnswer({ artists: [{ name: "DJ Snake", image: 1 }, { name: "IDK", image: null }] }));
    const r = await runArtistExtraction("f1");
    expect(r.found).toBe(2);
    expect(r.artists).toEqual([A("dj-snake", "DJ Snake", "https://cdn.fest.test/dj-snake.jpg"), A("idk", "IDK")]);
    expect(db.updates).toEqual([{ table: "festivals", values: { artists: r.artists } }]);
    expect(sdk.opts[0]).toEqual({ apiKey: "test-key", timeout: 25_000, maxRetries: 0 });
    expect(calls[0].headers.Authorization).toBe("Bearer fc-key");
    expect(calls[0].body).toMatchObject({ url: "https://fest.test", onlyMainContent: false, timeout: 13_000 });
    expect(calls[0].body.formats).toEqual(["markdown", "links", "html"]);
    expect(calls[1].body).toMatchObject({ url: "https://fest.test/line-up", formats: ["markdown", "html"] });
    expect(calls[0].signal).toBeInstanceOf(AbortSignal);
  });
  it("nothing found: records [] for a festival never extracted, leaves an existing list alone", async () => {
    firecrawl({});
    db.tables.festivals = { id: "f1", name: "Fest", website_url: "https://down.test", artists: null };
    expect(await runArtistExtraction("f1")).toEqual({ artists: [], found: 0 });
    expect(db.updates).toEqual([{ table: "festivals", values: { artists: [] } }]);

    db.updates = [];
    db.tables.festivals = { id: "f1", name: "Fest", website_url: "https://down.test", artists: [A("yeat", "Yeat")] };
    expect(await runArtistExtraction("f1")).toEqual({ artists: [A("yeat", "Yeat")], found: 0 });
    expect(db.updates).toEqual([]);
    expect(sdk.create).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------- registerMedia: artist per clip

describe("registerMedia with artist_id", () => {
  const file = { type: "video" as const, mime_type: "video/mp4", size_bytes: 1000, duration_s: 10 };
  beforeEach(() => {
    db.tables.submissions = { id: "s1", festival_id: "f1", contributor_id: "u1", submitted_at: null };
    db.tables.festivals = {
      id: "f1",
      is_published: true,
      ends_on: "2099-12-31",
      artists: [A("dj-snake", "DJ Snake"), A("idk", "IDK")],
    };
  });
  it("stores the id and the name of a line-up artist; clips without one stay untagged", async () => {
    const out = await registerMedia("u1", "s1", [{ ...file, artist_id: "dj-snake" }, { ...file }, { ...file, artist_id: null }]);
    expect(out).toHaveLength(3);
    const rows = db.inserts[0].rows;
    expect(rows.map((r) => [r.artist_id, r.artist_name])).toEqual([
      ["dj-snake", "DJ Snake"],
      [null, null],
      [null, null],
    ]);
  });
  it("an id that isn't on the line-up is a 400 validation error and nothing is inserted", async () => {
    await expect(registerMedia("u1", "s1", [{ ...file, artist_id: "made-up" }])).rejects.toMatchObject({
      status: 400,
      code: "validation",
    });
    db.tables.festivals = { ...db.tables.festivals, artists: null };
    await expect(registerMedia("u1", "s1", [{ ...file, artist_id: "dj-snake" }])).rejects.toMatchObject({ status: 400 });
    expect(db.inserts).toEqual([]);
  });
});

// ---------------------------------------------------------------- picker carousel math

describe("artist carousel", () => {
  it("the centred card is sharp and full size; neighbours shrink, blur and dim; clamped two cards out", () => {
    expect(cardLook(0, 250)).toEqual({ scale: 1, translateX: 0, blur: 0, brightness: 1, opacity: 1, ring: 1 });
    expect(cardLook(1, 250)).toEqual({ scale: 0.84, translateX: -27.5, blur: 6, brightness: 0.5, opacity: 1, ring: 0 });
    expect(cardLook(-1, 250).translateX).toBe(27.5);
    expect(cardLook(5, 250)).toEqual(cardLook(2, 250));
    expect(cardLook(2, 250)).toMatchObject({ scale: 0.78, blur: 8, opacity: 0.65 });
  });
  it("changes continuously while scrolling", () => {
    const half = cardLook(0.5, 250);
    expect(half.blur).toBe(3);
    expect(half.scale).toBeCloseTo(0.92, 5);
    expect(half.ring).toBe(0);
    expect(cardLook(0.1, 250).ring).toBeCloseTo(0.7, 5);
  });
  it("CSS strings", () => {
    expect(lookFilter(cardLook(0, 250))).toBe("none");
    expect(lookFilter(cardLook(1, 250))).toBe("blur(6px) brightness(0.5)");
    expect(lookTransform(cardLook(1, 250))).toBe("translate3d(-27.5px,0,0) scale(0.84)");
  });
  it("offsets and the centred index follow scrollLeft / step", () => {
    expect(cardOffset(3, 524, 262)).toBe(1);
    expect(cardOffset(0, 0, 0)).toBe(0);
    expect(centeredIndex(0, 262, 5)).toBe(0);
    expect(centeredIndex(400, 262, 5)).toBe(2);
    expect(centeredIndex(9999, 262, 5)).toBe(4);
    expect(centeredIndex(-30, 262, 5)).toBe(0);
    expect(centeredIndex(100, 0, 5)).toBe(0);
  });
  it("keyboard: arrows, Home/End, PageUp/PageDown; other keys are not ours", () => {
    expect(keyTarget("ArrowRight", 0, 3)).toBe(1);
    expect(keyTarget("ArrowRight", 2, 3)).toBe(2);
    expect(keyTarget("ArrowLeft", 0, 3)).toBe(0);
    expect(keyTarget("ArrowUp", 2, 3)).toBe(1);
    expect(keyTarget("End", 0, 3)).toBe(2);
    expect(keyTarget("Home", 2, 3)).toBe(0);
    expect(keyTarget("PageDown", 1, 20)).toBe(6);
    expect(keyTarget("PageUp", 3, 20)).toBe(0);
    expect(keyTarget("Enter", 0, 3)).toBeNull();
    expect(keyTarget("ArrowRight", 0, 0)).toBeNull();
  });
});

// ---------------------------------------------------------------- organizer editor helpers

describe("artists editor", () => {
  const list = [A("yeat", "Yeat"), A("swae-lee", "Swae Lee", "https://x.test/s.webp")];
  it("adds a name, or says why not", () => {
    expect(addArtistName(list, "  Ken   Carson ").list?.at(-1)).toEqual(A("ken-carson", "Ken Carson"));
    expect(addArtistName(list, "   ").error).toBe("Type a name first.");
    expect(addArtistName(list, "x".repeat(81)).error).toBe("Keep it under 80 characters.");
    expect(addArtistName(list, "YEAT").error).toBe("Already on the list.");
    const full = buildArtists(Array.from({ length: MAX_ARTISTS }, (_, i) => ({ name: `Act ${i}` })));
    expect(addArtistName(full, "One more").error).toBe("At most 200 artists.");
  });
  it("removes, detects changes and builds the PATCH body (names + photos, no ids)", () => {
    expect(removeArtist(list, "yeat")).toEqual([A("swae-lee", "Swae Lee", "https://x.test/s.webp")]);
    expect(isDirty(list, [...list])).toBe(false);
    expect(isDirty(list, [list[1], list[0]])).toBe(true);
    expect(isDirty(list, list.slice(1))).toBe(true);
    expect(isDirty([A("yeat", "Yeat", "https://x.test/y.jpg"), list[1]], list)).toBe(true);
    expect(artistsPatch(list)).toEqual({
      artists: [
        { name: "Yeat", image_url: null },
        { name: "Swae Lee", image_url: "https://x.test/s.webp" },
      ],
    });
  });
  it("found artists are appended after the unsaved draft", () => {
    expect(withFound(list, [A("yeat", "YEAT", "https://x.test/y.jpg"), A("trippie-redd", "Trippie Redd")])).toEqual([
      A("yeat", "Yeat", "https://x.test/y.jpg"),
      list[1],
      A("trippie-redd", "Trippie Redd"),
    ]);
  });
});

// ---------------------------------------------------------------- the fan's choice in the media store

describe("media store: artist choice", () => {
  const item = (id: string, o: Partial<MediaItem> = {}): MediaItem => ({
    id,
    file: new File([], `${id}.mp4`),
    url: `blob:${id}`,
    type: "video",
    mime: "video/mp4",
    size: 1000,
    duration: 10,
    issue: null,
    ...o,
  });
  afterEach(() => useMediaStore.setState({ slug: null, items: [], artistId: null }));

  it("withArtist tags, untags, and returns the same item when nothing changes", () => {
    const a = item("a");
    expect(withArtist(a, null)).toBe(a);
    expect(withArtist(a, "")).toBe(a);
    const tagged = withArtist(a, "yeat");
    expect(tagged.artist_id).toBe("yeat");
    expect(withArtist(tagged, "yeat")).toBe(tagged);
    expect(withArtist(tagged, null).artist_id).toBeUndefined();
  });
  it("setArtist tags every selected clip; switching festival forgets the choice", () => {
    useMediaStore.setState({ slug: "untold", items: [item("a"), item("b", { artist_id: "idk" })], artistId: null });
    useMediaStore.getState().setArtist("dj-snake");
    expect(useMediaStore.getState().artistId).toBe("dj-snake");
    expect(useMediaStore.getState().items.map((i) => i.artist_id)).toEqual(["dj-snake", "dj-snake"]);
    useMediaStore.getState().setArtist(null);
    expect(useMediaStore.getState().items.map((i) => i.artist_id)).toEqual([undefined, undefined]);
    useMediaStore.getState().setArtist("rava");
    useMediaStore.getState().selectFestival("untold");
    expect(useMediaStore.getState().artistId).toBe("rava");
    useMediaStore.getState().selectFestival("beach-please");
    expect(useMediaStore.getState().artistId).toBeNull();
    expect(useMediaStore.getState().items).toEqual([]);
  });
});
