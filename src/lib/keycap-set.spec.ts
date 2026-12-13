import { describe, expect, it } from 'vitest';
import { ImageStatus, type KeycapKit, type KeycapSet } from '@roguekeyboards/mykeebs-api-client';
import { keycapSetLabel, adjacentKitId, kitsWithPhotos, primaryKitImageUrl } from './keycap-set';

function kit(kitId: string, url?: string): KeycapKit {
	return { kitId, name: kitId, image: url ? { url } : undefined };
}

function set(primaryKitId: string | undefined, kits?: KeycapKit[]): KeycapSet {
	return { id: 's', brand: 'GMK', available: false, name: 'Olivia', primaryKitId, kits };
}

describe('primaryKitImageUrl', () => {
	it("returns the primary kit's image, not the first kit's", () => {
		expect(primaryKitImageUrl(set('base', [kit('novelties', 'n.png'), kit('base', 'b.png')]))).toBe(
			'b.png'
		);
	});

	it('is undefined when no primary kit is set', () => {
		expect(primaryKitImageUrl(set(undefined, [kit('base', 'b.png')]))).toBeUndefined();
	});

	it('is undefined when the primary kit no longer exists', () => {
		expect(primaryKitImageUrl(set('deleted', [kit('base', 'b.png')]))).toBeUndefined();
	});

	it('is undefined when the primary kit has no image', () => {
		expect(primaryKitImageUrl(set('base', [kit('base')]))).toBeUndefined();
	});

	it('is undefined when the set has no kits', () => {
		expect(primaryKitImageUrl(set('base'))).toBeUndefined();
	});

	it("is undefined while the primary kit's image is pending review", () => {
		const pending = { ...kit('base'), image: { url: 'b.png', status: ImageStatus.Pending } };
		expect(primaryKitImageUrl(set('base', [pending]))).toBeUndefined();
	});
});

describe('adjacentKitId', () => {
	const three = set(undefined, [kit('base'), kit('novs'), kit('alphas')]);

	it('steps forward and back through the kits', () => {
		expect(adjacentKitId(three, 'base', 1)).toBe('novs');
		expect(adjacentKitId(three, 'novs', -1)).toBe('base');
	});

	it('wraps around at either end', () => {
		expect(adjacentKitId(three, 'alphas', 1)).toBe('base');
		expect(adjacentKitId(three, 'base', -1)).toBe('alphas');
	});

	it('has nowhere to go with fewer than two kits or an unknown kit', () => {
		expect(adjacentKitId(set(undefined, [kit('base')]), 'base', 1)).toBeNull();
		expect(adjacentKitId(set(undefined, undefined), 'base', 1)).toBeNull();
		expect(adjacentKitId(three, 'gone', 1)).toBeNull();
	});
});

describe('kitsWithPhotos', () => {
	it('keeps only the kits with a viewable photo, in order', () => {
		const kits = [kit('base', 'b.png'), kit('novelties'), kit('alphas', 'a.png')];

		expect(kitsWithPhotos(set('base', kits)).map((k) => k.kitId)).toEqual(['base', 'alphas']);
	});

	it('leaves out a kit whose photo is pending review', () => {
		const pending = { ...kit('base'), image: { url: 'b.png', status: ImageStatus.Pending } };

		expect(
			kitsWithPhotos(set('base', [pending, kit('alphas', 'a.png')])).map((k) => k.kitId)
		).toEqual(['alphas']);
	});

	it('is empty for a set without kits', () => {
		expect(kitsWithPhotos(set(undefined))).toEqual([]);
	});
});

describe('keycapSetLabel', () => {
	it('puts the brand first', () => {
		expect(keycapSetLabel({ brand: 'GMK', name: 'Olivia' })).toBe('GMK Olivia');
	});
});
