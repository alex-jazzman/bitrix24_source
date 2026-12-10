export type UploadFile = {
	name: string,
	type: string,
	bytes: Uint8Array,
};

export function encodeBase64(bytes: Uint8Array): string
{
	const chunks: string[] = [];
	for (let offset = 0; offset < bytes.length; offset += 24576)
	{
		chunks.push(btoa(String.fromCodePoint(...bytes.subarray(offset, offset + 24576))));
	}

	return chunks.join('');
}

export function inlineImage(file: UploadFile): { ok: true, mode: 'inline', src: string }
{
	const signatures: Record<string, number[][]> = {
		'image/png': [[0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]],
		'image/jpeg': [[0xFF, 0xD8, 0xFF]],
		'image/gif': [[0x47, 0x49, 0x46, 0x38, 0x37, 0x61], [0x47, 0x49, 0x46, 0x38, 0x39, 0x61]],
		'image/webp': [[0x52, 0x49, 0x46, 0x46, -1, -1, -1, -1, 0x57, 0x45, 0x42, 0x50]],
	};
	const valid = signatures[file.type]?.some((signature) => (
		file.bytes.length >= signature.length
		&& signature.every((byte, index) => byte === -1 || file.bytes[index] === byte)
	));
	if (!valid)
	{
		throw new TypeError('Inline image MIME type and signature do not match.');
	}

	return { ok: true, mode: 'inline', src: `data:${file.type};base64,${encodeBase64(file.bytes)}` };
}
