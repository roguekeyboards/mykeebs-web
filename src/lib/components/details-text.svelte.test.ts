import { page } from 'vitest/browser';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import BuildDetails from './BuildDetails.svelte';
import KeyboardDetails from './KeyboardDetails.svelte';
import KeycapKitDetails from './KeycapKitDetails.svelte';
import KeycapSetDetails from './KeycapSetDetails.svelte';
import SwitchDetails from './SwitchDetails.svelte';
import ECPartDetails from './ECPartDetails.svelte';
import DeskmatDetails from './DeskmatDetails.svelte';
import DetailsInModal from '#lib/test-support/DetailsInModal.svelte';
import '../../routes/layout.css';

const LONG_NAME = 'Ab cd ef gh ij kl mn op qr st uv wx yz '.repeat(3).trim();
const LONG_URL = `https://example.com/${'averylongpath'.repeat(20)}`;
const NOTES = `First line\nSecond line\n${LONG_URL}`;
const LONG_VALUE = 'Navy Blue Anodized Aluminum With A Brass Weight And A Long Description';
const UNBROKEN_VALUE = 'x'.repeat(120);
const IMAGE =
	'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

const noop = () => {};

const CASES = [
	[
		'keyboard',
		KeyboardDetails,
		{
			keyboard: {
				id: 'k',
				brand: 'KBDFans',
				name: LONG_NAME,
				notes: NOTES,
				design: { topCase: { material: LONG_VALUE, color: 'Navy' } }
			},
			onImageClick: noop,
			showPrice: true
		}
	],
	[
		'switch',
		SwitchDetails,
		{
			sw: {
				id: 's',
				brand: 'HMX',
				name: LONG_NAME,
				notes: NOTES,
				image: { imageId: 'i', url: IMAGE },
				material: { stem: LONG_VALUE }
			},
			onImageClick: noop,
			showPrice: true
		}
	],
	[
		'EC part',
		ECPartDetails,
		{
			part: {
				id: 'e',
				brand: 'Deskeys',
				name: LONG_NAME,
				partType: 'domes',
				notes: NOTES,
				image: { url: IMAGE },
				domes: { color: LONG_VALUE }
			},
			onImageClick: noop,
			showPrice: true
		}
	],
	[
		'keycap set',
		KeycapSetDetails,
		{
			set: { id: 'set', brand: 'GMK', name: LONG_NAME, notes: NOTES, kits: [] },
			failedImages: new Set<string>(),
			onImageError: noop,
			onKitClick: noop,
			username: 'rogue.serenity',
			showPrice: true
		}
	],
	[
		'deskmat',
		DeskmatDetails,
		{
			deskmat: {
				id: 'd',
				brand: 'GMK',
				name: LONG_NAME,
				notes: NOTES,
				material: LONG_VALUE,
				keycapSet: { id: 'set', brand: 'GMK', name: LONG_VALUE },
				images: [{ imageId: 'i', url: IMAGE }]
			},
			username: 'rogue.serenity',
			onImageClick: noop,
			showPrice: true
		}
	],
	[
		'build',
		BuildDetails,
		{
			build: {
				id: 'b',
				notes: NOTES,
				keyboard: { id: 'kb', brand: 'Bowl', name: LONG_NAME, imageUrl: IMAGE },
				plate: { id: 'p', material: LONG_VALUE }
			},
			onKeyboardClick: noop,
			onSwitchClick: noop,
			onKeycapKitClick: noop,
			onArtisanClick: noop,
			onImageClick: noop,
			showPrice: true
		}
	]
] as const;

function withName(props: (typeof CASES)[number][2], name: string): Record<string, unknown> {
	if ('keyboard' in props) return { ...props, keyboard: { ...props.keyboard, name } };
	if ('sw' in props) return { ...props, sw: { ...props.sw, name } };
	if ('part' in props) return { ...props, part: { ...props.part, name } };
	if ('set' in props) return { ...props, set: { ...props.set, name } };
	if ('deskmat' in props) return { ...props, deskmat: { ...props.deskmat, name } };
	return { ...props, build: { ...props.build, keyboard: { ...props.build.keyboard, name } } };
}

function panel(): HTMLElement {
	return page.getByRole('dialog').element() as HTMLElement;
}

function title(): HTMLElement {
	return panel().querySelector('h2') as HTMLElement;
}

function headerControls(): Element[] {
	return [...panel().querySelector('.absolute')!.children];
}

function textLines(element: Element): DOMRect[] {
	const range = document.createRange();
	range.selectNodeContents(element);
	return [...range.getClientRects()];
}

function collisions(lines: DOMRect[], boxes: Element[]): number {
	return lines.filter((line) =>
		boxes.some((el) => {
			const box = el.getBoundingClientRect();
			return (
				line.left < box.right &&
				line.right > box.left &&
				line.top < box.bottom &&
				line.bottom > box.top
			);
		})
	).length;
}

function expectNoSidewaysScroll() {
	const scroller = panel();
	expect(scroller.scrollWidth).toBeLessThanOrEqual(scroller.clientWidth);
}

describe('text in the details modals', () => {
	describe('on a narrow phone', () => {
		beforeEach(async () => {
			await page.viewport(320, 640);
		});
		afterEach(async () => {
			await page.viewport(414, 896);
		});

		it.each(CASES)('%s notes keep their line breaks', async (_, details, detailsProps) => {
			await render(DetailsInModal, { details, detailsProps });

			const notes = page.getByText(/^First line/);
			await expect.element(notes).toBeInTheDocument();
			expect((notes.element() as HTMLElement).innerText).toBe(NOTES);
		});

		it.each(CASES)("%s details don't scroll sideways", async (_, details, detailsProps) => {
			await render(DetailsInModal, { details, detailsProps });
			await expect.element(page.getByText(/^First line/)).toBeInTheDocument();

			expectNoSidewaysScroll();
		});

		it.each(CASES)("%s title doesn't run under the badge", async (_, details, detailsProps) => {
			await render(DetailsInModal, { details, detailsProps });

			await vi.waitFor(() => {
				expect(textLines(title()).length).toBeGreaterThan(1);
				expect(collisions(textLines(title()), headerControls())).toBe(0);
			});
		});

		it.each(CASES)('%s title has room for its words', async (_, details, detailsProps) => {
			const name = 'Novelkeys Cream';
			const props = withName(detailsProps, name);
			await render(DetailsInModal, { details, detailsProps: props });

			const heading = page.getByRole('heading', { name });
			await expect.element(heading).toBeInTheDocument();
			expect(textLines(heading.element()).length).toBeLessThanOrEqual(2);
		});

		it.each(CASES)(
			"%s brand and notes don't run under the badge",
			async (_, details, detailsProps) => {
				await render(DetailsInModal, { details, detailsProps });

				await vi.waitFor(() => {
					const below = [...panel().querySelectorAll('p')].flatMap(textLines);
					expect(below.length).toBeGreaterThan(0);
					expect(collisions(below, headerControls())).toBe(0);
				});
			}
		);

		it('wraps a long spec value, right-aligned beside its label', async () => {
			await render(DetailsInModal, {
				details: KeyboardDetails,
				detailsProps: {
					keyboard: {
						id: 'k',
						brand: 'KBDFans',
						name: 'Agar',
						design: { topCase: { material: LONG_VALUE } }
					},
					onImageClick: noop,
					showPrice: true
				}
			});

			const value = page.getByText(LONG_VALUE);
			await expect.element(value).toBeInTheDocument();
			const element = value.element();
			expect(textLines(element).length).toBeGreaterThan(1);
			expect(getComputedStyle(element).textAlign).toBe('right');
			expect(element.getBoundingClientRect().left).toBeGreaterThan(
				page.getByText('Top case').element().getBoundingClientRect().left
			);
			expectNoSidewaysScroll();
		});

		it("doesn't scroll sideways for a spec value with nowhere to break", async () => {
			await render(DetailsInModal, {
				details: KeyboardDetails,
				detailsProps: {
					keyboard: {
						id: 'k',
						brand: 'KBDFans',
						name: 'Agar',
						design: { topCase: { material: UNBROKEN_VALUE } }
					},
					onImageClick: noop,
					showPrice: true
				}
			});

			await expect.element(page.getByText(UNBROKEN_VALUE)).toBeInTheDocument();
			expectNoSidewaysScroll();
		});
	});

	describe('on a wide screen', () => {
		beforeEach(async () => {
			await page.viewport(800, 768);
		});
		afterEach(async () => {
			await page.viewport(414, 896);
		});

		it('starts a section right under a short one beside a long one', async () => {
			const purchase = { vendor: 'KBDfans', price: 16.5, orderDate: new Date('2026-10-08') };
			await render(DetailsInModal, {
				details: KeyboardDetails,
				detailsProps: {
					keyboard: {
						id: 'k',
						brand: 'KBDFans',
						name: 'Tofu60',
						design: { topCase: { material: 'Aluminum' } },
						plates: [
							{ id: 'p1', material: 'AL', purchase },
							{ id: 'p2', material: 'PC', purchase },
							{ id: 'p3', material: 'FR4', purchase }
						],
						pcbs: [{ id: 'b1', purchase }]
					},
					onImageClick: noop,
					showPrice: true
				}
			});

			const top = (text: string) =>
				page.getByText(text, { exact: true }).element().getBoundingClientRect().top;
			await expect.element(page.getByText('PCBs', { exact: true })).toBeInTheDocument();
			expect(top('PCBs')).toBeLessThan(top('FR4'));
		});

		it('keeps the space above the edit row when there are no sections to show', async () => {
			await render(DetailsInModal, {
				details: DeskmatDetails,
				controls: true,
				detailsProps: {
					deskmat: { id: 'd', brand: 'GMK', name: 'Olivia' },
					username: 'rogue.serenity',
					onImageClick: noop,
					showPrice: true
				}
			});

			const brand = page.getByText('GMK', { exact: true });
			await expect.element(brand).toBeInTheDocument();
			const edit = page.getByRole('button', { name: 'Edit' }).element().parentElement!;
			const gap = edit.getBoundingClientRect().top - brand.element().getBoundingClientRect().bottom;
			expect(gap).toBeGreaterThanOrEqual(24);
		});

		it("doesn't run a kit's name under the previous and next buttons", async () => {
			await render(DetailsInModal, {
				details: KeycapKitDetails,
				kitArrows: true,
				detailsProps: {
					name: LONG_NAME,
					image: undefined,
					imageFailed: false,
					onImageError: noop,
					onImageClick: noop,
					purchase: undefined,
					showPrice: true
				}
			});

			await vi.waitFor(() => {
				expect(textLines(title()).length).toBeGreaterThan(1);
				expect(collisions(textLines(title()), headerControls())).toBe(0);
			});
		});
	});
});
