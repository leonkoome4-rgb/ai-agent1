// Tavily web search (free tier: app.tavily.com).
// Docs: https://docs.tavily.com/documentation/api-reference/endpoint/search


export interface SearchHit {
  title: string;
  url: string;
  content: string;
}

export interface SearchResult {
  answer: string;
  hits: SearchHit[];
}

export async function tavilySearch(
  query: string,
  { depth = "ultra-fast", maxResults = 2, timeoutMs = 5000 }: { depth?: string; maxResults?: number; timeoutMs?: number } = {}
): Promise<SearchResult | null> {
  const key = process.env.TAVILY_API_KEY;
  if (!key) return null;
  try {
    const res = await fetch("https://api.tavily.com/search", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ query, search_depth: depth, max_results: maxResults, include_answer: true }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) {
      console.error("tavily:", res.status, (await res.text()).slice(0, 300));
      return null;
    }
    const data = (await res.json()) as { answer?: string; results?: SearchHit[] };
    return {
      answer: (data.answer ?? "").replace(/\s+/g, " ").trim(),
      hits: (data.results ?? []).map((r) => ({ title: r.title, url: r.url, content: (r.content ?? "").slice(0, 700) })),
    };
  } catch (e) {
    console.error("tavily:", e instanceof Error ? e.name : e);
    return null;
  }
}

// Other countries (English and Kiswahili names). If none is named, we search about Kenya.
const OTHER_COUNTRIES =
  /\b(tanzania|uganda|rwanda|burundi|ethiopia|somalia|sudan|nigeria|ghana|south africa|afrika kusini|egypt|misri|congo|drc|zambia|malawi|mozambique|zimbabwe|usa|america|united states|marekani|uk|britain|england|uingereza|china|uchina|india|uhindi|japan|japani|germany|ujerumani|france|ufaransa|russia|urusi|ukraine|israel|iran|saudi|uae|dubai|qatar|canada|australia|brazil)\b/i;

/** Add "Kenya" unless the query already says Kenya or names another country. */
export function withKenya(query: string): string {
  if (/\bkenya\b/i.test(query) || OTHER_COUNTRIES.test(query)) return query;
  return `${query} Kenya`;
}

/** "https://www.who.int/news/..." -> "who.int" */
export function siteName(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}
