import { cdp, page, userEvent } from 'vitest/browser';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { createRawSnippet } from 'svelte';
import CollectionGrid from './CollectionGrid.svelte';
import { deferred, settled } from '#lib/test-support/deferred.js';
import { goTo, shownUrl } from '#lib/test-support/fake-page.svelte.js';
import { replaceState } from '$app/navigation';
import { URL_WRITE_DELAY_MS } from '#lib/url-view.svelte.js';
import '../../routes/layout.css';

vi.mock('$app/state', () => import('#lib/test-support/fake-page.svelte.js'));
vi.mock('$app/navigation', () => import('#lib/test-support/fake-navigation.js'));

beforeEach(() => {
	goTo('http://localhost/u/rogue.serenity/keyboards');
	vi.mocked(replaceState).mockClear();
});

type Item = { id: string; name: string; brand: string; price?: number; status?: string };

const manta: Item = { id: 'kb-1', name: 'Manta', brand: 'Bowl', price: 450, status: 'Delivered' };
const agar: Item = { id: 'kb-2', name: 'Agar', brand: 'KBDFans', price: 125, status: 'Ordered' };
const kafka: Item = { id: 'kb-3', name: 'Kafka', brand: 'Typeface', status: 'Delivered' };

const keyboards = { one: 'keyboard', other: 'keyboards' };

const card = createRawSnippet((item: () => Item) => ({
	render: () => `<article>${item().name}</article>`
}));

async function renderGrid(overrides: Record<string, unknown> = {}) {
	const fetchPage = vi.fn(async () => ({ items: [manta, agar, kafka] }));
	await render(CollectionGrid, {
		userId: 'user-1',
		fetchPage,
		itemKey: (item: Item) => item.id,
		emptyMessage: 'No keyboards yet.',
		noun: keyboards,
		sortOptions: [
			{ label: 'Name', getValue: (item: Item) => item.name },
			{ label: 'Price', getValue: (item: Item) => item.price }
		],
		getName: (item: Item) => item.name,
		getOrderStatus: (item: Item) => item.status,
		card,
		...overrides
	} as never);
	return fetchPage;
}

async function shown(): Promise<string[]> {
	await expect.element(page.getByRole('article').first()).toBeInTheDocument();
	return page
		.getByRole('article')
		.all()
		.map((article) => article.element().textContent ?? '');
}

describe('CollectionGrid.svelte', () => {
	it('loads every page for the user and lists the items by name', async () => {
		const fetchPage = vi
			.fn()
			.mockResolvedValueOnce({ items: [manta], nextCursor: 'c-2' })
			.mockResolvedValueOnce({ items: [agar, kafka] });
		await renderGrid({ fetchPage });

		await expect.element(page.getByRole('article')).toHaveLength(3);
		expect(await shown()).toEqual(['Agar', 'Kafka', 'Manta']);
		expect(fetchPage.mock.calls).toEqual([
			['user-1', { cursor: undefined, limit: 100 }],
			['user-1', { cursor: 'c-2', limit: 100 }]
		]);
	});

	it('shows loading until the items arrive', async () => {
		await renderGrid({ fetchPage: () => new Promise(() => {}) });

		await expect
			.element(page.getByRole('status').filter({ hasText: 'Loading…' }))
			.toBeInTheDocument();
	});

	it('says so when loading fails', async () => {
		await renderGrid({ fetchPage: async () => Promise.reject(new Error('network')) });

		await expect
			.element(page.getByRole('alert').filter({ hasText: 'Could not load this collection.' }))
			.toBeInTheDocument();
	});

	describe('refreshing', () => {
		async function renderRefreshable(fetchPage: ReturnType<typeof vi.fn>) {
			const { component } = await render(CollectionGrid, {
				userId: 'user-1',
				fetchPage,
				itemKey: (item: Item) => item.id,
				emptyMessage: 'No keyboards yet.',
				noun: keyboards,
				sortOptions: [],
				getName: (item: Item) => item.name,
				card
			} as never);
			await shown();
			return component as unknown as { refresh(): Promise<void> };
		}

		it('keeps the same cards up while it reloads, then shows the new list', async () => {
			const pending = deferred<{ items: Item[] }>();
			const fetchPage = vi
				.fn()
				.mockResolvedValueOnce({ items: [manta, agar] })
				.mockReturnValueOnce(pending.promise);
			const grid = await renderRefreshable(fetchPage);
			const mantaCard = page.getByRole('article').filter({ hasText: 'Manta' }).element();

			const refreshed = grid.refresh();
			await settled();

			expect(mantaCard.isConnected).toBe(true);
			await expect
				.element(page.getByRole('status').filter({ hasText: 'Loading…' }))
				.not.toBeInTheDocument();

			pending.resolve({ items: [manta, kafka] });
			await refreshed;

			await expect.element(page.getByText('Kafka')).toBeInTheDocument();
			await expect.element(page.getByText('Agar')).not.toBeInTheDocument();
			expect(mantaCard.isConnected).toBe(true);
		});

		it('opens a linked item once, not again when it reloads', async () => {
			goTo('http://localhost/u/rogue.serenity/keyboards?open=kb-2&q=ag');
			const onOpen = vi.fn();
			const { component } = await render(CollectionGrid, {
				userId: 'user-1',
				fetchPage: vi.fn(async () => ({ items: [manta, agar] })),
				itemKey: (item: Item) => item.id,
				emptyMessage: 'No keyboards yet.',
				noun: keyboards,
				sortOptions: [],
				getName: (item: Item) => item.name,
				onOpen,
				card
			} as never);
			await vi.waitFor(() => expect(onOpen).toHaveBeenCalledExactlyOnceWith(agar));
			expect(shownUrl().search).toBe('?q=ag');

			await (component as unknown as { refresh(): Promise<void> }).refresh();

			expect(onOpen).toHaveBeenCalledOnce();
		});

		it('keeps the list and says it may be stale when a refresh fails, until one succeeds', async () => {
			const fetchPage = vi
				.fn()
				.mockResolvedValueOnce({ items: [manta] })
				.mockRejectedValueOnce(new Error('network'))
				.mockResolvedValueOnce({ items: [manta, agar] });
			const grid = await renderRefreshable(fetchPage);
			const stale = page.getByRole('alert').filter({ hasText: 'may be out of date' });

			await grid.refresh();

			await expect.element(stale).toBeInTheDocument();
			await expect.element(page.getByText('Manta')).toBeInTheDocument();

			await grid.refresh();

			await expect.element(stale).not.toBeInTheDocument();
			await expect.element(page.getByText('Agar')).toBeInTheDocument();
		});
	});

	it("shows loading, not the previous user's list, when the user changes", async () => {
		const pending = deferred<{ items: Item[] }>();
		const fetchPage = vi
			.fn()
			.mockResolvedValueOnce({ items: [manta] })
			.mockReturnValueOnce(pending.promise);
		const props = {
			userId: 'user-1',
			fetchPage,
			itemKey: (item: Item) => item.id,
			emptyMessage: 'No keyboards yet.',
			noun: keyboards,
			sortOptions: [],
			getName: (item: Item) => item.name,
			card
		};
		const { rerender } = await render(CollectionGrid, props as never);
		await shown();

		await rerender({ userId: 'user-2' } as never);

		await expect
			.element(page.getByRole('status').filter({ hasText: 'Loading…' }))
			.toBeInTheDocument();
		await expect.element(page.getByText('Manta')).not.toBeInTheDocument();

		pending.resolve({ items: [agar] });

		await expect.element(page.getByText('Agar')).toBeInTheDocument();
		expect(fetchPage).toHaveBeenLastCalledWith('user-2', { cursor: undefined, limit: 100 });
	});

	it('shows the empty message for an empty collection', async () => {
		await renderGrid({ fetchPage: async () => ({ items: [] }) });

		await expect
			.element(page.getByRole('status').filter({ hasText: 'No keyboards yet.' }))
			.toBeInTheDocument();
	});

	describe('count', () => {
		function count() {
			return page.getByRole('status').filter({ hasText: /^\d+ (of \d+ )?keyboards?$/ });
		}

		it('counts the whole collection when nothing filters it', async () => {
			await renderGrid();
			await shown();

			await expect.element(count()).toHaveTextContent('3 keyboards');
		});

		it('counts what is left of the collection as filters narrow it', async () => {
			await renderGrid();
			await shown();

			await page.getByRole('button', { name: 'Delivered' }).click();
			await expect.element(count()).toHaveTextContent('2 of 3 keyboards');

			await page.getByRole('button', { name: 'Filter' }).click();
			await userEvent.keyboard('type');
			await expect.element(count()).toHaveTextContent('1 of 3 keyboards');

			await userEvent.keyboard('{Escape}');
			await page.getByRole('button', { name: 'All' }).click();
			await expect.element(count()).toHaveTextContent('3 keyboards');
		});

		it('names a single item in the singular', async () => {
			await renderGrid({ fetchPage: async () => ({ items: [manta] }) });
			await shown();

			await expect.element(count()).toHaveTextContent('1 keyboard');
		});

		it('is left out of an empty collection', async () => {
			await renderGrid({ fetchPage: async () => ({ items: [] }) });
			await expect.element(page.getByText('No keyboards yet.')).toBeInTheDocument();

			await expect.element(count()).not.toBeInTheDocument();
		});

		it('sits in the controls row on a wide screen, and below it on a phone', async () => {
			await renderGrid();
			await shown();
			const sort = page.getByRole('combobox', { name: 'Sort by' });
			const middle = (rect: DOMRect) => rect.top + rect.height / 2;

			const below = count().element().getBoundingClientRect();
			expect(below.top).toBeGreaterThanOrEqual(sort.element().getBoundingClientRect().bottom);

			await page.viewport(1024, 768);
			try {
				await expect
					.poll(() => middle(count().element().getBoundingClientRect()))
					.toBeCloseTo(middle(sort.element().getBoundingClientRect()), 0);
			} finally {
				await page.viewport(414, 896);
			}
		});
	});

	describe('status filter', () => {
		it('narrows the list to one order status', async () => {
			await renderGrid();
			await shown();

			await page.getByRole('button', { name: 'Delivered' }).click();

			await expect.element(page.getByRole('article')).toHaveLength(2);
			expect(await shown()).toEqual(['Kafka', 'Manta']);
			await expect
				.element(page.getByRole('button', { name: 'Delivered' }))
				.toHaveAttribute('aria-pressed', 'true');
		});

		it('says no matches when a filter empties a non-empty collection', async () => {
			await renderGrid();
			await shown();

			await page.getByRole('button', { name: 'Cancelled' }).click();

			await expect
				.element(page.getByRole('status').filter({ hasText: 'No matches.' }))
				.toBeInTheDocument();
		});

		it('is not offered for items without an order status', async () => {
			await renderGrid({ getOrderStatus: undefined });
			await shown();

			await expect
				.element(page.getByRole('group', { name: 'Filter by order status' }))
				.not.toBeInTheDocument();
		});
	});

	describe('search', () => {
		it('opens a search box that narrows the list as you type', async () => {
			await renderGrid();
			await shown();

			await page.getByRole('button', { name: 'Filter' }).click();
			await expect.element(page.getByRole('combobox', { name: 'Filter' })).toHaveFocus();
			await userEvent.keyboard('type');

			await expect.element(page.getByRole('article')).toHaveLength(1);
			expect(await shown()).toEqual(['Kafka']);
		});

		it('clears and closes on Escape', async () => {
			await renderGrid();
			await shown();

			await page.getByRole('button', { name: 'Filter' }).click();
			await userEvent.keyboard('type{Escape}');

			await expect.element(page.getByRole('combobox', { name: 'Filter' })).not.toBeInTheDocument();
			await expect.element(page.getByRole('article')).toHaveLength(3);
		});
	});

	describe('field filters', () => {
		const searchFields = [
			{ tag: 'brand', description: 'Who makes it', values: (item: Item) => [item.brand] },
			{ tag: 'status', description: 'Order status', values: (item: Item) => [item.status] }
		];
		const filterBox = () => page.getByRole('combobox', { name: 'Filter' });
		const option = (name: string | RegExp) => page.getByRole('option', { name });

		async function openSearch() {
			await renderGrid({ searchFields });
			await shown();
			await page.getByRole('button', { name: 'Filter' }).click();
			await expect.element(filterBox()).toHaveFocus();
		}

		it('lists the fields with their descriptions when the box opens', async () => {
			await openSearch();

			await expect.element(filterBox()).toHaveAttribute('aria-expanded', 'true');
			await expect.element(option(/brand: Who makes it/)).toBeInTheDocument();
			await expect.element(option(/status: Order status/)).toBeInTheDocument();
		});

		it('narrows the fields to the tag being typed', async () => {
			await openSearch();

			await userEvent.keyboard('st');

			await expect.element(option(/status:/)).toBeInTheDocument();
			await expect.element(option(/brand:/)).not.toBeInTheDocument();
		});

		it('picks a field, then a value, from the keyboard, as a chip', async () => {
			await openSearch();

			await userEvent.keyboard('{ArrowDown}{Enter}');
			await expect.element(filterBox()).toHaveValue('brand:');
			await expect.element(option('Bowl')).toBeInTheDocument();
			await expect.element(option('KBDFans')).toBeInTheDocument();
			await userEvent.keyboard('{ArrowDown}{ArrowDown}{Enter}');

			await expect
				.element(page.getByRole('button', { name: 'Remove filter brand: KBDFans' }))
				.toBeInTheDocument();
			await expect.element(filterBox()).toHaveValue('');
			expect(await shown()).toEqual(['Agar']);
			await expect.element(page.getByText('Added filter brand: KBDFans')).toBeInTheDocument();
		});

		it('picks with the mouse too', async () => {
			await openSearch();

			await option(/status:/).click();
			await option('Delivered').click();

			await expect.element(page.getByRole('article')).toHaveLength(2);
			expect(await shown()).toEqual(['Kafka', 'Manta']);
		});

		it('filters on a typed `tag:value` as it is typed, and keeps it as a chip on Enter', async () => {
			await openSearch();

			await userEvent.keyboard('brand:ow');
			await expect.element(page.getByRole('article')).toHaveLength(1);
			await userEvent.keyboard('{Enter}');

			await expect
				.element(page.getByRole('button', { name: 'Remove filter brand: ow' }))
				.toBeInTheDocument();
			expect(await shown()).toEqual(['Manta']);
		});

		it('needs every chip and the plain text to match', async () => {
			await openSearch();

			await userEvent.keyboard('status:deliv{Enter}');
			await expect.element(page.getByRole('article')).toHaveLength(2);
			await userEvent.keyboard('kaf');

			await expect.element(page.getByRole('article')).toHaveLength(1);
			expect(await shown()).toEqual(['Kafka']);
		});

		it('removes the last chip with Backspace, or any chip with its button', async () => {
			await openSearch();
			await userEvent.keyboard('status:deliv{Enter}brand:bowl{Enter}');
			await expect.element(page.getByRole('article')).toHaveLength(1);

			await userEvent.keyboard('{Backspace}');
			await expect.element(page.getByText('Removed filter brand: bowl')).toBeInTheDocument();
			await expect.element(page.getByRole('article')).toHaveLength(2);

			await page.getByRole('button', { name: 'Remove filter status: deliv' }).click();
			await expect.element(page.getByRole('article')).toHaveLength(3);
			await expect.element(filterBox()).toHaveFocus();
		});

		it('closes the list on Escape, then clears everything on a second Escape', async () => {
			await openSearch();
			await userEvent.keyboard('status:deliv{Enter}');

			await userEvent.keyboard('{Escape}');
			await expect.element(filterBox()).toHaveAttribute('aria-expanded', 'false');
			await expect.element(page.getByRole('article')).toHaveLength(2);

			await userEvent.keyboard('{Escape}');
			await expect.element(filterBox()).not.toBeInTheDocument();
			await expect.element(page.getByRole('article')).toHaveLength(3);
		});

		it('stays open with chips in it when focus leaves', async () => {
			await openSearch();
			await userEvent.keyboard('status:deliv{Enter}');

			filterBox().element().blur();

			await expect.element(filterBox()).toBeInTheDocument();
			await expect.element(page.getByRole('article')).toHaveLength(2);
		});

		it('completes the first suggestion with Tab, a field and then a value', async () => {
			await openSearch();

			await userEvent.keyboard('st{Tab}');
			await expect.element(filterBox()).toHaveValue('status:');
			await userEvent.keyboard('ord{Tab}');

			await expect
				.element(page.getByRole('button', { name: 'Remove filter status: Ordered' }))
				.toBeInTheDocument();
			expect(await shown()).toEqual(['Agar']);
			await expect.element(filterBox()).toHaveFocus();
		});

		it('completes the highlighted suggestion with Tab', async () => {
			await openSearch();

			await userEvent.keyboard('{ArrowDown}{ArrowDown}{Tab}');

			await expect.element(filterBox()).toHaveValue('status:');
		});

		it('leaves Tab to move focus when nothing is typed or highlighted', async () => {
			await openSearch();

			await userEvent.keyboard('{Tab}');

			// Focus left the empty box, so it closed.
			await expect.element(filterBox()).not.toBeInTheDocument();
		});

		it("doesn't add a value on a second Tab after a bare `tag:`", async () => {
			await openSearch();

			await userEvent.keyboard('b{Tab}{Tab}');

			await expect
				.element(page.getByRole('button', { name: /^Remove filter/ }))
				.not.toBeInTheDocument();
			await expect.element(page.getByRole('article')).toHaveLength(3);
		});

		it('clears typed text on Escape before it clears the chips', async () => {
			await openSearch();
			await userEvent.keyboard('status:deliv{Enter}');
			await userEvent.keyboard('kaf');
			await expect.element(page.getByRole('article')).toHaveLength(1);

			await userEvent.keyboard('{Escape}');

			await expect.element(filterBox()).toHaveValue('');
			await expect.element(page.getByRole('article')).toHaveLength(2);
		});

		it('matches a picked value exactly, but a typed one as a substring', async () => {
			const bowlLabs: Item = { id: 'kb-4', name: 'Pluto', brand: 'Bowl Labs' };
			await renderGrid({
				searchFields,
				fetchPage: vi.fn(async () => ({ items: [manta, agar, bowlLabs] }))
			});
			await shown();
			await page.getByRole('button', { name: 'Filter' }).click();

			await userEvent.keyboard('brand:');
			await option('Bowl').click();
			await expect.element(page.getByRole('article')).toHaveLength(1);
			expect(await shown()).toEqual(['Manta']);

			await userEvent.keyboard('{Backspace}brand:bowl{Enter}');
			await expect.element(page.getByRole('article')).toHaveLength(2);
		});

		it('suggests only values the other filters still leave, and none already chipped', async () => {
			await openSearch();
			await userEvent.keyboard('status:');
			await option('Ordered').click();

			await userEvent.keyboard('brand:');
			await expect.element(option('KBDFans')).toBeInTheDocument();
			await expect.element(option('Bowl')).not.toBeInTheDocument();
			await expect.element(option('Typeface')).not.toBeInTheDocument();
		});

		it("doesn't suggest a value that's already a chip", async () => {
			const anyField = {
				tag: 'any',
				description: 'Brand or status',
				values: (item: Item) => [item.brand, item.status]
			};
			await renderGrid({ searchFields: [anyField] });
			await shown();
			await page.getByRole('button', { name: 'Filter' }).click();
			await userEvent.keyboard('any:');
			await option('Delivered').click();

			await userEvent.keyboard('any:');

			await expect.element(option('Bowl')).toBeInTheDocument();
			await expect.element(option('Delivered')).not.toBeInTheDocument();
		});

		it('keeps a long chip inside the box', async () => {
			await openSearch();

			await userEvent.keyboard(`brand:${'very long brand name '.repeat(6)}{Enter}`);

			const box = filterBox().element().parentElement!.getBoundingClientRect();
			const value = page
				.getByRole('button', { name: /^Remove filter brand:/ })
				.element()
				.previousElementSibling!.getBoundingClientRect();
			expect(value.right).toBeLessThanOrEqual(box.right);
		});

		it('leaves Enter to what was typed while the pointer merely rests on a suggestion', async () => {
			await openSearch();
			await userEvent.keyboard('brand:bow');
			await option('Bowl').hover();

			await userEvent.keyboard('{Enter}');

			await expect
				.element(page.getByRole('button', { name: 'Remove filter brand: bow' }))
				.toBeInTheDocument();
			expect(await shown()).toEqual(['Manta']);
		});

		it("doesn't pick a field when Enter is pressed on plain text", async () => {
			await openSearch();

			await userEvent.keyboard('b{Enter}');

			await expect.element(filterBox()).toHaveValue('b');
		});

		describe('editing a chip', () => {
			const chips = () =>
				page
					.getByRole('button', { name: /^Edit filter/ })
					.all()
					.map((chip) => chip.element().getAttribute('aria-label'));

			async function chipBowl() {
				await openSearch();
				await option(/brand:/).click();
				await option('Bowl').click();
			}

			it('puts its value back in the box, selected, suggesting every value', async () => {
				await chipBowl();
				await userEvent.keyboard('status:deliv{Enter}');

				await page.getByRole('button', { name: 'Edit filter brand: Bowl' }).click();

				await expect.element(filterBox()).toHaveValue('brand:Bowl');
				await expect.element(filterBox()).toHaveFocus();
				const box = filterBox().element() as HTMLInputElement;
				expect([box.selectionStart, box.selectionEnd]).toEqual([6, 10]);
				await expect.element(option('Typeface')).toBeInTheDocument();

				await option('Typeface').click();

				expect(chips()).toEqual(['Edit filter brand: Typeface', 'Edit filter status: deliv']);
				expect(await shown()).toEqual(['Kafka']);
			});

			it('leaves the value alone when Tab moves on before anything is typed', async () => {
				await openSearch();
				await option(/brand:/).click();
				await option('KBDFans').click();

				await page.getByRole('button', { name: 'Edit filter brand: KBDFans' }).click();
				await userEvent.keyboard('{Tab}');

				expect(chips()).toEqual(['Edit filter brand: KBDFans']);
			});

			it("finishes the edit when another chip's buttons are clicked", async () => {
				await chipBowl();
				await userEvent.keyboard('status:deliv{Enter}');

				await page.getByRole('button', { name: 'Edit filter brand: Bowl' }).click();
				await userEvent.keyboard('kbd');
				await page.getByRole('button', { name: 'Remove filter status: deliv' }).click();

				expect(chips()).toEqual(['Edit filter brand: kbd']);

				await page.getByRole('button', { name: 'Edit filter brand: kbd' }).click();
				await expect.element(filterBox()).toHaveValue('brand:kbd');
			});

			it('replaces the value with what is typed', async () => {
				await chipBowl();

				await page.getByRole('button', { name: 'Edit filter brand: Bowl' }).click();
				await userEvent.keyboard('kbd{Enter}');

				expect(chips()).toEqual(['Edit filter brand: kbd']);
				expect(await shown()).toEqual(['Agar']);
			});

			it('puts the chip back as it was on Escape', async () => {
				await chipBowl();

				await page.getByRole('button', { name: 'Edit filter brand: Bowl' }).click();
				await userEvent.keyboard('kbd{Escape}');

				expect(chips()).toEqual(['Edit filter brand: Bowl']);
				await expect.element(filterBox()).toHaveValue('');
				expect(await shown()).toEqual(['Manta']);
			});

			it('keeps an edited value when focus leaves, and drops an emptied one', async () => {
				await chipBowl();

				await page.getByRole('button', { name: 'Edit filter brand: Bowl' }).click();
				await userEvent.keyboard('kbd');
				(filterBox().element() as HTMLInputElement).blur();

				await expect
					.element(page.getByRole('button', { name: 'Edit filter brand: kbd' }))
					.toBeInTheDocument();

				await page.getByRole('button', { name: 'Edit filter brand: kbd' }).click();
				await userEvent.keyboard('{Backspace}');
				(filterBox().element() as HTMLInputElement).blur();

				await expect
					.element(page.getByRole('button', { name: /^Edit filter/ }))
					.not.toBeInTheDocument();
				expect(await shown()).toEqual(['Agar', 'Kafka', 'Manta']);
			});
		});
	});

	describe('sorting', () => {
		it("fits the longest option beside the owner's buttons on a 360px touch screen", async () => {
			await page.viewport(360, 800);
			// The profile layout's px-4.
			document.body.style.paddingInline = '1rem';
			await cdp().send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
			try {
				await renderGrid({
					onAdd: () => {},
					sortOptions: [{ label: 'Delivery date', getValue: (item: Item) => item.name }]
				});
				await shown();
				await document.fonts.ready;

				const select = page
					.getByRole('combobox', { name: 'Sort by' })
					.element() as HTMLSelectElement;
				const style = getComputedStyle(select);
				const context = document.createElement('canvas').getContext('2d')!;
				context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
				const room =
					select.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);

				expect(style.fontSize).toBe('16px');
				expect(context.measureText(select.selectedOptions[0].text).width).toBeLessThanOrEqual(room);
			} finally {
				await cdp().send('Emulation.setTouchEmulationEnabled', { enabled: false });
				await page.viewport(414, 896);
				document.body.style.paddingInline = '';
			}
		});

		it('sorts by the chosen option, with missing values last', async () => {
			await renderGrid();
			await shown();

			await page.getByRole('combobox', { name: 'Sort by' }).selectOptions('Price');

			await vi.waitFor(async () => expect(await shown()).toEqual(['Agar', 'Manta', 'Kafka']));
		});

		describe('by price', () => {
			const unpriced = [manta, agar, kafka].map((item) => ({ ...item, price: undefined }));
			const sortOptions = [
				{ label: 'Name', getValue: (item: Item) => item.name },
				{ label: 'Price', getValue: (item: Item) => item.price, isPrice: true }
			];
			const select = () => page.getByRole('combobox', { name: 'Sort by' });
			const price = () => page.getByRole('option', { name: 'Price' });

			it('is offered when any item has a price', async () => {
				await renderGrid({ sortOptions });
				await shown();

				await select().selectOptions('Price');

				await vi.waitFor(async () => expect(await shown()).toEqual(['Agar', 'Manta', 'Kafka']));
			});

			it('is left out when no item has one', async () => {
				await renderGrid({ sortOptions, fetchPage: async () => ({ items: unpriced }) });
				await shown();

				await expect.element(price()).not.toBeInTheDocument();
			});

			it('is restored from the address once the prices load', async () => {
				goTo('http://localhost/u/rogue.serenity/keyboards?sort=price');
				const pending = deferred<{ items: Item[] }>();
				await renderGrid({ sortOptions, fetchPage: () => pending.promise });
				await new Promise((resolve) => setTimeout(resolve, URL_WRITE_DELAY_MS + 100));
				expect(shownUrl().search).toBe('?sort=price');

				pending.resolve({ items: [manta, agar, kafka] });

				await vi.waitFor(async () => expect(await shown()).toEqual(['Agar', 'Manta', 'Kafka']));
				await expect.element(select()).toHaveDisplayValue('Price');
			});

			it('gives way to the default, in the address too, when the prices are hidden', async () => {
				goTo('http://localhost/u/rogue.serenity/keyboards?sort=price');
				await renderGrid({ sortOptions, fetchPage: async () => ({ items: unpriced }) });

				expect(await shown()).toEqual(['Agar', 'Kafka', 'Manta']);
				await expect.element(select()).toHaveDisplayValue('Name');
				await vi.waitFor(() => expect(shownUrl().search).toBe(''));
			});
		});

		it('flips the order with the direction button', async () => {
			await renderGrid();
			await shown();

			await page.getByRole('button', { name: 'Sort descending' }).click();

			await vi.waitFor(async () => expect(await shown()).toEqual(['Manta', 'Kafka', 'Agar']));
			await expect
				.element(page.getByRole('button', { name: 'Sort ascending' }))
				.toBeInTheDocument();
		});
	});

	describe('adding', () => {
		it('offers an add button when it can add', async () => {
			const onAdd = vi.fn();
			await renderGrid({ onAdd, addLabel: 'Add keyboard' });
			await shown();

			await page.getByRole('button', { name: 'Add keyboard' }).click();

			expect(onAdd).toHaveBeenCalledOnce();
		});

		it('offers no add button otherwise', async () => {
			await renderGrid();
			await shown();

			await expect.element(page.getByRole('button', { name: /^Add/ })).not.toBeInTheDocument();
		});
	});

	describe('the address', () => {
		const searchFields = [
			{ tag: 'brand', description: 'Who makes it', values: (item: Item) => [item.brand] }
		];
		const at = (search: string) => goTo(`http://localhost/u/rogue.serenity/keyboards${search}`);

		it('restores the status and filters from it', async () => {
			at('?status=delivered&f=brand:=Bowl');
			await renderGrid({ searchFields });

			await vi.waitFor(async () => expect(await shown()).toEqual(['Manta']));
			await expect
				.element(page.getByRole('button', { name: 'Remove filter brand: Bowl' }))
				.toBeInTheDocument();
			await expect
				.element(page.getByRole('button', { name: 'Delivered' }))
				.toHaveAttribute('aria-pressed', 'true');
		});

		it('restores typed filters and text as substring matches', async () => {
			at('?f=brand:ow&q=man');
			await renderGrid({ searchFields });

			await vi.waitFor(async () => expect(await shown()).toEqual(['Manta']));
			await expect.element(page.getByRole('combobox', { name: 'Filter' })).toHaveValue('man');
		});

		it('restores the sort and its direction from it', async () => {
			at('?sort=price&desc=1');
			await renderGrid();

			await vi.waitFor(async () => expect(await shown()).toEqual(['Manta', 'Agar', 'Kafka']));
			await expect
				.element(page.getByRole('combobox', { name: 'Sort by' }))
				.toHaveDisplayValue('Price');
		});

		it("ignores what it doesn't recognise", async () => {
			at('?status=lost&f=colour:red&f=brand:&sort=weight&desc=yes');
			await renderGrid({ searchFields });

			expect(await shown()).toEqual(['Agar', 'Kafka', 'Manta']);
			await expect
				.element(page.getByRole('button', { name: /Remove filter/ }))
				.not.toBeInTheDocument();
			await expect
				.element(page.getByRole('button', { name: 'Sort descending' }))
				.toBeInTheDocument();
		});

		it('puts changes in it, leaving its other parameters alone', async () => {
			at('?ref=chat');
			await renderGrid({ searchFields });
			await shown();

			await page.getByRole('button', { name: 'Delivered' }).click();
			await page.getByRole('combobox', { name: 'Sort by' }).selectOptions('Price');
			await page.getByRole('button', { name: 'Filter' }).click();
			await page.getByRole('option', { name: /brand:/ }).click();
			await page.getByRole('option', { name: 'Bowl' }).click();

			await vi.waitFor(() =>
				expect(shownUrl().search).toBe('?ref=chat&status=delivered&f=brand%3A%3DBowl&sort=price')
			);
		});

		it('leaves defaults out of it', async () => {
			at('?status=delivered&sort=price&desc=1');
			await renderGrid();
			await shown();

			await page.getByRole('button', { name: 'All' }).click();
			await page.getByRole('combobox', { name: 'Sort by' }).selectOptions('Name');
			await page.getByRole('button', { name: 'Sort ascending' }).click();

			await vi.waitFor(() => expect(shownUrl().search).toBe(''));
		});

		it('waits for a pause in typing before updating it', async () => {
			await renderGrid({ searchFields });
			await shown();
			await page.getByRole('button', { name: 'Filter' }).click();

			await userEvent.keyboard('kaf');

			await vi.waitFor(() => expect(shownUrl().search).toBe('?q=kaf'));
			expect(replaceState).toHaveBeenCalledTimes(1);
		});

		it('drops a change still waiting to be written when it navigates away', async () => {
			await renderGrid();
			await shown();

			await page.getByRole('button', { name: 'Delivered' }).click();
			goTo('http://localhost/u/someone.else/keyboards');

			await vi.waitFor(async () => expect(await shown()).toEqual(['Agar', 'Kafka', 'Manta']));
			await new Promise((resolve) => setTimeout(resolve, 400));
			expect(replaceState).not.toHaveBeenCalled();
		});

		it('follows a navigation to a new address', async () => {
			at('?status=delivered');
			await renderGrid();
			await vi.waitFor(async () => expect(await shown()).toEqual(['Kafka', 'Manta']));

			at('');

			await vi.waitFor(async () => expect(await shown()).toEqual(['Agar', 'Kafka', 'Manta']));
			expect(replaceState).not.toHaveBeenCalled();
		});
	});

	describe('side edges', () => {
		it.each([390, 1024])(
			'adds no margin of its own around the notice, controls and cards at %ipx',
			async (width) => {
				await page.viewport(width, 800);
				try {
					goTo('http://localhost/u/rogue.serenity/keyboards?open=gone');
					const { container } = await render(CollectionGrid, {
						userId: 'user-1',
						fetchPage: async () => ({ items: [manta, agar, kafka] }),
						itemKey: (item: Item) => item.id,
						emptyMessage: 'No keyboards yet.',
						noun: keyboards,
						sortOptions: [],
						getName: (item: Item) => item.name,
						onAdd: vi.fn(),
						addLabel: 'Add keyboard',
						card
					} as never);
					await expect.element(page.getByRole('article').first()).toBeInTheDocument();
					const edges = (element: Element) => element.getBoundingClientRect();
					const outer = edges(container);

					const notice = edges(page.getByRole('alert').element());
					expect([notice.left, notice.right]).toEqual([outer.left, outer.right]);
					const count = page
						.getByText('3 keyboards')
						.elements()
						.find((element) => element.checkVisibility())!;
					expect(edges(count).left).toBe(outer.left);
					expect(edges(page.getByRole('button', { name: 'Add keyboard' }).element()).right).toBe(
						outer.right
					);
					const cards = edges(page.getByRole('article').first().element().parentElement!);
					expect([cards.left, cards.right]).toEqual([outer.left, outer.right]);
					expect(edges(page.getByRole('article').first().element()).left).toBe(outer.left);
				} finally {
					await page.viewport(414, 896);
				}
			}
		);
	});
});
