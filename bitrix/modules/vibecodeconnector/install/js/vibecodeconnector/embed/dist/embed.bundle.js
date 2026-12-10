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

	const EMBED_CLOSE_MESSAGE_TYPE = 'vibe:embed-close';
	const EMBED_TARIFF_MESSAGE_TYPE = 'vibe:open-tariff';
	const EMBED_TARIFF_ACK_MESSAGE_TYPE = 'vibe:open-tariff-ack';
	const TARIFF_SLIDER_URL = '/settings/license_all.php';
	function listenEmbedMessages(sliderId, allowedOrigin, getFrameWindow) {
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
			}
		};
		main_core.Event.bind(window, 'message', handler);
		return () => main_core.Event.unbind(window, 'message', handler);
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
			onClose
		} = params;
		if (BX.SidePanel.Instance.getSlider(sliderId) !== null) {
			return true;
		}
		const embedView = new EmbedView(loadErrorMessage);
		const layoutPromise = loadEmbedLayout(view, initialPrompt);
		layoutPromise.catch(() => {});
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
