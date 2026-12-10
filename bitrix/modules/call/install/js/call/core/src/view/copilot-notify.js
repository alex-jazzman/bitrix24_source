import { Dom, Loc } from 'main.core';
import { Popup } from 'main.popup';
import { PromoManager } from 'im.v2.lib.promo';

import { Analytics } from 'call.lib.analytics';

import '../css/copilot-notify.css';

export const CopilotNotifyType = {
	COPILOT_ENABLED: 'COPILOT_ENABLED',
	COPILOT_DISABLED: 'COPILOT_DISABLED',
	COPILOT_RESULT: 'COPILOT_RESULT',
	AI_UNAVAILABLE_ERROR: 'AI_UNAVAILABLE_ERROR',
	AI_SETTINGS_ERROR: 'AI_SETTINGS_ERROR',
	AI_AGREEMENT_ERROR: 'AI_AGREEMENT_ERROR',
	AI_NOT_ENOUGH_BAAS_ERROR: 'AI_NOT_ENOUGH_BAAS_ERROR',
	AI_MODULE_ERROR: 'AI_MODULE_ERROR',
	ENABLE_AI_INTERNAL_ERROR: 'ENABLE_AI_INTERNAL_ERROR',
	DISABLE_AI_INTERNAL_ERROR: 'DISABLE_AI_INTERNAL_ERROR',
	TRACK_ERROR: 'TRACK_ERROR',
};

export class CopilotNotify
{
	constructor(config)
	{
		this.callId = config.callId || 0;
		this.type = config.type || '';
		this.code = config.code || '';
		this.popup = null;
		this.notifyText = config.notifyText || '';
		this.promoId = '';
		this.popupTemplate = null;
		this.bindElement = config.bindElement;
		this.notifyColor = '';
		this.targetContainer = config.targetContainer ?? config.bindElement ?? document.body;

		this.callbacks = {
			onClose: BX.type.isFunction(config.onClose) ? config.onClose : BX.DoNothing,
		};
	}

	getPopupTemplate()
	{
		if (!this.notifyText)
		{
			this.popupTemplate = null;

			return;
		}

		this.popupTemplate = Dom.create('div', {
			props: { className: 'bx-call-copilot-notify__content' },
			children: [
				Dom.create('div', {
					props: { className: 'bx-call-copilot-notify__icon' },
				}),
				Dom.create('div', {
					props: { className: 'bx-call-copilot-notify__message' },
					attrs: { 'data-testid': 'copilot-notify-message' },
					text: this.notifyText,
				}),
				Dom.create('button', {
					props: {
						className: 'bx-call-copilot-notify__close-btn',
						ariaLabel: Loc.getMessage('CALL_COPILOT_NOTIFY_CLOSE'),
					},
					attrs: { 'data-testid': 'copilot-notify-close-btn' },
					events: {
						click: () => {
							this.close();
						},
					},
				}),
			],
		});
	}

	setAdditionalInformation()
	{
		const customText = this.notifyText;

		switch (this.type)
		{
			case CopilotNotifyType.COPILOT_ENABLED:
				this.notifyText = customText || Loc.getMessage('CALL_POPUP_WARNING_ENABLED_MSGVER_1');
				this.promoId = 'call:copilot-notify-warning:21112024:all';
				this.notifyColor = '#8E52EC';
				break;
			case CopilotNotifyType.COPILOT_DISABLED:
				this.notifyText = customText || Loc.getMessage('CALL_POPUP_PROMO_ENABLED');
				this.promoId = 'call:copilot-notify-promo:21112024:all';
				this.notifyColor = '#8E52EC';
				break;
			case CopilotNotifyType.COPILOT_RESULT:
				this.notifyText = Loc.getMessage('CALL_POPUP_RESULT_WARNING_MSGVER_1');
				this.promoId = 'call:copilot-notify-result:24112024:all';
				this.notifyColor = '#8E52EC';
				break;
			case CopilotNotifyType.AI_UNAVAILABLE_ERROR:
				this.notifyText = Loc.getMessage('CALL_POPUP_AI_UNAVAILABLE_ERROR_MSGVER_1');
				this.notifyColor = '#FF5752';
				break;
			case CopilotNotifyType.AI_MODULE_ERROR:
				this.notifyText = Loc.getMessage('CALL_POPUP_AI_MODULE_ERROR_MSGVER_1').replace('#ERROR_CODE#', this.code);
				this.notifyColor = '#FF5752';
				break;
			case CopilotNotifyType.AI_SETTINGS_ERROR:
				this.notifyText = Loc.getMessage('CALL_POPUP_AI_SETTINGS_ERROR_MSGVER_1');
				this.notifyColor = '#FF5752';
				break;
			case CopilotNotifyType.AI_AGREEMENT_ERROR:
				this.notifyText = Loc.getMessage('CALL_POPUP_AI_AGREEMENT_ERROR');
				this.notifyColor = '#FF5752';
				break;
			case CopilotNotifyType.AI_NOT_ENOUGH_BAAS_ERROR:
				this.notifyText = Loc.getMessage('CALL_POPUP_AI_NOT_ENOUGH_BAAS_ERROR_MSGVER_1');
				this.notifyColor = '#FF5752';
				break;
			case CopilotNotifyType.ENABLE_AI_INTERNAL_ERROR:
				this.notifyText = Loc.getMessage('CALL_POPUP_ENABLE_AI_INTERNAL_ERROR_MSGVER_1').replace(
					'#ERROR_CODE#',
					this.code,
				);
				this.notifyColor = '#FF5752';
				break;
			case CopilotNotifyType.DISABLE_AI_INTERNAL_ERROR:
				this.notifyText = Loc.getMessage('CALL_POPUP_DISABLE_AI_INTERNAL_ERROR_MSGVER_1').replace(
					'#ERROR_CODE#',
					this.code,
				);
				this.notifyColor = '#FF5752';
				break;
			// The recording broke mid-call, so the analysis will never arrive. There is no phrase of its
			// own for that yet, so this reuses the enabling-error one: unlike a new phrase it exists in
			// every language from day one. The branch stays because the failure needs a named type -
			// the view falls back to it for a code it cannot resolve, and a proper phrase later is one line.
			case CopilotNotifyType.TRACK_ERROR:
				this.notifyText = Loc.getMessage('CALL_POPUP_ENABLE_AI_INTERNAL_ERROR_MSGVER_1');
				this.notifyColor = '#FF5752';
				break;
			default:
				this.notifyText = Loc.getMessage('CALL_POPUP_AI_DEFAULT_TEXT_MSGVER_1');
				this.notifyColor = '#FF5752';
				break;
		}
	}

	create() {
		this.getPopupTemplate();

		if (!this.bindElement || !this.popupTemplate)
		{
			return;
		}

		this.popup = new Popup({
			className: 'bx-call-copilot-notify',
			bindElement: this.bindElement,
			targetContainer: this.targetContainer,
			content: this.popupTemplate,
			bindOptions: {
				position: 'top',
			},
			padding: 0,
			contentBorderRadius: '1024px',
			background: this.notifyColor,
			contentBackground: this.notifyColor,
			darkMode: true,
			contentNoPaddings: true,
			animation: 'fading',
			autoHide: true,
			events: {
				onPopupClose: () => {
					this.callbacks.onClose();
					this.popup.destroy();
				},
				onPopupDestroy: () => {
					this.popup = null;
				},
				onShow: () => {
					const popupWidth = this.popup.getPopupContainer().offsetWidth;
					const elementWidth = this.popup.bindElement.offsetWidth;
					const offsetFix = 7;

					this.popup.setOffset({
						offsetLeft: elementWidth - offsetFix - popupWidth / 2,
					});

					this.popup.setAngle({
						offset: popupWidth / 2,
						position: 'bottom',
					});
					this.popup.adjustPosition();
				},
				onClose: () => {
					if (this.promoId)
					{
						PromoManager.getInstance().markAsWatched(this.promoId);
					}
				},
			},
		});
	}

	show() {
		this.close();
		this.setAdditionalInformation();

		if (this.promoId && !PromoManager.getInstance().needToShow(this.promoId))
		{
			return;
		}

		this.create();

		if (this.type === CopilotNotifyType.COPILOT_ENABLED || this.type === CopilotNotifyType.COPILOT_DISABLED)
		{
			Analytics.getInstance().copilot.onCopilotNotifyShow({
				isCopilotActive: this.type === CopilotNotifyType.COPILOT_ENABLED,
				callId: this.callId,
			});
		}

		if (this.popup)
		{
			this.popup.show();
		}
	}

	close() {
		if (this.popup)
		{
			this.popup.close();
		}
	}
}
