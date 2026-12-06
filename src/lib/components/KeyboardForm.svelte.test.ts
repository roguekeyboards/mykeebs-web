import { page, userEvent } from 'vitest/browser';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ImageTooLargeError } from '#lib/image-errors.js';
import { render } from 'vitest-browser-svelte';
import {
	ImageStatus,
	ResponseError,
	Visibility,
	type Keyboard,
	type KeyboardInput
} from '@roguekeyboards/mykeebs-api-client';
import { lookupsApi } from '#lib/api/client.js';
import { todayDateInput } from '#lib/format.js';
import { pcbInput, plateInput, type KeyboardParts } from '#lib/keyboard-parts.js';
import { MAX_IMAGES } from '#lib/image-limit.js';
import KeyboardForm from './KeyboardForm.svelte';
import FormWithDirty from './test-support/FormWithDirty.svelte';

vi.mock('#lib/api/client.js', () => ({ lookupsApi: { getLookup: vi.fn() } }));

const lookups: Record<string, unknown[]> = {
	keyboard_size: ['60%', '65%', 'TKL'],
	keyboard_layout: [
		{ name: 'ANSI', sizes: ['60%', '65%', 'TKL'] },
		{ name: 'HHKB', sizes: ['60%'] },
		{ name: 'Alice', sizes: ['65%'] }
	],
	keyboard_case_material: ['Aluminum', 'Polycarbonate'],
	keyboard_weight_material: ['Brass', 'Stainless steel'],
	keyboard_plate_material: ['FR4', 'POM', 'Aluminum'],
	keyboard_pcb_firmware: ['QMK', 'VIA'],
	keyboard_pcb_assembly_type: ['Hotswap', 'Solder'],
	keyboard_pcb_connectivity_type: ['Wired', 'Wireless'],
	vendor: ['CannonKeys', 'NovelKeys'],
	order_status: ['Planned', 'Ordered', 'Delivered']
};

const keyboard: Keyboard = {
	id: 'kb-1',
	brand: 'Bowl',
	name: 'Manta',
	size: '65%',
	layout: 'Alice',
	design: {
		topCase: { material: 'Aluminum', color: 'E-white' },
		bottomCase: { material: 'Polycarbonate' },
		weight: { material: 'Brass', color: 'Mirror' }
	},
	plates: [
		{ id: 'plate-1', material: 'POM' },
		{ id: 'plate-2', material: 'Carbon fiber', color: 'Black', thickness: 1.5 }
	],
	pcbs: [
		{ id: 'pcb-1', thickness: 1.2, firmware: 'QMK', assembly: 'Hotswap', connectivity: 'Wired' }
	],
	purchase: {
		vendor: 'Group buy direct',
		price: 450,
		orderDate: new Date('2026-01-15'),
		deliveryDate: new Date('2026-08-02'),
		orderStatus: 'Delivered'
	},
	notes: 'Endgame, allegedly.',
	visibility: Visibility.Public,
	images: [{ imageId: 'img-1', url: 'https://img.example/1.png' }]
};

function withImages(count: number): Keyboard {
	return {
		...keyboard,
		images: Array.from({ length: count }, (_, i) => ({
			imageId: `img-${i}`,
			url: `https://img.example/${i}.png`
		}))
	};
}

async function renderForm(props: Partial<Parameters<typeof KeyboardForm>[1]> = {}) {
	const mocks = { onSubmit: vi.fn(), onCancel: vi.fn() };
	await render(FormWithDirty, {
		form: KeyboardForm,
		formProps: { saving: false, error: null, ...mocks, ...props }
	});
	return mocks;
}

async function submit(name = 'Add keyboard') {
	await page.getByRole('button', { name }).click();
}

type PartInput<T> = T & { id?: string };
type Submitted = KeyboardInput & {
	plates: PartInput<ReturnType<typeof plateInput>>[];
	pcbs: PartInput<ReturnType<typeof pcbInput>>[];
};

function submission(
	onSubmit: ReturnType<typeof vi.fn>,
	call: number
): [Submitted, File[] | undefined] {
	const [input, files, parts] = onSubmit.mock.calls[call] as [
		KeyboardInput,
		File[] | undefined,
		KeyboardParts
	];
	return [
		{
			...input,
			plates: parts.plates.map((p) => ({ id: p.id, ...plateInput(p) })),
			pcbs: parts.pcbs.map((p) => ({ id: p.id, ...pcbInput(p) }))
		},
		files
	];
}

function submitted(onSubmit: ReturnType<typeof vi.fn>): [Submitted, File[] | undefined] {
	expect(onSubmit).toHaveBeenCalledOnce();
	return submission(onSubmit, 0);
}

async function openSection(section: string) {
	await page
		.getByText(new RegExp(`^${section} —`))
		.last()
		.click();
}

const dirty = () => page.getByTestId('dirty');

const part = (name: string) => page.getByRole('group', { name });

const keyboardPurchase = () =>
	page.getByRole('group').filter({ has: page.getByLabelText('Base price', { exact: false }) });

describe('KeyboardForm.svelte', () => {
	beforeEach(() => {
		vi.mocked(lookupsApi.getLookup).mockReset();
		vi.mocked(lookupsApi.getLookup).mockImplementation(
			async ({ category }) => ({ category, values: lookups[category] }) as never
		);
	});

	it('requires a brand and name', async () => {
		const { onSubmit } = await renderForm();

		await page.getByLabelText('Brand', { exact: false }).fill('   ');
		await submit();

		await expect
			.element(page.getByRole('alert').filter({ hasText: 'Brand and name are required.' }))
			.toBeInTheDocument();
		expect(onSubmit).not.toHaveBeenCalled();
	});

	it('marks brand and name required, and flags only the empty ones after a failed save', async () => {
		await renderForm();
		const brand = page.getByLabelText('Brand', { exact: false });
		const name = page.getByLabelText('Name', { exact: false });
		await expect.element(brand).toBeRequired();
		await expect.element(name).toBeRequired();
		await expect.element(name).not.toBeInvalid();

		await brand.fill('Bowl');
		await submit();

		await expect.element(name).toBeInvalid();
		await expect.element(name).toHaveAccessibleDescription('Brand and name are required.');
		await expect.element(brand).not.toBeInvalid();
	});

	it('submits a minimal keyboard trimmed, private, and without empty sections', async () => {
		const { onSubmit } = await renderForm();

		await page.getByLabelText('Brand', { exact: false }).fill('  Bowl ');
		await page.getByLabelText('Name', { exact: false }).fill(' Manta  ');
		await submit();

		expect(submitted(onSubmit)).toEqual([
			{
				brand: 'Bowl',
				name: 'Manta',
				size: undefined,
				layout: undefined,
				design: undefined,
				plates: [],
				pcbs: [],
				purchase: undefined,
				notes: undefined,
				visibility: Visibility.Private
			},
			undefined
		]);
	});

	it('nests every section that has a value into the submitted keyboard', async () => {
		const { onSubmit } = await renderForm();

		await page.getByLabelText('Brand', { exact: false }).fill('Bowl');
		await page.getByLabelText('Name', { exact: false }).fill('Manta');
		await page.getByRole('radio', { name: 'Public' }).click();
		await page.getByLabelText('Size', { exact: false }).selectOptions('65%');
		await page.getByLabelText('Layout', { exact: false }).selectOptions('Alice');

		await openSection('Design');
		await page.getByLabelText('Top case material', { exact: false }).selectOptions('Aluminum');
		await page.getByLabelText('Bottom case color').fill(' Navy ');

		await openSection('Plates');
		await page.getByRole('button', { name: '+ Add plate' }).click();
		await part('Plate 1').getByLabelText('Material', { exact: false }).selectOptions('POM');
		await page.getByRole('button', { name: '+ Add plate' }).click();
		await part('Plate 2').getByLabelText('Material', { exact: false }).selectOptions('FR4');
		await part('Plate 2').getByLabelText('Color').fill(' Green ');

		await openSection('PCBs');
		await page.getByRole('button', { name: '+ Add PCB' }).click();
		await part('PCB 1').getByLabelText('Thickness (mm)').fill('1.6');
		await part('PCB 1').getByLabelText('Assembly', { exact: false }).selectOptions('Solder');
		await part('PCB 1').getByLabelText('Connectivity', { exact: false }).selectOptions('Wireless');

		await openSection('Purchase');
		await keyboardPurchase().getByLabelText('Vendor', { exact: false }).selectOptions('NovelKeys');
		await page.getByLabelText('Base price', { exact: false }).fill('399.5');

		await page.getByLabelText('Notes').fill(' First Alice ');
		await submit();

		const [input] = submitted(onSubmit);
		expect(input).toEqual({
			brand: 'Bowl',
			name: 'Manta',
			size: '65%',
			layout: 'Alice',
			design: {
				topCase: { material: 'Aluminum', color: undefined },
				bottomCase: { material: undefined, color: 'Navy' },
				weight: undefined
			},
			plates: [{ material: 'POM' }, { material: 'FR4', color: 'Green' }],
			pcbs: [{ thickness: 1.6, assembly: 'Solder', connectivity: 'Wireless' }],
			purchase: {
				vendor: 'NovelKeys',
				price: 399.5,
				orderDate: undefined,
				deliveryDate: undefined,
				orderStatus: undefined
			},
			notes: 'First Alice',
			visibility: Visibility.Public
		});
	});

	it('round-trips an existing keyboard untouched, including values the lookups no longer offer', async () => {
		const { onSubmit } = await renderForm({ initial: keyboard });

		await expect.element(page.getByRole('heading', { name: 'Edit keyboard' })).toBeInTheDocument();
		await expect
			.element(keyboardPurchase().getByLabelText('Vendor', { exact: false }))
			.toHaveValue('Group buy direct');
		await expect
			.element(part('Plate 2').getByLabelText('Material', { exact: false }))
			.toHaveValue('Carbon fiber');
		await submit('Save changes');

		const [input] = submitted(onSubmit);
		expect(input).toEqual({
			brand: 'Bowl',
			name: 'Manta',
			size: '65%',
			layout: 'Alice',
			design: {
				topCase: { material: 'Aluminum', color: 'E-white' },
				bottomCase: { material: 'Polycarbonate', color: undefined },
				weight: { material: 'Brass', color: 'Mirror' }
			},
			plates: [
				{ id: 'plate-1', material: 'POM' },
				{ id: 'plate-2', material: 'Carbon fiber', color: 'Black', thickness: 1.5 }
			],
			pcbs: [
				{ id: 'pcb-1', thickness: 1.2, firmware: 'QMK', assembly: 'Hotswap', connectivity: 'Wired' }
			],
			purchase: {
				vendor: 'Group buy direct',
				price: 450,
				orderDate: new Date('2026-01-15'),
				deliveryDate: new Date('2026-08-02'),
				orderStatus: 'Delivered'
			},
			notes: 'Endgame, allegedly.',
			visibility: Visibility.Public
		});
	});

	it('summarizes each section and opens the ones an existing keyboard fills', async () => {
		await renderForm({ initial: keyboard });

		await expect.element(page.getByText('— top case · bottom case · weight')).toBeVisible();
		await expect.element(page.getByText('— POM · Carbon fiber')).toBeVisible();
		await expect.element(page.getByText('— Hotswap · QMK · Wired · 1.2mm')).toBeVisible();
		await expect.element(page.getByText('— Group buy direct · Delivered')).toBeVisible();
		await expect.element(part('PCB 1').getByLabelText('Thickness (mm)')).toBeVisible();
	});

	it('starts with every section collapsed and unset for a new keyboard', async () => {
		await renderForm();

		await expect.element(page.getByText('— Not set').nth(1)).toBeInTheDocument();
		await expect.element(page.getByText('— None').nth(1)).toBeInTheDocument();
		await expect.element(page.getByText('+ Add plate')).not.toBeVisible();
	});

	it("labels the keyboard's own price as the base price", async () => {
		await renderForm({ initial: keyboard });

		await expect
			.element(page.getByLabelText('Base price', { exact: false }))
			.toHaveAccessibleDescription('Excludes plates and PCBs bought separately.');
	});

	describe('plates and PCBs', () => {
		it("keeps each part's id, and leaves out a removed one", async () => {
			const { onSubmit } = await renderForm({ initial: keyboard });

			await page.getByRole('button', { name: 'Remove plate 1' }).click();
			await part('PCB 1').getByLabelText('Firmware', { exact: false }).selectOptions('VIA');
			await submit('Save changes');

			const [input] = submitted(onSubmit);
			expect(input.plates).toEqual([
				{ id: 'plate-2', material: 'Carbon fiber', color: 'Black', thickness: 1.5 }
			]);
			expect(input.pcbs).toEqual([
				{ id: 'pcb-1', thickness: 1.2, firmware: 'VIA', assembly: 'Hotswap', connectivity: 'Wired' }
			]);
		});

		it('adds a new part without an id next to the existing ones', async () => {
			const { onSubmit } = await renderForm({ initial: keyboard });

			await page.getByRole('button', { name: '+ Add plate' }).click();
			await part('Plate 3').getByLabelText('Material', { exact: false }).selectOptions('Aluminum');
			await submit('Save changes');

			const plates = submitted(onSubmit)[0].plates!;
			expect(plates.map((p) => p.id)).toEqual(['plate-1', 'plate-2', undefined]);
			expect(plates[2]).toEqual({ material: 'Aluminum' });
		});

		it('requires a material on every plate', async () => {
			const { onSubmit } = await renderForm({ initial: keyboard });

			await page.getByRole('button', { name: '+ Add plate' }).click();
			await submit('Save changes');

			await expect
				.element(page.getByRole('alert').filter({ hasText: 'Every plate needs a material.' }))
				.toBeInTheDocument();
			await expect
				.element(part('Plate 3').getByLabelText('Material', { exact: false }))
				.toBeInvalid();
			await expect
				.element(part('Plate 1').getByLabelText('Material', { exact: false }))
				.not.toBeInvalid();
			expect(onSubmit).not.toHaveBeenCalled();
		});

		it('requires an assembly and connectivity on every PCB', async () => {
			const { onSubmit } = await renderForm({ initial: keyboard });

			await page.getByRole('button', { name: '+ Add PCB' }).click();
			await part('PCB 2').getByLabelText('Assembly', { exact: false }).selectOptions('Hotswap');
			await submit('Save changes');

			await expect
				.element(
					page
						.getByRole('alert')
						.filter({ hasText: 'Every PCB needs an assembly and connectivity.' })
				)
				.toBeInTheDocument();
			await expect
				.element(part('PCB 2').getByLabelText('Connectivity', { exact: false }))
				.toBeInvalid();
			await expect
				.element(part('PCB 2').getByLabelText('Assembly', { exact: false }))
				.not.toBeInvalid();
			await expect
				.element(part('PCB 1').getByLabelText('Connectivity', { exact: false }))
				.not.toBeInvalid();
			expect(onSubmit).not.toHaveBeenCalled();

			await part('PCB 2').getByLabelText('Connectivity', { exact: false }).selectOptions('Wired');
			await submit('Save changes');
			expect(submitted(onSubmit)[0].pcbs?.[1]).toEqual({
				assembly: 'Hotswap',
				connectivity: 'Wired'
			});
		});

		it('gives a part bought separately its own purchase', async () => {
			const { onSubmit } = await renderForm({ initial: keyboard });

			await expect.element(part('PCB 1').getByText('— Came with the keyboard')).toBeVisible();
			await part('PCB 1')
				.getByText(/^Purchase —/)
				.click();
			await part('PCB 1').getByLabelText('Vendor', { exact: false }).selectOptions('CannonKeys');
			await part('PCB 1').getByLabelText('Price').fill('65');
			await part('PCB 1').getByLabelText('Order status', { exact: false }).selectOptions('Ordered');
			await expect
				.element(part('PCB 1').getByLabelText('Order date'))
				.toHaveValue(todayDateInput());
			await submit('Save changes');

			const [input] = submitted(onSubmit);
			expect(input.pcbs?.[0].purchase).toEqual({
				vendor: 'CannonKeys',
				price: 65,
				orderDate: new Date(todayDateInput()),
				orderStatus: 'Ordered'
			});
			expect(input.purchase?.price).toBe(450);
		});

		it("round-trips a part's purchase, and drops it once cleared", async () => {
			const withPurchase: Keyboard = {
				...keyboard,
				plates: [
					{
						id: 'plate-1',
						material: 'POM',
						purchase: { vendor: 'CannonKeys', price: 30, currency: 'USD', orderStatus: 'Planned' }
					}
				]
			};
			const first = await renderForm({ initial: withPurchase });
			await expect
				.element(part('Plate 1').getByLabelText('Vendor', { exact: false }))
				.toBeVisible();
			await expect.element(part('Plate 1').getByText('— CannonKeys · Planned')).toBeVisible();
			await submit('Save changes');
			expect(submitted(first.onSubmit)[0].plates?.[0].purchase).toEqual({
				vendor: 'CannonKeys',
				price: 30,
				orderStatus: 'Planned'
			});

			await part('Plate 1').getByLabelText('Vendor', { exact: false }).selectOptions('—');
			await part('Plate 1').getByLabelText('Order status', { exact: false }).selectOptions('—');
			await part('Plate 1').getByLabelText('Price').fill('');
			await submit('Save changes');
			expect(submission(first.onSubmit, 1)[0].plates[0]).toEqual({
				id: 'plate-1',
				material: 'POM'
			});
		});
	});

	it('offers only the layouts that fit the chosen size', async () => {
		await renderForm();

		await page.getByLabelText('Size', { exact: false }).selectOptions('60%');

		const layout = page.getByLabelText('Layout', { exact: false });
		await expect.element(layout.getByRole('option', { name: 'HHKB' })).toBeInTheDocument();
		await expect.element(layout.getByRole('option', { name: 'Alice' })).not.toBeInTheDocument();
	});

	it('clears the layout when the size changes to one it does not fit', async () => {
		await renderForm();

		await page.getByLabelText('Size', { exact: false }).selectOptions('65%');
		await page.getByLabelText('Layout', { exact: false }).selectOptions('Alice');
		await page.getByLabelText('Size', { exact: false }).selectOptions('60%');

		await expect.element(page.getByLabelText('Layout', { exact: false })).toHaveValue('');
	});

	it('keeps the layout when the size changes to one it still fits', async () => {
		await renderForm();

		await page.getByLabelText('Size', { exact: false }).selectOptions('65%');
		await page.getByLabelText('Layout', { exact: false }).selectOptions('ANSI');
		await page.getByLabelText('Size', { exact: false }).selectOptions('TKL');

		await expect.element(page.getByLabelText('Layout', { exact: false })).toHaveValue('ANSI');
	});

	describe('order dates', () => {
		it('keeps an estimated delivery date through an edit', async () => {
			const { onSubmit } = await renderForm({
				initial: {
					...keyboard,
					purchase: {
						orderStatus: 'Ordered',
						orderDate: new Date('2026-01-15'),
						estimatedDeliveryDate: new Date('2027-03-31')
					}
				}
			});

			await expect
				.element(keyboardPurchase().getByLabelText(/^Estimated delivery/))
				.toHaveDisplayValue('Q1 2027');
			await submit('Save changes');

			const [input] = submitted(onSubmit);
			expect(input.purchase?.estimatedDeliveryDate).toEqual(new Date('2027-03-31'));
		});

		it("refuses a plate's delivery date before its order date", async () => {
			const { onSubmit } = await renderForm({
				initial: {
					...keyboard,
					plates: [
						{
							id: 'plate-1',
							material: 'POM',
							purchase: {
								orderStatus: 'Delivered',
								orderDate: new Date('2026-03-01'),
								deliveryDate: new Date('2026-02-01')
							}
						}
					]
				}
			});

			await submit('Save changes');

			await expect
				.element(page.getByText("Plate 1: Delivery date can't be before the order date."))
				.toBeInTheDocument();
			await expect.element(part('Plate 1').getByLabelText('Delivery date')).toBeVisible();
			expect(onSubmit).not.toHaveBeenCalled();
		});

		it('asks for an order date, defaulting to today, once ordered', async () => {
			await renderForm();
			await openSection('Purchase');

			await keyboardPurchase()
				.getByLabelText('Order status', { exact: false })
				.selectOptions('Planned');
			await expect.element(keyboardPurchase().getByLabelText('Order date')).not.toBeInTheDocument();

			await keyboardPurchase()
				.getByLabelText('Order status', { exact: false })
				.selectOptions('Ordered');
			await expect
				.element(keyboardPurchase().getByLabelText('Order date'))
				.toHaveValue(todayDateInput());
			await expect
				.element(keyboardPurchase().getByLabelText('Delivery date'))
				.not.toBeInTheDocument();
		});

		it('asks for a delivery date, defaulting to today, once delivered', async () => {
			await renderForm();
			await openSection('Purchase');

			await keyboardPurchase()
				.getByLabelText('Order status', { exact: false })
				.selectOptions('Delivered');

			await expect
				.element(keyboardPurchase().getByLabelText('Order date'))
				.toHaveValue(todayDateInput());
			await expect
				.element(keyboardPurchase().getByLabelText('Delivery date'))
				.toHaveValue(todayDateInput());
		});

		it('keeps a date the user already picked when the status moves on', async () => {
			await renderForm();
			await openSection('Purchase');

			await keyboardPurchase()
				.getByLabelText('Order status', { exact: false })
				.selectOptions('Ordered');
			await keyboardPurchase().getByLabelText('Order date').fill('2026-03-04');
			await keyboardPurchase()
				.getByLabelText('Order status', { exact: false })
				.selectOptions('Delivered');

			await expect
				.element(keyboardPurchase().getByLabelText('Order date'))
				.toHaveValue('2026-03-04');
		});

		it('drops dates the new status would not have', async () => {
			const { onSubmit } = await renderForm({ initial: keyboard });

			await keyboardPurchase()
				.getByLabelText('Order status', { exact: false })
				.selectOptions('Planned');
			await submit('Save changes');

			const [input] = submitted(onSubmit);
			expect(input.purchase?.orderDate).toBeUndefined();
			expect(input.purchase?.deliveryDate).toBeUndefined();
		});

		it('leaves existing dates alone on open, even if the status would not set them', async () => {
			const { onSubmit } = await renderForm({
				initial: { ...keyboard, purchase: { ...keyboard.purchase, orderStatus: 'Planned' } }
			});

			await submit('Save changes');

			const [input] = submitted(onSubmit);
			expect(input.purchase?.orderDate).toEqual(new Date('2026-01-15'));
			expect(input.purchase?.deliveryDate).toEqual(new Date('2026-08-02'));
		});
	});

	describe('dirty', () => {
		it('starts clean for an existing keyboard', async () => {
			await renderForm({ initial: keyboard });

			await expect.element(dirty()).toHaveTextContent('false');
		});

		it('turns dirty on an edit and clean again when it is undone', async () => {
			await renderForm({ initial: keyboard });

			await page.getByLabelText('Name', { exact: false }).fill('Manta 2');
			await expect.element(dirty()).toHaveTextContent('true');

			await page.getByLabelText('Name', { exact: false }).fill('Manta');
			await expect.element(dirty()).toHaveTextContent('false');
		});

		it("tracks edits to a part's fields", async () => {
			await renderForm({ initial: keyboard });

			await part('Plate 2').getByLabelText('Color').fill('White');
			await expect.element(dirty()).toHaveTextContent('true');
			await part('Plate 2').getByLabelText('Color').fill('Black');

			await expect.element(dirty()).toHaveTextContent('false');
		});

		it('stays dirty when a removed part is replaced by an identical new one', async () => {
			await renderForm({ initial: { ...keyboard, plates: [{ id: 'plate-1', material: 'POM' }] } });

			await page.getByRole('button', { name: 'Remove plate 1' }).click();
			await page.getByRole('button', { name: '+ Add plate' }).click();
			await part('Plate 1').getByLabelText('Material', { exact: false }).selectOptions('POM');

			await expect.element(dirty()).toHaveTextContent('true');
		});

		it('turns dirty when a part is added or removed', async () => {
			await renderForm({ initial: keyboard });

			await page.getByRole('button', { name: 'Remove PCB 1' }).click();
			await expect.element(dirty()).toHaveTextContent('true');
		});

		it('turns dirty when a photo is staged', async () => {
			await renderForm();

			await userEvent.upload(fileInput(), [png('a.png')]);

			await expect.element(dirty()).toHaveTextContent('true');
		});
	});

	describe('images on a new keyboard', () => {
		it('stages picked photos and submits them with the keyboard', async () => {
			const { onSubmit } = await renderForm();
			const a = png('a.png');
			const b = png('b.png');

			await userEvent.upload(fileInput(), [a, b]);
			await expect.element(page.getByAltText('Selected keyboard').nth(1)).toBeInTheDocument();

			await page.getByLabelText('Brand', { exact: false }).fill('Bowl');
			await page.getByLabelText('Name', { exact: false }).fill('Manta');
			await submit();

			expect(submitted(onSubmit)[1]?.map((f) => f.name)).toEqual(['a.png', 'b.png']);
		});

		it(`stages at most ${MAX_IMAGES} photos and says how many were left out`, async () => {
			const { onSubmit } = await renderForm();
			const picked = Array.from({ length: MAX_IMAGES + 2 }, (_, i) => png(`${i}.png`));

			await userEvent.upload(fileInput(), picked);

			await expect
				.element(
					page
						.getByRole('alert')
						.filter({ hasText: `Up to ${MAX_IMAGES} photos are allowed, so 2 were not added.` })
				)
				.toBeInTheDocument();
			await expect.element(page.getByRole('button', { name: '+ Add photo' })).toBeDisabled();
			await page.getByLabelText('Brand', { exact: false }).fill('Bowl');
			await page.getByLabelText('Name', { exact: false }).fill('Manta');
			await submit();

			expect(submitted(onSubmit)[1]?.map((f) => f.name)).toEqual(
				picked.slice(0, MAX_IMAGES).map((f) => f.name)
			);
		});

		it('drops a staged photo when it is removed', async () => {
			const { onSubmit } = await renderForm();
			const a = png('a.png');
			const b = png('b.png');

			await userEvent.upload(fileInput(), [a, b]);
			await page.getByRole('button', { name: 'Remove image 2 of 2' }).click();
			await page.getByLabelText('Brand', { exact: false }).fill('Bowl');
			await page.getByLabelText('Name', { exact: false }).fill('Manta');
			await submit();

			expect(submitted(onSubmit)[1]?.map((f) => f.name)).toEqual(['a.png']);
		});
	});

	describe('images on an existing keyboard', () => {
		it('keeps unsaved edits when the keyboard refreshes, while showing its new photos', async () => {
			const mocks = { onSubmit: vi.fn(), onCancel: vi.fn() };
			const formProps = { saving: false, error: null, ...mocks, initial: keyboard };
			const { rerender } = await render(FormWithDirty, { form: KeyboardForm, formProps });
			await page.getByLabelText('Name', { exact: false }).fill('Manta R2');

			await rerender({
				form: KeyboardForm,
				formProps: {
					...formProps,
					initial: {
						...keyboard,
						images: [...keyboard.images!, { imageId: 'img-2', url: 'https://img.example/2.png' }]
					}
				}
			});

			await expect
				.element(page.getByRole('button', { name: 'Remove image 2 of 2' }))
				.toBeInTheDocument();
			await expect.element(page.getByLabelText('Name', { exact: false })).toHaveValue('Manta R2');
			await expect.element(dirty()).toHaveTextContent('true');
		});

		it('uploads a picked photo straight away', async () => {
			const onImageUpload = vi.fn(async () => {});
			await renderForm({ initial: keyboard, onImageUpload });
			const a = png('a.png');

			await userEvent.upload(fileInput(), [a]);

			await vi.waitFor(() => expect(onImageUpload).toHaveBeenCalledWith(a));
		});

		it('holds Save until the photo finishes uploading', async () => {
			let finish = () => {};
			const onImageUpload = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));
			await renderForm({ initial: keyboard, onImageUpload });
			const save = page.getByRole('button', { name: 'Save changes' });

			await userEvent.upload(fileInput(), [png('a.png')]);
			await expect.element(save).toBeDisabled();

			finish();
			await expect.element(save).toBeEnabled();
		});

		it('says so when an upload fails', async () => {
			await renderForm({
				initial: keyboard,
				onImageUpload: vi.fn().mockRejectedValue(new Error('x'))
			});

			await userEvent.upload(fileInput(), [png('a.png')]);

			await expect
				.element(
					page.getByRole('alert').filter({ hasText: "That photo wasn't added. Add it again." })
				)
				.toBeInTheDocument();
		});

		it('uploads the rest of a pick past a photo that fails, and says which failed', async () => {
			const onImageUpload = vi.fn(async (file: File) => {
				if (file.name === 'b.png') throw new ImageTooLargeError();
			});
			await renderForm({ initial: keyboard, onImageUpload });
			const [a, b, c] = [png('a.png'), png('b.png'), png('c.png')];

			await userEvent.upload(fileInput(), [a, b, c]);

			await expect
				.element(
					page.getByRole('alert').filter({
						hasText:
							"1 of 3 photos wasn't added. It's too detailed to fit under 1.5 MB. Add a different one."
					})
				)
				.toBeInTheDocument();
			expect(onImageUpload.mock.calls).toEqual([[a], [b], [c]]);
		});

		it('says uploads are unavailable when mykeebs-api refuses with a 429', async () => {
			await renderForm({
				initial: keyboard,
				onImageUpload: vi.fn().mockRejectedValue(
					new ResponseError(
						new Response(null, {
							status: 429,
							headers: { 'Content-Type': 'application/problem+json' }
						})
					)
				)
			});

			await userEvent.upload(fileInput(), [png('a.png')]);

			await expect
				.element(
					page.getByRole('alert').filter({ hasText: 'Uploads unavailable, try again later.' })
				)
				.toBeInTheDocument();
		});

		it('shows a pending photo as a placeholder', async () => {
			await renderForm({
				initial: {
					...keyboard,
					images: [
						{ imageId: 'img-1', url: 'https://img.example/1.png', status: ImageStatus.Pending }
					]
				}
			});

			await expect.element(page.getByRole('img', { name: 'Photo pending review' })).toBeVisible();
			expect(document.querySelector('img[src="https://img.example/1.png"]')).toBeNull();
		});

		it('shows a rejected photo by its reason, removable and counted toward the limit', async () => {
			const onImageRemove = vi.fn(async () => {});
			const initial = withImages(MAX_IMAGES - 1);
			initial.images!.push({
				imageId: 'rejected',
				status: ImageStatus.Rejected,
				rejectionReason: 'Explicit'
			});
			await renderForm({ initial, onImageRemove });

			await expect
				.element(page.getByRole('img', { name: 'Photo removed by moderation: Explicit' }))
				.toBeInTheDocument();
			await expect.element(page.getByRole('button', { name: '+ Add photo' })).toBeDisabled();
			await page
				.getByRole('button', { name: `Remove image ${MAX_IMAGES} of ${MAX_IMAGES}` })
				.click();
			expect(onImageRemove).toHaveBeenCalledWith('rejected');
		});

		it(`disables adding photos once there are ${MAX_IMAGES}`, async () => {
			await renderForm({ initial: withImages(MAX_IMAGES) });

			await expect.element(page.getByRole('button', { name: '+ Add photo' })).toBeDisabled();
			await expect
				.element(page.getByText(`Up to ${MAX_IMAGES} photos. Remove one to add another.`))
				.toBeInTheDocument();
		});

		it('uploads only the picked photos that fit, and says how many were left out', async () => {
			const onImageUpload = vi.fn(async () => {});
			await renderForm({ initial: withImages(MAX_IMAGES - 2), onImageUpload });
			const [a, b, c] = [png('a.png'), png('b.png'), png('c.png')];

			await userEvent.upload(fileInput(), [a, b, c]);

			await expect
				.element(
					page
						.getByRole('alert')
						.filter({ hasText: `Up to ${MAX_IMAGES} photos are allowed, so 1 was not added.` })
				)
				.toBeInTheDocument();
			expect(onImageUpload.mock.calls).toEqual([[a], [b]]);
		});

		it('removes a photo by its id', async () => {
			const onImageRemove = vi.fn(async () => {});
			await renderForm({ initial: keyboard, onImageRemove });

			await page.getByRole('button', { name: 'Remove image 1 of 1' }).click();

			expect(onImageRemove).toHaveBeenCalledWith('img-1');
		});

		it('says so when removing a photo fails, and lets you try again', async () => {
			const onImageRemove = vi.fn().mockRejectedValue(new Error('network'));
			await renderForm({ initial: keyboard, onImageRemove });

			await page.getByRole('button', { name: 'Remove image 1 of 1' }).click();

			await expect
				.element(page.getByRole('alert').filter({ hasText: 'Could not remove the image.' }))
				.toBeInTheDocument();
			await expect
				.element(page.getByRole('button', { name: 'Remove image 1 of 1' }))
				.not.toBeDisabled();
		});
	});

	describe('cleared number fields', () => {
		it('base price leaves the form clean once typed into and cleared', async () => {
			await renderForm();
			await openSection('Purchase');

			await page.getByLabelText('Base price', { exact: false }).fill('5');
			await expect.element(dirty()).toHaveTextContent('true');
			await page.getByLabelText('Base price', { exact: false }).fill('');

			await expect.element(dirty()).toHaveTextContent('false');
		});

		it('plate thickness leaves the form clean once typed into and cleared', async () => {
			await renderForm({ initial: keyboard });
			const thickness = part('Plate 1').getByLabelText('Thickness (mm)');

			await thickness.fill('5');
			await expect.element(dirty()).toHaveTextContent('true');
			await thickness.fill('');

			await expect.element(dirty()).toHaveTextContent('false');
		});

		it('drops a cleared price rather than keeping the old value', async () => {
			const { onSubmit } = await renderForm({ initial: keyboard });

			await page.getByLabelText('Base price', { exact: false }).fill('');
			await submit('Save changes');

			expect(submitted(onSubmit)[0].purchase?.price).toBeNullable();
		});

		it('drops a cleared thickness rather than keeping the old value', async () => {
			const { onSubmit } = await renderForm({ initial: keyboard });

			await part('PCB 1').getByLabelText('Thickness (mm)').fill('');
			await submit('Save changes');

			expect(submitted(onSubmit)[0].pcbs?.[0].thickness).toBeNullable();
		});
	});

	it("doesn't submit on Enter in a text field", async () => {
		const { onSubmit } = await renderForm({ initial: keyboard });

		await page.getByLabelText('Name', { exact: false }).click();
		await userEvent.keyboard('{Enter}');

		expect(onSubmit).not.toHaveBeenCalled();
	});

	it('locks the buttons while saving and shows a save error', async () => {
		await renderForm({ initial: keyboard, saving: true, error: 'mykeebs-api said no' });

		await expect.element(page.getByRole('button', { name: 'Saving…' })).toBeDisabled();
		await expect.element(page.getByRole('button', { name: 'Cancel' })).toBeDisabled();
		await expect.element(page.getByText('mykeebs-api said no')).toBeInTheDocument();
	});

	it('cancels', async () => {
		const { onCancel } = await renderForm();

		await page.getByRole('button', { name: 'Cancel' }).click();

		expect(onCancel).toHaveBeenCalledOnce();
	});
});

function fileInput() {
	return page.elementLocator(document.querySelector('input[type="file"]')!);
}

function png(name: string) {
	return new File(['png'], name, { type: 'image/png' });
}
