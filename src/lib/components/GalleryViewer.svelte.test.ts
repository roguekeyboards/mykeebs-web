import { page } from 'vitest/browser';
import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import GalleryViewerHarness from '#lib/test-support/GalleryViewerHarness.svelte';

const urls = [
	'https://img.example/1.png',
	'https://img.example/2.png',
	'https://img.example/3.png'
];
const photo = () => page.getByRole('dialog').getByRole('img');
const shownIndex = () => page.getByTestId('index');

describe('GalleryViewer.svelte', () => {
	it('steps through the photos both ways, wrapping at the ends', async () => {
		await render(GalleryViewerHarness, { urls });
		await expect.element(photo()).toHaveAttribute('src', urls[0]);

		await page.getByRole('button', { name: 'Previous photo' }).click();
		await expect.element(photo()).toHaveAttribute('src', urls[2]);
		await expect.element(shownIndex()).toHaveTextContent('2');

		await page.getByRole('button', { name: 'Next photo' }).click();
		await expect.element(photo()).toHaveAttribute('src', urls[0]);
		await expect.element(shownIndex()).toHaveTextContent('0');
	});

	it('shows the last photo when the one it was on is gone, and steps on from there', async () => {
		await render(GalleryViewerHarness, { urls, start: 2 });
		await expect.element(photo()).toHaveAttribute('src', urls[2]);

		await page.getByRole('button', { name: 'Drop last photo' }).click();
		await expect.element(photo()).toHaveAttribute('src', urls[1]);

		await page.getByRole('button', { name: 'Next photo' }).click();
		await expect.element(photo()).toHaveAttribute('src', urls[0]);
	});

	it('has no arrows for a single photo', async () => {
		await render(GalleryViewerHarness, { urls: urls.slice(0, 1) });

		await expect.element(photo()).toHaveAttribute('src', urls[0]);
		await expect.element(page.getByRole('button', { name: 'Next photo' })).not.toBeInTheDocument();
		await expect
			.element(page.getByRole('button', { name: 'Previous photo' }))
			.not.toBeInTheDocument();
	});

	it('shows nothing without photos', async () => {
		await render(GalleryViewerHarness, { urls: urls.slice(0, 1) });

		await page.getByRole('button', { name: 'Drop last photo' }).click();
		await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
	});
});
