<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { auth, getAccessToken, signIn } from '#lib/auth/auth.svelte.js';
	import { pageTitle } from '#lib/page-title.js';

	let failed = $state(false);
	let started = false;

	async function start() {
		failed = false;
		await signIn({ replace: true });
		failed = auth.signInFailed;
	}

	// An expired session still reads as signed in until a refresh is refused.
	async function goHomeOrStart() {
		await getAccessToken().catch(() => {});
		if (auth.status === 'signed-in') await goto(resolve('/'), { replace: true });
		else await start();
	}

	$effect(() => {
		if (started || auth.status === 'loading') return;
		started = true;
		if (auth.status === 'signed-in') goHomeOrStart();
		else start();
	});
</script>

<svelte:head><title>{pageTitle('Sign in')}</title></svelte:head>

<div class="flex min-h-[60vh] items-center justify-center">
	{#if failed}
		<button type="button" class="btn btn-accent" onclick={start}>
			Sign in or create an account
		</button>
	{:else}
		<p class="text-muted font-mono text-sm tracking-wide">Taking you to sign-in&hellip;</p>
	{/if}
</div>
