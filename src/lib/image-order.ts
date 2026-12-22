import type { GalleryImage } from '@roguekeyboards/mykeebs-api-client';

export const ORDER_NOT_SAVED =
	"Your changes were saved, but the photo order wasn't. Save again to retry.";

export function moveItem<T>(items: readonly T[], from: number, to: number): T[] {
	const moved = [...items];
	moved.splice(to, 0, ...moved.splice(from, 1));
	return moved;
}

// Images missing from the order, such as ones uploaded since, go last as mykeebs-api puts them.
export function inOrder<T extends Pick<GalleryImage, 'imageId'>>(
	images: readonly T[],
	order: readonly string[] | null
): T[] {
	if (!order) return [...images];
	const place = new Map(order.map((imageId, index) => [imageId, index]));
	const placeOf = (image: T) => place.get(image.imageId) ?? order.length;
	return images.toSorted((a, b) => placeOf(a) - placeOf(b));
}

export function changedOrder(
	images: readonly Pick<GalleryImage, 'imageId'>[] | undefined,
	order: readonly string[] | null
): string[] | undefined {
	const current = images ?? [];
	const next = inOrder(current, order).map((image) => image.imageId);
	return next.some((imageId, index) => imageId !== current[index].imageId) ? next : undefined;
}

export function withImagesFrom<T extends { images?: GalleryImage[] }>(item: T, fresh: T): T {
	return { ...item, images: fresh.images };
}

export function withImageOrder<T extends { images?: GalleryImage[] }>(
	item: T,
	order: readonly string[]
): T {
	return item.images ? { ...item, images: inOrder(item.images, order) } : item;
}
