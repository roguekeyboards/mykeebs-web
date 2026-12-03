<script lang="ts">
	import { isPending, primaryImageUrl } from '#lib/image-moderation.js';
	import { pickedUploadMessage, uploadEach } from '#lib/upload.js';
	import PendingReviewBadge from '#lib/components/PendingReviewBadge.svelte';
	import RejectedImage from '#lib/components/RejectedImage.svelte';
	import { tick, untrack } from 'svelte';
	import { SvelteMap, SvelteSet } from 'svelte/reactivity';
	import type {
		Artisan,
		Build,
		BuildInput,
		BuildECPartEntry,
		BuildKeycapKitEntry,
		BuildSwitchEntry,
		BuildPCBRef,
		BuildPlateRef,
		ECPart,
		Keyboard,
		KeycapSet,
		Switch,
		SwitchMods
	} from '@roguekeyboards/mykeebs-api-client';
	import { Visibility } from '@roguekeyboards/mykeebs-api-client';
	import VisibilityPicker from './VisibilityPicker.svelte';
	import {
		artisansApi,
		ecPartsApi,
		lookupsApi,
		keyboardsApi,
		switchesApi,
		keycapSetsApi
	} from '#lib/api/client.js';
	import { ecPartTypeLabel } from '#lib/ec-parts.js';
	import { primaryKitImageUrl } from '#lib/keycap-set.js';
	import { kitKey, type StaleBuildRefs } from '#lib/build-refs.js';
	import { fetchAllPages } from '#lib/pagination.js';
	import { pcbLabel, plateLabel } from '#lib/keyboard-parts.js';
	import { getUserContext } from '#lib/user-context.js';
	import ItemPicker, { type ItemPickerCache } from '#lib/components/ItemPicker.svelte';
	import ModdedIcon from '#lib/components/ModdedIcon.svelte';
	import { isModded, modsSummary } from '#lib/switch-mods.js';
	import { X } from '@lucide/svelte';
	import { toDateInput, todayDateInput } from '#lib/format.js';
	import { limitNotice, MAX_IMAGES, takeWithinLimit } from '#lib/image-limit.js';

	let {
		initial,
		saving,
		error,
		staleRefs = null,
		onSubmit,
		onCancel,
		onImageUpload,
		onImageRemove
	}: {
		initial?: Build;
		saving: boolean;
		error: string | null;
		staleRefs?: StaleBuildRefs | null;
		onSubmit: (input: BuildInput, stagedImages?: File[]) => void;
		onCancel: () => void;
		onImageUpload?: (file: File) => Promise<void>;
		onImageRemove?: (imageId: string) => Promise<void>;
	} = $props();

	// Read once: a form keeps its in-progress edits when `initial` refreshes.
	const seed = untrack(() => initial);

	const userContext = getUserContext();

	const keyboardPickerCache: ItemPickerCache<Keyboard> = { items: null };
	const switchPickerCache: ItemPickerCache<Switch> = { items: null };
	const ecPartPickerCache: ItemPickerCache<ECPart> = { items: null };
	const keycapSetPickerCache: ItemPickerCache<KeycapSet> = { items: null };
	const artisanPickerCache: ItemPickerCache<Artisan> = { items: null };

	// A stale-reference rejection means the cached picker lists are stale too.
	$effect(() => {
		if (!staleRefs) return;
		keyboardPickerCache.items = null;
		switchPickerCache.items = null;
		ecPartPickerCache.items = null;
		keycapSetPickerCache.items = null;
		artisanPickerCache.items = null;
	});

	type ChosenKeyboard = { id: string; brand: string; name: string; imageUrl?: string };
	let keyboard = $state<ChosenKeyboard | undefined>(
		seed?.keyboard
			? {
					id: seed.keyboard.id,
					brand: seed.keyboard.brand,
					name: seed.keyboard.name,
					imageUrl: seed.keyboard.imageUrl
				}
			: undefined
	);
	let keyboardPlates = $state<BuildPlateRef[]>(seed?.plate ? [seed.plate] : []);
	let keyboardPcbs = $state<BuildPCBRef[]>(seed?.pcb ? [seed.pcb] : []);
	let plate = $state(seed?.plate?.id ?? '');
	let pcb = $state(seed?.pcb?.id ?? '');
	let keyboardPickerOpen = $state(false);
	const refocusKeyboardTrigger = { value: false };

	function setKeyboardParts(kb: Keyboard) {
		keyboardPlates = kb.plates ?? [];
		keyboardPcbs = kb.pcbs ?? [];
	}

	async function loadKeyboardParts(keyboardId: string) {
		const userId = userContext.userId;
		if (!userId) return;
		try {
			const full = await keyboardsApi.getKeyboard({ userId, keyboardId });
			if (keyboard?.id === keyboardId) setKeyboardParts(full);
		} catch {
			// Keep the build's own plate and PCB to choose from.
		}
	}

	$effect(() => {
		if (initial?.keyboard) loadKeyboardParts(initial.keyboard.id);
	});

	function pickKeyboard(kb: Keyboard) {
		if (kb.id !== keyboard?.id) {
			keyboard = {
				id: kb.id,
				brand: kb.brand,
				name: kb.name,
				imageUrl: primaryImageUrl(kb.images)
			};
			setKeyboardParts(kb);
			loadKeyboardParts(kb.id);
			plate = '';
			pcb = '';
		}
		keyboardPickerOpen = false;
		refocusKeyboardTrigger.value = true;
	}

	const EC = 'EC';
	let buildType = $state(seed?.buildType ?? 'MX');
	let buildTypes = $state<string[]>([]);
	let caseMountType = $state(seed?.caseMountType?.type ?? '');
	let durometer = $state(seed?.caseMountType?.durometer ?? '');
	let stabsName = $state(seed?.stabs?.name ?? '');
	let stabsMountType = $state(seed?.stabs?.mountType ?? '');
	let stabsPrice = $state<number | undefined>(seed?.stabs?.price);
	let foam = $state(seed?.foam ?? false);
	// Browsers disagree on empty-date rendering (Safari fills today, Chrome
	// shows mm/dd/yyyy), so a new build defaults to today explicitly.
	let buildDate = $state(seed ? toDateInput(seed.buildDate) : todayDateInput());
	let notes = $state(seed?.notes ?? '');
	let visibility = $state<Visibility>(seed?.visibility ?? Visibility.Private);

	let caseMountOpen = $state(Boolean(seed?.caseMountType));
	let stabsOpen = $state(Boolean(seed?.stabs));

	type MountTypeValue = { name: string; supportsDurometer: boolean };
	let mountTypes = $state<MountTypeValue[]>([]);
	let stabNames = $state<string[]>([]);
	let stabMountTypes = $state<string[]>([]);
	let durometers = $state<string[]>([]);

	let supportsDurometer = $derived(
		mountTypes.find((m) => m.name === caseMountType)?.supportsDurometer ?? false
	);
	$effect(() => {
		if (mountTypes.length === 0) return;
		if (!supportsDurometer) durometer = '';
	});

	function optionsWith(loaded: string[], current: string): string[] {
		return current && !loaded.includes(current) ? [current, ...loaded] : loaded;
	}

	// Closing a picker unmounts its buttons, dropping focus to <body>. The
	// flag is consumed here so a later remount doesn't steal focus again.
	function focusOnMount(node: HTMLElement, shouldFocus: { value: boolean }) {
		if (shouldFocus.value) {
			node.focus();
			shouldFocus.value = false;
		}
	}

	$effect(() => {
		Promise.all([
			lookupsApi.getLookup({ category: 'build_case_mount_type' }),
			lookupsApi.getLookup({ category: 'build_stabilizer' }),
			lookupsApi.getLookup({ category: 'build_stabilizer_mount_type' }),
			lookupsApi.getLookup({ category: 'build_durometer' }),
			lookupsApi.getLookup({ category: 'build_type' })
		])
			.then(([mountLookup, stabLookup, stabMountLookup, durometerLookup, buildTypeLookup]) => {
				mountTypes = (mountLookup.values as { name: string; supports_durometer: boolean }[]).map(
					(v) => ({ name: v.name, supportsDurometer: v.supports_durometer })
				);
				stabNames = stabLookup.values;
				stabMountTypes = stabMountLookup.values;
				durometers = durometerLookup.values;
				buildTypes = buildTypeLookup.values;
			})
			// Lookups only populate suggestions; the fields work without them.
			.catch(() => {});
	});

	type CountedKind = 'switch' | 'ecPart';
	type CountedEntry = {
		id: string;
		count: number;
		label: string;
		imageUrl?: string;
		modded?: boolean;
		modsSummary?: string;
	};
	const partLabel = (part: { name: string; brand: string }) => `${part.name} (${part.brand})`;

	let switchEntries = $state<CountedEntry[]>(
		(seed?.switches ?? []).map((entry) => ({
			id: entry._switch.id,
			count: entry.count,
			label: partLabel(entry._switch),
			imageUrl: entry._switch.imageUrl,
			modded: entry._switch.modded
		}))
	);
	let ecPartEntries = $state<CountedEntry[]>(
		(seed?.ecParts ?? []).map((entry) => ({
			id: entry.ecPart.id,
			count: entry.count,
			label: partLabel(entry.ecPart),
			imageUrl: entry.ecPart.imageUrl
		}))
	);
	let countedPickerOpen = $state<CountedKind | null>(null);
	const refocusCountedTrigger = { value: false };
	let countInputs = new SvelteMap<string, HTMLInputElement>();
	let focusCountKey = $state<string | null>(null);

	function entriesOf(kind: CountedKind): CountedEntry[] {
		return kind === 'switch' ? switchEntries : ecPartEntries;
	}

	function setEntries(kind: CountedKind, entries: CountedEntry[]) {
		if (kind === 'switch') switchEntries = entries;
		else ecPartEntries = entries;
	}

	function addCounted(
		kind: CountedKind,
		item: { id?: string; name: string; brand: string },
		imageUrl?: string,
		mods?: SwitchMods
	) {
		const id = item.id ?? '';
		const entries = entriesOf(kind);
		const existing = entries.find((e) => e.id === id);
		if (existing) {
			existing.count += 1;
		} else {
			setEntries(kind, [
				...entries,
				{
					id,
					count: 1,
					label: partLabel(item),
					imageUrl,
					modded: isModded(mods),
					modsSummary: modsSummary(mods)
				}
			]);
		}
		countedPickerOpen = null;
		focusCountKey = `${kind}:${id}`;
	}

	function focusCountInput(node: HTMLInputElement, key: string) {
		countInputs.set(key, node);
		return {
			destroy() {
				countInputs.delete(key);
			}
		};
	}

	$effect(() => {
		if (!focusCountKey) return;
		// Re-picking an existing part only bumps its count, so its row never
		// remounts and the use: action above won't fire.
		const input = countInputs.get(focusCountKey);
		if (input) {
			input.focus();
			input.select();
		}
		focusCountKey = null;
	});

	function removeCounted(kind: CountedKind, id: string) {
		setEntries(
			kind,
			entriesOf(kind).filter((e) => e.id !== id)
		);
		// The focused remove button is gone once this re-renders.
		refocusCountedTrigger.value = true;
	}

	function closeCountedPicker() {
		countedPickerOpen = null;
		refocusCountedTrigger.value = true;
	}

	type KeycapKitEntryDisplay = {
		keycapSetId: string;
		kitId: string;
		label: string;
		imageUrl?: string;
	};
	let keycapKitEntries = $state<KeycapKitEntryDisplay[]>(
		(seed?.keycapSets ?? []).flatMap((set) =>
			set.kits.map((kit) => ({
				keycapSetId: set.id,
				kitId: kit.kitId,
				label: `${set.name} — ${kit.name}`,
				imageUrl: kit.imageUrl
			}))
		)
	);
	let keycapSetPickerOpen = $state(false);
	const refocusKeycapKitTrigger = { value: false };
	let kitPickerSet = $state<KeycapSet | null>(null);

	function pickKeycapSet(set: KeycapSet) {
		keycapSetPickerOpen = false;
		kitPickerSet = set;
	}

	// Cleared in place, never reassigned: SvelteSet's own reactivity covers
	// mutation, but a reassignment would need an outer $state to stay tracked.
	const checkedKitIds = new SvelteSet<string>();

	$effect(() => {
		// Switching sets clears the checklist.
		void kitPickerSet;
		checkedKitIds.clear();
	});

	function addSelectedKeycapKits() {
		if (!kitPickerSet) return;
		const set = kitPickerSet;
		const toAdd = (set.kits ?? []).filter(
			(kit) =>
				checkedKitIds.has(kit.kitId) &&
				!keycapKitEntries.some((e) => e.keycapSetId === set.id && e.kitId === kit.kitId)
		);
		if (toAdd.length > 0) {
			keycapKitEntries = [
				...keycapKitEntries,
				...toAdd.map((kit) => ({
					keycapSetId: set.id,
					kitId: kit.kitId,
					label: `${set.name} — ${kit.name}`,
					imageUrl: kit.image?.url
				}))
			];
		}
		addArtisans((kitPickerArtisans ?? []).filter((artisan) => checkedArtisanIds.has(artisan.id)));
		kitPickerSet = null;
		refocusKeycapKitTrigger.value = true;
	}

	type ArtisanEntryDisplay = { id: string; name: string; byline: string; imageUrl?: string };
	const artisanByline = (artisan: { maker: string; colorway?: string }) =>
		[artisan.maker, artisan.colorway].filter(Boolean).join(' · ');
	let artisanEntries = $state<ArtisanEntryDisplay[]>(
		(seed?.artisans ?? []).map((artisan) => ({
			id: artisan.id,
			name: artisan.name,
			byline: artisanByline(artisan),
			imageUrl: artisan.imageUrl
		}))
	);
	let artisanPickerOpen = $state(false);
	const refocusArtisanTrigger = { value: false };

	function addArtisans(artisans: Artisan[]) {
		const toAdd = artisans.filter((artisan) => !artisanEntries.some((e) => e.id === artisan.id));
		if (toAdd.length === 0) return;
		artisanEntries = [
			...artisanEntries,
			...toAdd.map((artisan) => ({
				id: artisan.id,
				name: artisan.name,
				byline: artisanByline(artisan),
				imageUrl: artisan.image?.url
			}))
		];
	}

	function pickArtisan(artisan: Artisan) {
		addArtisans([artisan]);
		closeArtisanPicker();
	}

	function closeArtisanPicker() {
		artisanPickerOpen = false;
		refocusArtisanTrigger.value = true;
	}

	function removeArtisan(id: string) {
		artisanEntries = artisanEntries.filter((e) => e.id !== id);
		// See removeCounted.
		refocusArtisanTrigger.value = true;
	}

	let kitPickerArtisans = $state<Artisan[] | null>(null);
	let kitPickerArtisansFailed = $state(false);
	const checkedArtisanIds = new SvelteSet<string>();
	let kitPickerArtisansToken = 0;

	$effect(() => {
		const set = kitPickerSet;
		const token = ++kitPickerArtisansToken;
		checkedArtisanIds.clear();
		kitPickerArtisans = null;
		kitPickerArtisansFailed = false;
		if (!set) return;
		const userId = userContext.userId;
		fetchAllPages((request) =>
			artisansApi.listArtisans({ userId, keycapSetId: set.id, ...request })
		)
			.then((artisans) => {
				if (token === kitPickerArtisansToken) kitPickerArtisans = artisans;
			})
			.catch(() => {
				if (token === kitPickerArtisansToken) kitPickerArtisansFailed = true;
			});
	});

	function removeKeycapKit(keycapSetId: string, kitId: string) {
		keycapKitEntries = keycapKitEntries.filter(
			(e) => !(e.keycapSetId === keycapSetId && e.kitId === kitId)
		);
		// See removeCounted.
		refocusKeycapKitTrigger.value = true;
	}

	let imageBusy = $state(false);
	let imageError = $state<string | null>(null);
	let fileInput = $state<HTMLInputElement | null>(null);
	let addPhotoButton = $state<HTMLButtonElement | null>(null);

	type StagedImage = { file: File; preview: string };
	let stagedImages = $state<StagedImage[]>([]);
	const imageCount = $derived(initial ? (initial.images?.length ?? 0) : stagedImages.length);
	const atImageLimit = $derived(imageCount >= MAX_IMAGES);

	$effect(() => {
		return () => {
			for (const staged of stagedImages) URL.revokeObjectURL(staged.preview);
		};
	});

	function onImagePick(event: Event) {
		const picked = Array.from((event.target as HTMLInputElement).files ?? []);
		if (picked.length === 0) return;
		const { accepted: files, skipped } = takeWithinLimit(picked, imageCount);
		const notice = skipped > 0 ? limitNotice(skipped) : null;

		if (!initial) {
			stagedImages = [
				...stagedImages,
				...files.map((file) => ({ file, preview: URL.createObjectURL(file) }))
			];
			imageError = notice;
			if (fileInput) fileInput.value = '';
			return;
		}

		uploadImages(files, notice);
	}

	async function uploadImages(files: File[], notice: string | null) {
		if (!onImageUpload) return;
		imageError = null;
		imageBusy = true;
		try {
			const failure = await uploadEach(files, onImageUpload);
			imageError =
				[notice, failure && pickedUploadMessage(failure)].filter(Boolean).join(' ') || null;
		} finally {
			imageBusy = false;
			if (fileInput) fileInput.value = '';
		}
	}

	function removeStagedImage(index: number) {
		const [removed] = stagedImages.splice(index, 1);
		stagedImages = [...stagedImages];
		if (removed) URL.revokeObjectURL(removed.preview);
		// The focused remove button is gone once this re-renders.
		addPhotoButton?.focus();
	}

	async function removeImage(imageId: string) {
		if (!onImageRemove) return;
		imageError = null;
		imageBusy = true;
		try {
			await onImageRemove(imageId);
			imageBusy = false;
			await tick();
			addPhotoButton?.focus();
		} catch {
			imageError = 'Could not remove the image.';
		} finally {
			imageBusy = false;
		}
	}

	const initialKeyboardId = seed?.keyboard.id ?? '';
	const initialPlate = seed?.plate?.id ?? '';
	const initialPcb = seed?.pcb?.id ?? '';
	const initialCaseMountType = seed?.caseMountType?.type ?? '';
	const initialDurometer = seed?.caseMountType?.durometer ?? '';
	const initialStabsName = seed?.stabs?.name ?? '';
	const initialStabsMountType = seed?.stabs?.mountType ?? '';
	const initialStabsPrice = seed?.stabs?.price;
	const initialFoam = seed?.foam ?? false;
	const initialBuildDate = seed ? toDateInput(seed.buildDate) : todayDateInput();
	const initialNotes = seed?.notes ?? '';
	const initialVisibility = seed?.visibility ?? Visibility.Private;
	const initialBuildType = seed?.buildType ?? 'MX';
	const countKeys = (entries: CountedEntry[]) =>
		JSON.stringify(entries.map((e) => `${e.id}:${e.count}`).sort());
	const initialSwitchKeys = untrack(() => countKeys(switchEntries));
	const initialECPartKeys = untrack(() => countKeys(ecPartEntries));
	const initialKeycapKitIds = untrack(() =>
		keycapKitEntries.map((e) => `${e.keycapSetId}:${e.kitId}`).sort()
	);
	const artisanIdsKey = (entries: ArtisanEntryDisplay[]) =>
		JSON.stringify(entries.map((e) => e.id).sort());
	const initialArtisanIds = untrack(() => artisanIdsKey(artisanEntries));

	export function isDirty(): boolean {
		return (
			(keyboard?.id ?? '') !== initialKeyboardId ||
			buildType !== initialBuildType ||
			plate !== initialPlate ||
			pcb !== initialPcb ||
			caseMountType !== initialCaseMountType ||
			durometer !== initialDurometer ||
			stabsName !== initialStabsName ||
			stabsMountType !== initialStabsMountType ||
			stabsPrice != initialStabsPrice ||
			foam !== initialFoam ||
			buildDate !== initialBuildDate ||
			notes !== initialNotes ||
			visibility !== initialVisibility ||
			stagedImages.length > 0 ||
			countKeys(switchEntries) !== initialSwitchKeys ||
			countKeys(ecPartEntries) !== initialECPartKeys ||
			JSON.stringify(keycapKitEntries.map((e) => `${e.keycapSetId}:${e.kitId}`).sort()) !==
				JSON.stringify(initialKeycapKitIds) ||
			artisanIdsKey(artisanEntries) !== initialArtisanIds
		);
	}

	let validationError = $state<string | null>(null);
	const uid = $props.id();
	const validationId = `validation-${uid}`;
	const keyboardMissing = $derived(validationError !== null && !keyboard);

	function guardEnterSubmit(event: KeyboardEvent) {
		if (event.key !== 'Enter') return;
		const target = event.target as HTMLElement;
		if (target.tagName === 'TEXTAREA' || target.tagName === 'BUTTON') return;
		if (target.getAttribute('role') === 'combobox') return;
		event.preventDefault();
	}

	function handleSubmit(event: SubmitEvent) {
		event.preventDefault();
		validationError = null;

		if (!keyboard) {
			validationError = 'A keyboard is required.';
			return;
		}

		const isEC = buildType === EC;
		if (entriesOf(isEC ? 'ecPart' : 'switch').some((e) => e.count == null || e.count < 1)) {
			validationError = isEC
				? 'Every EC part needs a count of at least 1.'
				: 'Every switch needs a count of at least 1.';
			return;
		}

		const hasCaseMountType = caseMountType.trim() || durometer.trim();
		const hasStabs = stabsName.trim() || stabsMountType.trim() || stabsPrice != null;

		const switches: BuildSwitchEntry[] = isEC
			? []
			: switchEntries.map((e) => ({ _switch: e.id, count: e.count }));
		const ecParts: BuildECPartEntry[] = isEC
			? ecPartEntries.map((e) => ({ ecPart: e.id, count: e.count }))
			: [];
		const keycapKits: BuildKeycapKitEntry[] = keycapKitEntries.map((e) => ({
			keycapSet: e.keycapSetId,
			kit: e.kitId
		}));

		const input: BuildInput = {
			keyboard: keyboard.id,
			buildType,
			plate: plate || undefined,
			pcb: pcb || undefined,
			caseMountType: hasCaseMountType
				? {
						type: caseMountType.trim() || undefined,
						durometer: durometer.trim() || undefined
					}
				: undefined,
			stabs: hasStabs
				? {
						name: stabsName.trim() || undefined,
						mountType: stabsMountType.trim() || undefined,
						price: stabsPrice
					}
				: undefined,
			foam: foam || undefined,
			switches: switches.length > 0 ? switches : undefined,
			ecParts: ecParts.length > 0 ? ecParts : undefined,
			keycapKits: keycapKits.length > 0 ? keycapKits : undefined,
			artisans: artisanEntries.length > 0 ? new Set(artisanEntries.map((e) => e.id)) : undefined,
			buildDate: buildDate.trim() ? new Date(buildDate.trim()) : undefined,
			notes: notes.trim() || undefined,
			visibility
		};

		onSubmit(
			input,
			stagedImages.length > 0 ? stagedImages.map((staged) => staged.file) : undefined
		);
	}
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<form class="flex flex-col gap-5" onsubmit={handleSubmit} onkeydown={guardEnterSubmit}>
	<h2 class="heading-lg text-2xl">{initial ? 'Edit build' : 'Add build'}</h2>

	<div class="flex flex-col gap-2">
		<span class="field-label">Images</span>
		<div class="flex flex-wrap gap-3">
			{#if initial}
				{#each initial.images ?? [] as image, index (image.imageId)}
					<div class="relative">
						{#if image.url === undefined}
							<RejectedImage reason={image.rejectionReason} class="h-20 w-20" />
						{:else}
							<img
								src={image.url}
								alt="Build"
								class="kc-thumb h-20 w-20 object-contain"
								loading="lazy"
								decoding="async"
							/>
							{#if isPending(image)}
								<PendingReviewBadge />
							{/if}
						{/if}
						<button
							type="button"
							class="btn-icon absolute -top-2 -right-2 h-6 w-6 text-xs"
							disabled={imageBusy}
							aria-label="Remove image {index + 1} of {initial.images?.length}"
							onclick={() => removeImage(image.imageId)}
						>
							<X class="h-3.5 w-3.5" />
						</button>
					</div>
				{/each}
			{:else}
				{#each stagedImages as staged, index (staged.preview)}
					<div class="relative">
						<img
							src={staged.preview}
							alt="Selected build"
							class="kc-thumb h-20 w-20 object-contain"
							decoding="async"
						/>
						<button
							type="button"
							class="btn-icon absolute -top-2 -right-2 h-6 w-6 text-xs"
							aria-label="Remove image {index + 1} of {stagedImages.length}"
							onclick={() => removeStagedImage(index)}
						>
							<X class="h-3.5 w-3.5" />
						</button>
					</div>
				{/each}
			{/if}
			<button
				bind:this={addPhotoButton}
				type="button"
				class="btn"
				disabled={imageBusy || atImageLimit}
				onclick={() => fileInput?.click()}
			>
				{imageBusy ? 'Working…' : '+ Add photo'}
			</button>
		</div>
		{#if atImageLimit}
			<span class="text-faint text-xs">Up to {MAX_IMAGES} photos. Remove one to add another.</span>
		{/if}
		{#if imageError}
			<span class="text-xs" role="alert" style="color: var(--danger)">{imageError}</span>
		{/if}
		<input
			name="images"
			bind:this={fileInput}
			type="file"
			accept="image/*"
			multiple
			class="hidden"
			onchange={onImagePick}
		/>
	</div>

	<fieldset class="flex flex-col items-start gap-1.5">
		<legend class="field-label mb-1.5">Visibility</legend>
		<VisibilityPicker bind:value={visibility} />
	</fieldset>

	<div class="flex flex-col gap-1.5">
		<span class="field-label">
			Keyboard <span aria-hidden="true" style="color: var(--danger)">*</span>
		</span>
		{#if keyboard && !keyboardPickerOpen}
			<div
				class="kc-card flex items-center gap-3 p-3"
				style:border-color={staleRefs?.keyboardId === keyboard.id ? 'var(--danger)' : undefined}
			>
				{#if keyboard.imageUrl}
					<img
						src={keyboard.imageUrl}
						alt={keyboard.name}
						class="kc-thumb h-12 w-12 shrink-0 object-contain"
						decoding="async"
					/>
				{/if}
				<div class="min-w-0 flex-1">
					<p class="truncate text-sm font-medium">{keyboard.name}</p>
					<p class="text-muted truncate text-xs">{keyboard.brand}</p>
					{#if staleRefs?.keyboardId === keyboard.id}
						{@render staleNote()}
					{/if}
				</div>
				<button
					type="button"
					class="btn"
					use:focusOnMount={refocusKeyboardTrigger}
					onclick={() => (keyboardPickerOpen = true)}
				>
					Change
				</button>
			</div>
		{:else if keyboardPickerOpen}
			<ItemPicker
				userId={userContext.userId}
				fetchPage={(userId, request) => keyboardsApi.listKeyboards({ userId, ...request })}
				itemKey={(kb) => kb.id ?? ''}
				getLabel={(kb) => kb.name}
				getSublabel={(kb) => kb.brand}
				getImageUrl={(kb) => primaryImageUrl(kb.images)}
				placeholder="Search keyboards…"
				cache={keyboardPickerCache}
				onPick={pickKeyboard}
				onCancel={keyboard
					? () => {
							keyboardPickerOpen = false;
							refocusKeyboardTrigger.value = true;
						}
					: undefined}
			/>
			{#if keyboard}
				<button
					type="button"
					class="btn self-start"
					onclick={() => {
						keyboardPickerOpen = false;
						refocusKeyboardTrigger.value = true;
					}}
				>
					Cancel
				</button>
			{/if}
		{:else}
			<button
				type="button"
				class="btn"
				data-autofocus
				use:focusOnMount={refocusKeyboardTrigger}
				aria-describedby={keyboardMissing ? validationId : undefined}
				onclick={() => (keyboardPickerOpen = true)}
			>
				Choose keyboard…
			</button>
		{/if}
	</div>

	<label class="flex flex-col gap-1.5">
		<span class="field-label">Build type</span>
		<select
			name="buildType"
			class="field-select w-56"
			bind:value={buildType}
			onchange={() => (countedPickerOpen = null)}
		>
			{#each optionsWith(buildTypes, buildType) as value (value)}
				<option {value}>{value}</option>
			{/each}
		</select>
	</label>

	{#if keyboard && (keyboardPlates.length > 0 || keyboardPcbs.length > 0)}
		<div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
			{#if keyboardPlates.length > 0}
				<label class="flex flex-col gap-1.5">
					<span class="field-label">Plate</span>
					<select name="plate" class="field-select w-full" bind:value={plate}>
						<option value="">—</option>
						{#each keyboardPlates as option (option.id)}
							<option value={option.id}>{plateLabel(option)}</option>
						{/each}
					</select>
				</label>
			{/if}
			{#if keyboardPcbs.length > 0}
				<label class="flex flex-col gap-1.5">
					<span class="field-label">PCB</span>
					<select name="pcb" class="field-select w-full" bind:value={pcb}>
						<option value="">—</option>
						{#each keyboardPcbs as option (option.id)}
							<option value={option.id}>{pcbLabel(option)}</option>
						{/each}
					</select>
				</label>
			{/if}
		</div>
	{/if}

	<details class="field-group" bind:open={caseMountOpen}>
		<summary>
			Case mount
			<span class="field-group-hint">
				— {[caseMountType, durometer].filter(Boolean).join(' · ') || 'Not set'}
			</span>
		</summary>
		<div class="field-group-body grid grid-cols-1 gap-4 sm:grid-cols-2">
			<label class="flex flex-col gap-1.5">
				<span class="field-label">Mount type</span>
				<select name="caseMountType" class="field-select w-full" bind:value={caseMountType}>
					<option value="">—</option>
					{#each optionsWith( mountTypes.map((m) => m.name), caseMountType ) as value (value)}
						<option {value}>{value}</option>
					{/each}
				</select>
			</label>
			{#if supportsDurometer}
				<label class="flex flex-col gap-1.5">
					<span class="field-label">Durometer</span>
					<select name="durometer" class="field-select w-full" bind:value={durometer}>
						<option value="">—</option>
						{#each optionsWith(durometers, durometer) as value (value)}
							<option {value}>{value}</option>
						{/each}
					</select>
				</label>
			{/if}
		</div>
	</details>

	<details class="field-group" bind:open={stabsOpen}>
		<summary>
			Stabilizers
			<span class="field-group-hint">— {stabsName.trim() || 'Not set'}</span>
		</summary>
		<div class="field-group-body grid grid-cols-1 gap-4 sm:grid-cols-2">
			<label class="flex flex-col gap-1.5">
				<span class="field-label">Name</span>
				<select name="stabsName" class="field-select w-full" bind:value={stabsName}>
					<option value="">—</option>
					{#each optionsWith(stabNames, stabsName) as value (value)}
						<option {value}>{value}</option>
					{/each}
				</select>
			</label>
			<label class="flex flex-col gap-1.5">
				<span class="field-label">Mount type</span>
				<select name="stabsMountType" class="field-select w-full" bind:value={stabsMountType}>
					<option value="">—</option>
					{#each optionsWith(stabMountTypes, stabsMountType) as value (value)}
						<option {value}>{value}</option>
					{/each}
				</select>
			</label>
			<label class="flex flex-col gap-1.5">
				<span class="field-label">Price</span>
				<input
					name="stabsPrice"
					type="number"
					class="field-input"
					min="0"
					step="0.01"
					bind:value={stabsPrice}
				/>
			</label>
		</div>
	</details>

	<label class="flex items-center gap-2 text-sm">
		<input name="foam" type="checkbox" class="field-checkbox" bind:checked={foam} />
		Foam
	</label>

	{#if buildType === EC}
		{@render countedSection('ecPart', 'EC parts', staleRefs?.ecPartIds)}
	{:else}
		{@render countedSection('switch', 'Switches', staleRefs?.switchIds)}
	{/if}

	{#snippet artisanAvailableBadge(artisan: Artisan)}
		{#if artisanEntries.some((e) => e.id === artisan.id)}
			<span class="text-faint shrink-0 text-xs">Added</span>
		{:else if artisan.available}
			<span class="text-faint shrink-0 font-mono text-xs uppercase">Available</span>
		{/if}
	{/snippet}

	{#snippet switchModdedBadge(sw: Switch)}
		{#if isModded(sw.mods)}
			<ModdedIcon summary={modsSummary(sw.mods)} />
		{/if}
	{/snippet}

	{#snippet countedSection(kind: CountedKind, heading: string, staleIds: Set<string> | undefined)}
		{@const entries = entriesOf(kind)}
		<div class="flex flex-col gap-1.5">
			<span class="field-label">{heading}</span>
			{#if entries.length > 0}
				<ul class="flex flex-col gap-2">
					{#each entries as entry (entry.id)}
						{@const stale = staleIds?.has(entry.id)}
						{@const invalidCount =
							validationError !== null && (entry.count == null || entry.count < 1)}
						<li
							class="kc-card flex items-center gap-3 p-2"
							style:border-color={stale ? 'var(--danger)' : undefined}
						>
							{#if entry.imageUrl}
								<img
									src={entry.imageUrl}
									alt=""
									class="kc-thumb h-8 w-8 shrink-0 object-contain"
									loading="lazy"
									decoding="async"
								/>
							{/if}
							<div class="min-w-0 flex-1">
								<div class="flex items-center gap-1.5">
									<p class="truncate text-sm">{entry.label}</p>
									{#if entry.modded}
										<ModdedIcon summary={entry.modsSummary} />
									{/if}
								</div>
								{#if stale}
									{@render staleNote()}
								{/if}
							</div>
							<input
								name="{kind}Count"
								type="number"
								class="field-input w-20"
								aria-label="Count of {entry.label}"
								aria-invalid={invalidCount}
								aria-describedby={invalidCount ? validationId : undefined}
								min="1"
								step="1"
								bind:value={entry.count}
								use:focusCountInput={`${kind}:${entry.id}`}
							/>
							<button
								type="button"
								class="btn-icon h-7 w-7 text-xs"
								aria-label="Remove {entry.label}"
								onclick={() => removeCounted(kind, entry.id)}
							>
								<X class="h-3.5 w-3.5" />
							</button>
						</li>
					{/each}
				</ul>
			{/if}
			{#if countedPickerOpen === kind}
				{#if kind === 'switch'}
					<ItemPicker
						userId={userContext.userId}
						fetchPage={(userId, request) => switchesApi.listSwitches({ userId, ...request })}
						itemKey={(sw) => sw.id ?? ''}
						getLabel={(sw) => sw.name}
						getSublabel={(sw) => sw.brand}
						getImageUrl={(sw) => sw.image?.url}
						placeholder="Search switches…"
						labelBadge={switchModdedBadge}
						cache={switchPickerCache}
						onPick={(sw) => addCounted('switch', sw, sw.image?.url, sw.mods)}
						onCancel={closeCountedPicker}
					/>
				{:else}
					<ItemPicker
						userId={userContext.userId}
						fetchPage={(userId, request) => ecPartsApi.listECParts({ userId, ...request })}
						itemKey={(part) => part.id}
						getLabel={(part) => part.name}
						getSublabel={(part) => `${part.brand} · ${ecPartTypeLabel(part.partType)}`}
						getImageUrl={(part) => part.image?.url}
						placeholder="Search EC parts…"
						cache={ecPartPickerCache}
						onPick={(part) => addCounted('ecPart', part, part.image?.url)}
						onCancel={closeCountedPicker}
					/>
				{/if}
				<button type="button" class="btn self-start" onclick={closeCountedPicker}>Done</button>
			{:else}
				<button
					type="button"
					class="btn self-start"
					use:focusOnMount={refocusCountedTrigger}
					onclick={() => (countedPickerOpen = kind)}
				>
					{kind === 'switch' ? '+ Add switch' : '+ Add EC part'}
				</button>
			{/if}
		</div>
	{/snippet}

	<div class="flex flex-col gap-1.5">
		<span class="field-label">Keycap kits</span>
		{#if keycapKitEntries.length > 0}
			<ul class="flex flex-col gap-2">
				{#each keycapKitEntries as entry (entry.keycapSetId + entry.kitId)}
					{@const stale = staleRefs?.kitKeys.has(kitKey(entry.keycapSetId, entry.kitId))}
					<li
						class="kc-card flex items-center gap-3 p-2"
						style:border-color={stale ? 'var(--danger)' : undefined}
					>
						{#if entry.imageUrl}
							<img
								src={entry.imageUrl}
								alt=""
								class="kc-thumb h-8 w-8 shrink-0 object-contain"
								loading="lazy"
								decoding="async"
							/>
						{/if}
						<div class="min-w-0 flex-1">
							<p class="truncate text-sm">{entry.label}</p>
							{#if stale}
								{@render staleNote()}
							{/if}
						</div>
						<button
							type="button"
							class="btn-icon h-7 w-7 text-xs"
							aria-label="Remove {entry.label}"
							onclick={() => removeKeycapKit(entry.keycapSetId, entry.kitId)}
						>
							<X class="h-3.5 w-3.5" />
						</button>
					</li>
				{/each}
			</ul>
		{/if}
		{#if kitPickerSet}
			{@const set = kitPickerSet}
			<div class="flex flex-col gap-2">
				<p class="text-muted text-sm">Pick kits from "{set.name}":</p>
				{#if set.kits && set.kits.length > 0}
					<ul class="flex flex-col gap-2">
						{#each set.kits as kit, index (kit.kitId)}
							{@const alreadyAdded = keycapKitEntries.some(
								(e) => e.keycapSetId === set.id && e.kitId === kit.kitId
							)}
							<li>
								<label
									class="kc-picker-row flex w-full items-center gap-3 rounded border p-2 {alreadyAdded
										? 'opacity-50'
										: ''}"
									style="border-color: var(--border)"
								>
									<input
										name="kits"
										value={kit.kitId}
										type="checkbox"
										class="field-checkbox"
										disabled={alreadyAdded}
										checked={alreadyAdded || checkedKitIds.has(kit.kitId)}
										use:focusOnMount={index === 0 && !alreadyAdded
											? { value: true }
											: { value: false }}
										onchange={(event) => {
											if (event.currentTarget.checked) checkedKitIds.add(kit.kitId);
											else checkedKitIds.delete(kit.kitId);
										}}
									/>
									{#if kit.image?.url}
										<img
											src={kit.image.url}
											alt=""
											class="kc-thumb h-8 w-8 shrink-0 object-contain"
											loading="lazy"
											decoding="async"
										/>
									{/if}
									<span class="text-sm">{kit.name}</span>
									{#if alreadyAdded}
										<span class="text-faint ml-auto text-xs">Added</span>
									{/if}
								</label>
							</li>
						{/each}
					</ul>
				{:else}
					<p class="text-muted text-sm">This set has no kits.</p>
				{/if}
				{#if kitPickerArtisansFailed}
					<p class="text-xs" role="alert" style="color: var(--danger)">
						Could not load this set's artisans.
					</p>
				{:else if kitPickerArtisans && kitPickerArtisans.length > 0}
					<p class="text-muted text-sm">Artisans that go with "{set.name}":</p>
					<ul class="flex flex-col gap-2">
						{#each kitPickerArtisans as artisan (artisan.id)}
							{@const alreadyAdded = artisanEntries.some((e) => e.id === artisan.id)}
							<li>
								<label
									class="kc-picker-row flex w-full items-center gap-3 rounded border p-2 {alreadyAdded
										? 'opacity-50'
										: ''}"
									style="border-color: var(--border)"
								>
									<input
										name="artisans"
										value={artisan.id}
										type="checkbox"
										class="field-checkbox"
										disabled={alreadyAdded}
										checked={alreadyAdded || checkedArtisanIds.has(artisan.id)}
										onchange={(event) => {
											if (event.currentTarget.checked) checkedArtisanIds.add(artisan.id);
											else checkedArtisanIds.delete(artisan.id);
										}}
									/>
									{#if artisan.image?.url}
										<img
											src={artisan.image.url}
											alt=""
											class="kc-thumb h-8 w-8 shrink-0 object-contain"
											loading="lazy"
											decoding="async"
										/>
									{/if}
									<span class="min-w-0">
										<span class="block truncate text-sm" title={artisan.name}>{artisan.name}</span>
										<span class="text-muted block truncate text-xs" title={artisanByline(artisan)}>
											{artisanByline(artisan)}
										</span>
									</span>
									{#if alreadyAdded}
										<span class="text-faint ml-auto shrink-0 text-xs">Added</span>
									{:else if artisan.available}
										<span class="text-faint ml-auto shrink-0 font-mono text-xs uppercase">
											Available
										</span>
									{/if}
								</label>
							</li>
						{/each}
					</ul>
				{/if}
				<div class="flex gap-2">
					<button
						type="button"
						class="btn btn-accent"
						disabled={checkedKitIds.size === 0 && checkedArtisanIds.size === 0}
						onclick={addSelectedKeycapKits}
					>
						Add selected
					</button>
					<button
						type="button"
						class="btn"
						onclick={() => {
							kitPickerSet = null;
							refocusKeycapKitTrigger.value = true;
						}}
					>
						Cancel
					</button>
				</div>
			</div>
		{:else if keycapSetPickerOpen}
			<ItemPicker
				userId={userContext.userId}
				fetchPage={(userId, request) => keycapSetsApi.listKeycapSets({ userId, ...request })}
				itemKey={(set) => set.id ?? ''}
				getLabel={(set) => set.name}
				getSublabel={(set) => set.brand}
				getImageUrl={primaryKitImageUrl}
				placeholder="Search keycap sets…"
				cache={keycapSetPickerCache}
				onPick={pickKeycapSet}
				onCancel={() => {
					keycapSetPickerOpen = false;
					refocusKeycapKitTrigger.value = true;
				}}
			/>
			<button
				type="button"
				class="btn self-start"
				onclick={() => {
					keycapSetPickerOpen = false;
					refocusKeycapKitTrigger.value = true;
				}}
			>
				Done
			</button>
		{:else}
			<button
				type="button"
				class="btn self-start"
				use:focusOnMount={refocusKeycapKitTrigger}
				onclick={() => (keycapSetPickerOpen = true)}
			>
				+ Add keycap kit
			</button>
		{/if}
	</div>

	<div class="flex flex-col gap-1.5">
		<span class="field-label">Artisans</span>
		{#if artisanEntries.length > 0}
			<ul class="flex flex-col gap-2">
				{#each artisanEntries as entry (entry.id)}
					{@const stale = staleRefs?.artisanIds.has(entry.id)}
					<li
						class="kc-card flex items-center gap-3 p-2"
						style:border-color={stale ? 'var(--danger)' : undefined}
					>
						{#if entry.imageUrl}
							<img
								src={entry.imageUrl}
								alt=""
								class="kc-thumb h-8 w-8 shrink-0 object-contain"
								loading="lazy"
								decoding="async"
							/>
						{/if}
						<div class="min-w-0 flex-1">
							<p class="truncate text-sm" title={entry.name}>{entry.name}</p>
							<p class="text-muted truncate text-xs" title={entry.byline}>{entry.byline}</p>
							{#if stale}
								{@render staleNote()}
							{/if}
						</div>
						<button
							type="button"
							class="btn-icon h-7 w-7 text-xs"
							aria-label="Remove {entry.name}, {entry.byline}"
							onclick={() => removeArtisan(entry.id)}
						>
							<X class="h-3.5 w-3.5" />
						</button>
					</li>
				{/each}
			</ul>
		{/if}
		{#if artisanPickerOpen}
			<ItemPicker
				userId={userContext.userId}
				fetchPage={(userId, request) => artisansApi.listArtisans({ userId, ...request })}
				itemKey={(artisan) => artisan.id}
				getLabel={(artisan) => artisan.name}
				getSublabel={(artisan) => [artisan.maker, artisan.colorway].filter(Boolean).join(' · ')}
				getImageUrl={(artisan) => artisan.image?.url}
				labelBadge={artisanAvailableBadge}
				placeholder="Search artisans…"
				cache={artisanPickerCache}
				onPick={pickArtisan}
				onCancel={closeArtisanPicker}
			/>
			<button type="button" class="btn self-start" onclick={closeArtisanPicker}>Done</button>
		{:else}
			<button
				type="button"
				class="btn self-start"
				use:focusOnMount={refocusArtisanTrigger}
				onclick={() => (artisanPickerOpen = true)}
			>
				+ Add artisan
			</button>
		{/if}
	</div>

	<label class="flex flex-col gap-1.5">
		<span class="field-label">Build date</span>
		<input name="buildDate" type="date" class="field-input w-56" bind:value={buildDate} />
	</label>

	<label class="flex flex-col gap-1.5">
		<span class="field-label">Notes</span>
		<textarea name="notes" class="field-input" rows="5" maxlength="1000" bind:value={notes}
		></textarea>
	</label>

	{#if validationError}
		<p id={validationId} class="text-sm" role="alert" style="color: var(--danger)">
			{validationError}
		</p>
	{/if}
	{#snippet staleNote()}
		<p class="text-xs" style="color: var(--danger)">No longer in your collection</p>
	{/snippet}

	{#if error}
		<p class="text-sm" role="alert" style="color: var(--danger)">{error}</p>
	{/if}

	<div class="mt-2 flex gap-2">
		<button type="submit" class="btn btn-accent" disabled={saving || imageBusy}>
			{saving ? 'Saving…' : initial ? 'Save changes' : 'Add build'}
		</button>
		<button type="button" class="btn" disabled={saving} onclick={onCancel}>Cancel</button>
	</div>
</form>
