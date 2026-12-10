import { Loc, Tag } from 'main.core';
import { EventEmitter } from 'main.core.events';
import 'ui.feedback.partnerform';

import type { ConfigOptions } from '../types/options';
import { Content } from './content';

export class ConsultationContent extends Content
{
	getConfig(): ?ConfigOptions
	{
		if (this.getOptions().isConnected)
		{
			return null;
		}

		return {
			html: this.getLayout(),
			withoutBackground: true,
		};
	}

	getLayout(): HTMLElement
	{
		return this.cache.remember('layout', () => {
			const button = Tag.render`
				<button
					type="button"
					data-id="license-widget-consultation-button"
					class="license-widget-footer-link"
				>
					${Loc.getMessage('INTRANET_LICENSE_WIDGET_CONSULTATION')}
				</button>
			`;

			button.onclick = () => this.#showConsultationForm();

			return Tag.render`
				<div class="license-widget-item--footer">
					${button}
				</div>
			`;
		});
	}

	#showConsultationForm(): void
	{
		EventEmitter.emit(EventEmitter.GLOBAL_TARGET, 'BX.Intranet.LicenseWidget.Popup:openChild');
		BX.UI.Feedback.PartnerForm.show({
			id: 'intranet-license-widget-consultation-form',
			source: 'intranet.license-widget.consultation-form',
		});
	}
}
