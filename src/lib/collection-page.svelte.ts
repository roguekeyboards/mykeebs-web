import { SvelteSet } from 'svelte/reactivity';
import type { Build, GalleryImage, Image, KeycapSet } from '@roguekeyboards/mykeebs-api-client';
import { logApiError } from '#lib/api/problem.js';
import { deleteFailure, type DeleteFailure } from '#lib/delete-blocked.js';
import { ORDER_NOT_SAVED, withImageOrder, withImagesFrom } from '#lib/image-order.js';
import { anyPending, isPending } from '#lib/image-moderation.js';
import { pollPendingImages } from '#lib/pending-images.svelte.js';
import {
	anyImageFailed,
	staleImageRefetcher,
	withFreshImage,
	withFreshImages,
	withFreshKitImages
} from '#lib/stale-images.js';
import { stagedUploadFollowUp, stagedUploadOutcome, uploadEach } from '#lib/upload.js';

export type ModalState<T, Extra = never> =
	| { mode: 'closed' }
	| { mode: 'create' }
	| { mode: 'view'; item: T }
	| { mode: 'edit'; item: T }
	| Extra;

export type ItemList<T> = {
	refresh(): Promise<void>;
	updateItem?(id: string, update: (item: T) => T): void;
	getItems?(): readonly T[];
};

export type ImageAccess<T> = {
	urls(item: T): (string | undefined)[] | undefined;
	hasPending(item: T): boolean;
	merge(current: T, fresh: T): T;
	reorder?(item: T, imageIds: string[]): T;
	replace?(item: T, fresh: T): T;
	// A single photo has no id to match a late refetch against, so an upload drops it.
	single: boolean;
};

export const singleImage = <T extends { image?: Image }>(): ImageAccess<T> => ({
	urls: (item) => [item.image?.url],
	hasPending: (item) => isPending(item.image),
	merge: withFreshImage,
	single: true
});

export const galleryImages = <T extends { images?: GalleryImage[] }>(): ImageAccess<T> => ({
	urls: (item) => item.images?.map((image) => image.url),
	hasPending: (item) => anyPending(item.images),
	merge: withFreshImages,
	reorder: withImageOrder,
	replace: withImagesFrom,
	single: false
});

export const kitImages: ImageAccess<KeycapSet> = {
	urls: (set) => set.kits?.map((kit) => kit.image?.url),
	hasPending: (set) => anyPending(set.kits?.map((kit) => kit.image)),
	merge: withFreshKitImages,
	single: true
};

export type CollectionPageOptions<T, Input> = {
	noun: string;
	key(item: T): string;
	get(id: string): Promise<T>;
	create(input: Input): Promise<T>;
	update(id: string, input: Input): Promise<T>;
	delete(id: string): Promise<unknown>;
	uploadImage?(id: string, file: File): Promise<void>;
	// imageId is empty for a single photo.
	deleteImage?(id: string, imageId: string): Promise<unknown>;
	reorderImages?(id: string, imageIds: string[]): Promise<void>;
	list(): ItemList<T> | null | undefined;
	// Leave out where a parent item's page refetches and polls the images.
	images?: ImageAccess<T>;
	pause?<R>(id: string, task: () => Promise<R>): Promise<R>;
	// Given when builds can block a delete.
	getBuild?(buildId: string): Promise<Build>;
	canReopen?(item: T): boolean;
	viewAfterCreate?: boolean;
	onClose?(): void;
};

export type UpdateSteps = {
	// Returns a message when the save can't go ahead.
	before?(): Promise<string | null>;
	after?(): Promise<void>;
	// Every photo's id, given only when the order changed.
	imageOrder?: string[];
};

function hasItem<T>(modal: { mode: string }): modal is { mode: 'view' | 'edit'; item: T } {
	return modal.mode === 'view' || modal.mode === 'edit';
}

/** Construct during component init: it polls pending images until the component is destroyed. */
export class CollectionPage<T, Input, Extra extends { mode: string } = never> {
	modal = $state<ModalState<T, Extra>>({ mode: 'closed' });
	saving = $state(false);
	saveError = $state<string | null>(null);
	photoNotice = $state<string | null>(null);
	notice = $state<string | null>(null);
	viewerOpen = $state(false);
	galleryIndex = $state(0);
	// Keyed by URL, not item id: the API hands back a freshly signed URL when
	// the old one expires, so a new key retries instead of staying hidden.
	readonly failedImages = new SvelteSet<string>();

	readonly #options: CollectionPageOptions<T, Input>;
	readonly #staleImages?: ReturnType<typeof staleImageRefetcher<T>>;
	readonly #pendingImages?: ReturnType<typeof pollPendingImages<T>>;

	constructor(options: CollectionPageOptions<T, Input>) {
		this.#options = options;
		const images = options.images;
		if (!images) return;
		const onFresh = (fresh: T, id: string) => this.#mergeImages(images, fresh, id);
		this.#staleImages = staleImageRefetcher(options.get, onFresh);
		this.#pendingImages = pollPendingImages(
			{ key: options.key, hasPending: images.hasPending, fetchItem: options.get, onFresh },
			() => options.list()?.getItems?.()
		);
	}

	get formError(): string | null {
		return [this.saveError, this.photoNotice].filter(Boolean).join(' ') || null;
	}

	#replaceShown(id: string, update: (item: T) => T) {
		const modal = this.modal;
		if (hasItem<T>(modal) && this.#options.key(modal.item) === id)
			this.modal = { mode: modal.mode, item: update(modal.item) };
	}

	#mergeImages(images: ImageAccess<T>, fresh: T, id: string) {
		this.#options.list()?.updateItem?.(id, (row) => images.merge(row, fresh));
		this.#replaceShown(id, (item) => images.merge(item, fresh));
	}

	pause<R>(id: string, task: () => Promise<R>): Promise<R> {
		if (this.#options.pause) return this.#options.pause(id, task);
		return this.#pendingImages ? this.#pendingImages.pause(id, task) : task();
	}

	refetchImages(id: string) {
		void this.#staleImages?.refetch(id);
	}

	cancelImageRefetch() {
		this.#staleImages?.cancel();
	}

	open(item: T) {
		this.#staleImages?.reset();
		this.modal = { mode: 'view', item };
		const images = this.#options.images;
		if (images && (images.hasPending(item) || anyImageFailed(images.urls(item), this.failedImages)))
			this.refetchImages(this.#options.key(item));
	}

	openCreate() {
		this.notice = null;
		this.saveError = null;
		this.photoNotice = null;
		this.modal = { mode: 'create' };
	}

	openEdit(item: T) {
		this.saveError = null;
		this.photoNotice = null;
		this.modal = { mode: 'edit', item };
	}

	close() {
		this.modal = { mode: 'closed' };
		this.viewerOpen = false;
		this.galleryIndex = 0;
		this.saveError = null;
		this.photoNotice = null;
		this.#options.onClose?.();
	}

	async refresh(id: string) {
		await this.#options.list()?.refresh();
		const item = await this.#options.get(id);
		this.#replaceShown(id, () => item);
	}

	// afterCreate returns a message when a follow-up save failed: the item reopens for editing.
	async create(
		input: Input,
		stagedImages: File[] = [],
		afterCreate?: (item: T) => Promise<string | null>
	) {
		const { noun, key } = this.#options;
		this.saving = true;
		this.saveError = null;
		this.photoNotice = null;
		let item: T;
		try {
			item = await this.#options.create(input);
		} catch {
			this.saveError = `Could not create this ${noun}.`;
			this.saving = false;
			return;
		}
		try {
			const id = key(item);
			const failed = afterCreate ? await afterCreate(item) : null;
			const photoFailure = await this.pause(id, async () => {
				const failure = await uploadEach(stagedImages, (file) => this.#upload(id, file));
				await this.#options
					.list()
					?.refresh()
					.catch(() => {});
				return failure;
			});
			const photos = stagedUploadOutcome(
				noun,
				photoFailure,
				this.#options.canReopen?.(item) ?? true
			);
			const stillOpen = this.modal.mode === 'create';
			if (!stillOpen || (!failed && !photos.reopen)) {
				if (stillOpen && this.#options.viewAfterCreate) this.modal = { mode: 'view', item };
				else if (stillOpen) this.close();
				this.notice = photos.message;
			} else {
				const fresh = await this.#options.get(id).catch(() => item);
				if (this.modal.mode === 'create') this.modal = { mode: 'edit', item: fresh };
				if (failed) {
					this.saveError = failed;
					this.photoNotice = photoFailure && stagedUploadFollowUp(photoFailure);
				} else {
					this.photoNotice = photos.message;
				}
			}
		} finally {
			this.saving = false;
		}
	}

	async update(id: string, input: Input, steps?: UpdateSteps) {
		this.saving = true;
		this.saveError = null;
		this.photoNotice = null;
		try {
			const blocked = await steps?.before?.();
			if (blocked) {
				this.saveError = blocked;
				await this.refresh(id).catch(() => {});
				return;
			}
			let item: T = await this.#options.update(id, input);
			if (steps?.after) {
				await steps.after();
				item = await this.#options.get(id);
			}
			const order = steps?.imageOrder;
			const reorder = (current: T) =>
				order ? (this.#options.images?.reorder?.(current, order) ?? current) : current;
			if (order && !(await this.#saveImageOrder(id, order))) {
				await this.#showOrderNotSaved(id, item);
				return;
			}
			item = reorder(item);
			await this.#options.list()?.refresh();
			// mykeebs-api's reads can lag a write, so the refreshed list may still have the old order.
			if (order) this.#options.list()?.updateItem?.(id, reorder);
			const modal = this.modal;
			if (hasItem<T>(modal) && modal.mode === 'edit' && this.#options.key(modal.item) === id)
				this.modal = { mode: 'view', item };
		} catch (err) {
			void logApiError(`update ${this.#options.noun}`, err);
			this.saveError = 'Could not save your changes.';
			if (steps) await this.refresh(id).catch(() => {});
		} finally {
			this.saving = false;
		}
	}

	async #saveImageOrder(id: string, imageIds: string[]): Promise<boolean> {
		try {
			await this.pause(id, async () => this.#options.reorderImages?.(id, imageIds));
			return true;
		} catch (err) {
			void logApiError(`reorder ${this.#options.noun} images`, err);
			return false;
		}
	}

	// Only the photos come from the re-fetch: it can lag the save, and the rest is known.
	async #showOrderNotSaved(id: string, saved: T) {
		const { get, images, key, list } = this.#options;
		const modal = this.modal;
		if (hasItem<T>(modal) && modal.mode === 'edit' && key(modal.item) === id)
			this.saveError = ORDER_NOT_SAVED;
		const show = (item: T) => {
			list()?.updateItem?.(id, () => item);
			this.#replaceShown(id, () => item);
		};
		show(saved);
		const fresh = await get(id).catch(() => null);
		if (fresh) show(images?.replace?.(saved, fresh) ?? saved);
	}

	async #upload(id: string, file: File) {
		if (!this.#options.uploadImage) throw new Error(`${this.#options.noun} has no photos`);
		await this.#options.uploadImage(id, file);
	}

	async addPhoto(id: string, file: File) {
		this.photoNotice = null;
		if (this.#options.images?.single) this.cancelImageRefetch();
		await this.pause(id, async () => {
			await this.#upload(id, file);
			await this.refresh(id).catch(() => {});
		});
	}

	async removePhoto(id: string, imageId = '') {
		this.photoNotice = null;
		await this.pause(id, async () => {
			await this.#options.deleteImage?.(id, imageId);
			this.galleryIndex = 0;
			await this.refresh(id);
		});
	}

	async delete(id: string): Promise<DeleteFailure | undefined> {
		const { noun, getBuild } = this.#options;
		try {
			await this.#options.delete(id);
			await this.#options.list()?.refresh();
			this.close();
		} catch (err) {
			const messages = {
				stillUsed: `This ${noun} is still used by one or more builds.`,
				failed: `Could not delete this ${noun}.`
			};
			return getBuild ? deleteFailure(err, getBuild, messages) : { error: messages.failed };
		}
	}
}
