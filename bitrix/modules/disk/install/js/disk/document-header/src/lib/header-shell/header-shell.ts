import { Dom, Loc } from 'main.core';
import { Headline, Text } from 'ui.system.typography';

import { HeaderWidthLevel, resolveAdaptation } from '../container-width/container-width';

import './header-shell.css';

export type HeaderShellOptions = {
	logoUrl: string,
	// the name as the ready header shows it, without the extension
	objectName: string,
	shouldRenderNameAsPageHeading: boolean,
};

/**
 * The strip of the header before its application arrives: the logo and the name of the object, laid
 * out by the very rules of the ready header, so nothing moves when the ready header replaces the strip.
 * Nothing here can be pressed or edited, and nothing is announced: the controls come with the header.
 *
 * @returns the removal of the strip; a strip already replaced by the ready header is left alone
 */
export function renderHeaderShell(container: HTMLElement, options: HeaderShellOptions): () => void
{
	const adaptation = resolveAdaptation(container.offsetWidth);

	const start = Dom.create('div', { props: { className: 'disk-document-header__start' } });
	Dom.append(renderLogo(options.logoUrl, adaptation.showLogoName), start);
	Dom.append(Dom.create('div', { props: { className: 'disk-document-header__divider' } }), start);
	Dom.append(renderName(options.objectName, options.shouldRenderNameAsPageHeading), start);

	const shell = Dom.create('div', { props: { className: 'disk-document-header' } });
	if (adaptation.level === HeaderWidthLevel.Essential)
	{
		Dom.addClass(shell, '--compact');
	}

	Dom.append(start, shell);
	Dom.append(shell, container);

	return () => {
		Dom.remove(shell);
	};
}

/** The same mark as the logo of the ready header: a link where the page gives an address, a picture otherwise. */
function renderLogo(logoUrl: string, showLogoName: boolean): HTMLElement
{
	const label = Loc.getMessage('DISK_DOCUMENT_HEADER_LOGO_LABEL') ?? '';
	const logo = logoUrl === ''
		? Dom.create('div', { attrs: { role: 'img' } })
		: Dom.create('a', { attrs: { href: logoUrl, target: '_blank', rel: 'noopener' } })
	;

	Dom.addClass(logo, 'disk-document-header__logo');
	Dom.attr(logo, 'aria-label', label);

	if (showLogoName)
	{
		const name = Headline.render(label, { size: 'md', tag: 'span', className: 'disk-document-header__logo-name' });
		Dom.append(name, logo);
	}

	Dom.append(
		Dom.create('span', {
			props: { className: 'disk-document-header__logo-clock' },
			attrs: { 'aria-hidden': 'true' },
		}),
		logo,
	);

	return logo;
}

function renderName(objectName: string, shouldRenderNameAsPageHeading: boolean): HTMLElement
{
	const trigger = Dom.create(shouldRenderNameAsPageHeading ? 'div' : 'span', {
		props: { className: 'disk-document-header-object-name__trigger' },
	});

	// the name is put as text, so whatever the object is called reaches the page as it is
	Dom.append(
		Text.render(objectName, {
			size: 'lg',
			tag: shouldRenderNameAsPageHeading ? 'h1' : 'span',
			wrap: 'truncate',
			className: 'disk-document-header-object-name__text',
		}),
		trigger,
	);

	const name = Dom.create('div', { props: { className: 'disk-document-header-object-name' } });
	Dom.append(trigger, name);

	return name;
}
