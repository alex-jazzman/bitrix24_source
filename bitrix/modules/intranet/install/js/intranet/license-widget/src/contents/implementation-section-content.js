import { EventEmitter } from 'main.core.events';
import { ImplementationSectionCard } from 'intranet.license-widget.implementation-section';

import { Content } from './content';

export class ImplementationSectionContent extends Content
{
	#card = null;

	constructor(options: Object)
	{
		super(options);
		this.setEventNamespace('BX.Intranet.LicenseWidget.Content.ImplementationSection');
	}

	getConfig(): Object
	{
		return { html: this.getLayout(), className: 'license-widget-section-with-box' };
	}

	getLayout(): HTMLElement
	{
		return this.#getCard().getLayout();
	}

	updateProgress(options: Object): void
	{
		this.setOptions({ ...this.getOptions(), ...options });
		this.#card?.updateProgress(this.getOptions().progress);
	}

	destroy(): void
	{
		this.#card?.destroy();
	}

	#getCard(): ImplementationSectionCard
	{
		if (!this.#card)
		{
			this.#card = new ImplementationSectionCard(this.getOptions());
			this.#card.subscribe('openChild', () => {
				EventEmitter.emit(EventEmitter.GLOBAL_TARGET, 'BX.Intranet.LicenseWidget.Popup:openChild');
			});
		}

		return this.#card;
	}
}
