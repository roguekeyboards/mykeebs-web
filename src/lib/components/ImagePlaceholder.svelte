<script lang="ts">
	import { Clock, ImageOff } from '@lucide/svelte';
	import type { Image } from '@roguekeyboards/mykeebs-api-client';
	import { isPending, rejectionText } from '#lib/image-moderation.js';

	let { image, class: className = '' }: { image: Image; class?: string } = $props();

	const pending = $derived(isPending(image));
	const text = $derived(pending ? 'Pending review' : rejectionText(image.rejectionReason));
	const label = $derived(`Photo ${text.charAt(0).toLowerCase()}${text.slice(1)}`);
</script>

<div
	class="kc-thumb moderation-placeholder {className}"
	class:pending
	role="img"
	aria-label={label}
	title={text}
>
	{#if pending}
		<Clock class="h-5 w-5 shrink-0" />
	{:else}
		<ImageOff class="h-5 w-5 shrink-0" />
	{/if}
	<span>{text}</span>
</div>
