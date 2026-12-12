<script lang="ts">
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { isProfileTabActive } from '#lib/nav-active.js';
	import { profileSections } from '#lib/profile-sections.js';
	import NavKey from '#lib/components/NavKey.svelte';

	let { username, isOwnProfile }: { username: string; isOwnProfile: boolean } = $props();

	const overview = $derived(resolve('/u/[username]', { username }));
</script>

{#each profileSections(isOwnProfile) as section (section.route)}
	{@const href = resolve(section.route, { username })}
	<NavKey
		{href}
		label={section.label}
		active={isProfileTabActive(page.url.pathname, href, overview)}
	/>
{/each}
