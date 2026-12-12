import { page, userEvent } from 'vitest/browser';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import type { ProfileListPage } from '@roguekeyboards/mykeebs-api-client';
import { goto } from '$app/navigation';
import { profilesApi } from '#lib/api/client.js';
import BuilderSearch from './BuilderSearch.svelte';
import { deferred } from '#lib/test-support/deferred.js';
import { profile, profilePage } from '#lib/test-support/fixtures.js';

vi.mock('#lib/api/client.js', () => ({ profilesApi: { listProfiles: vi.fn() } }));
vi.mock('$app/navigation', () => ({ goto: vi.fn() }));

const listProfiles = vi.mocked(profilesApi.listProfiles);

const searchbox = () => page.getByRole('searchbox');

describe('BuilderSearch.svelte', () => {
	beforeEach(() => {
		listProfiles.mockReset();
		vi.mocked(goto).mockReset();
	});

	it('keeps a phone keyboard from capitalizing the lowercase usernames it looks up', async () => {
		await render(BuilderSearch);

		await expect.element(searchbox()).toHaveAttribute('autocapitalize', 'none');
		await expect.element(searchbox()).toHaveAttribute('autocorrect', 'off');
	});

	it('looks up the trimmed username, six at most, and lists the matches', async () => {
		listProfiles.mockResolvedValue(profilePage([profile('rogue.serenity', 'rogue#1')]));
		await render(BuilderSearch);

		await userEvent.fill(searchbox(), ' rog ');

		const match = page.getByRole('button', { name: /@rogue\.serenity/ });
		await expect.element(match).toMatchTextContent('rogue#1');
		expect(listProfiles).toHaveBeenCalledWith({ username: 'rog', limit: 6 });
	});

	it("goes to the picked builder's profile and clears the search", async () => {
		listProfiles.mockResolvedValue(profilePage([profile('rogue.serenity')]));
		await render(BuilderSearch);
		await userEvent.fill(searchbox(), 'rog');

		await userEvent.click(page.getByRole('button', { name: /@rogue\.serenity/ }));

		expect(goto).toHaveBeenCalledWith('/u/rogue.serenity');
		await expect.element(searchbox()).toHaveValue('');
		await expect.element(page.getByRole('button')).not.toBeInTheDocument();
	});

	it('sends no further search when a result is picked while one is still queued', async () => {
		listProfiles.mockResolvedValueOnce(profilePage([profile('rogue.serenity')]));
		await render(BuilderSearch);
		await userEvent.fill(searchbox(), 'rog');
		const match = page.getByRole('button', { name: /@rogue\.serenity/ });
		await expect.element(match).toBeInTheDocument();

		await userEvent.fill(searchbox(), 'rogu');
		await userEvent.click(match);
		await new Promise((r) => setTimeout(r, 400));

		expect(listProfiles).toHaveBeenCalledOnce();
		await expect.element(page.getByRole('button')).not.toBeInTheDocument();
	});

	it('says so when no builders match', async () => {
		listProfiles.mockResolvedValue(profilePage([]));
		await render(BuilderSearch);

		await userEvent.fill(searchbox(), 'zzz');

		await expect
			.element(page.getByRole('status').filter({ hasText: 'No builders match that search.' }))
			.toBeInTheDocument();
	});

	it('says the search failed rather than showing nothing or a false no-match', async () => {
		listProfiles.mockRejectedValueOnce(new Error('network'));
		await render(BuilderSearch);

		await userEvent.fill(searchbox(), 'rog');

		await expect
			.element(page.getByRole('alert').filter({ hasText: 'Search failed. Try again.' }))
			.toBeInTheDocument();
		await expect
			.element(page.getByRole('status').filter({ hasText: 'No builders match that search.' }))
			.not.toBeInTheDocument();
	});

	it('clears the failure once a later search succeeds', async () => {
		listProfiles.mockRejectedValueOnce(new Error('network'));
		await render(BuilderSearch);
		await userEvent.fill(searchbox(), 'rog');
		await expect
			.element(page.getByRole('alert').filter({ hasText: 'Search failed. Try again.' }))
			.toBeInTheDocument();

		listProfiles.mockResolvedValueOnce(profilePage([profile('rogue.serenity')]));
		await userEvent.fill(searchbox(), 'rogu');

		await expect.element(page.getByText('@rogue.serenity')).toBeInTheDocument();
		await expect
			.element(page.getByRole('alert').filter({ hasText: 'Search failed. Try again.' }))
			.not.toBeInTheDocument();
	});

	it("doesn't search for blank input", async () => {
		await render(BuilderSearch);

		await userEvent.fill(searchbox(), '   ');
		await new Promise((r) => setTimeout(r, 400));

		expect(listProfiles).not.toHaveBeenCalled();
	});

	it('stays closed when the box is cleared before a search comes back', async () => {
		const pending = deferred<ProfileListPage>();
		listProfiles.mockReturnValueOnce(pending.promise);
		await render(BuilderSearch);
		await userEvent.fill(searchbox(), 'rog');
		await vi.waitFor(() => expect(listProfiles).toHaveBeenCalledOnce());

		await userEvent.clear(searchbox());
		pending.resolve(profilePage([profile('rogue.serenity')]));
		await pending.promise;

		await expect.element(page.getByText('@rogue.serenity')).not.toBeInTheDocument();
	});

	it("doesn't let a slow earlier search overwrite a newer one", async () => {
		const slow = deferred<ProfileListPage>();
		listProfiles.mockReturnValueOnce(slow.promise);
		await render(BuilderSearch);
		await userEvent.fill(searchbox(), 'ol');
		await vi.waitFor(() => expect(listProfiles).toHaveBeenCalledOnce());

		listProfiles.mockResolvedValueOnce(profilePage([profile('newer')]));
		await userEvent.fill(searchbox(), 'new');
		await expect.element(page.getByText('@newer')).toBeInTheDocument();

		slow.resolve(profilePage([profile('older')]));
		await slow.promise;

		await expect.element(page.getByText('@newer')).toBeInTheDocument();
		await expect.element(page.getByText('@older')).not.toBeInTheDocument();
	});

	it('closes the results when focus leaves, and reopens them on focus', async () => {
		listProfiles.mockResolvedValue(profilePage([profile('rogue.serenity')]));
		await render(BuilderSearch);
		await userEvent.fill(searchbox(), 'rog');
		await expect.element(page.getByText('@rogue.serenity')).toBeInTheDocument();

		(searchbox().element() as HTMLInputElement).blur();
		await expect.element(page.getByText('@rogue.serenity')).not.toBeInTheDocument();

		await userEvent.click(searchbox());
		await expect.element(page.getByText('@rogue.serenity')).toBeInTheDocument();
		expect(listProfiles).toHaveBeenCalledOnce();
	});

	it("doesn't search if focus leaves before the debounce ends, and searches on return", async () => {
		listProfiles.mockResolvedValue(profilePage([profile('rogue.serenity')]));
		await render(BuilderSearch);
		await userEvent.fill(searchbox(), 'rog');

		(searchbox().element() as HTMLInputElement).blur();
		await new Promise((r) => setTimeout(r, 400));

		expect(listProfiles).not.toHaveBeenCalled();
		await expect.element(page.getByText('@rogue.serenity')).not.toBeInTheDocument();

		await userEvent.click(searchbox());

		await expect.element(page.getByText('@rogue.serenity')).toBeInTheDocument();
		expect(listProfiles).toHaveBeenCalledOnce();
	});

	it('stays closed when a search comes back after focus has left, and searches on return', async () => {
		const pending = deferred<ProfileListPage>();
		listProfiles.mockReturnValueOnce(pending.promise);
		await render(BuilderSearch);
		await userEvent.fill(searchbox(), 'rog');
		await vi.waitFor(() => expect(listProfiles).toHaveBeenCalledOnce());

		(searchbox().element() as HTMLInputElement).blur();
		pending.resolve(profilePage([profile('late')]));
		await pending.promise;
		await new Promise((r) => setTimeout(r, 20));

		await expect.element(page.getByText('@late')).not.toBeInTheDocument();

		listProfiles.mockResolvedValueOnce(profilePage([profile('rogue.serenity')]));
		await userEvent.click(searchbox());

		await expect.element(page.getByText('@rogue.serenity')).toBeInTheDocument();
		await expect.element(page.getByRole('status')).not.toBeInTheDocument();
	});

	it('stays open when Tab moves focus into the results, and Enter picks one', async () => {
		listProfiles.mockResolvedValue(profilePage([profile('rogue.serenity')]));
		await render(BuilderSearch);
		await userEvent.fill(searchbox(), 'rog');
		const match = page.getByRole('button', { name: /@rogue\.serenity/ });
		await expect.element(match).toBeInTheDocument();

		await userEvent.tab();
		await new Promise((r) => setTimeout(r, 300));

		await expect.element(match).toHaveFocus();
		await userEvent.keyboard('{Enter}');
		expect(goto).toHaveBeenCalledWith('/u/rogue.serenity');
	});

	it('closes when Tab moves focus past the results', async () => {
		listProfiles.mockResolvedValue(profilePage([profile('rogue.serenity')]));
		await render(BuilderSearch);
		await userEvent.fill(searchbox(), 'rog');
		await expect.element(page.getByText('@rogue.serenity')).toBeInTheDocument();

		await userEvent.tab();
		await userEvent.tab();

		await expect.element(page.getByText('@rogue.serenity')).not.toBeInTheDocument();
	});

	it('keeps focus in the box while a result is pressed with the mouse', async () => {
		listProfiles.mockResolvedValue(profilePage([profile('rogue.serenity')]));
		await render(BuilderSearch);
		await userEvent.fill(searchbox(), 'rog');
		const match = page.getByRole('button', { name: /@rogue\.serenity/ });
		await expect.element(match).toBeInTheDocument();

		const pressed = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
		match.element().dispatchEvent(pressed);

		expect(pressed.defaultPrevented).toBe(true);
		await expect.element(searchbox()).toHaveFocus();
		await expect.element(match).toBeInTheDocument();
	});
});
