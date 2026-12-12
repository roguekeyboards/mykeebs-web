import type {
	KeyboardPCB,
	KeyboardPCBInput,
	KeyboardPlate,
	KeyboardPlateInput
} from '@roguekeyboards/mykeebs-api-client';
import { purchaseDraft, purchaseInput, type PurchaseDraft } from '#lib/purchases.js';

export type PlateDraft = {
	key: string;
	id?: string;
	material: string;
	color: string;
	thickness: number | undefined;
	purchaseOpen: boolean;
	purchase: PurchaseDraft;
};

export type PcbDraft = {
	key: string;
	id?: string;
	thickness: number | undefined;
	firmware: string;
	assembly: string;
	connectivity: string;
	purchaseOpen: boolean;
	purchase: PurchaseDraft;
};

export type KeyboardParts = { plates: PlateDraft[]; pcbs: PcbDraft[] };

let nextKey = 0;
const newKey = () => `new-${nextKey++}`;

export function plateDraft(plate?: KeyboardPlate): PlateDraft {
	return {
		key: plate?.id ?? newKey(),
		id: plate?.id,
		material: plate?.material ?? '',
		color: plate?.color ?? '',
		thickness: plate?.thickness,
		purchaseOpen: Boolean(plate?.purchase),
		purchase: purchaseDraft(plate?.purchase)
	};
}

export function plateInput(draft: PlateDraft): KeyboardPlateInput {
	return {
		material: draft.material.trim(),
		color: draft.color.trim() || undefined,
		thickness: draft.thickness ?? undefined,
		purchase: purchaseInput(draft.purchase)
	};
}

export function pcbDraft(pcb?: KeyboardPCB): PcbDraft {
	return {
		key: pcb?.id ?? newKey(),
		id: pcb?.id,
		thickness: pcb?.thickness,
		firmware: pcb?.firmware ?? '',
		assembly: pcb?.assembly ?? '',
		connectivity: pcb?.connectivity ?? '',
		purchaseOpen: Boolean(pcb?.purchase),
		purchase: purchaseDraft(pcb?.purchase)
	};
}

export function pcbInput(draft: PcbDraft): KeyboardPCBInput {
	return {
		thickness: draft.thickness ?? undefined,
		firmware: draft.firmware.trim() || undefined,
		assembly: draft.assembly.trim() || undefined,
		connectivity: draft.connectivity.trim() || undefined,
		purchase: purchaseInput(draft.purchase)
	};
}

const mm = (thickness: number | undefined) => (thickness != null ? `${thickness}mm` : undefined);

export function plateLabel(plate: {
	material: string;
	color?: string;
	thickness?: number;
}): string {
	return [plate.material, plate.color, mm(plate.thickness)].filter(Boolean).join(' · ');
}

export function pcbLabel(pcb: {
	thickness?: number;
	firmware?: string;
	assembly?: string;
	connectivity?: string;
}): string {
	return (
		[pcb.assembly, pcb.firmware, pcb.connectivity, mm(pcb.thickness)].filter(Boolean).join(' · ') ||
		'PCB'
	);
}
