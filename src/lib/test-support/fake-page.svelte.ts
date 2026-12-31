// A stand-in for `$app/state`'s page whose params and url, like the real ones, are reactive.
// The url is replaced whole, never mutated, like the real page.url.
/* eslint-disable svelte/prefer-svelte-reactivity */
export const page = $state({
	params: {} as Record<string, string>,
	url: new URL('http://localhost/'),
	shallow: null as { url: URL } | null,
	status: 200,
	state: {}
});

export function goTo(path: string, params: Record<string, string> = {}) {
	page.params = params;
	page.url = new URL(path, 'http://localhost');
	page.shallow = null;
}

// What SvelteKit's replaceState does to the page: page.url stays put.
export async function replaceState(url: string | URL) {
	page.shallow = { url: new URL(String(url)) };
}

export function shownUrl(): URL {
	return page.shallow?.url ?? page.url;
}
