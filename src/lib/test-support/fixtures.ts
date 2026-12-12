import type { Profile, ProfileListPage } from '@roguekeyboards/mykeebs-api-client';

export const PIXEL =
	'data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==';

export const png = (name: string) => new File([name], name, { type: 'image/png' });

export const profile = (username: string, discordUsername?: string): Profile => ({
	userId: `id-${username}`,
	username,
	discordUsername,
	discoverable: true
});

export const profilePage = (items: Profile[], nextCursor?: string): ProfileListPage => ({
	items,
	nextCursor
});
