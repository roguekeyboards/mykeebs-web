import type { Deskmat, KeycapSetRef } from '@roguekeyboards/mykeebs-api-client';

const mm = (value: number) => `${value}mm`;

export function deskmatSize(mat: Pick<Deskmat, 'widthMm' | 'heightMm'>): string | undefined {
	if (mat.widthMm != null && mat.heightMm != null) return `${mat.widthMm} × ${mat.heightMm}mm`;
	if (mat.widthMm != null) return `${mm(mat.widthMm)} wide`;
	if (mat.heightMm != null) return `${mm(mat.heightMm)} tall`;
	return undefined;
}

export function deskmatThickness(mat: Pick<Deskmat, 'thicknessMm'>): string | undefined {
	return mat.thicknessMm != null ? `${mm(mat.thicknessMm)} thick` : undefined;
}

export function deskmatSpecs(mat: Deskmat): string[] {
	return [deskmatSize(mat), deskmatThickness(mat), mat.material].filter((spec): spec is string =>
		Boolean(spec)
	);
}

export function stitchedEdgesLabel(stitched: boolean | undefined): string | undefined {
	if (stitched == null) return undefined;
	return stitched ? 'Yes' : 'No';
}

export function keycapSetLabel(set: Pick<KeycapSetRef, 'brand' | 'name'>): string {
	return `${set.brand} ${set.name}`;
}

const outside = (value: number | null | undefined, max: number) =>
	value != null && !(value > 0 && value <= max);

export function dimensionError(
	mat: Record<'widthMm' | 'heightMm' | 'thicknessMm', number | null | undefined>
): string | undefined {
	if (outside(mat.widthMm, 10000) || outside(mat.heightMm, 10000))
		return 'Width and height must be more than 0 and at most 10,000 mm.';
	if (outside(mat.thicknessMm, 100)) return 'Thickness must be more than 0 and at most 100 mm.';
	return undefined;
}
