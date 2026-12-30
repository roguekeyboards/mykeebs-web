<script lang="ts">
	import { shownUrl } from '#lib/image-moderation.js';
	import { pageTitle } from '#lib/page-title.js';
	import { page } from '$app/state';
	import type { Profile } from '@roguekeyboards/mykeebs-api-client';
	import { ResponseError } from '@roguekeyboards/mykeebs-api-client';
	import { profilesApi } from '#lib/api/client.js';
	import { auth } from '#lib/auth/auth.svelte.js';
	import { profile as ownProfile } from '#lib/profile/profile.svelte.js';
	import { setUserContext } from '#lib/user-context.js';
	import { getProfileSubNavContext } from '#lib/profile-subnav-context.js';
	import ProfileNavLinks from '#lib/components/ProfileNavLinks.svelte';
	import PageStatus from '#lib/components/PageStatus.svelte';
	import Avatar from '#lib/components/Avatar.svelte';

	const profileSubNav = getProfileSubNavContext();

	let { children } = $props();

	type ViewState =
		| { status: 'loading' }
		| { status: 'not-found' }
		| { status: 'error' }
		| { status: 'ready'; profile: Profile };

	let view = $state<ViewState>({ status: 'loading' });

	let loadToken = 0;

	async function loadProfile(identifier: string) {
		const token = ++loadToken;
		view = { status: 'loading' };
		try {
			const profile = await profilesApi.getProfile({ identifier });
			if (token !== loadToken) return;
			view = { status: 'ready', profile };
		} catch (err) {
			if (token !== loadToken) return;
			view =
				err instanceof ResponseError && err.response.status === 404
					? { status: 'not-found' }
					: { status: 'error' };
		}
	}

	let routeUsername = $derived(page.params.username ?? '');

	$effect(() => {
		loadProfile(routeUsername);
	});

	let isOwnProfile = $derived(view.status === 'ready' && view.profile.userId === auth.user?.id);
	let avatar = $derived(
		isOwnProfile && ownProfile.data
			? ownProfile.data.avatar
			: view.status === 'ready'
				? view.profile.avatar
				: undefined
	);

	setUserContext({
		get userId() {
			return view.status === 'ready' ? view.profile.userId : '';
		},
		get username() {
			return view.status === 'ready' ? view.profile.username : '';
		},
		get profile() {
			if (view.status !== 'ready') throw new Error('Profile not loaded yet');
			return view.profile;
		},
		get isOwnProfile() {
			return isOwnProfile;
		},
		// mykeebs-api withholds prices a non-owner may not see, and list reads honour
		// the owner's showPriceToMe, but single-item reads (e.g. after a save)
		// always return them to the owner.
		get showPrice() {
			return (
				!isOwnProfile ||
				(view.status === 'ready' && (view.profile.preferences?.showPriceToMe ?? true))
			);
		}
	});

	// The root layout's hamburger menu shows these below md, where the tab strip is hidden.
	$effect(() => {
		if (!profileSubNav || view.status !== 'ready') return;
		profileSubNav.profile = { username: view.profile.username, isOwnProfile };
		return () => {
			if (profileSubNav) profileSubNav.profile = null;
		};
	});
</script>

<svelte:head>
	{#if view.status === 'not-found'}
		<title>{pageTitle('Not found')}</title>
	{:else if view.status !== 'ready'}
		<title>{pageTitle(`@${routeUsername}`)}</title>
	{/if}
</svelte:head>

<div class="mx-auto max-w-6xl px-4 py-10">
	{#if view.status === 'loading'}
		<PageStatus />
	{:else if view.status === 'not-found'}
		<div class="flex flex-col items-center gap-2 py-24 text-center">
			<h1 class="heading-lg text-xl">No one here.</h1>
			<p class="text-muted text-sm">There's no profile at this username.</p>
		</div>
	{:else if view.status === 'error'}
		<PageStatus kind="error">Could not load this profile.</PageStatus>
	{:else}
		{@const profile = view.profile}
		<div class="flex items-center gap-4">
			<Avatar name={profile.username} imageUrl={shownUrl(avatar)} size="lg" />
			<div class="min-w-0 flex-1">
				<h1 class="heading-lg text-2xl">@{profile.username}</h1>
			</div>
		</div>

		<div class="mt-6 hidden border-b pb-2 md:block" style="border-color: var(--border)">
			<nav class="app-nav profile-tabs" aria-label="Profile">
				<ProfileNavLinks username={profile.username} {isOwnProfile} />
			</nav>
		</div>

		<div class="mt-6">
			{@render children()}
		</div>
	{/if}
</div>
