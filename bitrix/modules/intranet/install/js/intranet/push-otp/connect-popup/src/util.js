import { Dom } from 'main.core';

export const makeQrCodeTo = (element: HTMLElement, deeplink: string, size: number = 230): void => {
	Dom.clean(element);

	// eslint-disable-next-line no-undef
	new QRCode(element, {
		text: deeplink,
		width: size,
		height: size,
		colorDark: '#000000',
		colorLight: '#ffffff',
		// eslint-disable-next-line no-undef
		correctLevel: QRCode.CorrectLevel.H,
	});
};
