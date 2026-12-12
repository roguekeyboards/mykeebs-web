import type { Artisan, ArtisanInput } from '@roguekeyboards/mykeebs-api-client';
import { artisansApi } from '#lib/api/client.js';
import { uploadImage } from '#lib/upload.js';

export function artisanCalls(userId: string) {
	return {
		get: (artisanId: string) => artisansApi.getArtisan({ userId, artisanId }),
		create: (artisanInput: ArtisanInput): Promise<Artisan> =>
			artisansApi.createArtisan({ userId, artisanInput }),
		update: (artisanId: string, artisanInput: ArtisanInput) =>
			artisansApi.updateArtisan({ userId, artisanId, artisanInput }),
		delete: (artisanId: string) => artisansApi.deleteArtisan({ userId, artisanId }),
		uploadImage: (artisanId: string, file: File) =>
			uploadImage(file, (imageUploadRequest) =>
				artisansApi.setArtisanImage({ userId, artisanId, imageUploadRequest })
			),
		deleteImage: (artisanId: string) => artisansApi.deleteArtisanImage({ userId, artisanId })
	};
}
