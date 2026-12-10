/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
this.BX.Disk.DockedUploaderInternal = this.BX.Disk.DockedUploaderInternal || {};
(function (exports, main_core, main_core_events, ui_infoHelper, disk_dockedUploader_internal_model, disk_dockedUploader_internal_feature_analytics, disk_dockedUploader_internal_lib_zIndex) {
	'use strict';

	const POPUP_CLOSE_EVENT = 'BX.Main.Popup:onClose';
	const POPUP_SHOW_EVENT = 'BX.Main.Popup:onShow';
	const POPUP_DESTROY_EVENT = 'BX.Main.Popup:onDestroy';
	const VIEWPORT_GAP = 28;
	function currentSurface() {
		try {
			return disk_dockedUploader_internal_model.useQueueStore().surface;
		} catch {
			return null;
		}
	}
	class LimitPopupManager {
		#watchedPopups = new WeakMap();
		openForQueue(queue, bindElement) {
			this.#open(queue.infoHelperCode, bindElement);
		}
		openForItem(item, bindElement) {
			this.#open(item.infoHelperCode, bindElement);
		}
		#open(code, bindElement) {
			if (!main_core.Type.isStringFilled(code) || !main_core.Type.isElementNode(bindElement)) {
				return;
			}
			if (!this.#showRaised(() => ui_infoHelper.FeaturePromotersRegistry.getPromoter({
				code,
				bindElement
			}).show(), bindElement)) {
				return;
			}
			const surface = currentSurface();
			disk_dockedUploader_internal_feature_analytics.LimitPopupAnalytics.show(code, surface);
			this.#bindFocusReturn(code, surface, bindElement);
		}
		#showRaised(show, bindElement) {
			let shown = false;
			const onShow = event => {
				main_core_events.EventEmitter.unsubscribe(POPUP_SHOW_EVENT, onShow);
				shown = true;
				const popup = event.getTarget();
				if (main_core.Type.isFunction(popup?.getPopupContainer)) {
					disk_dockedUploader_internal_lib_zIndex.raiseAboveWidget(popup.getPopupContainer());
					this.#keepInViewport(popup, bindElement);
				}
			};
			main_core_events.EventEmitter.subscribe(POPUP_SHOW_EVENT, onShow);
			try {
				show();
			} finally {
				main_core_events.EventEmitter.unsubscribe(POPUP_SHOW_EVENT, onShow);
			}
			return shown;
		}
		#keepInViewport(popup, bindElement) {
			if (!main_core.Type.isFunction(popup.adjustPosition) || !main_core.Type.isFunction(popup.setMaxHeight) || !main_core.Type.isFunction(globalThis.MutationObserver)) {
				return;
			}
			const watched = this.#watchedPopups.get(popup);
			if (watched) {
				watched(bindElement);
				return;
			}
			let anchorElement = bindElement;
			const container = popup.getPopupContainer();
			let capped = false;
			const place = () => {
				if (capped) {
					popup.setMaxHeight(null);
					capped = false;
				}
				const height = container.offsetHeight;
				if (height === 0) {
					return;
				}
				const anchor = anchorElement.getBoundingClientRect();
				const below = window.innerHeight - anchor.bottom - VIEWPORT_GAP;
				const above = anchor.top - VIEWPORT_GAP;
				let side = 'bottom';
				if (height > below) {
					side = height <= above || above > below ? 'top' : 'bottom';
				}
				const room = side === 'top' ? above : below;
				if (height > room) {
					popup.setMaxHeight(Math.max(room, 0));
					capped = true;
				}
				popup.adjustPosition({
					position: side,
					forceBindPosition: true
				});
			};
			let timer = 0;
			const schedule = () => {
				clearTimeout(timer);
				timer = setTimeout(place, 0);
			};
			this.#watchedPopups.set(popup, nextBindElement => {
				anchorElement = nextBindElement;
				schedule();
			});
			const observer = new MutationObserver(schedule);
			observer.observe(container, {
				childList: true,
				subtree: true
			});
			main_core.Event.bind(window, 'resize', schedule);
			schedule();
			const onDestroy = event => {
				if (event.getTarget() !== popup) {
					return;
				}
				main_core_events.EventEmitter.unsubscribe(POPUP_DESTROY_EVENT, onDestroy);
				this.#watchedPopups.delete(popup);
				observer.disconnect();
				main_core.Event.unbind(window, 'resize', schedule);
				clearTimeout(timer);
			};
			main_core_events.EventEmitter.subscribe(POPUP_DESTROY_EVENT, onDestroy);
		}
		#bindFocusReturn(code, surface, initiator) {
			const onClose = () => {
				main_core_events.EventEmitter.unsubscribe(POPUP_CLOSE_EVENT, onClose);
				disk_dockedUploader_internal_feature_analytics.LimitPopupAnalytics.close(code, surface);
				if (main_core.Type.isElementNode(initiator) && main_core.Type.isFunction(initiator.focus)) {
					initiator.focus();
				}
			};
			main_core_events.EventEmitter.subscribe(POPUP_CLOSE_EVENT, onClose);
		}
	}
	const LimitPopup = new LimitPopupManager();

	exports.LimitPopup = LimitPopup;

})(this.BX.Disk.DockedUploaderInternal.Feature = this.BX.Disk.DockedUploaderInternal.Feature || {}, BX, BX.Event, BX.UI, BX.Disk.DockedUploaderInternal, BX.Disk.DockedUploaderInternal.Feature, BX.Disk.DockedUploaderInternal.Lib);
//# sourceMappingURL=limit-popup.bundle.js.map
