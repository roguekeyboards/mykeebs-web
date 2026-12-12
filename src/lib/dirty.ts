const key = (value: unknown) =>
	JSON.stringify(value, (_key, v: unknown) => (v === undefined ? null : v));

// A cleared number input gives null where the seed had undefined; both count as empty.
export function trackDirty(snapshot: () => unknown): () => boolean {
	const initial = key(snapshot());
	return () => key(snapshot()) !== initial;
}
