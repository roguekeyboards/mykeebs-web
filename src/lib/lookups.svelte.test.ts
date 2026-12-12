import { page } from 'vitest/browser';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { lookupsApi } from '#lib/api/client.js';
import { deferred } from '#lib/test-support/deferred.js';
import LookupCacheHarness from '#lib/test-support/LookupCacheHarness.svelte';
import { createLookupCache, optionsWith } from './lookups.svelte.js';

vi.mock('#lib/api/client.js', () => ({ lookupsApi: { getLookup: vi.fn() } }));

const lookup = (category: string, values: unknown[]) => ({ category, values }) as never;

describe('lookups', () => {
	beforeEach(() => {
		vi.mocked(lookupsApi.getLookup).mockReset();
	});

	it('fetches a category once, sharing the request between callers', async () => {
		const pending = deferred<never>();
		vi.mocked(lookupsApi.getLookup).mockReturnValue(pending.promise);
		const cache = createLookupCache();

		const first = cache.values('switch_lube');
		const second = cache.values('switch_lube');
		pending.resolve(lookup('switch_lube', ['205g0']));

		expect(await first).toEqual(['205g0']);
		expect(await second).toEqual(['205g0']);
		expect(await cache.values('switch_lube')).toEqual(['205g0']);
		expect(lookupsApi.getLookup).toHaveBeenCalledTimes(1);
	});

	it('asks again after a failure', async () => {
		vi.mocked(lookupsApi.getLookup).mockRejectedValueOnce(new Error('offline'));
		const cache = createLookupCache();
		await expect(cache.values('vendor')).rejects.toThrow('offline');

		vi.mocked(lookupsApi.getLookup).mockResolvedValueOnce(lookup('vendor', ['NovelKeys']));
		expect(await cache.values('vendor')).toEqual(['NovelKeys']);
		expect(lookupsApi.getLookup).toHaveBeenCalledTimes(2);
	});

	it('shares one fetch between fields under a provided cache', async () => {
		vi.mocked(lookupsApi.getLookup).mockResolvedValue(lookup('vendor', ['NovelKeys']));
		await render(LookupCacheHarness, { shared: true });

		await expect
			.element(page.getByLabelText('Other vendor').getByRole('option', { name: 'NovelKeys' }))
			.toBeInTheDocument();
		expect(lookupsApi.getLookup).toHaveBeenCalledTimes(1);
	});

	it('fetches per field without one, and leaves a failed list empty', async () => {
		vi.mocked(lookupsApi.getLookup)
			.mockResolvedValueOnce(lookup('vendor', ['NovelKeys']))
			.mockRejectedValueOnce(new Error('offline'));
		await render(LookupCacheHarness, { shared: false });

		await expect
			.element(
				page.getByLabelText('Vendor', { exact: true }).getByRole('option', { name: 'NovelKeys' })
			)
			.toBeInTheDocument();
		expect(lookupsApi.getLookup).toHaveBeenCalledTimes(2);
		expect(
			(page.getByLabelText('Other vendor').element() as HTMLSelectElement).options.length
		).toBe(1);
	});

	it('offers a saved value the lookup no longer has', () => {
		expect(optionsWith(['POM', 'UPE'], 'Nylon')).toEqual(['Nylon', 'POM', 'UPE']);
		expect(optionsWith(['POM', 'UPE'], 'POM')).toEqual(['POM', 'UPE']);
		expect(optionsWith(['POM'], '')).toEqual(['POM']);
	});
});
