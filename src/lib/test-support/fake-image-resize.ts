import { MAX_IMAGE_BYTES } from '#lib/image-errors.js';

const SLOW = new Set(['a.png', 'a.jpg']);

// a.png and a.jpg finish converting last, so out-of-order uploads would show; huge.png converts to over the size cap.
export async function prepareImage(file: File): Promise<File> {
	if (SLOW.has(file.name)) await new Promise((resolve) => setTimeout(resolve, 50));
	const bytes = file.name === 'huge.png' ? new Uint8Array(MAX_IMAGE_BYTES + 1) : file;
	return new File([bytes], file.name.replace(/\.\w+$/, '.webp'), { type: 'image/webp' });
}
