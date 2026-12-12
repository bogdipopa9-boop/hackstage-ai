import { afterEach, describe, expect, it, vi } from "vitest";
import {
  extractSite,
  fetchText,
  isPrivateAddress,
  isPublicWebUrl,
  logoFromHtml,
  readSignals,
  stylesheetUrls,
  type HostResolver,
} from "@/lib/theme/extract";

const PAGE = "https://fest.test/";

describe("isPublicWebUrl", () => {
  it("accepts public http(s) hosts", () => {
    expect(isPublicWebUrl("https://beach-please.ro")).toBe(true);
    expect(isPublicWebUrl("http://www.untold.com/x?y=1")).toBe(true);
  });
  it("rejects other schemes, IP literals, localhost and internal names", () => {
    for (const u of [
      "ftp://fest.test",
      "file:///etc/passwd",
      "javascript:alert(1)",
      "https://127.0.0.1",
      "http://169.254.169.254/latest/meta-data",
      "http://[::1]/",
      "http://localhost:3000",
      "https://db.internal",
      "https://printer.local",
      "https://intranet",
      "not a url",
    ]) {
      expect(isPublicWebUrl(u), u).toBe(false);
    }
  });
});

describe("logoFromHtml", () => {
  it("takes an img marked as a logo in the header over one further down", () => {
    const html = `<body>
      <main><img src="/img/logo-big.png" alt="logo"></main>
      <header><a class="site-logo"><img src="/img/brand.svg" alt="Fest"></a></header>
    </body>`;
    expect(logoFromHtml(html, PAGE)).toEqual({ url: "https://fest.test/img/brand.svg", from: "img" });
  });

  it("uses data-src and skips data: URIs", () => {
    const html = `<header><img class="logo" src="data:image/gif;base64,R0lGOD" data-src="/lazy-logo.webp"></header>`;
    expect(logoFromHtml(html, PAGE)?.url).toBe("https://fest.test/lazy-logo.webp");
  });

  it("skips sponsor, partner, app store and footer logos", () => {
    const html = `<body>
      <div class="sponsors"><img src="/s/redbull-logo.png"></div>
      <section id="partners-strip"><div><img src="/p/bank-logo.png"></div></section>
      <a class="app-store-badge"><img src="/b/app-store-logo.svg"></a>
      <footer><img src="/f/fest-logo-white.png"></footer>
      <link rel="apple-touch-icon" href="/touch.png">
    </body>`;
    expect(logoFromHtml(html, PAGE)).toEqual({ url: "https://fest.test/touch.png", from: "apple-touch-icon" });
  });

  it("takes the largest apple-touch-icon", () => {
    const html = `<head>
      <link rel="apple-touch-icon" sizes="120x120" href="/t120.png">
      <link rel="apple-touch-icon" sizes="180x180" href="/t180.png">
      <link rel="apple-touch-icon-precomposed" href="/tp.png">
    </head>`;
    expect(logoFromHtml(html, PAGE)).toEqual({ url: "https://fest.test/t180.png", from: "apple-touch-icon" });
  });

  it("takes an SVG or a large favicon, never a small one", () => {
    expect(logoFromHtml(`<link rel="icon" href="/favicon.svg" type="image/svg+xml">`, PAGE)).toEqual({ url: "https://fest.test/favicon.svg", from: "icon" });
    expect(logoFromHtml(`<link rel="icon" sizes="32x32" href="/f32.png"><link rel="icon" sizes="192x192" href="/f192.png">`, PAGE)?.url).toBe("https://fest.test/f192.png");
    expect(logoFromHtml(`<link rel="icon" sizes="32x32" href="/f32.png"><link rel="shortcut icon" href="/favicon.ico">`, PAGE)).toBeNull();
  });

  it("never uses og:image and drops logos on non-public hosts", () => {
    expect(logoFromHtml(`<meta property="og:image" content="https://fest.test/banner.jpg">`, PAGE)).toBeNull();
    expect(logoFromHtml(`<header><img class="logo" src="http://192.168.0.2/logo.png"></header>`, PAGE)).toBeNull();
  });
});

describe("stylesheetUrls", () => {
  it("lists linked stylesheets, absolute, deduplicated, without Google Fonts or private hosts, capped", () => {
    const html = `<head>
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter">
      <link rel="stylesheet" href="/css/app.css">
      <link rel="stylesheet" href="/css/app.css">
      <link rel="preload stylesheet" href="https://cdn.fest.test/theme.css">
      <link rel="stylesheet" href="http://localhost/dev.css">
      <link rel="stylesheet" href="http://10.0.0.5/x.css">
      <link rel="icon" href="/favicon.svg">
      <link rel="stylesheet" href="/a.css"><link rel="stylesheet" href="/b.css"><link rel="stylesheet" href="/c.css">
    </head>`;
    expect(stylesheetUrls(html, PAGE)).toEqual([
      "https://fest.test/css/app.css",
      "https://cdn.fest.test/theme.css",
      "https://fest.test/a.css",
      "https://fest.test/b.css",
    ]);
    expect(stylesheetUrls(html, PAGE, 1)).toEqual(["https://fest.test/css/app.css"]);
  });
});

describe("readSignals", () => {
  const html = `<html><head><title> Fest 2027 </title>
    <meta name="description" content="Three days by the sea">
    <meta property="og:image" content="/og.jpg">
    <link rel="stylesheet" href="/site.css"></head>
    <body><header><img class="logo" src="/logo.png"></header></body></html>`;

  it("reads logo, colour from linked CSS, title, description and og:image", async () => {
    const loadCss = vi.fn(async () => ":root{--brand:#00ff00}");
    const s = await readSignals({ url: PAGE, via: "fetch", html }, loadCss);
    expect(loadCss).toHaveBeenCalledWith(["https://fest.test/site.css"]);
    expect(s).toMatchObject({
      url: PAGE,
      ok: true,
      via: "fetch",
      title: "Fest 2027",
      description: "Three days by the sea",
      ogImage: "https://fest.test/og.jpg",
      logoUrl: "https://fest.test/logo.png",
      logoFrom: "img",
      color: { hex: "#00FF00", from: "css-var" },
    });
  });

  it("does not load stylesheets when the page has a brand-like theme-color", async () => {
    const loadCss = vi.fn(async () => ":root{--brand:#ff0000}");
    const s = await readSignals({ url: PAGE, via: "fetch", html: html.replace("<title>", `<meta name="theme-color" content="#F1FF00"><title>`) }, loadCss);
    expect(loadCss).not.toHaveBeenCalled();
    expect(s.color).toEqual({ hex: "#F1FF00", from: "theme-color" });
  });

  it("loads stylesheets when the theme-color is only black or white", async () => {
    const loadCss = vi.fn(async () => ":root{--primary:#ff00aa}");
    const s = await readSignals({ url: PAGE, via: "fetch", html: html.replace("<title>", `<meta name="theme-color" content="#000000"><title>`) }, loadCss);
    expect(loadCss).toHaveBeenCalledOnce();
    expect(s.color?.hex).toBe("#FF00AA");
  });

  it("the scraper's branding logo wins and its colours are used", async () => {
    const loadCss = vi.fn(async () => "");
    const s = await readSignals(
      { url: PAGE, via: "firecrawl", html: "<p>x</p>", branding: { logo: "/brand-logo.png", colors: { primary: "#F1FF55" } } },
      loadCss,
    );
    expect(s.logoUrl).toBe("https://fest.test/brand-logo.png");
    expect(s.logoFrom).toBe("branding");
    expect(s.color).toEqual({ hex: "#F1FF55", from: "branding" });
  });

  it("ok=false with neither HTML nor branding", async () => {
    const s = await readSignals({ url: PAGE, via: "fetch" }, async () => "");
    expect(s.ok).toBe(false);
    expect(s.color).toBeUndefined();
  });
});

describe("isPrivateAddress", () => {
  it("blocks loopback, private, link-local, CGNAT and 0/8 IPv4", () => {
    for (const ip of ["127.0.0.1", "10.1.2.3", "172.16.0.1", "172.31.255.255", "192.168.1.1", "169.254.169.254", "100.64.0.1", "100.127.255.254", "0.0.0.0", "224.0.0.1", "255.255.255.255"]) {
      expect(isPrivateAddress(ip), ip).toBe(true);
    }
  });
  it("allows public IPv4, including neighbours of the private ranges", () => {
    for (const ip of ["8.8.8.8", "172.15.255.255", "172.32.0.1", "100.63.255.255", "100.128.0.1", "169.255.0.1", "192.169.0.1", "11.0.0.1"]) {
      expect(isPrivateAddress(ip), ip).toBe(false);
    }
  });
  it("blocks ::1, ::, link-local, unique-local, multicast and IPv4-mapped / NAT64 private forms", () => {
    for (const ip of ["::1", "::", "fe80::1", "febf::1", "fc00::1", "fd12:3456::1", "ff02::1", "::ffff:127.0.0.1", "::ffff:7f00:1", "::ffff:10.0.0.1", "::ffff:a9fe:a9fe", "::127.0.0.1", "64:ff9b::10.0.0.1", "[::1]", "fe80::1%en0"]) {
      expect(isPrivateAddress(ip), ip).toBe(true);
    }
  });
  it("allows public IPv6 and mapped public IPv4; anything unparsable is blocked", () => {
    for (const ip of ["2606:4700::6810:84e5", "2a00:1450:4001:80e::200e", "::ffff:8.8.8.8", "64:ff9b::8.8.8.8"]) {
      expect(isPrivateAddress(ip), ip).toBe(false);
    }
    expect(isPrivateAddress("not-an-ip")).toBe(true);
    expect(isPrivateAddress("")).toBe(true);
  });
});

describe("fetchText (SSRF guard)", () => {
  const publicDns: HostResolver = async () => ["93.184.216.34"];
  const page = (body: string, init: ResponseInit = {}) => new Response(body, { status: 200, ...init });
  const redirect = (location: string, status = 302) => new Response(null, { status, headers: { location } });

  afterEach(() => vi.unstubAllGlobals());

  it("fetches a public page without following redirects automatically", async () => {
    const fetchMock = vi.fn(async () => page("<html>hi</html>"));
    vi.stubGlobal("fetch", fetchMock);
    expect(await fetchText("https://fest.test/", 1000, publicDns)).toBe("<html>hi</html>");
    expect(fetchMock).toHaveBeenCalledWith("https://fest.test/", expect.objectContaining({ redirect: "manual" }));
  });

  it("follows public redirects (relative too) and checks every hop", async () => {
    const resolve = vi.fn(publicDns);
    const fetchMock = vi.fn(async (url: string) =>
      url === "https://fest.test/" ? redirect("https://www.fest.test/ro") : url === "https://www.fest.test/ro" ? redirect("/ro/home", 301) : page("home"),
    );
    vi.stubGlobal("fetch", fetchMock);
    expect(await fetchText("https://fest.test/", 1000, resolve)).toBe("home");
    expect(fetchMock.mock.calls.map((c) => c[0])).toEqual(["https://fest.test/", "https://www.fest.test/ro", "https://www.fest.test/ro/home"]);
    expect(resolve.mock.calls.map((c) => c[0])).toEqual(["fest.test", "www.fest.test", "www.fest.test"]);
  });

  it("refuses a redirect to a private IP literal, localhost or another scheme", async () => {
    for (const target of ["http://169.254.169.254/latest/meta-data", "http://localhost:8080/", "file:///etc/passwd", "http://[::1]/"]) {
      const fetchMock = vi.fn(async (url: string) => (url === "https://fest.test/" ? redirect(target) : page("secret")));
      vi.stubGlobal("fetch", fetchMock);
      expect(await fetchText("https://fest.test/", 1000, publicDns), target).toBe("");
      expect(fetchMock, target).toHaveBeenCalledTimes(1);
    }
  });

  it("refuses a host that resolves to a private address, also after a redirect", async () => {
    const fetchMock = vi.fn(async (url: string) => (url === "https://fest.test/" ? redirect("https://evil.test/") : page("secret")));
    vi.stubGlobal("fetch", fetchMock);
    const resolve: HostResolver = async (host) => (host === "evil.test" ? ["93.184.216.34", "10.0.0.7"] : ["93.184.216.34"]);
    expect(await fetchText("https://fest.test/", 1000, resolve)).toBe("");
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const direct = vi.fn(async () => page("secret"));
    vi.stubGlobal("fetch", direct);
    expect(await fetchText("https://internal.fest.test/", 1000, async () => ["::ffff:127.0.0.1"])).toBe("");
    expect(await fetchText("https://nowhere.fest.test/", 1000, async () => [])).toBe("");
    expect(direct).not.toHaveBeenCalled();
  });

  it("stops after 5 redirects", async () => {
    let n = 0;
    const fetchMock = vi.fn(async () => redirect(`https://fest.test/${++n}`));
    vi.stubGlobal("fetch", fetchMock);
    expect(await fetchText("https://fest.test/", 1000, publicDns)).toBe("");
    expect(fetchMock).toHaveBeenCalledTimes(6);
  });

  it("is empty for a non-2xx answer or a redirect without Location, and caps the body", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => page("nope", { status: 404 })));
    expect(await fetchText("https://fest.test/", 1000, publicDns)).toBe("");
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 302 })));
    expect(await fetchText("https://fest.test/", 1000, publicDns)).toBe("");
    vi.stubGlobal("fetch", vi.fn(async () => page("x".repeat(700_000))));
    expect((await fetchText("https://fest.test/", 1000, publicDns)).length).toBe(600_000);
  });

  it("extractSite falls back to the guarded fetch, and fails for a private site", async () => {
    vi.stubEnv("FIRECRAWL_API_KEY", "");
    const fetchMock = vi.fn(async (url: string) =>
      url.endsWith(".css") ? page(":root{--brand:#00ff00}") : page(`<link rel="stylesheet" href="/s.css"><header><img class="logo" src="/l.png"></header>`),
    );
    vi.stubGlobal("fetch", fetchMock);
    const s = await extractSite("https://fest.test/", publicDns);
    expect(s).toMatchObject({ ok: true, via: "fetch", logoUrl: "https://fest.test/l.png", color: { hex: "#00FF00", from: "css-var" } });

    const blocked = await extractSite("https://fest.test/", async () => ["192.168.1.10"]);
    expect(blocked).toEqual({ url: "https://fest.test/", ok: false });
    expect(await extractSite("http://127.0.0.1/", publicDns)).toEqual({ url: "http://127.0.0.1/", ok: false });
    vi.unstubAllEnvs();
  });
});
