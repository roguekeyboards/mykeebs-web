import { getContext, setContext } from 'svelte';

export type ProfileSubNavContext = {
	profile: { username: string; isOwnProfile: boolean } | null;
};

const KEY = Symbol('profile-subnav-context');

export function setProfileSubNavContext(context: ProfileSubNavContext): void {
	setContext(KEY, context);
}

export function getProfileSubNavContext(): ProfileSubNavContext | undefined {
	return getContext<ProfileSubNavContext | undefined>(KEY);
}
