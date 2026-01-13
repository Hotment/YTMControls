const PROXY_PORT = 26540;

export function getProxyUrl(url: string): string | null {
    if (!url || !url.startsWith("http")) return null;
    return url;
}

export function createProxyUrl(url: string): string | null {
    if (!url || !url.startsWith("http")) return null;
    return `http://localhost:${PROXY_PORT}/proxy?url=${encodeURIComponent(url)}`;
}

