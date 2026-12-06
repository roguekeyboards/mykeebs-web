import { page } from 'vitest/browser';
import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { ImageStatus } from '@roguekeyboards/mykeebs-api-client';
import ImagePlaceholder from './ImagePlaceholder.svelte';

describe('ImagePlaceholder.svelte', () => {
	it('says a pending image is awaiting review', async () => {
		await render(ImagePlaceholder, {
			image: { url: 'https://img.example/p.webp', status: ImageStatus.Pending }
		});

		const placeholder = page.getByRole('img', { name: 'Photo pending review' });
		await expect.element(placeholder).toHaveTextContent('Pending review');
		await expect.element(placeholder).toHaveClass('pending');
	});

	it('gives a rejected image its reason', async () => {
		await render(ImagePlaceholder, {
			image: { status: ImageStatus.Rejected, rejectionReason: 'Explicit' }
		});

		const placeholder = page.getByRole('img', { name: 'Photo removed by moderation: Explicit' });
		await expect.element(placeholder).toHaveTextContent('Removed by moderation: Explicit');
		await expect.element(placeholder).not.toHaveClass('pending');
	});
});
