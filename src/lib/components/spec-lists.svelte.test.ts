import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { Visibility } from '@roguekeyboards/mykeebs-api-client';
import KeyboardDetails from './KeyboardDetails.svelte';
import SwitchDetails from './SwitchDetails.svelte';
import ECPartDetails from './ECPartDetails.svelte';
import DeskmatDetails from './DeskmatDetails.svelte';
import KeycapSetDetails from './KeycapSetDetails.svelte';
import BuildDetails from './BuildDetails.svelte';
import '../../routes/layout.css';

const purchase = {
	vendor: 'KBDfans',
	price: 125,
	currency: 'USD',
	orderStatus: 'Delivered',
	orderDate: new Date('2026-05-17'),
	deliveryDate: new Date('2026-05-29')
};

function invalidSpecRows(): string[] {
	const lists = [...document.querySelectorAll('dl')];
	expect(lists.length).toBeGreaterThan(0);
	return lists.flatMap((dl) =>
		[...dl.children].flatMap((row) =>
			row.tagName === 'DIV'
				? [...row.children]
						.filter((child) => child.tagName !== 'DT' && child.tagName !== 'DD')
						.map((child) => child.outerHTML)
				: row.tagName === 'DT' || row.tagName === 'DD'
					? []
					: [row.outerHTML]
		)
	);
}

describe('spec lists hold only dt and dd in each row', () => {
	it('keyboard details', async () => {
		await render(KeyboardDetails, {
			keyboard: {
				id: 'k',
				brand: 'KBDFans',
				name: 'Agar',
				design: { topCase: { material: 'Polycarbonate', color: 'White' } },
				plates: [{ id: 'p', material: 'PC', purchase }],
				pcbs: [{ id: 'c', thickness: 1.6, firmware: 'QMK' }],
				purchase,
				totalCost: 250,
				currency: 'USD'
			},
			onImageClick: vi.fn(),
			showPrice: true
		});

		expect(invalidSpecRows()).toEqual([]);
	});

	it('deskmat details', async () => {
		await render(DeskmatDetails, {
			deskmat: {
				id: 'd',
				brand: 'GMK',
				name: 'Olivia',
				widthMm: 900,
				heightMm: 400,
				thicknessMm: 4,
				material: 'Cloth',
				stitchedEdges: true,
				purchase
			},
			username: 'rogue.serenity',
			onImageClick: vi.fn(),
			showPrice: true
		});

		expect(invalidSpecRows()).toEqual([]);
	});

	it('switch details', async () => {
		await render(SwitchDetails, {
			sw: {
				id: 's',
				brand: 'HMX',
				name: 'Aperol',
				type: 'Linear',
				specs: { actuationForce: 45, totalTravel: 3.5 },
				purchases: [{ ...purchase, quantity: 90 }]
			} as never,
			onImageClick: vi.fn(),
			showPrice: true
		});

		expect(invalidSpecRows()).toEqual([]);
	});

	it('EC part details', async () => {
		await render(ECPartDetails, {
			part: {
				id: 'e',
				brand: 'Keebwerk',
				name: 'MX sliders',
				partType: 'sliders',
				sliders: { size: '1U', stem: 'MX', material: 'POM' },
				purchases: [{ ...purchase, quantity: 90 }]
			},
			onImageClick: vi.fn(),
			showPrice: true
		});

		expect(invalidSpecRows()).toEqual([]);
	});

	it('keycap set details', async () => {
		await render(KeycapSetDetails, {
			set: {
				id: 'set-1',
				brand: 'GMK',
				name: 'Olivia',
				visibility: Visibility.Public,
				totalCost: 51,
				currency: 'USD',
				kits: [{ kitId: 'base', name: 'Base' }]
			} as never,
			failedImages: new Set<string>(),
			onImageError: vi.fn(),
			onKitClick: vi.fn(),
			username: 'rogue.serenity',
			showPrice: true
		});

		expect(invalidSpecRows()).toEqual([]);
	});

	it('build details', async () => {
		await render(BuildDetails, {
			build: {
				id: 'b',
				visibility: Visibility.Public,
				keyboard: { id: 'kb', brand: 'Bowl', name: 'Manta' },
				plate: { id: 'p', material: 'Aluminum', thickness: 1.5 },
				pcb: { id: 'c', firmware: 'QMK' },
				foam: true,
				totalCost: 300,
				currency: 'USD'
			} as never,
			onKeyboardClick: vi.fn(),
			onSwitchClick: vi.fn(),
			onECPartClick: vi.fn(),
			onKeycapKitClick: vi.fn(),
			onArtisanClick: vi.fn(),
			onImageClick: vi.fn(),
			showPrice: true
		});

		expect(invalidSpecRows()).toEqual([]);
	});
});
