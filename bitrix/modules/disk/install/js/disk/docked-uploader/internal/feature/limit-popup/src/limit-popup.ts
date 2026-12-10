import { Event, Type } from 'main.core';
import { EventEmitter, type BaseEvent } from 'main.core.events';
import { FeaturePromotersRegistry } from 'ui.info-helper';

import { type ItemView, type QueueView, useQueueStore } from 'disk.docked-uploader.internal.model';
import { LimitPopupAnalytics, type LimitPopupSurface } from 'disk.docked-uploader.internal.feature.analytics';
import { raiseAboveWidget } from 'disk.docked-uploader.internal.lib.z-index';

// main.popup fires this global event on every popup close (owner tab's Esc / outside
// click / CTA); the limit popup opened through FeaturePromotersRegistry rides on it to
// return focus and emit its close analytics (P4.T4 / P4.T5).
const POPUP_CLOSE_EVENT = 'BX.Main.Popup:onClose';
const POPUP_SHOW_EVENT = 'BX.Main.Popup:onShow';
const POPUP_DESTROY_EVENT = 'BX.Main.Popup:onDestroy';
// Room kept between the popup and the edge of the viewport, the angle of the popup included.
const VIEWPORT_GAP = 28;

type PlaceablePopup = {
	getPopupContainer: () => HTMLElement;
	adjustPosition: (options: { position: 'top' | 'bottom'; forceBindPosition: boolean }) => void;
	setMaxHeight: (height: number | null) => void;
};

// The page the widget stands on, read off the model when the popup opens (AC-035): the
// analytics tell the Disk page from any other portal page by it. A widget without a store yet
// has no surface to report, and the analytics then keep the v1 point of embedding.
function currentSurface(): LimitPopupSurface | null
{
	try
	{
		return useQueueStore().surface;
	}
	catch
	{
		return null;
	}
}

/**
 * Limit/tariff popup use-case (P3.T2). Opens the promoter anchored on a bind element
 * through FeaturePromotersRegistry - the popup provider, NOT InfoHelper.show (the
 * full-screen slider). Every button inside the popup belongs to the external commercial
 * module: the widget renders none of them and emits no analytics for them, so changing
 * that set costs this feature nothing (AC-031/053). The code comes only from the DTO
 * (queue or item infoHelperCode), never derived on the client.
 *
 * P4 adds the cross-cutting contract around the same open call: entry-point analytics
 * (AC-059, show / close) and focus-management (focus into the popup, focus back to the
 * initiator on close, no focus-trap - P4.T4).
 */
class LimitPopupManager
{
	// Popups whose placement is already watched, with the way to hand a watch a new anchor.
	#watchedPopups: WeakMap<PlaceablePopup, (bindElement: HTMLElement) => void> = new WeakMap();

	// Cloud tariff stop of the whole queue: the status banner's details link.
	openForQueue(queue: QueueView, bindElement: HTMLElement): void
	{
		this.#open(queue.infoHelperCode, bindElement);
	}

	// Tariff stop of a single element (ERR-016): the row's own details link.
	openForItem(item: ItemView, bindElement: HTMLElement): void
	{
		this.#open(item.infoHelperCode, bindElement);
	}

	// The anchor must be an ELEMENT, not merely a node: a promoter bound to a comment node -
	// which is what the $el of a component whose root is an empty Vue fragment amounts to -
	// is placed nowhere and shows nothing, without an error of any kind. isElementNode()
	// refuses that anchor rather than letting the open pass as a silent no-op.
	#open(code: string | null, bindElement: HTMLElement): void
	{
		if (!Type.isStringFilled(code) || !Type.isElementNode(bindElement))
		{
			return;
		}

		// Everything that outlives this call waits for a popup that was actually shown. A
		// promoter can leave without showing one - an already open popup, a code the
		// commercial module does not know - and the close event is GLOBAL: a subscription
		// armed for a popup that never appeared would answer the first close of any popup of
		// the page, sending the close analytics of a popup nobody saw and pulling the focus
		// onto a stale initiator. The show analytics rides on the same confirmation, so a
		// popup that did not appear is not reported as shown either (AC-059).
		if (!this.#showRaised(
			() => FeaturePromotersRegistry.getPromoter({ code, bindElement }).show(),
			bindElement,
		))
		{
			return;
		}

		// One surface for both events of the popup: the page it was opened on.
		const surface = currentSurface();
		LimitPopupAnalytics.show(code, surface);
		this.#bindFocusReturn(code, surface, bindElement);
	}

	// ui.info-helper keeps its popup private and accepts no popup options, so the popup is
	// put above the widget (AC-069) through the global show event of main.popup: the
	// promoter creates and shows its popup inside this very call (PopupProvider.show ->
	// PopupComponentsMaker.show -> Popup.show, all synchronous), so the only popup that can
	// arrive here is ours. Dropping the subscription in the handler AND after the call
	// leaves nothing behind when no popup is shown at all - a promoter without a code, an
	// already open popup.
	//
	// That same event is the only proof the widget has that a popup appeared, so it is
	// reported back: whether the show event arrived.
	#showRaised(show: () => void, bindElement: HTMLElement): boolean
	{
		let shown = false;
		const onShow = (event: BaseEvent): void => {
			EventEmitter.unsubscribe(POPUP_SHOW_EVENT, onShow);
			shown = true;

			const popup = event.getTarget();
			if (Type.isFunction(popup?.getPopupContainer))
			{
				raiseAboveWidget(popup.getPopupContainer());
				this.#keepInViewport(popup, bindElement);
			}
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

		return shown;
	}

	// Returns focus to the initiator and emits the close analytics on the first popup
	// close after opening (one-shot). Without a focus-trap: the widget's own popups may
	// stack above (z-index section, P1.T4). Armed only for a popup that is on screen -
	// see #open.
	// The widget docks to the bottom of the screen, so the link the popup hangs on sits low and
	// a popup opened under it runs off the page. Its content arrives after the show, grows it
	// and places it under the link again, so the side is checked on every change of the content
	// and of the window while the popup lives: under the link where it fits, over it where there
	// is more room. The check runs on the next task, after the popup has placed itself.
	#keepInViewport(popup: PlaceablePopup, bindElement: HTMLElement): void
	{
		if (
			!Type.isFunction(popup.adjustPosition)
			|| !Type.isFunction(popup.setMaxHeight)
			|| !Type.isFunction(globalThis.MutationObserver)
		)
		{
			return;
		}

		// The promoter hands back the same cached popup on every show: it is watched once, and a
		// later show only moves the anchor - a second watch per show would pile up observers.
		const watched = this.#watchedPopups.get(popup);
		if (watched)
		{
			watched(bindElement);

			return;
		}

		let anchorElement = bindElement;
		const container = popup.getPopupContainer();
		let capped = false;
		const place = (): void => {
			// Measured at its own height: a cap set by an earlier pass would hide the growth.
			if (capped)
			{
				popup.setMaxHeight(null);
				capped = false;
			}

			const height = container.offsetHeight;
			// Hidden between a close and the next show: nothing to place.
			if (height === 0)
			{
				return;
			}

			const anchor = anchorElement.getBoundingClientRect();
			const below = window.innerHeight - anchor.bottom - VIEWPORT_GAP;
			const above = anchor.top - VIEWPORT_GAP;
			let side: 'top' | 'bottom' = 'bottom';
			if (height > below)
			{
				side = height <= above || above > below ? 'top' : 'bottom';
			}

			// Room on neither side: the popup keeps to the larger one and scrolls its content.
			const room = side === 'top' ? above : below;
			if (height > room)
			{
				popup.setMaxHeight(Math.max(room, 0));
				capped = true;
			}

			popup.adjustPosition({ position: side, forceBindPosition: true });
		};

		let timer = 0;
		const schedule = (): void => {
			clearTimeout(timer);
			timer = setTimeout(place, 0);
		};

		this.#watchedPopups.set(popup, (nextBindElement: HTMLElement): void => {
			anchorElement = nextBindElement;
			schedule();
		});

		const observer = new MutationObserver(schedule);
		observer.observe(container, { childList: true, subtree: true });
		Event.bind(window, 'resize', schedule);
		schedule();

		// The promoter closes and shows the same popup again while its content loads, so the
		// watch lives as long as the popup itself. The event is global: only THIS popup ends it.
		const onDestroy = (event: BaseEvent): void => {
			if (event.getTarget() !== popup)
			{
				return;
			}

			EventEmitter.unsubscribe(POPUP_DESTROY_EVENT, onDestroy);
			this.#watchedPopups.delete(popup);
			observer.disconnect();
			Event.unbind(window, 'resize', schedule);
			clearTimeout(timer);
		};
		EventEmitter.subscribe(POPUP_DESTROY_EVENT, onDestroy);
	}

	#bindFocusReturn(code: string, surface: LimitPopupSurface | null, initiator: HTMLElement): void
	{
		const onClose = (): void => {
			EventEmitter.unsubscribe(POPUP_CLOSE_EVENT, onClose);
			LimitPopupAnalytics.close(code, surface);
			if (Type.isElementNode(initiator) && Type.isFunction(initiator.focus))
			{
				initiator.focus();
			}
		};

		EventEmitter.subscribe(POPUP_CLOSE_EVENT, onClose);
	}
}

export const LimitPopup = new LimitPopupManager();
