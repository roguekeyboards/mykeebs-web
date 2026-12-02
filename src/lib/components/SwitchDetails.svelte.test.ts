import { page } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { ImageStatus, type Switch } from '@roguekeyboards/mykeebs-api-client';
import SwitchDetails from './SwitchDetails.svelte';

const BROKEN = 'data:image/png;base64,bm90IGFuIGltYWdl';
const FRESH =
	'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

function sw(url: string): Switch {
	return {
		id: 'sw',
		brand: 'HMX',
		availableQuantity: 0,
		name: 'Aperol',
		type: 'Linear',
		image: { url }
	};
}

describe('SwitchDetails.svelte', () => {
	it('hides an image that fails to load and reports it', async () => {
		const onImageError = vi.fn();
		await render(SwitchDetails, {
			sw: sw(BROKEN),
			onImageClick: vi.fn(),
			onImageError,
			showPrice: true
		});

		await vi.waitFor(() => expect(onImageError).toHaveBeenCalledOnce());
		await expect.element(page.getByRole('img', { name: 'Aperol' })).not.toBeInTheDocument();
	});

	it('shows the image again once a refetch brings a fresh URL', async () => {
		const onImageError = vi.fn();
		const { rerender } = await render(SwitchDetails, {
			sw: sw(BROKEN),
			onImageClick: vi.fn(),
			onImageError,
			showPrice: true
		});
		await vi.waitFor(() => expect(onImageError).toHaveBeenCalledOnce());

		await rerender({ sw: sw(FRESH) });

		await expect.element(page.getByRole('img', { name: 'Aperol' })).toBeInTheDocument();
		expect(onImageError).toHaveBeenCalledOnce();
	});
});

describe('SwitchDetails.svelte image moderation', () => {
	it('marks an image that is pending review', async () => {
		await render(SwitchDetails, {
			sw: { ...sw(FRESH), image: { url: FRESH, status: ImageStatus.Pending } },
			onImageClick: vi.fn(),
			showPrice: true
		});

		await expect.element(page.getByTitle('Pending review')).toBeInTheDocument();
	});

	it('shows a rejected image by its reason', async () => {
		await render(SwitchDetails, {
			sw: {
				...sw(FRESH),
				image: { status: ImageStatus.Rejected, rejectionReason: 'unprocessable' }
			},
			onImageClick: vi.fn(),
			showPrice: true
		});

		await expect
			.element(page.getByRole('img', { name: "Photo couldn't be processed" }))
			.toBeInTheDocument();
		await expect
			.element(page.getByRole('button', { name: 'View full size image', exact: false }))
			.not.toBeInTheDocument();
	});
});

describe('SwitchDetails.svelte spring length', () => {
	it('shows the stock spring length', async () => {
		await render(SwitchDetails, {
			sw: { ...sw(FRESH), spring: { length: 18 } },
			onImageClick: vi.fn(),
			showPrice: true
		});

		await expect.element(page.getByText('Spring length')).toBeInTheDocument();
		await expect.element(page.getByText('18mm')).toBeInTheDocument();
	});

	it('leaves the row out when no length is set', async () => {
		await render(SwitchDetails, {
			sw: { ...sw(FRESH), spring: { material: 'Stainless steel' } },
			onImageClick: vi.fn(),
			showPrice: true
		});

		await expect.element(page.getByText('Spring material')).toBeInTheDocument();
		await expect.element(page.getByText('Spring length')).not.toBeInTheDocument();
	});
});

describe('SwitchDetails.svelte mods', () => {
	it('lists the mods apart from the switch as bought', async () => {
		await render(SwitchDetails, {
			sw: {
				...sw(FRESH),
				force: { actuation: 35 },
				mods: {
					film: { brand: 'Deskeys', material: 'PC', thickness: 0.125 },
					stem: { lube: '205g0' },
					spring: { name: 'TX', actuation: 63.5, length: 22 }
				}
			},
			onImageClick: vi.fn(),
			showPrice: true
		});

		await expect.element(page.getByRole('heading', { name: 'Mods' })).toBeInTheDocument();
		const definition = (term: string) =>
			[...document.querySelectorAll('dt')]
				.find((dt) => dt.textContent?.trim() === term)
				?.nextElementSibling?.textContent?.trim();
		expect(definition('Film')).toBe('Deskeys · PC · 0.125mm');
		expect(definition('Stem lube')).toBe('205g0');
		expect(definition('Spring')).toBe('TX');
		expect(definition('Spring actuation')).toBe('63.5g');
		expect(definition('Spring length')).toBe('22mm');
		expect(definition('Actuation force')).toBe('35g');
	});

	it('leaves out the Mods section for a stock switch', async () => {
		await render(SwitchDetails, {
			sw: { ...sw(FRESH), mods: { stem: {} } },
			onImageClick: vi.fn(),
			showPrice: true
		});

		await expect.element(page.getByRole('heading', { name: 'Mods' })).not.toBeInTheDocument();
	});
});
