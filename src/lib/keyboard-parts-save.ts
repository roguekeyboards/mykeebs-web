import type {
	Build,
	Keyboard,
	KeyboardPCB,
	KeyboardPCBInput,
	KeyboardPlate,
	KeyboardPlateInput,
	KeyboardsApi
} from '@roguekeyboards/mykeebs-api-client';
import { blockingBuildIdsFromError, blockingBuildLabels } from '#lib/delete-blocked.js';
import {
	pcbDraft,
	pcbInput,
	pcbLabel,
	plateDraft,
	plateInput,
	plateLabel,
	type KeyboardParts,
	type PcbDraft,
	type PlateDraft
} from '#lib/keyboard-parts.js';

export type PartsApi = Pick<
	KeyboardsApi,
	| 'createKeyboardPlate'
	| 'updateKeyboardPlate'
	| 'deleteKeyboardPlate'
	| 'createKeyboardPCB'
	| 'updateKeyboardPCB'
	| 'deleteKeyboardPCB'
>;

export type BlockedRemoval = { part: string; buildIds: string[] };

type Saved = Pick<Keyboard, 'id' | 'plates' | 'pcbs'>;

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

type Ids = { userId: string; keyboardId: string };

type PartKind<Part extends { id: string }, Draft extends { id?: string }, Input> = {
	saved: (keyboard: Saved) => Part[] | undefined;
	drafts: (parts: KeyboardParts) => Draft[];
	describe: (part: Part) => string;
	draft: (part: Part) => Draft;
	input: (draft: Draft) => Input;
	create: (api: PartsApi, ids: Ids, input: Input) => Promise<{ id: string }>;
	update: (api: PartsApi, ids: Ids, partId: string, input: Input) => Promise<unknown>;
	delete: (api: PartsApi, ids: Ids, partId: string) => Promise<unknown>;
};

const plates: PartKind<KeyboardPlate, PlateDraft, KeyboardPlateInput> = {
	saved: (keyboard) => keyboard.plates,
	drafts: (parts) => parts.plates,
	describe: (plate) => `the ${plateLabel(plate)} plate`,
	draft: plateDraft,
	input: plateInput,
	create: (api, ids, keyboardPlateInput) => api.createKeyboardPlate({ ...ids, keyboardPlateInput }),
	update: (api, ids, plateId, keyboardPlateInput) =>
		api.updateKeyboardPlate({ ...ids, plateId, keyboardPlateInput }),
	delete: (api, ids, plateId) => api.deleteKeyboardPlate({ ...ids, plateId })
};

const pcbs: PartKind<KeyboardPCB, PcbDraft, KeyboardPCBInput> = {
	saved: (keyboard) => keyboard.pcbs,
	drafts: (parts) => parts.pcbs,
	describe: (pcb) => {
		const label = pcbLabel(pcb);
		return label === 'PCB' ? 'the PCB' : `the ${label} PCB`;
	},
	draft: pcbDraft,
	input: pcbInput,
	create: (api, ids, keyboardPCBInput) => api.createKeyboardPCB({ ...ids, keyboardPCBInput }),
	update: (api, ids, pcbId, keyboardPCBInput) =>
		api.updateKeyboardPCB({ ...ids, pcbId, keyboardPCBInput }),
	delete: (api, ids, pcbId) => api.deleteKeyboardPCB({ ...ids, pcbId })
};

export async function removeParts(
	api: PartsApi,
	userId: string,
	saved: Saved,
	parts: KeyboardParts
): Promise<BlockedRemoval[]> {
	const ids = { userId, keyboardId: saved.id };
	const blocked: BlockedRemoval[] = [];
	const removeDropped = async <P extends { id: string }, D extends { id?: string }, I>(
		kind: PartKind<P, D, I>
	) => {
		const kept = new Set(kind.drafts(parts).map((draft) => draft.id));
		for (const part of kind.saved(saved) ?? []) {
			if (kept.has(part.id)) continue;
			try {
				await kind.delete(api, ids, part.id);
			} catch (err) {
				const buildIds = await blockingBuildIdsFromError(err);
				if (!buildIds) throw err;
				blocked.push({ part: kind.describe(part), buildIds });
			}
		}
	};
	await removeDropped(plates);
	await removeDropped(pcbs);
	return blocked;
}

// Records each new part's id on its draft as soon as it exists, so saving
// again after a failure updates it rather than adding it twice.
export async function saveParts(
	api: PartsApi,
	userId: string,
	saved: Saved,
	parts: KeyboardParts
): Promise<void> {
	const ids = { userId, keyboardId: saved.id };
	const saveAll = async <P extends { id: string }, D extends { id?: string }, I>(
		kind: PartKind<P, D, I>
	) => {
		const before = new Map(kind.saved(saved)?.map((part) => [part.id, part]));
		for (const draft of kind.drafts(parts)) {
			const input = kind.input(draft);
			if (!draft.id) {
				draft.id = (await kind.create(api, ids, input)).id;
				continue;
			}
			const previous = before.get(draft.id);
			if (previous && same(kind.input(kind.draft(previous)), input)) continue;
			await kind.update(api, ids, draft.id, input);
		}
	};
	await saveAll(plates);
	await saveAll(pcbs);
}

export async function blockedRemovalMessage(
	blocked: BlockedRemoval[],
	getBuild: (buildId: string) => Promise<Build>
): Promise<string> {
	const sentences = await Promise.all(
		blocked.map(async ({ part, buildIds }) => {
			const builds = await blockingBuildLabels(buildIds, getBuild);
			const users = builds.length > 0 ? builds.join(', ') : 'a build';
			return `Can't remove ${part}: it's used by ${users}.`;
		})
	);
	return [...sentences, 'Change those builds first, or keep the part.'].join(' ');
}
