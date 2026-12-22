<script lang="ts">
	import type { GalleryImage, Image } from '@roguekeyboards/mykeebs-api-client';
	import ImageField from '#lib/components/ImageField.svelte';
	import ImagesField from '#lib/components/ImagesField.svelte';

	let {
		gallery = false,
		existing,
		image,
		onUpload,
		onRemove
	}: {
		gallery?: boolean;
		existing?: GalleryImage[];
		image?: Image;
		onUpload?: (file: File) => Promise<void>;
		onRemove?: (imageId?: string) => Promise<void>;
	} = $props();

	let staged = $state<File[]>([]);
	let order = $state<string[] | null>(null);
	let single = $state<File | null>(null);
	let busy = $state(false);
</script>

{#if gallery}
	<ImagesField
		{existing}
		alt="Thing"
		stagedAlt="Selected thing"
		bind:staged
		bind:order
		bind:busy
		{onUpload}
		{onRemove}
	/>
	<output data-testid="staged">{staged.map((file) => file.name).join(',')}</output>
	<output data-testid="order">{order?.join(',')}</output>
{:else}
	<ImageField
		editing={image !== undefined}
		{image}
		alt="Thing"
		stagedAlt="Selected thing"
		bind:staged={single}
		bind:busy
		{onUpload}
		onRemove={onRemove && (() => onRemove())}
	/>
	<output data-testid="staged">{single?.name ?? ''}</output>
{/if}
<output data-testid="busy">{busy}</output>
