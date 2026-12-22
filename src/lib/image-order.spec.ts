import { describe, expect, it } from 'vitest';
import { changedOrder, inOrder, moveItem, withImageOrder, withImagesFrom } from './image-order.js';

const images = (...ids: string[]) => ids.map((imageId) => ({ imageId }));
const ids = (list: { imageId: string }[]) => list.map((image) => image.imageId);

describe('moveItem', () => {
	it('moves an item either way and leaves the original alone', () => {
		const list = ['a', 'b', 'c'];
		expect(moveItem(list, 2, 0)).toEqual(['c', 'a', 'b']);
		expect(moveItem(list, 0, 1)).toEqual(['b', 'a', 'c']);
		expect(list).toEqual(['a', 'b', 'c']);
	});
});

describe('inOrder', () => {
	it('keeps the images as they are without an order', () => {
		expect(ids(inOrder(images('a', 'b'), null))).toEqual(['a', 'b']);
	});

	it('puts images added since last and skips ones removed since', () => {
		expect(ids(inOrder(images('a', 'b', 'new1', 'new2'), ['b', 'gone', 'a']))).toEqual([
			'b',
			'a',
			'new1',
			'new2'
		]);
	});
});

describe('changedOrder', () => {
	it('lists every image once the order differs', () => {
		expect(changedOrder(images('a', 'b', 'new'), ['b', 'a'])).toEqual(['b', 'a', 'new']);
	});

	it('is undefined when nothing moved, or everything moved back', () => {
		expect(changedOrder(images('a', 'b'), null)).toBeUndefined();
		expect(changedOrder(images('a', 'b'), ['a', 'b'])).toBeUndefined();
		expect(changedOrder(undefined, null)).toBeUndefined();
	});

	it('is undefined when removing a photo leaves the rest in place', () => {
		expect(changedOrder(images('a', 'b'), ['gone', 'a', 'b'])).toBeUndefined();
	});
});

describe('withImagesFrom', () => {
	it('takes the images, added and removed ones included, and nothing else', () => {
		const saved = { name: 'New', images: images('a', 'b') };
		const stale = { name: 'Old', images: images('b', 'c') };
		expect(withImagesFrom(saved, stale)).toEqual({ name: 'New', images: images('b', 'c') });
	});
});

describe('withImageOrder', () => {
	it('reorders the images and keeps the rest of the item', () => {
		const item = { name: 'Manta', images: images('a', 'b') };
		expect(withImageOrder(item, ['b', 'a'])).toEqual({ name: 'Manta', images: images('b', 'a') });
	});
});
