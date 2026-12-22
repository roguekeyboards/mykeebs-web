import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushSync } from 'svelte';
import type { Build, GalleryImage, Image } from '@roguekeyboards/mykeebs-api-client';
import { conflict, problemError } from '#lib/test-support/api-errors.js';
import { deferred } from '#lib/test-support/deferred.js';
import { resetPolls, runPollChecks } from '#lib/test-support/fake-moderation-poll.js';
import { ORDER_NOT_SAVED } from '#lib/image-order.js';
import { ImageTooLargeError } from '#lib/image-errors.js';
import {
	CollectionPage,
	galleryImages,
	singleImage,
	type CollectionPageOptions
} from './collection-page.svelte.js';

vi.mock('#lib/moderation-poll.js', () => import('#lib/test-support/fake-moderation-poll.js'));

type Widget = { id: string; name: string; image?: Image; images?: GalleryImage[] };
type WidgetInput = { name: string };

const approved = (url: string): Image => ({ url, status: 'approved' });
const pending = (url: string): Image => ({ url, status: 'pending' });

let cleanups: (() => void)[] = [];

afterEach(() => {
	for (const cleanup of cleanups) cleanup();
	cleanups = [];
	resetPolls();
});

function setup(overrides: Partial<CollectionPageOptions<Widget, WidgetInput>> = {}) {
	let items: Widget[] = [];
	const list = {
		refresh: vi.fn(async () => {}),
		updateItem: vi.fn((id: string, update: (item: Widget) => Widget) => {
			items = items.map((item) => (item.id === id ? update(item) : item));
		}),
		getItems: () => items
	};
	const api = {
		get: vi.fn(async (id: string): Promise<Widget> => ({ id, name: 'Fresh' })),
		create: vi.fn(async (input: WidgetInput): Promise<Widget> => ({ id: 'w1', ...input })),
		update: vi.fn(async (id: string, input: WidgetInput): Promise<Widget> => ({ id, ...input })),
		delete: vi.fn(async (): Promise<unknown> => undefined),
		uploadImage: vi.fn(async (): Promise<void> => {}),
		deleteImage: vi.fn(async (): Promise<unknown> => undefined)
	};
	const options = {
		noun: 'widget',
		key: (widget: Widget) => widget.id,
		...api,
		list: () => list,
		images: singleImage<Widget>(),
		...overrides
	};
	let collection!: CollectionPage<Widget, WidgetInput>;
	cleanups.push(
		$effect.root(() => {
			collection = new CollectionPage(options);
		})
	);
	return {
		collection,
		options: api,
		list,
		setItems(next: Widget[]) {
			items = next;
		}
	};
}

describe('CollectionPage', () => {
	describe('open', () => {
		it('shows the item and leaves its images alone when none is pending or broken', () => {
			const { collection, options } = setup();
			const widget = { id: 'w1', name: 'Base', image: approved('a.webp') };

			collection.open(widget);

			expect(collection.modal).toEqual({ mode: 'view', item: widget });
			expect(options.get).not.toHaveBeenCalled();
		});

		it('re-fetches an item whose photo failed and takes only the fresh image', async () => {
			const { collection, options, setItems } = setup();
			const widget = { id: 'w1', name: 'Base', image: approved('old.webp') };
			setItems([widget]);
			options.get.mockResolvedValue({ id: 'w1', name: 'Renamed', image: approved('new.webp') });
			collection.failedImages.add('old.webp');

			collection.open(widget);
			await vi.waitFor(() =>
				expect(collection.modal).toMatchObject({ item: { image: { url: 'new.webp' } } })
			);

			expect(collection.modal).toMatchObject({ mode: 'view', item: { name: 'Base' } });
		});

		it('polls an item with a pending photo until it is approved', async () => {
			const { collection, options, setItems, list } = setup();
			setItems([{ id: 'w1', name: 'Base', image: pending('a.webp') }]);
			flushSync();
			options.get.mockResolvedValue({ id: 'w1', name: 'Base', image: approved('a.webp') });

			await runPollChecks();

			expect(list.getItems()[0].image?.status).toBe('approved');
			expect(collection.modal.mode).toBe('closed');
		});
	});

	describe('create', () => {
		it('closes after a create that saved everything', async () => {
			const { collection, options, list } = setup();
			collection.openCreate();

			await collection.create({ name: 'Base' }, [new File(['x'], 'a.png')]);

			expect(options.uploadImage).toHaveBeenCalledWith('w1', expect.any(File));
			expect(list.refresh).toHaveBeenCalled();
			expect(collection).toMatchObject({ saving: false, notice: null, saveError: null });
			expect(collection.modal.mode).toBe('closed');
		});

		it('says so when the create fails', async () => {
			const { collection, options } = setup();
			options.create.mockRejectedValue(new Error('network'));
			collection.openCreate();

			await collection.create({ name: 'Base' });

			expect(collection).toMatchObject({
				saving: false,
				saveError: 'Could not create this widget.'
			});
			expect(collection.modal.mode).toBe('create');
		});

		it('reopens the new item for editing, freshly fetched, when a photo failed', async () => {
			const { collection, options } = setup();
			options.uploadImage.mockRejectedValue(new ImageTooLargeError());
			collection.openCreate();

			await collection.create({ name: 'Base' }, [new File(['x'], 'a.png')]);

			expect(collection.modal).toEqual({ mode: 'edit', item: { id: 'w1', name: 'Fresh' } });
			expect(collection.photoNotice).toMatch(/^The widget was added, but its photo wasn't\./);
			expect(collection.formError).toBe(collection.photoNotice);
		});

		it('closes with a notice when uploads are unavailable', async () => {
			const { collection, options } = setup();
			options.uploadImage.mockRejectedValue(problemError(429, { status: 429 }));
			collection.openCreate();

			await collection.create({ name: 'Base' }, [new File(['x'], 'a.png')]);

			expect(collection.modal.mode).toBe('closed');
			expect(collection.notice).toMatch(/Uploads unavailable/);
		});

		it('reopens with the follow-up save’s message, and the photos after it', async () => {
			const { collection, options } = setup();
			options.uploadImage.mockRejectedValue(new Error('network'));
			collection.openCreate();

			await collection.create(
				{ name: 'Base' },
				[new File(['x'], 'a.png')],
				async () => 'Parts failed.'
			);

			expect(collection.modal.mode).toBe('edit');
			expect(collection.saveError).toBe('Parts failed.');
			expect(collection.photoNotice).toMatch(/^Its photo wasn't added either\./);
			expect(collection.formError).toBe(`Parts failed. ${collection.photoNotice}`);
		});

		it('shows the new item when asked to', async () => {
			const { collection } = setup({ viewAfterCreate: true });
			collection.openCreate();

			await collection.create({ name: 'Base' });

			expect(collection.modal).toEqual({ mode: 'view', item: { id: 'w1', name: 'Base' } });
		});

		it('keeps the notice when the dialog was closed during the save', async () => {
			const { collection, options } = setup();
			options.uploadImage.mockRejectedValue(new Error('network'));
			const created = deferred<Widget>();
			options.create.mockReturnValue(created.promise);
			collection.openCreate();

			const saving = collection.create({ name: 'Base' }, [new File(['x'], 'a.png')]);
			collection.close();
			created.resolve({ id: 'w1', name: 'Base' });
			await saving;

			expect(collection.modal.mode).toBe('closed');
			expect(collection.notice).toBe("The widget was added, but its photo wasn't. Add it again.");
		});
	});

	describe('update', () => {
		it('shows the saved item and refreshes the list', async () => {
			const { collection, list } = setup();
			collection.openEdit({ id: 'w1', name: 'Base' });

			await collection.update('w1', { name: 'Renamed' });

			expect(collection.modal).toEqual({ mode: 'view', item: { id: 'w1', name: 'Renamed' } });
			expect(list.refresh).toHaveBeenCalled();
		});

		it('stays in the form when the save fails', async () => {
			const { collection, options } = setup();
			options.update.mockRejectedValue(new Error('network'));
			vi.spyOn(console, 'error').mockImplementation(() => {});
			collection.openEdit({ id: 'w1', name: 'Base' });

			await collection.update('w1', { name: 'Renamed' });

			expect(collection.modal.mode).toBe('edit');
			expect(collection.saveError).toBe('Could not save your changes.');
		});

		it('stops at a step that blocks the save, and reloads the item', async () => {
			const { collection, options } = setup();
			collection.openEdit({ id: 'w1', name: 'Base' });

			await collection.update('w1', { name: 'Renamed' }, { before: async () => 'In use.' });

			expect(options.update).not.toHaveBeenCalled();
			expect(collection.saveError).toBe('In use.');
			expect(collection.modal).toEqual({ mode: 'edit', item: { id: 'w1', name: 'Fresh' } });
		});

		it('re-fetches the item after a follow-up step', async () => {
			const { collection } = setup();
			const after = vi.fn(async () => {});
			collection.openEdit({ id: 'w1', name: 'Base' });

			await collection.update('w1', { name: 'Renamed' }, { after });

			expect(after).toHaveBeenCalled();
			expect(collection.modal).toEqual({ mode: 'view', item: { id: 'w1', name: 'Fresh' } });
		});
	});

	describe('update with a new photo order', () => {
		const inOrder = (...ids: string[]) => ids.map((imageId) => ({ imageId }));
		const base: Widget = { id: 'w1', name: 'Base', images: inOrder('a', 'b') };

		function setupGallery(reorderImages: (id: string, imageIds: string[]) => Promise<void>) {
			const result = setup({ images: galleryImages<Widget>(), reorderImages });
			result.options.update.mockImplementation(async (id, input) => ({ ...base, id, ...input }));
			result.options.get.mockResolvedValue(base);
			result.setItems([base]);
			result.collection.openEdit(base);
			return result;
		}

		it('sends the order after the item and its follow-up step', async () => {
			const calls: string[] = [];
			const { collection, options } = setupGallery(async (id, ids) => {
				calls.push(`reorder ${id} ${ids}`);
			});
			options.update.mockImplementation(async () => {
				calls.push('update');
				return base;
			});

			await collection.update(
				'w1',
				{ name: 'Base' },
				{ after: async () => void calls.push('after'), imageOrder: ['b', 'a'] }
			);

			expect(calls).toEqual(['update', 'after', 'reorder w1 b,a']);
		});

		it('shows the new order even when the reads still return the old one', async () => {
			const { collection, list } = setupGallery(async () => {});

			await collection.update('w1', { name: 'Base' }, { imageOrder: ['b', 'a'] });

			const reordered = { ...base, images: inOrder('b', 'a') };
			expect(collection.modal).toEqual({ mode: 'view', item: reordered });
			expect(list.getItems()).toEqual([reordered]);
		});

		it('sends no order when it did not change', async () => {
			const reorder = vi.fn(async () => {});
			const { collection } = setupGallery(reorder);

			await collection.update('w1', { name: 'Base' }, { imageOrder: undefined });

			expect(reorder).not.toHaveBeenCalled();
			expect(collection.modal.mode).toBe('view');
		});

		it('sends no order when the item fails to save', async () => {
			vi.spyOn(console, 'error').mockImplementation(() => {});
			const reorder = vi.fn(async () => {});
			const { collection, options } = setupGallery(reorder);
			options.update.mockRejectedValue(new Error('network'));

			await collection.update('w1', { name: 'Base' }, { imageOrder: ['b', 'a'] });

			expect(reorder).not.toHaveBeenCalled();
			expect(collection.saveError).toBe('Could not save your changes.');
		});

		it('stays in the form with the current photos when the order is refused', async () => {
			vi.spyOn(console, 'error').mockImplementation(() => {});
			const { collection, options, list } = setupGallery(async () => {
				throw conflict();
			});
			options.get.mockResolvedValue({ ...base, images: inOrder('a', 'b', 'c') });

			await collection.update('w1', { name: 'Renamed' }, { imageOrder: ['b', 'a'] });

			expect(collection.saveError).toBe(ORDER_NOT_SAVED);
			const saved = { ...base, name: 'Renamed', images: inOrder('a', 'b', 'c') };
			expect(collection.modal).toEqual({ mode: 'edit', item: saved });
			expect(list.getItems()).toEqual([saved]);
			expect(collection.saving).toBe(false);
		});

		it("leaves another item's form alone when the order fails after closing", async () => {
			vi.spyOn(console, 'error').mockImplementation(() => {});
			const pending = deferred<void>();
			const { collection } = setupGallery(async () => {
				await pending.promise;
				throw conflict();
			});
			const other = { id: 'w2', name: 'Other' };

			const saving = collection.update('w1', { name: 'Renamed' }, { imageOrder: ['b', 'a'] });
			collection.close();
			collection.openEdit(other);
			pending.resolve();
			await saving;

			expect(collection.saveError).toBeNull();
			expect(collection.modal).toEqual({ mode: 'edit', item: other });
		});

		it('keeps the saved item in the form when re-fetching it fails too', async () => {
			vi.spyOn(console, 'error').mockImplementation(() => {});
			const { collection, options } = setupGallery(async () => {
				throw new Error('network');
			});
			options.get.mockRejectedValue(new Error('network'));

			await collection.update('w1', { name: 'Renamed' }, { imageOrder: ['b', 'a'] });

			expect(collection.modal).toEqual({ mode: 'edit', item: { ...base, name: 'Renamed' } });
		});
	});

	describe('photos', () => {
		it('uploads a photo and reloads the item being edited', async () => {
			const { collection, options } = setup();
			collection.openEdit({ id: 'w1', name: 'Base' });
			collection.photoNotice = 'Old notice';

			await collection.addPhoto('w1', new File(['x'], 'a.png'));

			expect(options.uploadImage).toHaveBeenCalledWith('w1', expect.any(File));
			expect(collection.photoNotice).toBeNull();
			expect(collection.modal).toEqual({ mode: 'edit', item: { id: 'w1', name: 'Fresh' } });
		});

		it('drops a refetch still in flight about a single photo it replaces', async () => {
			const { collection, options } = setup();
			const stale = deferred<Widget>();
			options.get.mockReturnValueOnce(stale.promise);
			const widget = { id: 'w1', name: 'Base', image: pending('old.webp') };
			collection.open(widget);
			collection.openEdit(widget);

			await collection.addPhoto('w1', new File(['x'], 'a.png'));
			stale.resolve({ id: 'w1', name: 'Base', image: approved('old.webp') });
			await Promise.resolve();

			expect(collection.modal).toEqual({ mode: 'edit', item: { id: 'w1', name: 'Fresh' } });
		});

		it('removes a photo and goes back to the first one', async () => {
			const { collection, options } = setup();
			collection.openEdit({ id: 'w1', name: 'Base' });
			collection.galleryIndex = 2;

			await collection.removePhoto('w1', 'img-3');

			expect(options.deleteImage).toHaveBeenCalledWith('w1', 'img-3');
			expect(collection.galleryIndex).toBe(0);
		});
	});

	describe('delete', () => {
		it('closes once the item is gone', async () => {
			const { collection, list } = setup();
			collection.open({ id: 'w1', name: 'Base' });

			expect(await collection.delete('w1')).toBeUndefined();

			expect(list.refresh).toHaveBeenCalled();
			expect(collection.modal.mode).toBe('closed');
		});

		it('names the builds that block the delete', async () => {
			const getBuild = vi.fn(
				async (): Promise<Build> => ({ keyboard: { name: 'Manta' } }) as Build
			);
			const { collection, options } = setup({ getBuild });
			options.delete.mockRejectedValue(conflict(['b1']));

			expect(await collection.delete('w1')).toEqual({ blockingBuilds: ['Manta'] });
		});

		it('says it failed, without looking for builds, where builds can’t block it', async () => {
			const { collection, options } = setup();
			options.delete.mockRejectedValue(conflict(['b1']));

			expect(await collection.delete('w1')).toEqual({ error: 'Could not delete this widget.' });
		});
	});

	it('clears the dialog’s state on close', () => {
		const onClose = vi.fn();
		const { collection } = setup({ onClose });
		collection.open({ id: 'w1', name: 'Base' });
		collection.viewerOpen = true;
		collection.galleryIndex = 1;
		collection.saveError = 'x';
		collection.photoNotice = 'y';

		collection.close();

		expect(collection).toMatchObject({
			viewerOpen: false,
			galleryIndex: 0,
			saveError: null,
			photoNotice: null
		});
		expect(collection.modal.mode).toBe('closed');
		expect(onClose).toHaveBeenCalled();
	});
});
