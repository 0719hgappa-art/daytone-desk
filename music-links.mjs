const musicHost = ["music", "apple", "com"].join(".");
const embedHost = ["embed", "music", "apple", "com"].join(".");
const hosts = new Set([musicHost, embedHost]);
const pathPattern = /^\/([a-z]{2})\/(album|playlist|song|station)\/([^/]+)(?:\/([^/?#]+))?\/?$/i;

export function parseMusicLink(value) {
  let url;
  try {
    url = new URL(value.trim());
  } catch {
    throw Error("Apple Musicの共有リンクを貼り付けてください。");
  }
  if (url.protocol !== "https:" || !hosts.has(url.hostname) || url.username || url.password || url.port) {
    throw Error("Apple Musicの共有リンクを入力してください。");
  }
  const match = url.pathname.match(pathPattern);
  if (!match) {
    throw Error("曲・アルバム・プレイリストの「共有」からリンクをコピーしてください。");
  }
  const [, storefront, kind, slug, rawId] = match;
  const trackId = url.searchParams.get("i") || "";
  const id = trackId || rawId || slug;
  const cleanPath = `/${storefront.toLowerCase()}/${kind.toLowerCase()}/${slug}${rawId ? "/" + rawId : ""}`;

  const link = new URL("https://" + musicHost + cleanPath);
  const embed = new URL("https://" + embedHost + cleanPath);
  if (trackId) {
    link.searchParams.set("i", trackId);
    embed.searchParams.set("i", trackId);
  }
  return {
    video: trackId || (kind.toLowerCase() === "song" ? id : ""),
    list: kind.toLowerCase() === "playlist" || kind.toLowerCase() === "album" ? id : "",
    kind: kind.toLowerCase(),
    link: link.href,
    embed: embed.href,
  };
}
