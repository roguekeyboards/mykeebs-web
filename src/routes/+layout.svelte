<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { Menu, X } from '@lucide/svelte';
	import './layout.css';
	import logo from '@roguekeyboards/mykeebs-brand/logo-horizontal-on-dark.svg';
	import mark from '@roguekeyboards/mykeebs-brand/mark-on-dark.svg';
	import discordLogo from '#lib/assets/discord/Discord-Symbol-White.svg';
	import { auth, dismissSignInFailure, initAuth } from '#lib/auth/auth.svelte.js';
	import { initProfile, profile } from '#lib/profile/profile.svelte.js';
	import AuthControl from '#lib/auth/AuthControl.svelte';
	import BuilderSearch from '#lib/components/BuilderSearch.svelte';
	import PageNotice from '#lib/components/PageNotice.svelte';
	import NavKey from '#lib/components/NavKey.svelte';
	import ProfileNavLinks from '#lib/components/ProfileNavLinks.svelte';
	import { isAtOrUnder } from '#lib/nav-active.js';
	import {
		setProfileSubNavContext,
		type ProfileSubNavContext
	} from '#lib/profile-subnav-context.js';
	import { createLookupCache, setLookupCache } from '#lib/lookups.svelte.js';

	let { children } = $props();
	const year = new Date().getFullYear();

	const profileSubNav: ProfileSubNavContext = $state({ profile: null });
	setProfileSubNavContext(profileSubNav);
	setLookupCache(createLookupCache());

	onMount(() => {
		initAuth();
		initProfile();
	});

	const navItems = $derived(
		[
			profile.status === 'ready'
				? {
						href: resolve('/u/[username]/keyboards', { username: profile.data!.username }),
						activeUnder: resolve('/u/[username]', { username: profile.data!.username }),
						label: 'My Collection'
					}
				: null,
			{ href: resolve('/discover'), activeUnder: resolve('/discover'), label: 'Discover' }
		].filter((item) => item !== null)
	);

	let mobileMenuOpen = $state(false);
	$effect(() => {
		void page.url.pathname;
		mobileMenuOpen = false;
	});
</script>

<a href="#main" class="skip-link">Skip to content</a>
<header class="app-header">
	<div class="md:hidden">
		<button
			type="button"
			class="btn-icon"
			aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
			aria-expanded={mobileMenuOpen}
			onclick={() => (mobileMenuOpen = !mobileMenuOpen)}
		>
			{#if mobileMenuOpen}
				<X class="mx-auto h-5 w-5" />
			{:else}
				<Menu class="mx-auto h-5 w-5" />
			{/if}
		</button>
	</div>
	<a href={resolve('/')} class="app-brand">
		<img src={mark} alt="mykeebs" class="sm:hidden" />
		<img src={logo} alt="mykeebs" class="hidden sm:block" />
	</a>
	<div class="hidden shrink-0 md:block">
		<nav class="app-nav" aria-label="Main">
			{#each navItems as item (item.href)}
				<NavKey
					href={item.href}
					label={item.label}
					active={isAtOrUnder(page.url.pathname, item.activeUnder)}
				/>
			{/each}
		</nav>
	</div>
	<BuilderSearch class="hidden md:block" />
	<div class="ml-auto flex min-w-0 items-center">
		<AuthControl />
	</div>
</header>
{#if mobileMenuOpen}
	<div class="app-mobile-menu md:hidden">
		<nav class="flex flex-col gap-1" aria-label="Main">
			{#each navItems as item (item.href)}
				<NavKey
					href={item.href}
					label={item.label}
					active={isAtOrUnder(page.url.pathname, item.activeUnder)}
				/>
			{/each}
		</nav>
		{#if profileSubNav.profile}
			<div class="profile-menu-divider"></div>
			<nav class="flex flex-col gap-1" aria-label="Profile">
				<ProfileNavLinks {...profileSubNav.profile} />
			</nav>
		{/if}
	</div>
{/if}
{#if auth.signInFailed}
	<PageNotice class="mx-4 mt-4" onDismiss={dismissSignInFailure}>
		Couldn't reach sign-in. Check your connection and try again.
	</PageNotice>
{/if}
<main id="main" tabindex="-1">
	{@render children()}
</main>
<footer class="app-footer">
	<a href="https://discord.gg/3xs65baqhd" rel="external" class="footer-discord">
		<img src={discordLogo} alt="" width="16" height="12" />
		Join the Discord
	</a>
	<nav aria-label="Footer" class="footer-links">
		<a href="https://mykeebs.com/help/mcp" rel="external">Use with AI Assistants</a>
		<a href="https://mykeebs.com/about/ai" rel="external">How AI Is Used</a>
		<span class="footer-break" aria-hidden="true"></span>
		<a href="https://mykeebs.com/" rel="external">About</a>
		<a href="https://mykeebs.com/contact" rel="external">Contact</a>
	</nav>
	<div class="footer-legal">
		<p>© {year} <a href="https://roguekeyboards.com" rel="external">Rogue Keyboards LLC</a></p>
		<nav aria-label="Legal">
			<a href="https://mykeebs.com/privacy" rel="external">Privacy</a>
			<a href="https://mykeebs.com/terms" rel="external">Terms</a>
		</nav>
	</div>
</footer>
