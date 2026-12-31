<script lang="ts">
	import photoSmall from '#lib/assets/landing/derivative-r1-640.webp';
	import photoLarge from '#lib/assets/landing/derivative-r1-1200.webp';
	import { pageTitle } from '#lib/page-title.js';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { auth, signIn } from '#lib/auth/auth.svelte.js';
	import { profile } from '#lib/profile/profile.svelte.js';

	$effect(() => {
		if (auth.status !== 'signed-in') return;
		if (profile.status === 'loading' || profile.status === 'idle') return;
		if (profile.status === 'ready') {
			goto(resolve('/u/[username]/keyboards', { username: profile.data!.username }), {
				replace: true
			});
		} else if (profile.status === 'none') {
			goto(resolve('/profile/edit'), { replace: true });
		} else {
			goto(resolve('/discover'), { replace: true });
		}
	});
</script>

<svelte:head><title>{pageTitle()}</title></svelte:head>

{#if auth.status === 'signed-out'}
	<div class="mx-auto grid max-w-6xl items-center gap-10 px-4 py-10 md:grid-cols-2 md:py-20">
		<div class="flex flex-col items-start">
			<h1 class="heading-lg text-3xl text-balance lg:text-4xl">
				Track your keyboards from group buy to finished build.
			</h1>
			<p class="text-muted mt-4">
				Keep your switches, keycaps and spare parts in one place, and see what's free for the next
				board.
			</p>
			<button type="button" class="btn btn-accent mt-8" onclick={() => signIn()}>
				Sign in or create an account
			</button>
			<a href={resolve('/discover')} class="text-muted mt-6 text-sm hover:underline">
				Discover builders &rarr;
			</a>
		</div>
		<figure>
			<img
				src={photoLarge}
				srcset="{photoSmall} 640w, {photoLarge} 1200w"
				sizes="(min-width: 72rem) 34rem, (min-width: 48rem) 45vw, calc(100vw - 2rem)"
				width="1200"
				height="800"
				alt="A 60% keyboard with a dark red case and dark grey keycaps, on a stone ledge."
				class="h-auto w-full rounded-lg"
			/>
			<figcaption class="text-faint mt-2 text-xs">
				Derivative R1 by JJW Concepts, with HMX Azaleas and Monokai Material 2.
			</figcaption>
		</figure>
	</div>
{/if}
