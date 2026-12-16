const keys = ["utm_source", "utm_campaign", "utm_medium", "utm_content", "utm_term", "utm_id"] as const;

/**
 * UTM parameters of the current page. Only a single, reasonably sized value
 * counts as attribution: repeated or oversized parameters become empty.
 */
export function trafficParameters(search: string): Record<string, string> {
  const params = new URLSearchParams(search);
  return Object.fromEntries(
    keys.flatMap((key) => {
      const values = params.getAll(key);
      return values.length ? [[key, values.length === 1 && values[0].length <= 300 ? values[0] : ""]] : [];
    }),
  );
}
