import { Dom, Event, Loc, Tag } from 'main.core';
import { Icon, Outline } from 'ui.icon-set.api.core';
import 'ui.design-tokens';
import 'ui.design-tokens.air';
import 'ui.icon-set.outline';

import { ProvisioningPopup } from '../component/provisioning-popup';
import { ShowProvisioning } from '../feature/show-provisioning';

type CurrentProvisioningOptions = { container: HTMLElement, load: () => Promise<string> };

export class CurrentProvisioning
{
	#feature: ShowProvisioning;
	#popup: ProvisioningPopup;
	#element: HTMLElement;
	#showButton: HTMLButtonElement;
	#destroyed: boolean = false;
	#handleShowButtonClick = (): void => {
		void this.#feature.show();
	};

	constructor({ container, load }: CurrentProvisioningOptions)
	{
		this.#popup = new ProvisioningPopup(() => this.#feature.close());
		this.#feature = new ShowProvisioning({
			service: { load },
			onLoading: () => this.#popup.showLoading(),
			onUri: (uri) => this.#popup.showQr(uri),
			onError: () => this.#popup.showError(),
			onClose: () => {
				this.#popup.destroy();
				const button = this.#showButton;
				if (!this.#destroyed && button.isConnected)
				{
					button.focus();
				}
			},
		});
		this.#element = container.querySelector('.intranet-otp-current-provisioning') ?? this.#renderElement();
		const icon = new Icon({ icon: Outline.QR_CODE, size: 24, color: 'var(--ui-color-base-2)' }).render();
		icon.setAttribute('aria-hidden', 'true');
		Dom.prepend(icon, this.#element.querySelector<HTMLElement>('.intranet-otp-current-provisioning__title'));
		this.#showButton = this.#element.querySelector('.intranet-otp-current-provisioning__action') as HTMLButtonElement;
		Event.bind(this.#showButton, 'click', this.#handleShowButtonClick);
		this.#showButton.disabled = false;
		Dom.append(this.#element, container);
	}

	destroy(): void
	{
		if (this.#destroyed)
		{
			return;
		}

		this.#destroyed = true;
		this.#feature.destroy();
		this.#popup.destroy();
		Event.unbind(this.#showButton, 'click', this.#handleShowButtonClick);
		Dom.remove(this.#element);
	}

	#renderElement(): HTMLElement
	{
		const title = Tag.render`<div class="intranet-otp-current-provisioning__title"></div>`;
		title.textContent = Loc.getMessage('INTRANET_OTP_EXPORT_TITLE') ?? null;
		const description = Tag.render`<div class="intranet-otp-current-provisioning__description"></div>`;
		description.textContent = Loc.getMessage('INTRANET_OTP_EXPORT_DESCRIPTION') ?? null;
		const button = Tag.render`
			<button
				type="button"
				class="ui-btn intranet-otp-current-provisioning__action"
				data-testid="intranet-otp-current-provisioning-show"
				aria-haspopup="dialog"
			>
				${Loc.getMessage('INTRANET_OTP_EXPORT_SHOW_QR')}
			</button>
		`;
		const header = Tag.render`<div class="intranet-otp-current-provisioning__header">${title}${button}</div>`;

		return Tag.render`
			<section class="intranet-otp-current-provisioning" data-testid="intranet-otp-current-provisioning">
				${header}
				${description}
			</section>
		`;
	}
}
