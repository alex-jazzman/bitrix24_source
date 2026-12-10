import { Type, ZIndexManager } from 'main.core';
import { EventEmitter, type BaseEvent } from 'main.core.events';
import { FeaturePromotersRegistry } from 'ui.info-helper';

const POPUP_CLOSE_EVENT = 'BX.Main.Popup:onClose';
const POPUP_SHOW_EVENT = 'BX.Main.Popup:onShow';

type Popup = {
	getPopupContainer: () => HTMLElement,
};

type PopupEvent = {
	getTarget: () => unknown,
};
type PopupCloseHandler = (event: PopupEvent) => void;
type PromoterOptions = {
	code: string,
	bindElement: HTMLElement,
};
type PromoterLifecycleContext = {
	$refs: { tariffLink?: Node },
	infoHelperCode: string,
	popupCloseHandler: PopupCloseHandler | null,
	handleTariffClick: () => void,
	showPopupRaised: (show: () => void) => Popup | null,
	bindPopupClose: (initiator: HTMLElement, popup: Popup) => void,
	unbindPopupClose: () => void,
};

export const PromoterLifecycleMethods = {
	handleTariffClick(this: PromoterLifecycleContext): void
	{
		const bindElement = this.$refs.tariffLink as HTMLElement | undefined;
		if (!Type.isStringFilled(this.infoHelperCode) || !Type.isElementNode(bindElement))
		{
			return;
		}

		const popup = this.showPopupRaised(() => {
			PromoterLifecycleDependencies.getPromoter({ code: this.infoHelperCode, bindElement }).show();
		});
		if (popup !== null)
		{
			this.unbindPopupClose();
			this.bindPopupClose(bindElement, popup);
		}
	},
	handleTariffKeydown(this: PromoterLifecycleContext, event: KeyboardEvent): void
	{
		if (event.key !== 'Enter' && event.key !== ' ')
		{
			return;
		}

		event.preventDefault();
		this.handleTariffClick();
	},
	showPopupRaised(show: () => void): Popup | null
	{
		let shownPopup: Popup | null = null;
		const onShow = (event: BaseEvent): void => {
			const popup = event.getTarget() as Popup | null;
			const popupContainer = Type.isFunction(popup?.getPopupContainer) ? popup.getPopupContainer() : null;
			if (!Type.isElementNode(popupContainer))
			{
				return;
			}

			EventEmitter.unsubscribe(POPUP_SHOW_EVENT, onShow);
			shownPopup = popup;
			ZIndexManager.bringToFront(popupContainer);
		};

		EventEmitter.subscribe(POPUP_SHOW_EVENT, onShow);
		try
		{
			show();
		}
		finally
		{
			EventEmitter.unsubscribe(POPUP_SHOW_EVENT, onShow);
		}

		return shownPopup;
	},
	bindPopupClose(this: PromoterLifecycleContext, initiator: HTMLElement, popup: Popup): void
	{
		const onClose = (event: PopupEvent): void => {
			if (event.getTarget() !== popup)
			{
				return;
			}

			EventEmitter.unsubscribe(POPUP_CLOSE_EVENT, onClose);
			this.popupCloseHandler = null;
			if (Type.isElementNode(initiator) && Type.isFunction(initiator.focus))
			{
				initiator.focus();
			}
		};

		this.popupCloseHandler = onClose;
		EventEmitter.subscribe(POPUP_CLOSE_EVENT, onClose);
	},
	unbindPopupClose(this: PromoterLifecycleContext): void
	{
		if (!Type.isFunction(this.popupCloseHandler))
		{
			return;
		}

		EventEmitter.unsubscribe(POPUP_CLOSE_EVENT, this.popupCloseHandler);
		this.popupCloseHandler = null;
	},
};

export const PromoterLifecycleDependencies = {
	getPromoter: (options: PromoterOptions) => FeaturePromotersRegistry.getPromoter(options),
};
