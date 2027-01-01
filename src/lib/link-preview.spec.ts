import { describe, expect, it, vi } from 'vitest';
import {
	ECPartType,
	ImageStatus,
	Visibility,
	type Build
} from '@roguekeyboards/mykeebs-api-client';
import { linkPreview, withPreview, type PreviewApis } from './link-preview.ts';

const approved = (url: string) => ({ imageId: url, url, status: ImageStatus.Approved });
const neo65 = { id: 'kb-1', brand: 'Qwertykeys', name: 'Neo65 Cu' };

function build(id: string, buildDate: string, extra: Partial<Build> = {}): Build {
	return {
		id,
		visibility: Visibility.Public,
		keyboard: neo65,
		buildType: 'MX',
		buildDate: new Date(`${buildDate}T12:00:00Z`),
		...extra
	};
}

function apis(): PreviewApis {
	return {
		profiles: {
			getProfile: vi.fn(async () => ({
				userId: 'user-1',
				username: 'rogue.serenity',
				discoverable: true,
				bio: 'Linears and\n\nlow profiles.',
				avatar: { url: 'https://img/avatar', status: ImageStatus.Approved }
			}))
		},
		builds: {
			getBuild: vi.fn(async () =>
				build('b-1', '2026-06-30', {
					notes: 'Tape mod, lubed stabs.',
					images: [
						{ imageId: 'p', url: 'https://img/pending', status: ImageStatus.Pending },
						approved('https://img/build')
					]
				})
			),
			listBuilds: vi.fn(async () => ({
				items: [
					build('b-old', '2025-01-01', { images: [approved('https://img/old')] }),
					build('b-new', '2026-06-30', { images: [approved('https://img/new')] })
				]
			}))
		},
		keyboards: {
			getKeyboard: vi.fn(async () => ({ ...neo65, images: [approved('https://img/kb')] }))
		},
		switches: {
			getSwitch: vi.fn(async () => ({
				id: 'sw-1',
				brand: 'HMX',
				name: 'Cloud',
				type: 'Linear',
				availableQuantity: 0,
				image: approved('https://img/sw')
			}))
		},
		ecParts: { getECPart: vi.fn() },
		keycapSets: {
			getKeycapSet: vi.fn(async () => ({
				id: 'set-1',
				brand: 'GMK',
				name: 'Fremen',
				available: true,
				primaryKitId: 'base',
				kits: [
					{ kitId: 'nov', name: 'Novelties', image: approved('https://img/nov') },
					{ kitId: 'base', name: 'Base', image: approved('https://img/base') }
				]
			}))
		},
		artisans: {
			getArtisan: vi.fn(async () => ({
				id: 'art-1',
				maker: 'Jelly Key',
				name: 'Koi',
				notes: 'Hand-poured resin.',
				image: approved('https://img/koi')
			}))
		},
		deskmats: { getDeskmat: vi.fn() }
	} as unknown as PreviewApis;
}

const preview = (path: string, api = apis()) =>
	linkPreview(new URL(`https://mykeebs.info${path}`), api);

describe('linkPreview', () => {
	it('describes a profile with its bio and avatar', async () => {
		const api = apis();
		expect(await preview('/u/rogue.serenity', api)).toEqual({
			title: '@rogue.serenity',
			description: 'Linears and low profiles.',
			image: 'https://img/avatar'
		});
		expect(api.profiles.getProfile).toHaveBeenCalledWith({ identifier: 'rogue.serenity' }, {});
	});

	it('names the section of a collection page', async () => {
		expect(await preview('/u/rogue.serenity/keycap-sets/')).toMatchObject({
			title: 'Keycap sets · @rogue.serenity',
			image: 'https://img/avatar'
		});
	});

	it('describes a shared build with its date and first approved photo', async () => {
		const api = apis();
		expect(await preview('/u/rogue.serenity/builds/kb-1?open=b-1', api)).toEqual({
			title: 'Qwertykeys Neo65 Cu build',
			description: 'Built Jun 30, 2026',
			image: 'https://img/build'
		});
		expect(api.builds.getBuild).toHaveBeenCalledWith({ userId: 'user-1', buildId: 'b-1' }, {});
	});

	it('lists the parts of a build rather than its notes', async () => {
		const api = apis();
		vi.mocked(api.builds.getBuild).mockResolvedValue(
			build('b-1', '2026-06-30', {
				notes: 'Tape mod, lubed stabs.',
				switches: [
					{
						_switch: { id: 's', brand: 'HMX', name: 'Cloud', type: 'Linear', modded: false },
						count: 70
					}
				],
				keycapSets: [{ id: 'k', brand: 'GMK', name: 'Fremen', kits: [] }],
				artisans: [{ id: 'a', maker: 'Jelly Key', name: 'Koi' }]
			})
		);
		expect(await preview('/u/rogue.serenity/builds/kb-1?open=b-1', api)).toMatchObject({
			description: 'HMX Cloud · GMK Fremen · Jelly Key Koi · Built Jun 30, 2026'
		});
	});

	const ecPart = (brand: string, name: string, partType: ECPartType) => ({
		ecPart: { id: name, brand, name, partType },
		count: 60
	});

	it('names only the domes of an EC build', async () => {
		const api = apis();
		vi.mocked(api.builds.getBuild).mockResolvedValue(
			build('b-1', '2026-06-30', {
				ecParts: [
					ecPart('DynaCap', 'Black 1U Sliders', ECPartType.Sliders),
					ecPart('DynaCap', 'Medium Domes', ECPartType.Domes),
					ecPart('DynaCap', 'Nickel Springs', ECPartType.Springs)
				],
				keycapSets: [{ id: 'k', brand: 'PBTFans', name: 'G3', kits: [] }]
			})
		);
		expect(await preview('/u/rogue.serenity/builds/kb-1?open=b-1', api)).toMatchObject({
			description: 'DynaCap Medium Domes · PBTFans G3 · Built Jun 30, 2026'
		});
	});

	it('names each brand once for an EC build without domes', async () => {
		const api = apis();
		vi.mocked(api.builds.getBuild).mockResolvedValue(
			build('b-1', '2026-06-30', {
				ecParts: [
					ecPart('DynaCap', 'Black 1U Sliders', ECPartType.Sliders),
					ecPart('DynaCap', 'Black 1U Housings', ECPartType.Housings),
					ecPart('Deskeys', 'Rings', ECPartType.Rings)
				]
			})
		);
		expect(await preview('/u/rogue.serenity/builds/kb-1?open=b-1', api)).toMatchObject({
			description: 'DynaCap / Deskeys EC parts · Built Jun 30, 2026'
		});
	});

	it('uses the notes of a build with no parts or date', async () => {
		const api = apis();
		vi.mocked(api.builds.getBuild).mockResolvedValue(
			build('b-1', '2026-06-30', { buildDate: undefined, notes: 'Tape mod, lubed stabs.' })
		);
		expect(await preview('/u/rogue.serenity/builds/kb-1?open=b-1', api)).toMatchObject({
			description: 'Tape mod, lubed stabs.'
		});
	});

	it("never mentions a build's price", async () => {
		const api = apis();
		vi.mocked(api.builds.getBuild).mockResolvedValue(
			build('b-1', '2026-06-30', { totalCost: 405.45, currency: 'USD' })
		);
		const card = await preview('/u/rogue.serenity/builds/kb-1?open=b-1', api);
		expect(JSON.stringify(card)).not.toMatch(/405/);
	});

	it("describes a keyboard's builds page with the newest build's photo", async () => {
		const api = apis();
		expect(await preview('/u/rogue.serenity/builds/kb-1', api)).toEqual({
			title: 'Qwertykeys Neo65 Cu builds',
			description: '2 builds by @rogue.serenity',
			image: 'https://img/new'
		});
		expect(api.builds.listBuilds).toHaveBeenCalledWith(
			{ userId: 'user-1', keyboardId: 'kb-1', limit: 100 },
			{}
		);
	});

	it('falls back to the keyboards builds card when the shared build is gone', async () => {
		const api = apis();
		vi.mocked(api.builds.getBuild).mockRejectedValue(new Error('404'));
		expect(await preview('/u/rogue.serenity/builds/kb-1?open=gone', api)).toMatchObject({
			title: 'Qwertykeys Neo65 Cu builds'
		});
	});

	it('describes a shared item, falling back to its kind when it has no notes', async () => {
		expect(await preview('/u/rogue.serenity/switches?open=sw-1')).toEqual({
			title: 'HMX Cloud',
			description: "Switch in @rogue.serenity's collection",
			image: 'https://img/sw'
		});
	});

	it('describes a shared artisan by its maker and name, with its photo', async () => {
		expect(await preview('/u/rogue.serenity/artisans?open=art-1')).toEqual({
			title: 'Jelly Key Koi',
			description: 'Hand-poured resin.',
			image: 'https://img/koi'
		});
	});

	it("uses a keycap set's primary kit photo", async () => {
		expect(await preview('/u/rogue.serenity/keycap-sets?open=set-1')).toMatchObject({
			title: 'GMK Fremen',
			image: 'https://img/base'
		});
	});

	it('falls back to the section card when the shared item is private', async () => {
		const api = apis();
		vi.mocked(api.switches.getSwitch).mockRejectedValue(new Error('404'));
		expect(await preview('/u/rogue.serenity/switches?open=secret', api)).toMatchObject({
			title: 'Switches · @rogue.serenity'
		});
	});

	it('leaves out a photo still awaiting moderation', async () => {
		const api = apis();
		vi.mocked(api.switches.getSwitch).mockResolvedValue({
			id: 'sw-1',
			brand: 'HMX',
			name: 'Cloud',
			type: 'Linear',
			availableQuantity: 0,
			image: { url: 'https://img/pending', status: ImageStatus.Pending }
		});
		expect(await preview('/u/rogue.serenity/switches?open=sw-1', api)).toMatchObject({
			image: 'https://img/avatar'
		});
	});

	it('shortens a long description at a word', async () => {
		const api = apis();
		vi.mocked(api.builds.getBuild).mockResolvedValue(
			build('b-1', '2026-06-30', { buildDate: undefined, notes: 'word '.repeat(100) })
		);
		const card = await preview('/u/rogue.serenity/builds/kb-1?open=b-1', api);
		expect(card?.description.length).toBeLessThanOrEqual(200);
		expect(card?.description).toMatch(/word…$/);
	});

	it.each([
		'/',
		'/discover',
		'/u/',
		'/u/rogue.serenity/orders',
		'/u/rogue.serenity/keyboards/kb-1',
		'/u/rogue.serenity/builds/kb-1/extra'
	])('has nothing for %s', async (path) => {
		expect(await preview(path)).toBeNull();
	});

	it('has nothing for an unknown user', async () => {
		const api = apis();
		vi.mocked(api.profiles.getProfile).mockRejectedValue(new Error('404'));
		expect(await preview('/u/nobody', api)).toBeNull();
	});
});

describe('withPreview', () => {
	const shell = '<html><head><meta charset="utf-8" /></head><body></body></html>';
	const url = new URL('https://mykeebs.info/u/a/builds/kb?open=b');

	it('adds the title and Open Graph tags to the head', () => {
		const html = withPreview(
			shell,
			{ title: 'Neo65 build', description: 'Lubed', image: 'https://img/1' },
			url
		);
		expect(html).toContain('<title>Neo65 build · mykeebs</title>');
		expect(html).toContain('<meta property="og:title" content="Neo65 build" />');
		expect(html).toContain('<meta property="og:description" content="Lubed" />');
		expect(html).toContain('<meta property="og:image" content="https://img/1" />');
		expect(html).toContain(
			`<meta property="og:url" content="${url.href.replaceAll('&', '&amp;')}" />`
		);
		expect(html).toContain('<meta name="twitter:card" content="summary_large_image" />');
		expect(html).toMatch(/<\/head><body>/);
	});

	it('asks for a small card without an image', () => {
		const html = withPreview(shell, { title: 't', description: 'd' }, url);
		expect(html).not.toContain('og:image');
		expect(html).toContain('<meta name="twitter:card" content="summary" />');
	});

	it("doesn't treat $ in user text as a replacement pattern", () => {
		const html = withPreview(shell, { title: "Cost $' here", description: '$&' }, url);
		expect(html).toContain("<title>Cost $' here · mykeebs</title>");
		expect(html).toContain('<meta property="og:description" content="$&amp;" />');
		expect(html.match(/<body>/g)).toHaveLength(1);
	});

	it('escapes user text', () => {
		const html = withPreview(shell, { title: '"><script>x</script>', description: 'a & b' }, url);
		expect(html).not.toContain('<script>');
		expect(html).toContain('content="&quot;&gt;&lt;script&gt;x&lt;/script&gt;"');
		expect(html).toContain('content="a &amp; b"');
	});
});
