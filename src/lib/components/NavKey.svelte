<script lang="ts">
	let { href, label, active }: { href: string; label: string; active: boolean } = $props();
</script>

<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- callers pass resolved hrefs -->
<a {href} class="nav-key {active ? 'is-active' : ''}" aria-current={active ? 'page' : undefined}>
	{label}
</a>
