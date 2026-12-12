import { beforeEach, describe, expect, it, vi } from 'vitest';
import { lookupsApi } from '#lib/api/client.js';
import { deferred, settled } from '#lib/test-support/deferred.js';
import { lookupList, lookupValues, optionsWith } from './lookups.svelte.js';

vi.mock('#lib/api/client.js', () => ({ lookupsApi: { getLookup: vi.fn() } }));

const lookup = (category: string, values: unknown[]) => ({ category, values }) as never;

describe('lookups', () => {
	beforeEach(() => {
		vi.mocked(lookupsApi.getLookup).mockReset();
	});

	it('shares one request between fields loading the same category at once', async () => {
		const pending = deferred<never>();
		vi.mocked(lookupsApi.getLookup).mockReturnValue(pending.promise);

		const first = lookupValues('switch_lube');
		const second = lookupValues('switch_lube');
		pending.resolve(lookup('switch_lube', ['205g0']));

		expect(await first).toEqual(['205g0']);
		expect(await second).toEqual(['205g0']);
		expect(lookupsApi.getLookup).toHaveBeenCalledTimes(1);
	});

	it('asks again once a request has settled, so a failure is not kept', async () => {
		vi.mocked(lookupsApi.getLookup).mockRejectedValueOnce(new Error('offline'));
		await expect(lookupValues('vendor')).rejects.toThrow('offline');

		vi.mocked(lookupsApi.getLookup).mockResolvedValueOnce(lookup('vendor', ['NovelKeys']));
		expect(await lookupValues('vendor')).toEqual(['NovelKeys']);
		expect(lookupsApi.getLookup).toHaveBeenCalledTimes(2);
	});

	it('fills a list when the lookup loads and leaves it empty when it fails', async () => {
		vi.mocked(lookupsApi.getLookup).mockImplementation(async ({ category }) => {
			if (category === 'order_status') throw new Error('offline');
			return lookup(category, ['Delivered']);
		});

		const loaded = lookupList('vendor');
		const failed = lookupList('order_status');
		expect(loaded.values).toEqual([]);
		await settled();

		expect(loaded.values).toEqual(['Delivered']);
		expect(failed.values).toEqual([]);
	});

	it('offers a saved value the lookup no longer has', () => {
		expect(optionsWith(['POM', 'UPE'], 'Nylon')).toEqual(['Nylon', 'POM', 'UPE']);
		expect(optionsWith(['POM', 'UPE'], 'POM')).toEqual(['POM', 'UPE']);
		expect(optionsWith(['POM'], '')).toEqual(['POM']);
	});
});
