import { page } from '$app/state';

// replaceState leaves page.url as it was and puts the new address in page.shallow.
export function currentUrl() {
	return page.shallow?.url ?? page.url;
}
