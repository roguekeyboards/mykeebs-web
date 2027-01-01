import {
	ECPartType,
	type ArtisansApi,
	type Build,
	type BuildsApi,
	type DeskmatsApi,
	type EcPartsApi,
	type KeyboardsApi,
	type KeycapSetsApi,
	type ProfilesApi,
	type SwitchesApi
} from '@roguekeyboards/mykeebs-api-client';
import { newestFirst } from '#lib/build-groups.js';
import { primaryImageUrl, shownUrl } from '#lib/image-moderation.js';
import { primaryKitImageUrl } from '#lib/keycap-set.js';
import { formatDate } from '#lib/format.js';
import { pageTitle } from '#lib/page-title.js';

export type LinkPreview = { title: string; description: string; image?: string };

export type PreviewApis = {
	profiles: Pick<ProfilesApi, 'getProfile'>;
	builds: Pick<BuildsApi, 'getBuild' | 'listBuilds'>;
	keyboards: Pick<KeyboardsApi, 'getKeyboard'>;
	switches: Pick<SwitchesApi, 'getSwitch'>;
	ecParts: Pick<EcPartsApi, 'getECPart'>;
	keycapSets: Pick<KeycapSetsApi, 'getKeycapSet'>;
	artisans: Pick<ArtisansApi, 'getArtisan'>;
	deskmats: Pick<DeskmatsApi, 'getDeskmat'>;
};

type Item = { title: string; description?: string; image?: string };
type Owner = { userId: string; handle: string };
type Section = {
	label: string;
	kind: string;
	get: (apis: PreviewApis, userId: string, id: string, init: RequestInit) => Promise<Item>;
};

const DESCRIPTION_LIMIT = 200;

const SECTIONS: Record<string, Section> = {
	builds: {
		label: 'Builds',
		kind: 'Build',
		get: async (apis, userId, buildId, init) => {
			const build = await apis.builds.getBuild({ userId, buildId }, init);
			const parts = [
				...(build.switches ?? []).map(({ _switch }) => `${_switch.brand} ${_switch.name}`),
				...ecPartsSummary(build.ecParts ?? []),
				...(build.keycapSets ?? []).map((set) => `${set.brand} ${set.name}`),
				...(build.artisans ?? []).map((artisan) => `${artisan.maker} ${artisan.name}`)
			];
			const built = formatDate(build.buildDate);
			if (built) parts.push(`Built ${built}`);
			return {
				title: `${build.keyboard.brand} ${build.keyboard.name} build`,
				description: parts.join(' · ') || build.notes,
				image: primaryImageUrl(build.images)
			};
		}
	},
	keyboards: {
		label: 'Keyboards',
		kind: 'Keyboard',
		get: async (apis, userId, keyboardId, init) =>
			named(await apis.keyboards.getKeyboard({ userId, keyboardId }, init), (k) =>
				primaryImageUrl(k.images)
			)
	},
	switches: {
		label: 'Switches',
		kind: 'Switch',
		get: async (apis, userId, switchId, init) =>
			named(await apis.switches.getSwitch({ userId, switchId }, init), (s) => shownUrl(s.image))
	},
	'ec-parts': {
		label: 'EC parts',
		kind: 'EC part',
		get: async (apis, userId, ecPartId, init) =>
			named(await apis.ecParts.getECPart({ userId, ecPartId }, init), (p) => shownUrl(p.image))
	},
	'keycap-sets': {
		label: 'Keycap sets',
		kind: 'Keycap set',
		get: async (apis, userId, keycapSetId, init) =>
			named(await apis.keycapSets.getKeycapSet({ userId, keycapSetId }, init), primaryKitImageUrl)
	},
	artisans: {
		label: 'Artisans',
		kind: 'Artisan',
		get: async (apis, userId, artisanId, init) => {
			const artisan = await apis.artisans.getArtisan({ userId, artisanId }, init);
			return {
				title: `${artisan.maker} ${artisan.name}`,
				description: artisan.notes,
				image: shownUrl(artisan.image)
			};
		}
	},
	deskmats: {
		label: 'Deskmats',
		kind: 'Deskmat',
		get: async (apis, userId, deskmatId, init) =>
			named(await apis.deskmats.getDeskmat({ userId, deskmatId }, init), (d) =>
				primaryImageUrl(d.images)
			)
	}
};

function ecPartsSummary(entries: NonNullable<Build['ecParts']>): string[] {
	const parts = entries.map(({ ecPart }) => ecPart);
	const domes = parts.filter((part) => part.partType === ECPartType.Domes);
	if (domes.length > 0) return domes.map((part) => `${part.brand} ${part.name}`);
	const brands = [...new Set(parts.map((part) => part.brand))];
	return brands.length > 0 ? [`${brands.join(' / ')} EC parts`] : [];
}

function named<T extends { brand: string; name: string; notes?: string }>(
	item: T,
	image: (item: T) => string | undefined
): Item {
	return { title: `${item.brand} ${item.name}`, description: item.notes, image: image(item) };
}

function summary(text: string): string {
	const flat = text.replace(/\s+/g, ' ').trim();
	if (flat.length <= DESCRIPTION_LIMIT) return flat;
	const cut = flat.slice(0, DESCRIPTION_LIMIT - 1);
	const lastSpace = cut.lastIndexOf(' ');
	return `${(lastSpace > DESCRIPTION_LIMIT / 2 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

// Each step falls back to the broader card, so a private or missing item still previews its
// owner's page rather than nothing.
export async function linkPreview(
	url: URL,
	apis: PreviewApis,
	init: RequestInit = {}
): Promise<LinkPreview | null> {
	const [, root, username, sectionSlug, keyboardId, ...rest] = url.pathname
		.replace(/\/$/, '')
		.split('/')
		.map(decodeURIComponent);
	if (root !== 'u' || !username || rest.length > 0) return null;
	const section = sectionSlug === undefined ? undefined : SECTIONS[sectionSlug];
	if (sectionSlug !== undefined && !section) return null;
	if (keyboardId !== undefined && sectionSlug !== 'builds') return null;

	const profile = await apis.profiles.getProfile({ identifier: username }, init).catch(() => null);
	if (!profile) return null;
	const owner: Owner = { userId: profile.userId, handle: `@${profile.username}` };
	const profileCard: LinkPreview = {
		title: section ? `${section.label} · ${owner.handle}` : owner.handle,
		description: summary(profile.bio || 'Keyboard collection on mykeebs'),
		image: shownUrl(profile.avatar)
	};
	if (!section) return profileCard;

	const openId = url.searchParams.get('open');
	if (openId) {
		const item = await section.get(apis, owner.userId, openId, init).catch(() => null);
		if (item) {
			return {
				title: item.title,
				description: summary(item.description || `${section.kind} in ${owner.handle}'s collection`),
				image: item.image ?? profileCard.image
			};
		}
	}
	if (keyboardId !== undefined) {
		return (await keyboardBuildsCard(apis, owner, keyboardId, init)) ?? profileCard;
	}
	return profileCard;
}

async function keyboardBuildsCard(
	apis: PreviewApis,
	owner: Owner,
	keyboardId: string,
	init: RequestInit
): Promise<LinkPreview | null> {
	const [keyboard, page] = await Promise.all([
		apis.keyboards.getKeyboard({ userId: owner.userId, keyboardId }, init).catch(() => null),
		apis.builds.listBuilds({ userId: owner.userId, keyboardId, limit: 100 }, init).catch(() => null)
	]);
	const builds = [...(page?.items ?? [])].sort(newestFirst);
	const shownKeyboard = keyboard ?? builds[0]?.keyboard;
	if (!shownKeyboard) return null;
	const count = builds.length === 1 ? '1 build' : `${builds.length} builds`;
	return {
		title: `${shownKeyboard.brand} ${shownKeyboard.name} builds`,
		description: `${count} by ${owner.handle}`,
		image:
			builds.map((build) => primaryImageUrl(build.images)).find((url) => url !== undefined) ??
			primaryImageUrl(keyboard?.images)
	};
}

function escapeAttribute(value: string): string {
	return value
		.replaceAll('&', '&amp;')
		.replaceAll('"', '&quot;')
		.replaceAll('<', '&lt;')
		.replaceAll('>', '&gt;');
}

export function withPreview(html: string, preview: LinkPreview, url: URL): string {
	const meta = (attribute: 'property' | 'name', key: string, content: string) =>
		`<meta ${attribute}="${key}" content="${escapeAttribute(content)}" />`;
	const tags = [
		`<title>${escapeAttribute(pageTitle(preview.title))}</title>`,
		meta('name', 'description', preview.description),
		meta('property', 'og:type', 'website'),
		meta('property', 'og:site_name', 'mykeebs'),
		meta('property', 'og:url', url.href),
		meta('property', 'og:title', preview.title),
		meta('property', 'og:description', preview.description),
		...(preview.image ? [meta('property', 'og:image', preview.image)] : []),
		meta('name', 'twitter:card', preview.image ? 'summary_large_image' : 'summary')
	];
	return html.replace('</head>', () => `${tags.join('')}</head>`);
}
