import { getContext, setContext } from 'svelte';
import { lookupsApi } from '#lib/api/client.js';

export type LookupCache = {
	values<T = string>(category: string): Promise<T[]>;
};

export function createLookupCache(): LookupCache {
	// eslint-disable-next-line svelte/prefer-svelte-reactivity
	const loaded = new Map<string, Promise<unknown[]>>();
	return {
		values<T>(category: string) {
			let values = loaded.get(category);
			if (!values) {
				values = lookupsApi.getLookup({ category }).then((lookup) => lookup.values as unknown[]);
				loaded.set(category, values);
				values.catch(() => loaded.delete(category));
			}
			return values as Promise<T[]>;
		}
	};
}

const KEY = Symbol('lookup-cache');

export function setLookupCache(cache: LookupCache): void {
	setContext(KEY, cache);
}

export function lookupList<T = string>(category: string): { readonly values: T[] } {
	const cache = getContext<LookupCache | undefined>(KEY) ?? createLookupCache();
	const list = $state({ values: [] as T[] });
	cache.values<T>(category).then(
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
