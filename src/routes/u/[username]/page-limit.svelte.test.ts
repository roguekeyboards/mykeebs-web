import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import {
	artisansApi,
	buildsApi,
	deskmatsApi,
	ecPartsApi,
	keyboardsApi,
	keycapSetsApi,
	switchesApi
} from '#lib/api/client.js';
import WithUserContext from '#lib/test-support/WithUserContext.svelte';
import { goTo } from '#lib/test-support/fake-page.svelte.js';
import OverviewPage from './+page.svelte';
import KeyboardsPage from './keyboards/+page.svelte';
import SwitchesPage from './switches/+page.svelte';
import ECPartsPage from './ec-parts/+page.svelte';
import KeycapSetsPage from './keycap-sets/+page.svelte';
import ArtisansPage from './artisans/+page.svelte';
import DeskmatsPage from './deskmats/+page.svelte';
import BuildsPage from './builds/+page.svelte';
import KeyboardBuildsPage from './builds/[keyboardId]/+page.svelte';

vi.mock('$app/state', () => import('#lib/test-support/fake-page.svelte.js'));
vi.mock('#lib/auth/auth.svelte.js', () => ({
	auth: { status: 'signed-in', user: { id: 'user-1' } }
}));
vi.mock('#lib/api/client.js', () => {
	const empty = () => vi.fn(async () => ({ items: [] }));
	return {
		profilesApi: { getProfile: vi.fn() },
		keyboardsApi: {
			listKeyboards: empty(),
			getKeyboard: async () => ({ id: 'kb-1', brand: 'Qwertykeys', name: 'Neo65 Cu' })
		},
		switchesApi: { listSwitches: empty() },
		ecPartsApi: { listECParts: empty() },
		keycapSetsApi: { listKeycapSets: empty() },
		artisansApi: { listArtisans: empty() },
		deskmatsApi: { listDeskmats: empty() },
		buildsApi: { listBuilds: empty() },
		lookupsApi: { getLookup: async () => ({ values: [] }) }
	};
});

goTo('/u/rogue.serenity', { username: 'rogue.serenity', keyboardId: 'kb-1' });

const lists = [
	keyboardsApi.listKeyboards,
	switchesApi.listSwitches,
	ecPartsApi.listECParts,
	keycapSetsApi.listKeycapSets,
	artisansApi.listArtisans,
	deskmatsApi.listDeskmats,
	buildsApi.listBuilds
].map((list) => vi.mocked(list));

beforeEach(() => {
	lists.forEach((list) => list.mockClear());
});

describe('collection page size', () => {
	it.each([
		['the overview', OverviewPage, 7],
		['keyboards', KeyboardsPage, 1],
		['switches', SwitchesPage, 1],
		['EC parts', ECPartsPage, 1],
		['keycap sets', KeycapSetsPage, 1],
		['artisans', ArtisansPage, 1],
		['deskmats', DeskmatsPage, 1],
		['builds', BuildsPage, 1],
		["a keyboard's builds", KeyboardBuildsPage, 1]
	])("requests mykeebs-api's largest page on %s", async (_, component, calls) => {
		await render(WithUserContext, { component });

		const made = await vi.waitFor(() => {
			const all = lists.flatMap((list) => list.mock.calls);
			expect(all).toHaveLength(calls);
			return all;
		});
		for (const [request] of made) expect(request).toMatchObject({ limit: 100 });
	});
});
