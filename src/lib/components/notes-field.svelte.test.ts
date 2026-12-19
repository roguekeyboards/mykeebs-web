import { page } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import KeyboardForm from './KeyboardForm.svelte';
import { Visibility } from '@roguekeyboards/mykeebs-api-client';
import '../../routes/layout.css';

vi.mock('#lib/api/client.js', () => ({
	lookupsApi: { getLookup: vi.fn(async () => ({ values: [] })) }
}));

const LINE_HEIGHT = 20;

async function notesField(notes?: string) {
	await render(KeyboardForm, {
		initial: { id: 'kb-1', brand: 'KBDfans', name: 'Tofu60', notes, visibility: Visibility.Public },
		saving: false,
		error: null,
		onSubmit: vi.fn(),
		onCancel: vi.fn()
	});
	const field = page.getByRole('textbox', { name: 'Notes' });
	await expect.element(field).toBeInTheDocument();
	return field.element() as HTMLTextAreaElement;
}

const lines = (count: number) =>
	Array.from({ length: count }, (_, i) => `Line ${i + 1}`).join('\n');

describe('the notes field', () => {
	it('is five lines tall when empty', async () => {
		const field = await notesField();

		expect(field.clientHeight).toBeGreaterThanOrEqual(5 * LINE_HEIGHT);
	});

	it('grows to show all of a longer note', async () => {
		const field = await notesField(lines(12));

		expect(field.clientHeight).toBeGreaterThanOrEqual(12 * LINE_HEIGHT);
		expect(field.scrollHeight).toBeLessThanOrEqual(field.clientHeight + 1);
	});

	it('stops growing at twenty lines and scrolls', async () => {
		const field = await notesField(lines(40));

		expect(field.clientHeight).toBeLessThan(22 * LINE_HEIGHT);
		expect(field.scrollHeight).toBeGreaterThan(field.clientHeight);
	});
});
