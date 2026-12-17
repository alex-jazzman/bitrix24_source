import { Dom } from 'main.core';
import { Outline } from 'ui.icon-set.api.vue';

import 'ui.icons.service';

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';
const LOGO_SIZE = '20';

const LOGO_CLASSES: { [serviceId: string]: string } = {
	yandexdisk: 'ui-icon-service-ya',
	dropbox: 'ui-icon-service-dropbox',
	box: 'ui-icon-service-box',
	office365: 'ui-icon-service-office365',
};

export const BITRIX24_LOGO_CLASS = 'ui-icon-service-bitrix24';

export function cloudServiceLogoClass(serviceId: string): string | null
{
	return LOGO_CLASSES[serviceId] ?? null;
}

// A menu item takes only an SVG element or an icon-set glyph, so the platform logo, drawn
// by a class on an HTML node, is carried inside a foreignObject.
export function cloudServiceLogo(serviceId: string): { svg?: SVGElement, icon?: string }
{
	const logoClass = cloudServiceLogoClass(serviceId);
	if (logoClass === null)
	{
		return { icon: Outline.CLOUD };
	}

	const logo = document.createElement('div');
	logo.className = `ui-icon ${logoClass}`;
	Dom.style(logo, '--ui-icon-size', `${LOGO_SIZE}px`);
	logo.append(document.createElement('i'));

	const foreignObject = document.createElementNS(SVG_NAMESPACE, 'foreignObject');
	foreignObject.setAttribute('width', LOGO_SIZE);
	foreignObject.setAttribute('height', LOGO_SIZE);
	foreignObject.append(logo);

	const svg = document.createElementNS(SVG_NAMESPACE, 'svg');
	svg.setAttribute('width', LOGO_SIZE);
	svg.setAttribute('height', LOGO_SIZE);
	svg.append(foreignObject);

	return { svg };
}
