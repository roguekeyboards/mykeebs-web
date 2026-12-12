import { page, userEvent } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { ImageStatus, type GalleryImage } from '@roguekeyboards/mykeebs-api-client';
import { deferred } from '#lib/test-support/deferred.js';
import { PIXEL, png } from '#lib/test-support/fixtures.js';
import PhotoFieldHarness from '#lib/test-support/PhotoFieldHarness.svelte';

const fileInput = () => document.querySelector<HTMLInputElement>('input[type=file]')!;
const staged = () => page.getByTestId('staged');
const addPhoto = () => page.getByRole('button', { name: '+ Add photo' });
const photo = (imageId: string): GalleryImage => ({
	imageId,
	url: PIXEL,
	status: ImageStatus.Approved
});

describe('ImagesField.svelte', () => {
	it('stages picked photos on a new item and hands them to the form', async () => {
		await render(PhotoFieldHarness, { gallery: true });

		await userEvent.upload(fileInput(), [png('a.png'), png('b.png')]);

		expect(page.getByAltText('Selected thing').elements()).toHaveLength(2);
		await expect.element(staged()).toHaveTextContent('a.png,b.png');
	});

	it('moves focus to + Add photo after a staged photo is removed', async () => {
		await render(PhotoFieldHarness, { gallery: true });
		await userEvent.upload(fileInput(), [png('a.png'), png('b.png')]);

		await page.getByRole('button', { name: 'Remove image 1 of 2' }).click();

		await expect.element(staged()).toHaveTextContent('b.png');
		await expect.element(addPhoto()).toHaveFocus();
	});

	it('uploads picked photos on an existing item, busy until done', async () => {
		const pending = deferred<void>();
		const onUpload = vi.fn(() => pending.promise);
		await render(PhotoFieldHarness, { gallery: true, existing: [photo('1')], onUpload });

		await userEvent.upload(fileInput(), png('a.png'));
		await expect.element(page.getByRole('button', { name: 'Working…' })).toBeDisabled();
		await expect.element(page.getByTestId('busy')).toHaveTextContent('true');
		pending.resolve();

		await expect.element(addPhoto()).toBeEnabled();
		expect(onUpload).toHaveBeenCalledWith(png('a.png'));
		await expect.element(staged()).toHaveTextContent('');
	});

	it('moves focus to + Add photo after a saved photo is removed', async () => {
		const onRemove = vi.fn(async () => {});
		await render(PhotoFieldHarness, {
			gallery: true,
			existing: [photo('1'), photo('2')],
			onRemove
		});

		await page.getByRole('button', { name: 'Remove image 2 of 2' }).click();

		expect(onRemove).toHaveBeenCalledWith('2');
		await expect.element(addPhoto()).toHaveFocus();
	});

	it('says so when a photo cannot be removed', async () => {
		await render(PhotoFieldHarness, {
			gallery: true,
			existing: [photo('1')],
			onRemove: vi.fn(async () => {
				throw new Error('down');
			})
		});

		await page.getByRole('button', { name: 'Remove image 1 of 1' }).click();

		await expect
			.element(page.getByRole('alert').filter({ hasText: 'Could not remove the image.' }))
			.toBeInTheDocument();
	});
});
