export const cabinetLinkPattern: RegExp = /^(https:\/\/)?yandex\.[^/]+\/sprav\/(\d+)\/p\/edit\/.*/;

export function extractCabinetId(cabinetLink: string): string
{
	const match = cabinetLink.match(cabinetLinkPattern);

	return match ? match[2] : '';
}
