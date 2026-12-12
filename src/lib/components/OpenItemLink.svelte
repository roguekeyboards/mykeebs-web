<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { ProfileSection } from '#lib/profile-sections.js';
	import { openItemHref } from '#lib/share.js';

	let {
		route,
		username,
		id,
		class: className,
		style,
		children
	}: {
		route: ProfileSection['route'];
		username: string;
		id: string;
		class?: string;
		style?: string;
		children: Snippet;
	} = $props();
</script>

<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- openItemHref resolves the route -->
<a href={openItemHref(route, username, id)} class={className} {style}>{@render children()}</a>
