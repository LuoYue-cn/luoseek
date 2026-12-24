export function searchOrder(c) {
  const order =
    c.searchPriority === "keenable"
      ? ["keenable", "tavily"]
      : ["tavily", "keenable"];
  const active = order.filter((name) => c[name + "Key"]);
  return c.searchFallback ? active : active.slice(0, 1);
}

export async function webSearch(c, query, signal, request = fetch) {
  for (const name of searchOrder(c)) {
    signal.throwIfAborted();
    const tavily = name === "tavily";
    try {
      const response = await request(
        tavily
          ? "https://api.tavily.com/search"
          : "https://api.keenable.ai/v1/search",
        {
          method: "POST",
          redirect: "error",
          signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]),
          headers: {
            "Content-Type": "application/json",
            ...(tavily
              ? { Authorization: "Bearer " + c.tavilyKey }
              : { "X-API-Key": c.keenableKey }),
          },
          body: JSON.stringify(tavily ? { query, max_results: 5 } : { query }),
        },
      );
      if (!response.ok) {
        await response.body?.cancel();
        continue;
      }
      const { results } = await response.json();
      if (!Array.isArray(results)) continue;
      const hits = results
        .filter(
          (x) =>
            typeof x?.url === "string" &&
            /^https?:\/\//i.test(x.url) &&
            (x.title || x.content || x.snippet),
        )
        .slice(0, 5)
        .map((x) => ({
          title: String(x.title || "").slice(0, 200),
          url: x.url.slice(0, 1500),
          summary: String(x.snippet || x.content || "").slice(0, 1200),
        }));
      if (hits.length)
        return { provider: tavily ? "Tavily" : "Keenable", hits };
    } catch {
      signal.throwIfAborted();
    }
  }
  throw Object.assign(
    new Error("联网搜索失败或无可用结果，请检查搜索配置或关闭联网搜索后重试"),
    { status: 502 },
  );
}
