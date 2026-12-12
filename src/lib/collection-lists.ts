import type {
	Artisan,
	Deskmat,
	ECPart,
	Keyboard,
	KeycapSet,
	Switch
} from '@roguekeyboards/mykeebs-api-client';
import {
	artisansApi,
	deskmatsApi,
	ecPartsApi,
	keyboardsApi,
	keycapSetsApi,
	switchesApi
} from '#lib/api/client.js';
import { fetchAllPages } from '#lib/pagination.js';

export type CollectionLists = {
	keyboards: Keyboard[];
	switches: Switch[];
	ecParts: ECPart[];
	keycapSets: KeycapSet[];
	artisans: Artisan[];
	deskmats: Deskmat[];
};

export const COLLECTION_KEYS = [
	'keyboards',
	'switches',
	'ecParts',
	'keycapSets',
	'artisans',
	'deskmats'
] as const satisfies readonly (keyof CollectionLists)[];

// mykeebs-api scopes these to what the viewer may see.
export async function fetchCollection(userId: string): Promise<CollectionLists> {
	const [keyboards, switches, ecParts, keycapSets, artisans, deskmats] = await Promise.all([
		fetchAllPages((request) => keyboardsApi.listKeyboards({ userId, ...request })),
		fetchAllPages((request) => switchesApi.listSwitches({ userId, ...request })),
		fetchAllPages((request) => ecPartsApi.listECParts({ userId, ...request })),
		fetchAllPages((request) => keycapSetsApi.listKeycapSets({ userId, ...request })),
		fetchAllPages((request) => artisansApi.listArtisans({ userId, ...request })),
		fetchAllPages((request) => deskmatsApi.listDeskmats({ userId, ...request }))
	]);
	return { keyboards, switches, ecParts, keycapSets, artisans, deskmats };
}
