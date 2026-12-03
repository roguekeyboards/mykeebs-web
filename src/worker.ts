import {
	ArtisansApi,
	BuildsApi,
	Configuration,
	DeskmatsApi,
	EcPartsApi,
	KeyboardsApi,
	KeycapSetsApi,
	ProfilesApi,
	SwitchesApi
} from '@roguekeyboards/mykeebs-api-client';
import { linkPreview, withPreview, type PreviewApis } from '#lib/link-preview.js';

export type Env = {
	ASSETS: { fetch: (request: Request | URL) => Promise<Response> };
	PUBLIC_MYKEEBS_API_BASE_PATH: string;
};

const API_TIMEOUT_MS = 2000;

export function previewApis(basePath: string): PreviewApis {
	const configuration = new Configuration({
		basePath,
		fetchApi: (input, init) => fetch(input, init)
	});
	return {
		profiles: new ProfilesApi(configuration),
		builds: new BuildsApi(configuration),
		keyboards: new KeyboardsApi(configuration),
		switches: new SwitchesApi(configuration),
		ecParts: new EcPartsApi(configuration),
		keycapSets: new KeycapSetsApi(configuration),
		artisans: new ArtisansApi(configuration),
		deskmats: new DeskmatsApi(configuration)
	};
}

export async function handle(
	request: Request,
	env: Env,
	apis: PreviewApis = previewApis(env.PUBLIC_MYKEEBS_API_BASE_PATH)
): Promise<Response> {
	const url = new URL(request.url);
	// Crawlers don't send Sec-Fetch-Mode: navigate, so the SPA fallback can't be relied on.
	const shell = await env.ASSETS.fetch(new URL('/', url));
	if (request.method !== 'GET' || !shell.ok) return shell;

	const preview = await linkPreview(url, apis, {
		signal: AbortSignal.timeout(API_TIMEOUT_MS)
	}).catch(() => null);
	if (!preview) return shell;

	const headers = new Headers(shell.headers);
	headers.delete('content-length');
	headers.delete('etag');
	return new Response(withPreview(await shell.text(), preview, url), {
		status: shell.status,
		headers
	});
}

export default { fetch: (request: Request, env: Env) => handle(request, env) };
