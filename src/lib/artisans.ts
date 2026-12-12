import type { Artisan } from '@roguekeyboards/mykeebs-api-client';

export function artisanSpecs(artisan: Artisan): string[] {
	return [artisan.colorway, artisan.size, artisan.profile, artisan.row, artisan.material].filter(
		(spec): spec is string => Boolean(spec)
	);
}

export function artisanByline(artisan: { maker: string; colorway?: string }): string {
	return [artisan.maker, artisan.colorway].filter(Boolean).join(' · ');
}
