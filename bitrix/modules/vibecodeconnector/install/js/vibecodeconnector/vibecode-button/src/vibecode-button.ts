import { Dom, Event, Extension } from 'main.core';
import { Button, ButtonIcon, ButtonManager, ButtonSize } from 'ui.buttons';

import { getPlatformUrl, openPlatform } from 'vibecodeconnector.open-platform';

import './vibecode-button.css';

export type VibecodeBrand = 'bitrix24' | 'alaio';

export class VibecodeButton
{
	#button: Button;

	constructor()
	{
		const settings = Extension.getSettings('vibecodeconnector.vibecode-button');
		const href = getPlatformUrl();
		const brand: VibecodeBrand = settings.get('brand') === 'alaio' ? 'alaio' : 'bitrix24';
		const brandName: string = settings.get('brandName') ?? '';

		this.#button = new Button({
			useAirDesign: true,
			link: href,
			text: brandName,
			icon: ButtonIcon.VIBECODE,
			size: ButtonSize.SMALL,
			className: 'vibecodeconnector-vibecode-button',
			dataset: { vibecodeBrand: brand, testid: 'vibecode-button' },
			props: { target: '_blank', rel: 'noopener noreferrer' },
		} as ConstructorParameters<typeof Button>[0]);
		this.#button.addClass('--ui-context-edge-dark');
		bindPlatformLink(this.#button.render());
		this.#button.startShimmer();
	}

	render(): HTMLElement
	{
		return this.#button.render();
	}

	setCollapsed(collapsed: boolean = true): this
	{
		this.#button.setCollapsed(collapsed);

		return this;
	}
}

const boundLinks = new WeakSet<HTMLElement>();

function bindPlatformLink(node: HTMLElement): void
{
	if (boundLinks.has(node))
	{
		return;
	}

	boundLinks.add(node);
	Dom.attr(node, 'data-slider-ignore-autobinding', 'true');
	Event.bind(node, 'click', openPlatform);
}

function startServerButtonsShimmer(): void
{
	const selector = '.vibecodeconnector-vibecode-button[data-btn-uniqid]';
	const start = (node: HTMLAnchorElement): void => {
		bindPlatformLink(node);
		if (node.querySelector('.ui-button__shimmer'))
		{
			return;
		}

		const button = ButtonManager.createFromNode(node);
		if (button instanceof Button)
		{
			button.startShimmer();
		}
	};

	const attachWithin = (root: ParentNode): void => {
		root.querySelectorAll<HTMLAnchorElement>(selector).forEach((node) => start(node));
	};

	attachWithin(document);
	new MutationObserver((mutations) => {
		mutations.forEach(({ addedNodes }) => {
			addedNodes.forEach((node) => {
				if (node instanceof Element)
				{
					if (node.matches(selector))
					{
						start(node as HTMLAnchorElement);
					}
					attachWithin(node);
				}
			});
		});
	}).observe(document.documentElement, { childList: true, subtree: true });
}

startServerButtonsShimmer();
