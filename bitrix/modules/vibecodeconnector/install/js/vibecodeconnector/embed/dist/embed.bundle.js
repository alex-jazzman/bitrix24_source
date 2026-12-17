/* eslint-disable */
this.BX = this.BX || {};
this.BX.Vibecodeconnector = this.BX.Vibecodeconnector || {};
(function (exports, main_core) {
	'use strict';

	function loadEmbedLayout(view, initialPrompt) {
		const data = {
			view
		};
		if (main_core.Type.isStringFilled(initialPrompt) && initialPrompt.trim() !== '') {
			data.initialPrompt = initialPrompt;
		}
		return Promise.resolve(main_core.ajax.runAction('vibecodeconnector.Embed.openLayout', {
			data
		})).then(response => {
			const html = response?.data?.html;
			if (!main_core.Type.isStringFilled(html)) {
				throw new Error('Embed layout is empty');
			}
			const origin = response?.data?.origin;
			return {
				html,
				origin: main_core.Type.isStringFilled(origin) ? origin : ''
			};
		});
	}

	const PORTAL_CHECKOUT_PATH = '/settings/order/make.php';
	function resolvePortalCheckoutUrl(url, portalOrigin) {
		if (!main_core.Type.isString(url)) {
			return null;
		}
		let parsed = null;
		try {
			// no base on purpose: a relative link is rejected rather than resolved against the portal
			parsed = new URL(url);
		} catch {
			return null;
		}

		// the exact path keeps proxy.php, payment.php and other order pages out of the frame's reach
		const isPortalCheckout = parsed.protocol === 'https:' && parsed.origin === portalOrigin && parsed.username === '' && parsed.password === '' && parsed.pathname === PORTAL_CHECKOUT_PATH;
		if (!isPortalCheckout) {
			return null;
		}
		return parsed.href;
	}

	const EMBED_CLOSE_MESSAGE_TYPE = 'vibe:embed-close';
	const EMBED_TARIFF_MESSAGE_TYPE = 'vibe:open-tariff';
	const EMBED_TARIFF_ACK_MESSAGE_TYPE = 'vibe:open-tariff-ack';
	const TARIFF_SLIDER_URL = '/settings/license_all.php';
	const EMBED_CAPABILITIES_MESSAGE_TYPE = 'vibe:capabilities';
	const EMBED_CAPABILITIES_ACK_MESSAGE_TYPE = 'vibe:capabilities-ack';
	// the frame detects the module version by this ack, so features are only ever appended
	const EMBED_FEATURES = ['open-checkout'];
	const EMBED_CHECKOUT_MESSAGE_TYPE = 'vibe:open-checkout';
	const EMBED_CHECKOUT_RESULT_MESSAGE_TYPE = 'vibe:open-checkout-result';
	const EMBED_CHECKOUT_CLOSED_MESSAGE_TYPE = 'vibe:checkout-closed';
	function listenEmbedMessages(sliderId, allowedOrigin, getFrameWindow, portalOrigin = window.location.origin) {
		let disposed = false;
		const openCheckout = href => {
			BX.SidePanel.Instance.open(href, {
				cacheable: false,
				// the signed link must not reach the address bar, a reload would reopen the checkout without the embed
				allowChangeHistory: false,
				events: {
					onClose: () => {
						if (!disposed) {
							// the frame may have been remounted while the checkout was open
							getFrameWindow()?.postMessage({
								type: EMBED_CHECKOUT_CLOSED_MESSAGE_TYPE
							}, allowedOrigin);
						}
					}
				}
			});
		};
		const handler = event => {
			if (allowedOrigin === null || event.origin !== allowedOrigin) {
				return;
			}
			const frameWindow = getFrameWindow();
			if (!frameWindow || event.source !== frameWindow) {
				return;
			}
			const type = event.data?.type;
			if (type === EMBED_CLOSE_MESSAGE_TYPE) {
				BX.SidePanel.Instance.getSlider(sliderId)?.close();
				return;
			}
			if (type === EMBED_TARIFF_MESSAGE_TYPE) {
				BX.SidePanel.Instance.open(TARIFF_SLIDER_URL);
				// the frame falls back to a new tab unless it hears back, so an old module stays usable
				event.source?.postMessage({
					type: EMBED_TARIFF_ACK_MESSAGE_TYPE
				}, allowedOrigin);
				return;
			}
			if (type === EMBED_CAPABILITIES_MESSAGE_TYPE) {
				event.source.postMessage({
					type: EMBED_CAPABILITIES_ACK_MESSAGE_TYPE,
					features: [...EMBED_FEATURES]
				}, allowedOrigin);
				return;
			}
			if (type === EMBED_CHECKOUT_MESSAGE_TYPE) {
				const href = resolvePortalCheckoutUrl(event.data.url, portalOrigin);
				if (href !== null) {
					// SidePanel itself refuses a second slider with the same url, so the reply does not depend on it
					openCheckout(href);
				}
				event.source.postMessage({
					type: EMBED_CHECKOUT_RESULT_MESSAGE_TYPE,
					ok: href !== null
				}, allowedOrigin);
			}
		};
		main_core.Event.bind(window, 'message', handler);
		return () => {
			disposed = true;
			main_core.Event.unbind(window, 'message', handler);
		};
	}

	class EmbedView {
		#container = null;
		#loadErrorMessage;
		constructor(loadErrorMessage) {
			this.#loadErrorMessage = loadErrorMessage;
		}
		getContainer() {
			this.#container ??= main_core.Tag.render`<div class="vibecodeconnector-embed" style="height: 100%;"></div>`;
			return this.#container;
		}
		getFrameWindow() {
			return this.getContainer().querySelector('iframe')?.contentWindow;
		}
		mountLayout(html) {
			return main_core.Runtime.html(this.getContainer(), html);
		}
		showLoadError() {
			const container = this.getContainer();
			main_core.Dom.clean(container);
			main_core.Dom.append(main_core.Tag.render`
				<div class="vibecodeconnector-embed__error" role="alert" data-testid="vibecodeconnector-embed-error">
					${this.#loadErrorMessage}
				</div>
			`, container);
		}
	}

	function openEmbedSlider(params) {
		const {
			view,
			sliderId,
			title,
			loadErrorMessage,
			allowedOrigin,
			initialPrompt,
			onOpened,
			onClose
		} = params;
		if (BX.SidePanel.Instance.getSlider(sliderId) !== null) {
			return true;
		}
		const embedView = new EmbedView(loadErrorMessage);
		const layoutPromise = loadEmbedLayout(view, initialPrompt);
		layoutPromise.catch(() => {});
		let hasOpened = false;
		let isClosed = false;
		let unlisten = null;
		const listen = origin => {
			unlisten = listenEmbedMessages(sliderId, origin, () => embedView.getFrameWindow());
		};
		if (allowedOrigin === undefined) {
			layoutPromise.then(layout => {
				if (!isClosed && layout.origin !== '') {
					listen(layout.origin);
				}
			}).catch(() => {});
		} else {
			listen(allowedOrigin);
		}
		const opened = BX.SidePanel.Instance.open(sliderId, {
			title,
			cacheable: false,
			allowChangeHistory: false,
			contentCallback: () => embedView.getContainer(),
			events: {
				onOpenComplete: () => {
					if (!isClosed && !hasOpened) {
						hasOpened = true;
						onOpened?.();
					}
				},
				onLoad: () => {
					layoutPromise.then(({
						html
					}) => embedView.mountLayout(html)).catch(() => embedView.showLoadError());
				},
				onClose: () => {
					isClosed = true;
					unlisten?.();
					onClose?.();
				}
			}
		});
		if (!opened) {
			isClosed = true;
			unlisten?.();
			return false;
		}
		return true;
	}

	exports.openEmbedSlider = openEmbedSlider;

})(this.BX.Vibecodeconnector.Embed = this.BX.Vibecodeconnector.Embed || {}, BX);
//# sourceMappingURL=embed.bundle.js.map
