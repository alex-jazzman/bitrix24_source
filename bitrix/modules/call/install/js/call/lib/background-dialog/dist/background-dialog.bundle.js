/* eslint-disable */
this.BX = this.BX || {};
this.BX.Call = this.BX.Call || {};
(function (exports, main_core, main_core_events, main_popup, call_adapter_utils, call_adapter_desktopApi, call_lib_analytics, call_lib_backgroundBlur) {
	'use strict';

	let webPopup = null;
	let webApp = null;
	// aborted when the popup goes away: the probe it started has no reader any more
	let webProbeAbort = null;
	let unavailabilityReported = false;
	class BackgroundDialog {
		// The desktop dialog, and nothing else: the legacy hardware settings window (im.js) asks this
		// before offering its own background button, and that window already holds a camera of its own -
		// answering yes in a browser would open the web gallery, and its preview a second time.
		static isAvailable() {
			return call_adapter_utils.Utils.platform.getDesktopVersion() >= 52;
		}
		static isWebAvailable() {
			if (call_adapter_desktopApi.DesktopApi.isDesktop()) {
				return false;
			}
			return call_lib_backgroundBlur.AvailabilityGate.isAvailableForMenu();
		}
		static isMaskAvailable() {
			return call_adapter_utils.Utils.platform.isDesktopFeatureEnabled('mask');
		}

		/**
		 * The one condition behind the menu item, for every screen that offers it. The desktop
		 * dialog stays behind the portal user check it always had - it is a feature of the desktop
		 * application, and a guest has no account to open it with - while the web effect needs no
		 * portal account at all, so it is offered to whoever the call let in. Two screens deciding
		 * this separately is how an item appears in the lobby and vanishes on entering the call.
		 *
		 * The web effect travels as a composed camera track, so it also needs a call able to publish
		 * one. A runtime that captures and publishes video its own way cannot, and there the item
		 * would offer a background this call has no way of sending. The desktop dialog is not bound by
		 * that - it composes before the browser ever sees the camera.
		 */
		static isAvailableFor(isIntranetOrExtranet, canPublishProcessedVideo = true) {
			return this.isWebAvailable() && canPublishProcessedVideo !== false || this.isAvailable() && isIntranetOrExtranet === true;
		}

		// masks are a desktop feature only, so they never reach past that same check
		static isMaskAvailableFor(isIntranetOrExtranet) {
			return this.isMaskAvailable() && isIntranetOrExtranet === true;
		}

		/**
		 * Why the menu item is missing on this machine: the gate criterion that rejected it together with
		 * the numbers it looked at. Reported once per session - the menu is rebuilt on every open.
		 */
		static getUnavailabilityDetails() {
			const staticResult = call_lib_backgroundBlur.AvailabilityGate.checkStatic();
			if (!staticResult.passed) {
				return {
					reason: staticResult.reason,
					...staticResult.details,
					avgFrameMs: 0
				};
			}
			const verdict = call_lib_backgroundBlur.AvailabilityGate.getCachedVerdict();
			if (verdict?.final && !verdict.passed) {
				return {
					reason: 'probe',
					...staticResult.details,
					avgFrameMs: verdict.avgFrameMs
				};
			}
			return null;
		}
		static reportUnavailability() {
			if (unavailabilityReported || call_adapter_desktopApi.DesktopApi.isDesktop()) {
				return null;
			}
			const details = this.getUnavailabilityDetails();
			if (!details) {
				return null;
			}
			unavailabilityReported = true;
			call_lib_analytics.Analytics.getInstance().onBackgroundUnavailable(details);
			return details;
		}
		static open(params) {
			const options = main_core.Type.isPlainObject(params) ? params : {};
			const tab = main_core.Type.isStringFilled(options.tab) ? options.tab : 'background'; // mask, background

			if (this.isWebAvailable()) {
				return this.#openWebPopup();
			}
			if (!this.isAvailable()) {
				if (window.BX.Helper) {
					window.BX.Helper.show('redirect=detail&code=12398124');
				}
				return false;
			}
			const html = `
			<div id="bx-desktop-loader" class="bx-desktop-loader-wrap">
							<div class="bx-desktop-loader">
								<svg class="bx-desktop-loader-circular" viewBox="25 25 50 50">
									<circle class="bx-desktop-loader-path" cx="50" cy="50" r="20" fill="none" stroke-miterlimit="10"/>
								</svg>
							</div>
						</div>
						<div id="placeholder"></div>
		`;
			const js = `
			BX.Runtime.loadExtension("call.legacy.component.v2.call-background").then(function(exports) {
										BX.Vue3.BitrixVue.createApp({
											components: {CallBackground: exports.CallBackground},
											template: '<CallBackground tab="${tab}"/>',
										}).mount("#placeholder");
									});
		`;
			call_adapter_desktopApi.DesktopApi.createWindow('callBackground', controller => {
				const title = this.isMaskAvailable() ? main_core.Loc.getMessage('BXD_CALL_BG_MASK_TITLE') : main_core.Loc.getMessage('BXD_CALL_BG_TITLE');
				controller.SetProperty('title', title);
				controller.SetProperty('clientSize', {
					Width: 943,
					Height: 670
				});
				controller.SetProperty('minClientSize', {
					Width: 943,
					Height: 670
				});
				controller.SetProperty('backgroundColor', '#2B3038');
				controller.ExecuteCommand('center');
				controller.ExecuteCommand('html.load', call_adapter_desktopApi.DesktopApi.prepareHtml(html, js));
			});
			return true;
		}

		// The web dialog is a single popup per page: a repeated open() keeps the one already on screen.
		static #openWebPopup() {
			if (webPopup) {
				return true;
			}
			const container = main_core.Dom.create('div', {
				props: {
					className: 'bx-call-background-dialog'
				}
			});
			webPopup = new main_popup.Popup({
				id: 'call-background-web-popup',
				content: container,
				overlay: {
					backgroundColor: '#000000',
					opacity: 40
				},
				closeIcon: true,
				closeByEsc: true,
				autoHide: false,
				padding: 0,
				contentPadding: 0,
				className: 'bx-call-background-web-popup',
				events: {
					onPopupClose: () => this.#destroyWebPopup(),
					onPopupDestroy: () => this.#destroyWebPopup()
				}
			});
			main_core_events.EventEmitter.subscribe(call_lib_backgroundBlur.BackgroundDialogEvent.requestClose, this.#onWebPopupCloseRequest);
			webProbeAbort = new AbortController();
			webPopup.show();
			main_core_events.EventEmitter.emit(call_lib_backgroundBlur.BackgroundDialogEvent.opened, {});
			void this.#fillWebPopup(container);
			return true;
		}

		// The first open pays for the one-time performance probe, so the dialog shows what it is waiting
		// for; a machine the probe rejects gets the reason instead of a gallery it could not run.
		//
		// Only the first, though. A measured machine keeps its verdict, and ensureProbe() gives it back
		// without measuring anything - but the gallery behind it is still loaded asynchronously, and the
		// waiting state written before that await gets frames to paint in. So the dialog announced
		// "we are checking your computer" on every open of an effect decided once and for all. The
		// announcement belongs to the measurement: a known verdict waits behind a bare loader instead.
		static async #fillWebPopup(container) {
			const openedPopup = webPopup;
			let verdict = call_lib_backgroundBlur.AvailabilityGate.getCachedVerdict();
			if (verdict?.final) {
				this.#renderWebState(container, '', true);
			} else {
				this.#renderWebState(container, main_core.Loc.getMessage('BXD_CALL_BG_WEB_PREPARING'), true);
				try {
					verdict = await call_lib_backgroundBlur.AvailabilityGate.ensureProbe({
						signal: webProbeAbort?.signal
					});
				} catch (error) {
					console.error('BackgroundDialog: availability probe failed', error);
					verdict = null;
				}
				if (openedPopup !== webPopup) {
					return;
				}
			}

			// an interrupted measurement is no verdict: the feature keeps its place in the menu and the
			// next open measures again
			if (!verdict?.final) {
				this.#renderWebState(container, main_core.Loc.getMessage('BXD_CALL_BG_WEB_ERROR'), false);
				return;
			}
			if (!verdict.passed) {
				// The machine has been measured and refused, and from here the menu item is gone. A
				// stored blur or picture would go on claiming the effect is on while nothing composes
				// it: the capture publishes the raw camera behind a verdict that blocks the pipeline,
				// and this dialog is the last place able to put the preference right.
				call_lib_backgroundBlur.backgroundBlurService.setModeAutomatically(call_lib_backgroundBlur.BlurMode.Off);
				this.reportUnavailability();
				this.#renderWebState(container, main_core.Loc.getMessage('BXD_CALL_BG_WEB_UNAVAILABLE'), false);
				return;
			}
			try {
				const {
					CallBackground,
					BitrixVue
				} = await main_core.Runtime.loadExtension(['call.legacy.component.v2.call-background', 'ui.vue3']);
				if (openedPopup !== webPopup) {
					return;
				}
				main_core.Dom.clean(container);
				// masks are a desktop-only feature, the web dialog always opens on the backgrounds tab
				webApp = BitrixVue.createApp({
					components: {
						CallBackground
					},
					template: '<CallBackground tab="background"/>'
				});
				webApp.mount(container);
				webPopup.adjustPosition();
			} catch (error) {
				console.error('BackgroundDialog: failed to load the web dialog', error);
				this.#renderWebState(container, main_core.Loc.getMessage('BXD_CALL_BG_WEB_ERROR'), false);
			}
		}
		static #renderWebState(container, text, withLoader) {
			main_core.Dom.clean(container);
			main_core.Dom.append(main_core.Dom.create('div', {
				props: {
					className: 'bx-call-background-dialog__state'
				},
				children: [...(withLoader ? [main_core.Dom.create('div', {
					props: {
						className: 'bx-call-background-dialog__state-loader'
					}
				})] : []),
				// an empty string is a loader with nothing to say - see #fillWebPopup
				...(text ? [main_core.Dom.create('div', {
					props: {
						className: 'bx-call-background-dialog__state-text'
					},
					text
				})] : [])]
			}), container);
		}

		// The dialog must not outlive the call window it was opened from.
		static closeWeb() {
			webPopup?.close();
		}
		static #onWebPopupCloseRequest = () => {
			webPopup?.close();
		};
		static #destroyWebPopup() {
			// the popup answers both onPopupClose and onPopupDestroy with this, so the teardown runs
			// twice; announcing the close twice would be one lobby resuming its camera and stopping
			// it again
			const wasOpen = webPopup !== null;
			main_core_events.EventEmitter.unsubscribe(call_lib_backgroundBlur.BackgroundDialogEvent.requestClose, this.#onWebPopupCloseRequest);

			// nobody is going to read the measurement or pick an effect any more: stop the one that is
			// still running and let go of the engine kept warm for a choice that will not come
			webProbeAbort?.abort();
			webProbeAbort = null;
			if (webApp) {
				webApp.unmount();
				webApp = null;
			}

			// After the unmount, never before it: a preview holding a pipeline of its own makes the
			// release a no-op, and the worker that pipeline parks on the way out would then be kept
			// warm - tens of megabytes of engine, for a dialog that is already gone.
			//
			// Unless an effect was chosen here: outside a call that pipeline was the preview's own, and
			// the worker it just parked is the one the next capture needs. Throwing it away means the
			// wasm and the model are loaded again on entering the call, which is exactly the wait the
			// warm pool exists to spare - and its own time to live still bounds it.
			if (!call_lib_backgroundBlur.backgroundBlurService.isEnabled) {
				call_lib_backgroundBlur.backgroundBlurService.releaseWarmWorker();
			}

			// and the camera is free again for whoever stepped aside for this dialog
			if (wasOpen) {
				main_core_events.EventEmitter.emit(call_lib_backgroundBlur.BackgroundDialogEvent.closed, {});
			}
			if (webPopup) {
				const popup = webPopup;
				webPopup = null;
				popup.destroy();
			}
		}
	}

	exports.BackgroundDialog = BackgroundDialog;

})(this.BX.Call.Lib = this.BX.Call.Lib || {}, BX, BX.Event, BX.Main, BX.Call.Adapter, BX.Call.Adapter, BX.Call.Lib, BX.Call.Lib);
//# sourceMappingURL=background-dialog.bundle.js.map
