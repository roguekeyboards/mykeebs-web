import type { Tally } from '#lib/collection-stats.js';

export type ProfileSection = {
	route:
		| '/u/[username]'
		| '/u/[username]/keyboards'
		| '/u/[username]/switches'
		| '/u/[username]/ec-parts'
		| '/u/[username]/keycap-sets'
		| '/u/[username]/artisans'
		| '/u/[username]/deskmats'
		| '/u/[username]/builds'
		| '/u/[username]/orders';
	label: string;
	stat?: keyof Tally;
	ownerOnly?: boolean;
};

export const PROFILE_SECTIONS: readonly ProfileSection[] = [
	{ route: '/u/[username]', label: 'Overview' },
	{ route: '/u/[username]/keyboards', label: 'Keyboards', stat: 'keyboards' },
	{ route: '/u/[username]/switches', label: 'Switches', stat: 'switches' },
	{ route: '/u/[username]/ec-parts', label: 'EC Parts', stat: 'ecParts' },
	{ route: '/u/[username]/keycap-sets', label: 'Keycap Sets', stat: 'keycapSets' },
	{ route: '/u/[username]/artisans', label: 'Artisans', stat: 'artisans' },
	{ route: '/u/[username]/deskmats', label: 'Deskmats', stat: 'deskmats' },
	{ route: '/u/[username]/builds', label: 'Builds', stat: 'builds' },
	{ route: '/u/[username]/orders', label: 'Orders', ownerOnly: true }
];

export function profileSections(isOwnProfile: boolean): ProfileSection[] {
	return PROFILE_SECTIONS.filter((section) => isOwnProfile || !section.ownerOnly);
}
