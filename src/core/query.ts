// Hand-rolled query helpers so the core never depends on RN's partial
// URL/URLSearchParams implementation (a classic source of on-device-only bugs).

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function parseQuery(query: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!query) return out;
  for (const pair of query.split('&')) {
    if (!pair) continue;
    const eq = pair.indexOf('=');
    const rawKey = eq === -1 ? pair : pair.slice(0, eq);
    const rawValue = eq === -1 ? '' : pair.slice(eq + 1);
    out[safeDecode(rawKey.replace(/\+/g, ' '))] = safeDecode(rawValue.replace(/\+/g, ' '));
  }
  return out;
}

export function urlParams(url: string): Record<string, string> {
  const q = url.indexOf('?');
  if (q === -1) return {};
  return parseQuery(url.slice(q + 1).split('#')[0]);
}

/** Replace the value of `key` if present, otherwise append it. */
export function setQueryParam(url: string, key: string, value: string): string {
  const [beforeHash, hash] = url.split('#');
  const q = beforeHash.indexOf('?');
  const base = q === -1 ? beforeHash : beforeHash.slice(0, q);
  const existing = q === -1 ? '' : beforeHash.slice(q + 1);
  const encoded = `${encodeURIComponent(key)}=${encodeURIComponent(value)}`;

  const parts = existing ? existing.split('&') : [];
  let replaced = false;
  const next = parts.map((part) => {
    const eq = part.indexOf('=');
    const k = safeDecode(eq === -1 ? part : part.slice(0, eq));
    if (k === key) {
      replaced = true;
      return encoded;
    }
    return part;
  });
  if (!replaced) next.push(encoded);
  return `${base}?${next.join('&')}${hash !== undefined ? `#${hash}` : ''}`;
}
