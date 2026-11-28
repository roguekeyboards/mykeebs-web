import { ImageStatus, ResponseError, type Image } from '@roguekeyboards/mykeebs-api-client';
import { isProblemResponse } from '#lib/api/throttle.js';

export function viewableImages<T extends Image>(images: T[] | undefined): (T & { url: string })[] {
	return (images ?? []).filter((image): image is T & { url: string } => image.url !== undefined);
}

export function primaryImageUrl(images: Image[] | undefined): string | undefined {
	return images?.find((image) => image.url !== undefined)?.url;
}

export function isPending(image: Image | undefined): boolean {
	return image?.status === ImageStatus.Pending;
}

export function anyPending(images: (Image | undefined)[] | undefined): boolean {
	return images?.some(isPending) ?? false;
}

export function rejectionText(reason: string | undefined): string {
	if (reason === 'unprocessable') return "Couldn't be processed";
	return reason ? `Removed by moderation: ${reason}` : 'Removed by moderation';
}

export const UPLOADS_UNAVAILABLE = 'Uploads unavailable, try again later.';

export function isUploadsUnavailable(err: unknown): boolean {
	return (
		err instanceof ResponseError && err.response.status === 429 && isProblemResponse(err.response)
	);
}
