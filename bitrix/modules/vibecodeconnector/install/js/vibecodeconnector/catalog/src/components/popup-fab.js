import { Dom, Loc } from 'main.core';
import { AirButtonStyle, Button, ButtonSize } from 'ui.buttons';
import { bindAppCreation } from 'vibecodeconnector.app-creation';

import { getIconName } from '../utils/icons.js';

export type CatalogPopupFabOptions = {
	onCreateClosed?: () => void,
	getInitialPrompt?: () => string,
	compact?: boolean,
};

export class CatalogPopupFab
{
	#options: CatalogPopupFabOptions;
	#node: HTMLElement | null = null;
	#unbind: (() => void) | null = null;

	constructor(options: CatalogPopupFabOptions = {})
	{
		this.#options = options;
	}

	render(): HTMLElement
	{
		this.#node ??= this.#renderButton();

		return this.#node;
	}

	destroy(): void
	{
		this.#unbind?.();
		this.#unbind = null;
		if (this.#node)
		{
			Dom.remove(this.#node);
		}
		this.#node = null;
	}

	#renderButton(): HTMLElement
	{
		const label = Loc.getMessage('VIBECODECONNECTOR_CATALOG_CREATE_LABEL');
		const shortLabel = Loc.getMessage('UI_BUTTONS_CREATE_BTN_TEXT');
		const fab = new Button({
			className: `vibecode-catalog__fab${this.#options.compact ? ' vibecode-catalog__fab--compact' : ''}`,
			size: this.#options.compact ? ButtonSize.MEDIUM : ButtonSize.EXTRA_LARGE,
			useAirDesign: true,
			style: AirButtonStyle.TINTED,
			icon: getIconName('plus'),
			text: this.#options.compact && shortLabel ? shortLabel : label,
			props: {
				type: 'button',
				'aria-label': label,
			},
		}).render();

		this.#unbind = bindAppCreation(fab, {
			analytics: {
				tool: 'intranet',
				category: 'vibecode_catalog',
				c_section: 'fab',
			},
			getInitialPrompt: () => this.#options.getInitialPrompt?.(),
			onClose: () => this.#options.onCreateClosed?.(),
		});

		return fab;
	}
}
