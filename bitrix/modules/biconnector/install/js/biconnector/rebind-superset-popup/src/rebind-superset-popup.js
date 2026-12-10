import { ajax as Ajax, Loc, Tag, Type } from 'main.core';
import { CardSelectPopup } from 'biconnector.card-select-popup';
import { getUserFacingErrorHtml, resolveErrorHtml } from 'biconnector.error-message';
import { Center as NotificationCenter } from 'ui.notification';
import { AirButtonStyle, Button, ButtonSize, CancelButton } from 'ui.buttons';
import { Dialog as SystemDialog } from 'ui.system.dialog';

const ACTION_REBIND = 'rebind';
const ACTION_DISABLE = 'disable';
const ERROR_CONFIRMATION_REQUIRED = 'REBIND_GENERATION_CONFIRMATION_REQUIRED';

function resolveConfirmationHtml(response): ?string
{
	const errors = response?.errors;

	if (!Type.isArray(errors))
	{
		return null;
	}

	return errors
		.filter((error) => Type.isObjectLike(error) && error.code === ERROR_CONFIRMATION_REQUIRED)
		.map((error) => getUserFacingErrorHtml(error))
		.find((html) => html !== null) ?? null;
}

export class RebindSupersetPopup
{
	#popup: CardSelectPopup;
	#settingsUrl: string;

	constructor({ settingsUrl = '' }: { settingsUrl?: string } = {})
	{
		this.#settingsUrl = settingsUrl;
		this.#popup = new CardSelectPopup({
			title: Loc.getMessage('BICONNECTOR_REBIND_POPUP_TITLE'),
			applyButtonText: Loc.getMessage('BICONNECTOR_REBIND_POPUP_APPLY_BTN'),
			cancelButtonText: Loc.getMessage('BICONNECTOR_REBIND_POPUP_CANCEL_BTN'),
			cards: [
				{
					id: ACTION_REBIND,
					title: Loc.getMessage('BICONNECTOR_REBIND_POPUP_REBIND_TITLE'),
					description: Loc.getMessage('BICONNECTOR_REBIND_POPUP_REBIND_DESCRIPTION'),
				},
				{
					id: ACTION_DISABLE,
					title: Loc.getMessage('BICONNECTOR_REBIND_POPUP_DISABLE_TITLE'),
					description: Loc.getMessage('BICONNECTOR_REBIND_POPUP_DISABLE_DESCRIPTION'),
				},
			],
		});
	}

	show(): void
	{
		this.#popup.show((action) => {
			this.#handleAction(action);
		});
	}

	hide(): void
	{
		this.#popup.hide();
	}

	#handleAction(action: string): void
	{
		switch (action)
		{
			case ACTION_REBIND:
				this.#popup.setLoading(true);
				this.#rebindSuperset();
				break;
			case ACTION_DISABLE:
				BX.SidePanel.Instance.open(this.#settingsUrl, {
					cacheable: false,
					width: 1034,
				});
				break;
		}
	}

	#rebindSuperset(requestData: Object = {}): void
	{
		Ajax.runAction('biconnector.superset.rebindSuperset', { data: requestData }).then(() => {
			location.reload();
		}).catch((response) => {
			this.#processErrorResponse(response);
		});
	}

	#processErrorResponse(response): void
	{
		const confirmationHtml = resolveConfirmationHtml(response);
		if (confirmationHtml !== null)
		{
			this.#showConfirmation(confirmationHtml);

			return;
		}

		NotificationCenter.notify({
			content: resolveErrorHtml(response, Loc.getMessage('BICONNECTOR_REBIND_POPUP_ERROR')),
		});

		this.#popup.setLoading(false);
	}

	#showConfirmation(messageHtml: string): void
	{
		const content = Tag.render`<div></div>`;
		content.innerHTML = messageHtml;

		let isConfirmed = false;

		const dialog = new SystemDialog({
			title: Loc.getMessage('BICONNECTOR_REBIND_POPUP_CONFIRM_TITLE'),
			content,
			width: 470,
			hasOverlay: true,
			events: {
				onHide: () => {
					if (!isConfirmed)
					{
						this.#popup.setLoading(false);
					}
				},
			},
			centerButtons: [
				new Button({
					text: Loc.getMessage('BICONNECTOR_REBIND_POPUP_CONFIRM_APPLY_BTN'),
					useAirDesign: true,
					size: ButtonSize.LARGE,
					style: AirButtonStyle.FILLED_ALERT,
					dataset: { testid: 'biconnector-rebind-confirm-apply' },
					onclick: () => {
						isConfirmed = true;
						dialog.hide();
						this.#rebindSuperset({ confirmed: true });
					},
				}),
				new CancelButton({
					text: Loc.getMessage('BICONNECTOR_REBIND_POPUP_CONFIRM_CANCEL_BTN'),
					useAirDesign: true,
					size: ButtonSize.LARGE,
					style: AirButtonStyle.PLAIN,
					dataset: { testid: 'biconnector-rebind-confirm-cancel' },
					onclick: () => {
						dialog.hide();
					},
				}),
			],
		});

		dialog.show();
	}
}
