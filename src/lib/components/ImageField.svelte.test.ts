import { page, userEvent } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { ImageStatus, type Image } from '@roguekeyboards/mykeebs-api-client';
import { PIXEL, png } from '#lib/test-support/fixtures.js';
import PhotoFieldHarness from '#lib/test-support/PhotoFieldHarness.svelte';

const fileInput = () => document.querySelector<HTMLInputElement>('input[type=file]')!;
const staged = () => page.getByTestId('staged');
const saved: Image = { url: PIXEL, status: ImageStatus.Approved };

describe('ImageField.svelte', () => {
	it('stages a picked photo on a new item, replacing it when another is picked', async () => {
		await render(PhotoFieldHarness, {});

		await userEvent.upload(fileInput(), png('a.png'));
		await expect.element(page.getByAltText('Selected thing')).toBeVisible();
		await userEvent.upload(fileInput(), png('b.png'));

		await expect.element(staged()).toHaveTextContent('b.png');
		await expect.element(page.getByRole('button', { name: 'Change photo' })).toBeVisible();
	});

	it('moves focus to Add photo after the staged photo is removed', async () => {
		await render(PhotoFieldHarness, {});
		await userEvent.upload(fileInput(), png('a.png'));

		await page.getByRole('button', { name: 'Remove' }).click();

		await expect.element(staged()).toHaveTextContent('');
		await expect.element(page.getByRole('button', { name: 'Add photo' })).toHaveFocus();
	});

	it('uploads a picked photo on an existing item', async () => {
		const onUpload = vi.fn(async () => {});
		await render(PhotoFieldHarness, { image: saved, onUpload });

		await userEvent.upload(fileInput(), png('a.png'));

		await vi.waitFor(() => expect(onUpload).toHaveBeenCalledWith(png('a.png')));
		await expect.element(staged()).toHaveTextContent('');
	});

	it('moves focus to the photo button after the saved photo is removed', async () => {
		const onRemove = vi.fn(async () => {});
		await render(PhotoFieldHarness, { image: saved, onRemove });

		await page.getByRole('button', { name: 'Remove' }).click();

		expect(onRemove).toHaveBeenCalled();
		await expect.element(page.getByRole('button', { name: 'Change photo' })).toHaveFocus();
	});
});
