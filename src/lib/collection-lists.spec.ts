import { describe, expect, it, vi } from 'vitest';
import { keyboardsApi, switchesApi } from '#lib/api/client.js';
import { fetchCollection } from './collection-lists.js';

vi.mock('#lib/api/client.js', () => {
	const empty = vi.fn(async () => ({ items: [] }));
	return {
		keyboardsApi: { listKeyboards: vi.fn() },
		switchesApi: { listSwitches: vi.fn(async () => ({ items: [{ id: 's' }] })) },
		ecPartsApi: { listECParts: empty },
		keycapSetsApi: { listKeycapSets: empty },
		artisansApi: { listArtisans: empty },
		deskmatsApi: { listDeskmats: empty }
	};
});

describe('fetchCollection', () => {
	it("fetches every page of each of the user's lists", async () => {
		vi.mocked(keyboardsApi.listKeyboards)
			.mockResolvedValueOnce({ items: [{ id: 'k1' }], nextCursor: 'next' } as never)
			.mockResolvedValueOnce({ items: [{ id: 'k2' }] } as never);

		const lists = await fetchCollection('user-1');

		expect(lists.keyboards.map((k) => k.id)).toEqual(['k1', 'k2']);
		expect(lists.switches.map((s) => s.id)).toEqual(['s']);
		expect(lists).toMatchObject({ ecParts: [], keycapSets: [], artisans: [], deskmats: [] });
		expect(keyboardsApi.listKeyboards).toHaveBeenLastCalledWith(
			expect.objectContaining({ userId: 'user-1', cursor: 'next' })
		);
		expect(switchesApi.listSwitches).toHaveBeenCalledWith(
			expect.objectContaining({ userId: 'user-1' })
		);
	});
});
