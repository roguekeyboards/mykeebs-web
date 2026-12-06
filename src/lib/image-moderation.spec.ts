import { describe, expect, it } from 'vitest';
import { ImageStatus, ResponseError } from '@roguekeyboards/mykeebs-api-client';
import {
	anyPending,
	isPending,
	primaryImageUrl,
	isUploadsUnavailable,
	rejectionText,
	shownUrl,
	viewableImages
} from './image-moderation';

describe('shownUrl', () => {
	it('is the url of an approved image, or one without a status', () => {
		expect(shownUrl({ url: 'https://a', status: ImageStatus.Approved })).toBe('https://a');
		expect(shownUrl({ url: 'https://a' })).toBe('https://a');
	});

	it("is undefined for a pending image, whose url isn't readable until approved", () => {
		expect(shownUrl({ url: 'https://a', status: ImageStatus.Pending })).toBeUndefined();
	});

	it('is undefined for a rejected image or none', () => {
		expect(shownUrl({ status: ImageStatus.Rejected })).toBeUndefined();
		expect(shownUrl(undefined)).toBeUndefined();
	});
});

describe('viewableImages', () => {
	it('drops pending and rejected images and keeps order', () => {
		const images = [
			{ imageId: 'a', url: 'https://a', status: ImageStatus.Approved },
			{ imageId: 'b', status: ImageStatus.Rejected, rejectionReason: 'Explicit' },
			{ imageId: 'c', url: 'https://c', status: ImageStatus.Pending },
			{ imageId: 'd', url: 'https://d' }
		];

		expect(viewableImages(images).map((image) => image.imageId)).toEqual(['a', 'd']);
	});

	it('keeps images without a status, as non-owners see them', () => {
		expect(viewableImages([{ imageId: 'a', url: 'https://a' }])).toHaveLength(1);
	});

	it('is empty for no images', () => {
		expect(viewableImages(undefined)).toEqual([]);
	});
});

describe('primaryImageUrl', () => {
	it('is the first image', () => {
		expect(primaryImageUrl([{ url: 'first.png' }, { url: 'second.png' }])).toBe('first.png');
	});

	it('skips rejected and pending images', () => {
		expect(
			primaryImageUrl([
				{ status: ImageStatus.Rejected, rejectionReason: 'Explicit' },
				{ url: 'second.png', status: ImageStatus.Pending },
				{ url: 'third.png', status: ImageStatus.Approved }
			])
		).toBe('third.png');
	});

	it('is undefined with no viewable image', () => {
		expect(primaryImageUrl([])).toBeUndefined();
		expect(primaryImageUrl(undefined)).toBeUndefined();
		expect(primaryImageUrl([{ status: ImageStatus.Rejected }])).toBeUndefined();
		expect(primaryImageUrl([{ url: 'a.png', status: ImageStatus.Pending }])).toBeUndefined();
	});
});

describe('isPending / anyPending', () => {
	it('is true only for a pending status', () => {
		expect(isPending({ status: ImageStatus.Pending })).toBe(true);
		expect(isPending({ status: ImageStatus.Approved })).toBe(false);
		expect(isPending({ url: 'https://a' })).toBe(false);
		expect(isPending(undefined)).toBe(false);
	});

	it('finds a pending image among others', () => {
		expect(anyPending([{ status: ImageStatus.Approved }, { status: ImageStatus.Pending }])).toBe(
			true
		);
		expect(anyPending([{ status: ImageStatus.Approved }, undefined])).toBe(false);
		expect(anyPending(undefined)).toBe(false);
	});
});

describe('rejectionText', () => {
	it('names the moderation label', () => {
		expect(rejectionText('Explicit')).toBe('Removed by moderation: Explicit');
	});

	it('explains an unprocessable file', () => {
		expect(rejectionText('unprocessable')).toBe("Couldn't be processed");
	});

	it('still says removed without a reason', () => {
		expect(rejectionText(undefined)).toBe('Removed by moderation');
	});
});

describe('isUploadsUnavailable', () => {
	const responseError = (status: number, contentType = 'application/json') =>
		new ResponseError(new Response(null, { status, headers: { 'Content-Type': contentType } }));

	it("recognizes mykeebs-api's upload-cap 429", () => {
		expect(isUploadsUnavailable(responseError(429, 'application/problem+json'))).toBe(true);
	});

	it("doesn't mistake API Gateway's throttle 429 for the upload cap", () => {
		expect(isUploadsUnavailable(responseError(429))).toBe(false);
	});

	it('is false for anything else', () => {
		expect(isUploadsUnavailable(responseError(500, 'application/problem+json'))).toBe(false);
		expect(isUploadsUnavailable(new Error('upload failed: 403'))).toBe(false);
	});
});
