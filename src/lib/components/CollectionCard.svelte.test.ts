import { page } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { SvelteSet } from 'svelte/reactivity';
import { Visibility } from '@roguekeyboards/mykeebs-api-client';
import CollectionCard from './CollectionCard.svelte';
import CollectionCardHarness from '#lib/test-support/CollectionCardHarness.svelte';

const broken = 'data:image/png;base64,broken';

function props(overrides: Record<string, unknown> = {}) {
	return {
		name: 'Athena',
		subtitle: 'NyxKeys',
		imageUrl: undefined,
		failedImages: new SvelteSet<string>(),
		onclick: () => {},
		...overrides
	};
}

describe('CollectionCard.svelte', () => {
	it('shows the name, subtitle, specs, price, order status and visibility', async () => {
		const onclick = vi.fn();
		await render(
			CollectionCard,
			props({
				specs: ['65%', undefined, 'WK'],
				price: '$450.00',
				orderStatus: 'Shipped',
				visibility: Visibility.Private,
				onclick
			})
		);
		const card = page.getByRole('button', { name: /Athena/ });

		await expect.element(card.getByRole('heading', { name: 'Athena' })).toBeInTheDocument();
		await expect.element(card).toMatchTextContent('NyxKeys');
		await expect.element(card.getByText('65% · WK')).toBeInTheDocument();
		await expect.element(card.getByText('$450.00')).toBeInTheDocument();
		await expect.element(card.getByText('Shipped')).toBeInTheDocument();
		await expect.element(card.getByText('Private')).toBeInTheDocument();

		await card.click();
		expect(onclick).toHaveBeenCalledOnce();
	});

	it('leaves out a spec line with nothing in it', async () => {
		await render(CollectionCard, props({ specs: [undefined, ''] }));

		await expect.element(page.getByText('·')).not.toBeInTheDocument();
		expect(document.querySelector('p.font-mono')).toBeNull();
	});

	it('truncates the spec line only when asked', async () => {
		await render(CollectionCard, props({ specs: ['Domes', 'Silicone'], truncateSpecs: true }));

		await expect.element(page.getByText('Domes · Silicone')).toHaveClass('truncate');
	});

	it('drops a thumbnail that fails to load and remembers it', async () => {
		const failedImages = new SvelteSet<string>();
		await render(CollectionCard, props({ imageUrl: broken, failedImages }));

		await expect.element(page.getByRole('img', { name: 'Athena' })).not.toBeInTheDocument();
		expect(failedImages.has(broken)).toBe(true);
	});

	it('skips a thumbnail that already failed', async () => {
		const url = 'https://img.example/athena.png';
		await render(CollectionCard, props({ imageUrl: url, failedImages: new SvelteSet([url]) }));

		await expect.element(page.getByRole('heading', { name: 'Athena' })).toBeInTheDocument();
		expect(document.querySelector('img')).toBeNull();
	});

	it('shows something beside the name', async () => {
		await render(CollectionCardHarness, { ...props(), extra: 'Modded' });

		await expect.element(page.getByRole('button', { name: /Athena/ })).toMatchTextContent('Modded');
	});
});
