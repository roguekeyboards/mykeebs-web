import type {
	Artisan,
	Build,
	BuildInput,
	ECPart,
	Keyboard,
	KeycapSet,
	Switch,
	Visibility
} from '@roguekeyboards/mykeebs-api-client';
import { artisanByline } from '#lib/artisans.js';
import { kitKey } from '#lib/build-refs.js';
import { primaryImageUrl, shownUrl } from '#lib/image-moderation.js';
import { isModded, modsSummary } from '#lib/switch-mods.js';

export const EC = 'EC';

export type BuildEntry = {
	key: string;
	label: string;
	sublabel?: string;
	imageUrl?: string;
	modded?: boolean;
	modsSummary?: string;
};
export type CountedEntry = BuildEntry & { count: number };
export type KitEntry = BuildEntry & { keycapSetId: string; kitId: string };

const partLabel = (part: { name: string; brand: string }) => `${part.name} (${part.brand})`;

export function switchEntry(sw: Switch): CountedEntry {
	return {
		key: sw.id,
		count: 1,
		label: partLabel(sw),
		imageUrl: shownUrl(sw.image),
		modded: isModded(sw.mods),
		modsSummary: modsSummary(sw.mods)
	};
}

export function ecPartEntry(part: ECPart): CountedEntry {
	return { key: part.id, count: 1, label: partLabel(part), imageUrl: shownUrl(part.image) };
}

export function kitEntry(
	set: { id: string; name: string },
	kit: { kitId: string; name: string },
	imageUrl: string | undefined
): KitEntry {
	return {
		key: kitKey(set.id, kit.kitId),
		keycapSetId: set.id,
		kitId: kit.kitId,
		label: `${set.name} — ${kit.name}`,
		imageUrl
	};
}

export function artisanEntry(
	artisan: Pick<Artisan, 'id' | 'name' | 'maker' | 'colorway'>,
	imageUrl: string | undefined
): BuildEntry {
	return { key: artisan.id, label: artisan.name, sublabel: artisanByline(artisan), imageUrl };
}

export type BuildPrefill = Pick<Build, 'keyboard'> &
	Partial<Pick<Build, 'buildType' | 'pcb' | 'stabs'>>;

export function nextBuildPrefill(keyboard: Keyboard, previous: Build | undefined): BuildPrefill {
	return {
		keyboard: {
			id: keyboard.id,
			brand: keyboard.brand,
			name: keyboard.name,
			imageUrl: primaryImageUrl(keyboard.images)
		},
		buildType: previous?.buildType,
		pcb: previous?.pcb,
		stabs: previous?.stabs
	};
}

export function buildEntries(build: Partial<Build> | undefined) {
	return {
		switches: (build?.switches ?? []).map(({ _switch, count }): CountedEntry => ({
			key: _switch.id,
			count,
			label: partLabel(_switch),
			imageUrl: _switch.imageUrl,
			modded: _switch.modded
		})),
		ecParts: (build?.ecParts ?? []).map(({ ecPart, count }): CountedEntry => ({
			key: ecPart.id,
			count,
			label: partLabel(ecPart),
			imageUrl: ecPart.imageUrl
		})),
		kits: (build?.keycapSets ?? []).flatMap((set) =>
			set.kits.map((kit) => kitEntry(set, kit, kit.imageUrl))
		),
		artisans: (build?.artisans ?? []).map((artisan) => artisanEntry(artisan, artisan.imageUrl))
	};
}

export function withCounted(entries: CountedEntry[], added: CountedEntry): CountedEntry[] {
	return entries.some((entry) => entry.key === added.key)
		? entries.map((entry) =>
				entry.key === added.key ? { ...entry, count: (entry.count ?? 0) + 1 } : entry
			)
		: [...entries, added];
}

export function withNew<E extends BuildEntry>(entries: E[], added: E[]): E[] {
	const fresh = added.filter((entry) => !entries.some((existing) => existing.key === entry.key));
	return fresh.length > 0 ? [...entries, ...fresh] : entries;
}

export function kitEntriesFor(
	set: KeycapSet,
	kitIds: ReadonlySet<string>,
	entries: KitEntry[]
): KitEntry[] {
	return withNew(
		entries,
		(set.kits ?? [])
			.filter((kit) => kitIds.has(kit.kitId))
			.map((kit) => kitEntry(set, kit, shownUrl(kit.image)))
	);
}

export type BuildDraft = {
	keyboardId: string | undefined;
	buildType: string;
	plate: string;
	pcb: string;
	caseMountType: string;
	durometer: string;
	stabsName: string;
	stabsMountType: string;
	stabsPrice: number | undefined;
	foam: boolean;
	buildDate: string;
	notes: string;
	visibility: Visibility;
	switches: CountedEntry[];
	ecParts: CountedEntry[];
	kits: KitEntry[];
	artisans: BuildEntry[];
};

const counted = (draft: BuildDraft) => (draft.buildType === EC ? draft.ecParts : draft.switches);

export const invalidCount = (entry: CountedEntry) => entry.count == null || entry.count < 1;

export function buildDraftError(draft: BuildDraft): string | null {
	if (!draft.keyboardId) return 'A keyboard is required.';
	if (counted(draft).some(invalidCount)) {
		return draft.buildType === EC
			? 'Every EC part needs a count of at least 1.'
			: 'Every switch needs a count of at least 1.';
	}
	return null;
}

const nonEmpty = <T>(items: T[]) => (items.length > 0 ? items : undefined);

export function buildInput(draft: BuildDraft & { keyboardId: string }): BuildInput {
	const isEC = draft.buildType === EC;
	const caseMountType = draft.caseMountType.trim();
	const durometer = draft.durometer.trim();
	const stabsName = draft.stabsName.trim();
	const stabsMountType = draft.stabsMountType.trim();
	const buildDate = draft.buildDate.trim();

	return {
		keyboard: draft.keyboardId,
		buildType: draft.buildType,
		plate: draft.plate || undefined,
		pcb: draft.pcb || undefined,
		caseMountType:
			caseMountType || durometer
				? { type: caseMountType || undefined, durometer: durometer || undefined }
				: undefined,
		stabs:
			stabsName || stabsMountType || draft.stabsPrice != null
				? {
						name: stabsName || undefined,
						mountType: stabsMountType || undefined,
						price: draft.stabsPrice
					}
				: undefined,
		foam: draft.foam || undefined,
		switches: isEC
			? undefined
			: nonEmpty(draft.switches.map((e) => ({ _switch: e.key, count: e.count }))),
		ecParts: isEC
			? nonEmpty(draft.ecParts.map((e) => ({ ecPart: e.key, count: e.count })))
			: undefined,
		keycapKits: nonEmpty(draft.kits.map((e) => ({ keycapSet: e.keycapSetId, kit: e.kitId }))),
		artisans: draft.artisans.length > 0 ? new Set(draft.artisans.map((e) => e.key)) : undefined,
		buildDate: buildDate ? new Date(buildDate) : undefined,
		notes: draft.notes.trim() || undefined,
		visibility: draft.visibility
	};
}

export function draftSnapshot(draft: BuildDraft): unknown {
	const { switches, ecParts, kits, artisans, ...fields } = draft;
	return [
		fields,
		switches.map((e) => `${e.key}:${e.count}`).sort(),
		ecParts.map((e) => `${e.key}:${e.count}`).sort(),
		kits.map((e) => e.key).sort(),
		artisans.map((e) => e.key).sort()
	];
}
