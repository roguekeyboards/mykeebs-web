// A stand-in for `$app/state`'s page whose params and url, like the real ones, are reactive.
// The url is replaced whole, never mutated, like the real page.url.
/* eslint-disable svelte/prefer-svelte-reactivity */
export const page = $state({
	params: {} as Record<string, string>,
	url: new URL('http://localhost/'),
	state: {}
});

export function goTo(path: string, params: Record<string, string> = {}) {
	page.params = params;
	page.url = new URL(path, 'http://localhost');
}
