import { page } from 'vitest/browser';
import { expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { Visibility } from '@roguekeyboards/mykeebs-api-client';
import WithUserContext from '#lib/test-support/WithUserContext.svelte';
import { goTo } from '#lib/test-support/fake-page.svelte.js';
import KeyboardBuildsPage from './+page.svelte';
import '../../../../layout.css';

vi.mock('$app/state', () => import('#lib/test-support/fake-page.svelte.js'));
vi.mock('$app/navigation', () => import('#lib/test-support/fake-navigation.js'));
vi.mock('#lib/api/client.js', () => {
	const keyboard = { id: 'kb-1', brand: 'Qwertykeys', name: 'Neo65 Cu' };
	return {
		buildsApi: {
			listBuilds: vi.fn(async () => ({
				items: [{ id: 'b-1', visibility: Visibility.Public, keyboard, buildType: 'MX' }]
			}))
		},
		keyboardsApi: { getKeyboard: vi.fn(async () => keyboard) }
	};
});

it('adds no side margin of its own, and spaces the notice from the heading', async () => {
	goTo('/u/rogue.serenity/builds/kb-1?open=gone', {
		username: 'rogue.serenity',
		keyboardId: 'kb-1'
	});
	const { container } = await render(WithUserContext, { component: KeyboardBuildsPage });
	await expect.element(page.getByRole('list')).toBeInTheDocument();
	const { left, right } = container.getBoundingClientRect();
	const edges = (locator: { element(): Element }) => locator.element().getBoundingClientRect();
	const heading = edges(page.getByRole('heading', { name: 'Neo65 Cu', level: 2 }));
	const notice = edges(page.getByRole('alert'));
	const list = edges(page.getByRole('list'));

	expect(edges(page.getByRole('link', { name: /All builds/ })).left).toBe(left);
	expect(heading.left).toBe(left);
	expect([notice.left, notice.right]).toEqual([left, right]);
	expect([list.left, list.right]).toEqual([left, right]);
	expect(edges(page.getByRole('button', { name: /Undated/ })).right).toBe(right);
	expect(heading.top - notice.bottom).toBe(16);
});
