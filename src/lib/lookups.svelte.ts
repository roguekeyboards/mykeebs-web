import { lookupsApi } from '#lib/api/client.js';

// eslint-disable-next-line svelte/prefer-svelte-reactivity
const inFlight = new Map<string, Promise<unknown[]>>();

export function lookupValues<T = string>(category: string): Promise<T[]> {
	let values = inFlight.get(category);
	if (!values) {
		values = lookupsApi.getLookup({ category }).then((lookup) => lookup.values as unknown[]);
		inFlight.set(category, values);
		const forget = () => inFlight.delete(category);
		values.then(forget, forget);
	}
	return values as Promise<T[]>;
}

export function lookupList<T = string>(category: string): { readonly values: T[] } {
	const list = $state({ values: [] as T[] });
	lookupValues<T>(category).then(
		(values) => {
			list.values = values;
		},
		() => {}
	);
	return list;
}

export function optionsWith(loaded: readonly string[], current: string): readonly string[] {
	return current && !loaded.includes(current) ? [current, ...loaded] : loaded;
}
