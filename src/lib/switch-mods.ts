import type { SwitchMods } from '@roguekeyboards/mykeebs-api-client';

export type ModsDraft = {
	filmBrand: string;
	filmMaterial: string;
	filmThickness?: number | null;
	stemName: string;
	stemMaterial: string;
	stemLube: string;
	springName: string;
	springMaterial: string;
	springLength?: number | null;
	springActuation?: number | null;
	springBottomOut?: number | null;
	springLube: string;
};

export function modsDraft(mods?: SwitchMods): ModsDraft {
	return {
		filmBrand: mods?.film?.brand ?? '',
		filmMaterial: mods?.film?.material ?? '',
		filmThickness: mods?.film?.thickness,
		stemName: mods?.stem?.name ?? '',
		stemMaterial: mods?.stem?.material ?? '',
		stemLube: mods?.stem?.lube ?? '',
		springName: mods?.spring?.name ?? '',
		springMaterial: mods?.spring?.material ?? '',
		springLength: mods?.spring?.length,
		springActuation: mods?.spring?.actuation,
		springBottomOut: mods?.spring?.bottomOut,
		springLube: mods?.spring?.lube ?? ''
	};
}

const text = (value: string) => value.trim() || undefined;
const num = (value: number | null | undefined) => (value == null ? undefined : value);

function withoutEmpty<T extends object>(record: T): T | undefined {
	return Object.values(record).some((value) => value !== undefined) ? record : undefined;
}

export function modsFromDraft(draft: ModsDraft): SwitchMods | undefined {
	const film = withoutEmpty({
		brand: text(draft.filmBrand),
		material: text(draft.filmMaterial),
		thickness: num(draft.filmThickness)
	});
	const stem = withoutEmpty({
		name: text(draft.stemName),
		material: text(draft.stemMaterial),
		lube: text(draft.stemLube)
	});
	const spring = withoutEmpty({
		name: text(draft.springName),
		material: text(draft.springMaterial),
		length: num(draft.springLength),
		actuation: num(draft.springActuation),
		bottomOut: num(draft.springBottomOut),
		lube: text(draft.springLube)
	});
	return withoutEmpty({ film, stem, spring });
}

export function isModded(mods: SwitchMods | undefined): boolean {
	return mods != null && modsFromDraft(modsDraft(mods)) !== undefined;
}

const words = (...parts: (string | undefined)[]) => parts.filter(Boolean).join(' ');
const grams = (value: number | undefined) => (value == null ? undefined : `${value}g`);
const mm = (value: number | undefined) => (value == null ? undefined : `${value}mm`);

// e.g. "Lubed 205g0, Deskeys PC 0.125mm film, TX 63.5g/68g spring"
export function modsSummary(mods: SwitchMods | undefined): string | undefined {
	const { film, stem, spring } = mods ?? {};
	const lubes =
		stem?.lube && stem.lube === spring?.lube
			? [`Lubed ${stem.lube}`]
			: [stem?.lube && `Stem lubed ${stem.lube}`, spring?.lube && `Spring lubed ${spring.lube}`];
	const filmText = words(film?.brand, film?.material, mm(film?.thickness));
	const stemText = words(stem?.name, stem?.material);
	const force = [grams(spring?.actuation), grams(spring?.bottomOut)].filter(Boolean).join('/');
	const springText = words(spring?.name, spring?.material, force || undefined, mm(spring?.length));
	const parts = [
		...lubes,
		filmText && `${filmText} film`,
		stemText && `${stemText} stem`,
		springText && `${springText} spring`
	].filter((part): part is string => Boolean(part));
	return parts.length ? parts.join(', ') : undefined;
}

const anySet = (group: object | undefined) =>
	group != null && Object.values(group).some((value) => value != null && value !== '');

export function modSearchValues(mods: SwitchMods | undefined): string[] {
	const { film, stem, spring } = mods ?? {};
	return [
		anySet(film) ? 'film' : undefined,
		anySet(stem) ? 'stem' : undefined,
		anySet(spring) ? 'spring' : undefined,
		stem?.lube || spring?.lube ? 'lube' : undefined,
		film?.brand,
		film?.material,
		mm(film?.thickness),
		stem?.name,
		stem?.material,
		stem?.lube,
		spring?.name,
		spring?.material,
		mm(spring?.length),
		grams(spring?.actuation),
		grams(spring?.bottomOut),
		spring?.lube
	].filter((value): value is string => value != null);
}
