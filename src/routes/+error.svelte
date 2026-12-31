<script lang="ts">
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { pageTitle } from '#lib/page-title.js';

	const notFound = $derived(page.status === 404);
	const heading = $derived(notFound ? 'Page not found' : 'Something went wrong');
</script>

<svelte:head><title>{pageTitle(heading)}</title></svelte:head>

<section class="mx-auto max-w-2xl px-4 py-16">
	<h1 class="heading-lg text-3xl">{heading}</h1>
	<p class="text-muted mt-4">
		{notFound
			? "There's no page at this address."
			: "This page couldn't be shown. Reloading it may help."}
	</p>
	<p class="mt-8"><a href={resolve('/')} class="btn">Go home</a></p>
</section>
