import {
	Configuration,
	ArtisansApi,
	BuildsApi,
	DeskmatsApi,
	EcPartsApi,
	KeyboardsApi,
	KeycapSetsApi,
	LookupsApi,
	ProfilesApi,
	SwitchesApi
} from '@roguekeyboards/mykeebs-api-client';
import { PUBLIC_MYKEEBS_API_BASE_PATH } from '$app/env/public';
import { getAccessToken } from '#lib/auth/auth.svelte.js';
import { retryWhenThrottled } from '#lib/api/throttle.js';

const configuration = new Configuration({
	basePath: PUBLIC_MYKEEBS_API_BASE_PATH,
	accessToken: getAccessToken,
	middleware: [retryWhenThrottled()]
});

export const artisansApi = new ArtisansApi(configuration);
export const buildsApi = new BuildsApi(configuration);
export const deskmatsApi = new DeskmatsApi(configuration);
export const ecPartsApi = new EcPartsApi(configuration);
export const keyboardsApi = new KeyboardsApi(configuration);
export const keycapSetsApi = new KeycapSetsApi(configuration);
export const lookupsApi = new LookupsApi(configuration);
export const profilesApi = new ProfilesApi(configuration);
export const switchesApi = new SwitchesApi(configuration);
