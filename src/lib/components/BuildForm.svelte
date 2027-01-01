<script lang="ts">
	import ImagesField from '#lib/components/ImagesField.svelte';
	import FormShell from '#lib/components/FormShell.svelte';
	import SelectField from '#lib/components/SelectField.svelte';
	import { trackDirty } from '#lib/dirty.js';
	import { changedOrder } from '#lib/image-order.js';
	import { lookupList, optionsWith } from '#lib/lookups.svelte.js';
	import { primaryImageUrl, shownUrl } from '#lib/image-moderation.js';
	import { untrack } from 'svelte';
	import type {
		Artisan,
		Build,
		BuildInput,
		BuildPCBRef,
		BuildPlateRef,
		ECPart,
		Keyboard,
		KeycapSet,
		Switch
	} from '@roguekeyboards/mykeebs-api-client';
	import { Visibility } from '@roguekeyboards/mykeebs-api-client';
	import VisibilityPicker from '#lib/components/VisibilityPicker.svelte';
	import {
		artisansApi,
		ecPartsApi,
		keyboardsApi,
		switchesApi,
		keycapSetsApi
	} from '#lib/api/client.js';
	import { ecPartTypeLabel } from '#lib/ec-parts.js';
	import { anyDelivered, hasDeliveredKit, isDelivered } from '#lib/delivered.js';
	import { primaryKitImageUrl } from '#lib/keycap-set.js';
	import type { StaleBuildRefs } from '#lib/build-refs.js';
	import { pcbLabel, plateLabel } from '#lib/keyboard-parts.js';
	import { getUserContext } from '#lib/user-context.js';
	import ItemPicker, { type ItemPickerCache } from '#lib/components/ItemPicker.svelte';
	import ModdedIcon from '#lib/components/ModdedIcon.svelte';
	import BuildEntryList from '#lib/components/BuildEntryList.svelte';
	import KeycapKitPicker from '#lib/components/KeycapKitPicker.svelte';
	import PickerToggle from '#lib/components/PickerToggle.svelte';
	import { artisanByline } from '#lib/artisans.js';
	import {
		artisanEntry,
		buildDraftError,
		buildEntries,
		buildInput,
		draftSnapshot,
		EC,
		ecPartEntry,
		kitEntriesFor,
		switchEntry,
		withCounted,
		withNew,
		type BuildDraft,
		type BuildPrefill
	} from '#lib/build-form.js';
	import { isModded, modsSummary } from '#lib/switch-mods.js';
	import { toDateInput, todayDateInput } from '#lib/format.js';

	let {
		initial,
		prefill,
		saving,
		error,
		staleRefs = null,
		onSubmit,
		onCancel,
		onImageUpload,
		onImageRemove
	}: {
		initial?: Build;
		// Starts a new build from these values, with its keyboard fixed.
		prefill?: BuildPrefill;
		saving: boolean;
		error: string | null;
		staleRefs?: StaleBuildRefs | null;
		onSubmit: (input: BuildInput, stagedImages?: File[], imageOrder?: string[]) => void;
		onCancel: () => void;
		onImageUpload?: (file: File) => Promise<void>;
		onImageRemove?: (imageId: string) => Promise<void>;
	} = $props();

	const seed = untrack((): Partial<Build> | undefined => initial ?? prefill);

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
	let keyboardToggle = $state<PickerToggle | null>(null);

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
		const given = initial ?? prefill;
		if (given?.keyboard) loadKeyboardParts(given.keyboard.id);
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
		keyboardToggle?.close();
	}

	let buildType = $state(seed?.buildType ?? 'MX');
	let caseMountType = $state(seed?.caseMountType?.type ?? '');
	let durometer = $state(seed?.caseMountType?.durometer ?? '');
	let stabsName = $state(seed?.stabs?.name ?? '');
	let stabsMountType = $state(seed?.stabs?.mountType ?? '');
	let stabsPrice = $state<number | undefined>(seed?.stabs?.price);
	let foam = $state(seed?.foam ?? false);
	// Browsers disagree on empty-date rendering (Safari fills today, Chrome
	// shows mm/dd/yyyy), so a new build defaults to today explicitly.
	let buildDate = $state(
		untrack(() => (initial ? toDateInput(initial.buildDate) : todayDateInput()))
	);
	let notes = $state(seed?.notes ?? '');
	let visibility = $state<Visibility>(seed?.visibility ?? Visibility.Private);

	let caseMountOpen = $state(Boolean(seed?.caseMountType));
	let stabsOpen = $state(Boolean(seed?.stabs));

	const mountTypes = lookupList<{ name: string; supports_durometer: boolean }>(
		'build_case_mount_type'
	);
	const buildTypes = lookupList('build_type');

	let supportsDurometer = $derived(
		mountTypes.values.find((m) => m.name === caseMountType)?.supports_durometer ?? false
	);
	$effect(() => {
		if (mountTypes.values.length === 0) return;
		if (!supportsDurometer) durometer = '';
	});

	const seeded = buildEntries(seed);
	let switchEntries = $state(seeded.switches);
	let ecPartEntries = $state(seeded.ecParts);
	let keycapKitEntries = $state(seeded.kits);
	let artisanEntries = $state(seeded.artisans);

	let countedPickerOpen = $state(false);
	let countedToggle = $state<PickerToggle | null>(null);
	let focusCount = $state<string | null>(null);

	function addSwitch(sw: Switch) {
		switchEntries = withCounted(switchEntries, switchEntry(sw));
		countedPickerOpen = false;
		focusCount = sw.id;
	}

	function addECPart(part: ECPart) {
		ecPartEntries = withCounted(ecPartEntries, ecPartEntry(part));
		countedPickerOpen = false;
		focusCount = part.id;
	}

	let keycapKitToggle = $state<PickerToggle | null>(null);
	let kitPickerSet = $state<KeycapSet | null>(null);

	function addFromKitPicker(set: KeycapSet, kitIds: ReadonlySet<string>, artisans: Artisan[]) {
		keycapKitEntries = kitEntriesFor(set, kitIds, keycapKitEntries);
		addArtisans(artisans);
		kitPickerSet = null;
		keycapKitToggle?.close();
	}

	let artisanToggle = $state<PickerToggle | null>(null);

	function addArtisans(artisans: Artisan[]) {
		artisanEntries = withNew(
			artisanEntries,
			artisans.map((artisan) => artisanEntry(artisan, shownUrl(artisan.image)))
		);
	}

	let imageBusy = $state(false);
	let stagedImages = $state<File[]>([]);
	let imageOrder = $state<string[] | null>(null);
	const newImageOrder = $derived(changedOrder(initial?.images, imageOrder));

	const draft = (): BuildDraft => ({
		keyboardId: keyboard?.id,
		buildType,
		plate,
		pcb,
		caseMountType,
		durometer,
		stabsName,
		stabsMountType,
		stabsPrice,
		foam,
		buildDate,
		notes,
		visibility,
		switches: switchEntries,
		ecParts: ecPartEntries,
		kits: keycapKitEntries,
		artisans: artisanEntries
	});

	const changed = trackDirty(() => draftSnapshot(draft()));

	export function isDirty(): boolean {
		return changed() || stagedImages.length > 0 || newImageOrder !== undefined;
	}

	let validationError = $state<string | null>(null);
	const uid = $props.id();
	const validationId = `validation-${uid}`;
	const keyboardMissing = $derived(validationError !== null && !keyboard);

	function handleSubmit() {
		const current = draft();
		validationError = buildDraftError(current);
		if (validationError || !current.keyboardId) return;
		onSubmit(
			buildInput({ ...current, keyboardId: current.keyboardId }),
			stagedImages.length > 0 ? stagedImages : undefined,
			newImageOrder
		);
	}
</script>

{#snippet artisanAvailableBadge(artisan: Artisan)}
	{#if artisanEntries.some((e) => e.key === artisan.id)}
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

<FormShell
	heading={initial ? 'Edit build' : 'Add build'}
	submitLabel={initial ? 'Save changes' : 'Add build'}
	{saving}
	busy={imageBusy}
	{error}
	{validationError}
	{validationId}
	onSubmit={handleSubmit}
	{onCancel}
>
	<ImagesField
		existing={initial ? (initial.images ?? []) : undefined}
		alt="Build"
		stagedAlt="Selected build"
		bind:staged={stagedImages}
		bind:order={imageOrder}
		bind:busy={imageBusy}
		onUpload={onImageUpload}
		onRemove={onImageRemove}
	/>

	<fieldset class="flex flex-col items-start gap-1.5">
		<legend class="field-label mb-1.5">Visibility</legend>
		<VisibilityPicker bind:value={visibility} />
	</fieldset>

	<div class="flex flex-col gap-1.5">
		<span class="field-label">
			Keyboard <span aria-hidden="true" style="color: var(--danger)">*</span>
		</span>
		<PickerToggle bind:this={keyboardToggle} closeLabel={keyboard ? 'Cancel' : null}>
			{#snippet trigger({ attach, onclick })}
				{#if keyboard}
					{@const stale = staleRefs?.keyboardId === keyboard.id}
					<div
						class="kc-card flex items-center gap-3 p-3"
						style:border-color={stale ? 'var(--danger)' : undefined}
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
							{#if stale}
								<p class="text-xs" style="color: var(--danger)">No longer in your collection</p>
							{/if}
						</div>
						{#if !prefill}
							<button type="button" class="btn" {@attach attach} {onclick}>Change</button>
						{/if}
					</div>
				{:else}
					<button
						type="button"
						class="btn"
						data-autofocus
						aria-describedby={keyboardMissing ? validationId : undefined}
						{@attach attach}
						{onclick}
					>
						Choose keyboard…
					</button>
				{/if}
			{/snippet}
			{#snippet children(close)}
				<ItemPicker
					userId={userContext.userId}
					fetchPage={(userId, request) => keyboardsApi.listKeyboards({ userId, ...request })}
					itemKey={(kb) => kb.id}
					getLabel={(kb) => kb.name}
					getSublabel={(kb) => kb.brand}
					getImageUrl={(kb) => primaryImageUrl(kb.images)}
					placeholder="Search keyboards…"
					cache={keyboardPickerCache}
					onPick={pickKeyboard}
					onCancel={keyboard ? close : undefined}
				/>
			{/snippet}
		</PickerToggle>
	</div>

	<label class="flex flex-col gap-1.5">
		<span class="field-label">Build type</span>
		<select
			name="buildType"
			class="field-select w-56"
			bind:value={buildType}
			onchange={() => (countedPickerOpen = false)}
		>
			{#each optionsWith(buildTypes.values, buildType) as value (value)}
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
			<SelectField
				label="Mount type"
				name="caseMountType"
				options={mountTypes.values.map((m) => m.name)}
				bind:value={caseMountType}
			/>
			{#if supportsDurometer}
				<SelectField
					label="Durometer"
					name="durometer"
					category="build_durometer"
					bind:value={durometer}
				/>
			{/if}
		</div>
	</details>

	<details class="field-group" bind:open={stabsOpen}>
		<summary>
			Stabilizers
			<span class="field-group-hint">— {stabsName.trim() || 'Not set'}</span>
		</summary>
		<div class="field-group-body grid grid-cols-1 gap-4 sm:grid-cols-2">
			<SelectField
				label="Name"
				name="stabsName"
				category="build_stabilizer"
				bind:value={stabsName}
			/>
			<SelectField
				label="Mount type"
				name="stabsMountType"
				category="build_stabilizer_mount_type"
				bind:value={stabsMountType}
			/>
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

	<div class="flex flex-col gap-1.5">
		{#if buildType === EC}
			<span class="field-label">EC parts</span>
			<BuildEntryList
				bind:entries={ecPartEntries}
				staleKeys={staleRefs?.ecPartIds}
				count={{
					name: 'ecPartCount',
					showInvalid: validationError !== null,
					describedBy: validationId
				}}
				bind:focusCount
				onRemoved={() => countedToggle?.focus()}
			/>
		{:else}
			<span class="field-label">Switches</span>
			<BuildEntryList
				bind:entries={switchEntries}
				staleKeys={staleRefs?.switchIds}
				count={{
					name: 'switchCount',
					showInvalid: validationError !== null,
					describedBy: validationId
				}}
				bind:focusCount
				onRemoved={() => countedToggle?.focus()}
			/>
		{/if}
		<PickerToggle
			bind:this={countedToggle}
			bind:open={countedPickerOpen}
			label={buildType === EC ? '+ Add EC part' : '+ Add switch'}
		>
			{#snippet children(close)}
				{#if buildType === EC}
					<ItemPicker
						userId={userContext.userId}
						fetchPage={(userId, request) => ecPartsApi.listECParts({ userId, ...request })}
						itemKey={(part) => part.id}
						getLabel={(part) => part.name}
						getSublabel={(part) => `${part.brand} · ${ecPartTypeLabel(part.partType)}`}
						getImageUrl={(part) => shownUrl(part.image)}
						placeholder="Search EC parts…"
						isDelivered={(part) => anyDelivered(part.purchases)}
						cache={ecPartPickerCache}
						onPick={addECPart}
						onCancel={close}
					/>
				{:else}
					<ItemPicker
						userId={userContext.userId}
						fetchPage={(userId, request) => switchesApi.listSwitches({ userId, ...request })}
						itemKey={(sw) => sw.id}
						getLabel={(sw) => sw.name}
						getSublabel={(sw) => sw.brand}
						getImageUrl={(sw) => shownUrl(sw.image)}
						placeholder="Search switches…"
						isDelivered={(sw) => anyDelivered(sw.purchases)}
						labelBadge={switchModdedBadge}
						cache={switchPickerCache}
						onPick={addSwitch}
						onCancel={close}
					/>
				{/if}
			{/snippet}
		</PickerToggle>
	</div>

	<div class="flex flex-col gap-1.5">
		<span class="field-label">Keycap kits</span>
		<BuildEntryList
			bind:entries={keycapKitEntries}
			staleKeys={staleRefs?.kitKeys}
			onRemoved={() => keycapKitToggle?.focus()}
		/>
		<PickerToggle
			bind:this={keycapKitToggle}
			label="+ Add keycap kit"
			closeLabel={kitPickerSet ? null : 'Done'}
		>
			{#snippet children(close)}
				{#if kitPickerSet}
					{@const set = kitPickerSet}
					<KeycapKitPicker
						{set}
						userId={userContext.userId}
						kits={keycapKitEntries}
						artisans={artisanEntries}
						onAdd={(kitIds, artisans) => addFromKitPicker(set, kitIds, artisans)}
						onCancel={() => {
							kitPickerSet = null;
							close();
						}}
					/>
				{:else}
					<ItemPicker
						userId={userContext.userId}
						fetchPage={(userId, request) => keycapSetsApi.listKeycapSets({ userId, ...request })}
						itemKey={(set) => set.id}
						getLabel={(set) => set.name}
						getSublabel={(set) => set.brand}
						getImageUrl={primaryKitImageUrl}
						placeholder="Search keycap sets…"
						isDelivered={hasDeliveredKit}
						cache={keycapSetPickerCache}
						onPick={(set) => (kitPickerSet = set)}
						onCancel={close}
					/>
				{/if}
			{/snippet}
		</PickerToggle>
	</div>

	<div class="flex flex-col gap-1.5">
		<span class="field-label">Artisans</span>
		<BuildEntryList
			bind:entries={artisanEntries}
			staleKeys={staleRefs?.artisanIds}
			onRemoved={() => artisanToggle?.focus()}
		/>
		<PickerToggle bind:this={artisanToggle} label="+ Add artisan">
			{#snippet children(close)}
				<ItemPicker
					userId={userContext.userId}
					fetchPage={(userId, request) => artisansApi.listArtisans({ userId, ...request })}
					itemKey={(artisan) => artisan.id}
					getLabel={(artisan) => artisan.name}
					getSublabel={artisanByline}
					getImageUrl={(artisan) => shownUrl(artisan.image)}
					labelBadge={artisanAvailableBadge}
					placeholder="Search artisans…"
					isDelivered={(artisan) => isDelivered(artisan.purchase)}
					cache={artisanPickerCache}
					onPick={(artisan) => {
						addArtisans([artisan]);
						close();
					}}
					onCancel={close}
				/>
			{/snippet}
		</PickerToggle>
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
</FormShell>
