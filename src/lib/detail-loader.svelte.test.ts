import { describe, expect, it } from 'vitest';
import { deferred } from '#lib/test-support/deferred.js';
import { detailLoader } from './detail-loader.svelte.js';

const messages = { failed: 'Could not load this kit.', missing: 'This kit no longer exists.' };

describe('detailLoader', () => {
	it('is open while loading and holds the item once it arrives', async () => {
		const detail = detailLoader<string>(messages);
		const pending = deferred<string>();

		const loading = detail.load(() => pending.promise);
		expect(detail).toMatchObject({ open: true, loading: true, item: null, error: null });
		pending.resolve('Base');
		await loading;

		expect(detail).toMatchObject({ open: true, loading: false, item: 'Base', error: null });
	});

	it('says the item is missing when the fetch finds nothing', async () => {
		const detail = detailLoader<string>(messages);

		await detail.load(async () => null);

		expect(detail).toMatchObject({ item: null, error: 'This kit no longer exists.' });
	});

	it('says it failed when the fetch throws, or when nothing was found and no missing message was given', async () => {
		const detail = detailLoader<string>(messages);
		await detail.load(() => Promise.reject(new Error('network')));
		expect(detail.error).toBe('Could not load this kit.');

		const plain = detailLoader<string>({ failed: 'Could not load this switch.' });
		await plain.load(async () => null);
		expect(plain.error).toBe('Could not load this switch.');
	});

	it('ignores a result that arrives after it was closed', async () => {
		const detail = detailLoader<string>(messages);
		const pending = deferred<string>();

		const loading = detail.load(() => pending.promise);
		detail.close();
		pending.resolve('Base');
		await loading;

		expect(detail).toMatchObject({ open: false, loading: false, item: null, error: null });
	});

	it('keeps only the latest of two loads', async () => {
		const detail = detailLoader<string>(messages);
		const first = deferred<string>();

		const firstLoad = detail.load(() => first.promise);
		await detail.load(async () => 'Novelties');
		first.resolve('Base');
		await firstLoad;

		expect(detail.item).toBe('Novelties');
	});
});
