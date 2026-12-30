import { page } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import ModalHarness from '#lib/test-support/ModalHarness.svelte';
import DeskmatForm from './DeskmatForm.svelte';
import ProfileMenu from './ProfileMenu.svelte';
import SpecList from './SpecList.svelte';
import '../../routes/layout.css';

vi.mock('#lib/api/client.js', () => ({
	lookupsApi: { getLookup: vi.fn().mockResolvedValue({ values: [] }) }
}));
vi.mock('#lib/auth/auth.svelte.js', () => ({ signOut: vi.fn() }));
vi.mock('#lib/profile/profile.svelte.js', () => ({
	profile: {
		status: 'ready',
		data: { userId: 'user-1', username: 'rogue.serenity', discoverable: true }
	}
}));

function tokenColor(token: string): string {
	const probe = document.createElement('span');
	probe.style.color = `var(${token})`;
	document.body.append(probe);
	const { color } = getComputedStyle(probe);
	probe.remove();
	return color;
}

function expectPlainTopEdge(element: Element) {
	const style = getComputedStyle(element);
	expect(style.borderTopWidth).toBe('1px');
	expect(style.borderTopColor).toBe(tokenColor('--border-strong'));
}

describe('amber is kept for actions and the current selection', () => {
	it('section headings are muted, and larger and bolder than the spec labels below', async () => {
		await render(SpecList, { title: 'Design', rows: [['Top case', 'Aluminum']] });

		const heading = getComputedStyle(page.getByRole('heading', { name: 'Design' }).element());
		const label = getComputedStyle(page.getByText('Top case').element());

		expect(heading.color).toBe(tokenColor('--text-muted'));
		expect(parseFloat(heading.fontSize)).toBeGreaterThan(parseFloat(label.fontSize));
		expect(Number(heading.fontWeight)).toBeGreaterThan(Number(label.fontWeight));
	});

	it('form group headings are muted', async () => {
		await render(DeskmatForm, { onSubmit: vi.fn(), onCancel: vi.fn() } as never);

		const summary = document.querySelector('.field-group > summary')!;
		expect(getComputedStyle(summary).color).toBe(tokenColor('--text-muted'));
	});

	it('a dialog has a plain top edge', async () => {
		await render(ModalHarness);
		await page.getByRole('button', { name: 'Open' }).click();

		expectPlainTopEdge(page.getByRole('dialog').element());
	});

	it('the profile menu has a plain top edge', async () => {
		await render(ProfileMenu);
		await page.getByRole('button', { name: /rogue\.serenity/ }).click();

		expectPlainTopEdge(document.querySelector('.profile-menu')!);
	});
});
