/* eslint-disable */
this.BX = this.BX || {};
this.BX.Intranet = this.BX.Intranet || {};
(function (exports) {
	'use strict';

	// This standalone template bundle starts before the child frame's Bitrix kernel.
	// Keep its DOM waits independent of main.core and load optional assets only when enabled.
	const hook = '--ui-context-high-contrast';
	const resourceTimeout = 15000;
	const script = document.currentScript;
	const assetUrls = {
		neutralizer: script?.dataset.hcNeutralizerUrl,
		context: script?.dataset.hcContextUrl
	};
	const paletteAssets = JSON.parse(script?.dataset.hcPaletteAssets || '[]');
	const apiUrl = script?.src;
	let applyQueue = Promise.resolve();
	let writeQueue = Promise.resolve();
	let paletteTimedOut = false;
	let stateVersion = 0;
	let futureSliderEmitter = null;
	const assetLoads = new Map();
	const sliderApiLoads = new WeakMap();

	// Asset requests and DOM readiness have independent timeouts so failed enables can retry.
	function withTimeout(promise, label) {
		let timer = null;
		return Promise.race([promise, new Promise((resolve, reject) => {
			timer = setTimeout(() => reject(new Error(`High contrast: ${label} timed out`)), resourceTimeout);
		})]).finally(() => clearTimeout(timer));
	}
	function loadElement(kind, url) {
		if (!url) {
			return Promise.reject(new Error(`High contrast: missing ${kind} URL`));
		}
		if (kind === 'script' && BX.Intranet?.Bitrix24?.HighContrastContext) {
			return Promise.resolve();
		}
		const key = `${kind}:${url}`;
		if (assetLoads.has(key)) {
			return assetLoads.get(key);
		}
		const resourceUrl = new URL(url, document.baseURI).href;
		let element = [...document.querySelectorAll(kind === 'link' ? 'link[rel="stylesheet"]' : 'script[src]')].find(node => new URL(node.href || node.src, document.baseURI).href === resourceUrl);
		if (element?.dataset.hcLoaded === 'true' || kind === 'link' && element?.sheet) {
			return Promise.resolve();
		}
		const created = !element;
		if (created) {
			element = document.createElement(kind);
			if (kind === 'link') {
				element.rel = 'stylesheet';
				element.href = url;
			} else {
				element.src = url;
			}
		}
		let cleanup = () => {};
		const promise = withTimeout(new Promise((resolve, reject) => {
			cleanup = () => {
				// The bundle can time out before either resource event fires.
				// eslint-disable-next-line @bitrix24/bitrix24-rules/no-native-events-binding
				element.removeEventListener('load', onLoad);
				// eslint-disable-next-line @bitrix24/bitrix24-rules/no-native-events-binding
				element.removeEventListener('error', onError);
			};
			const onLoad = () => {
				element.dataset.hcLoaded = 'true';
				resolve();
			};
			const onError = () => {
				reject(new Error(`High contrast: failed to load ${url}`));
			};
			// eslint-disable-next-line @bitrix24/bitrix24-rules/no-native-events-binding
			element.addEventListener('load', onLoad);
			// eslint-disable-next-line @bitrix24/bitrix24-rules/no-native-events-binding
			element.addEventListener('error', onError);
			if (created) {
				document.head.append(element);
			}
		}), url).finally(() => cleanup()).catch(error => {
			assetLoads.delete(key);
			element.remove();
			throw error;
		});
		assetLoads.set(key, promise);
		return promise;
	}
	function waitForDOMContentLoaded(targetDocument, label) {
		let onReady = null;
		const ready = new Promise(resolve => {
			onReady = resolve;
			// eslint-disable-next-line @bitrix24/bitrix24-rules/no-native-events-binding
			targetDocument.addEventListener('DOMContentLoaded', onReady, {
				once: true
			});
		});
		return withTimeout(ready, label).finally(() => {
			// A timed-out wait must not leave a callback attached to a stalled document.
			// eslint-disable-next-line @bitrix24/bitrix24-rules/no-native-events-binding
			targetDocument.removeEventListener('DOMContentLoaded', onReady);
		});
	}
	function waitForBody() {
		if (document.body) {
			return Promise.resolve();
		}
		return waitForDOMContentLoaded(document, 'body');
	}
	function waitForDocumentReady() {
		if (document.readyState !== 'loading') {
			return Promise.resolve();
		}
		return waitForDOMContentLoaded(document, 'document');
	}
	async function loadAssets() {
		if (paletteTimedOut) {
			if (paletteAssets.length === 0 || paletteAssets.some(asset => !asset.url)) {
				throw new Error('High contrast: missing palette URLs');
			}
			await withTimeout(new Promise((resolve, reject) => {
				// The standalone bundle cannot import main.core before the kernel is ready.
				// eslint-disable-next-line @bitrix24/bitrix24-rules/no-bx
				BX.load(paletteAssets, resolve, document, () => reject(new Error('High contrast: palette load failed')));
			}), 'palette');
		} else {
			try {
				await withTimeout(BX.Runtime.loadExtension('ui.design-tokens.air.high-contrast'), 'palette');
			} catch (error) {
				if (error.message === 'High contrast: palette timed out') {
					paletteTimedOut = true;
				}
				throw error;
			}
		}
		await Promise.all([loadElement('link', assetUrls.neutralizer), loadElement('script', assetUrls.context), waitForBody()]);
	}
	async function getAuthoritativeState() {
		const response = await BX.ajax.runAction('intranet.highcontrastmode.get', {
			method: 'GET'
		});
		// eslint-disable-next-line @bitrix24/bitrix24-rules/no-typeof
		if (typeof response?.data?.enabled !== 'boolean') {
			throw new TypeError('High contrast: invalid server state');
		}
		return response.data.enabled;
	}

	// A hook switch repaints most of the page; transitions it started would recalculate styles every frame.
	function switchWithoutTransitions(switchHook) {
		const style = document.createElement('style');
		style.textContent = '*, *::before, *::after { transition: none !important; }';
		document.head.append(style);
		try {
			switchHook();
		} finally {
			setTimeout(() => style.remove());
			// Reading a computed value settles the switch, even a failed one, while transitions are still off.
			void getComputedStyle(document.documentElement).color;
		}
	}
	async function applyConfirmed(enabled) {
		if (enabled) {
			await loadAssets();
			switchWithoutTransitions(() => {
				// eslint-disable-next-line @bitrix24/bitrix24-rules/no-classlist
				document.documentElement.classList.add(hook);
				BX.Intranet.Bitrix24.HighContrastContext.apply();
			});
			updateFutureSliderSubscription(true);
		} else {
			updateFutureSliderSubscription(false);
			// The server may still be parsing body and menu classes from the enabled render.
			await waitForDocumentReady();
			switchWithoutTransitions(() => {
				BX.Intranet?.Bitrix24?.HighContrastContext?.remove?.();
				// eslint-disable-next-line @bitrix24/bitrix24-rules/no-classlist
				document.documentElement.classList.remove(hook);
			});
		}
	}

	// A child delegates writes to its parent when the parent's template API is available.
	function getSameOriginParent() {
		if (window.parent === window) {
			return null;
		}
		try {
			void window.parent.document;
			return window.parent;
		} catch {
			return null;
		}
	}
	async function getParentCoordinator() {
		const parent = getSameOriginParent();
		if (!parent) {
			return null;
		}
		const deadline = Date.now() + resourceTimeout;
		const apiPath = apiUrl ? new URL(apiUrl, document.baseURI).pathname : '/high-contrast-api.bundle.js';
		return new Promise(resolve => {
			const check = () => {
				try {
					const coordinator = parent.BX?.Intranet?.Bitrix24?.HighContrast;
					if (coordinator?.setEnabled) {
						resolve(coordinator);
						return;
					}
					const parentDocument = parent.document;
					const hasApiScript = [...parentDocument.querySelectorAll('script[src]')].some(node => new URL(node.src, parentDocument.baseURI).pathname.endsWith(apiPath));
					if (Date.now() >= deadline || !hasApiScript) {
						resolve(null);
						return;
					}
				} catch {
					resolve(null);
					return;
				}
				setTimeout(check, 25);
			};
			check();
		});
	}

	// Sliders can open before their kernel or template scripts are ready.
	function findSliderApiScript(frameDocument) {
		const apiPath = new URL(apiUrl, document.baseURI).pathname;
		return [...frameDocument.querySelectorAll('script[src]')].find(node => new URL(node.src, frameDocument.baseURI).pathname === apiPath);
	}
	function waitForSliderScript(element) {
		let cleanup = () => {};
		const loaded = new Promise((resolve, reject) => {
			const onLoad = () => resolve();
			const onError = () => reject(new Error('High contrast: slider API failed to load'));
			cleanup = () => {
				// eslint-disable-next-line @bitrix24/bitrix24-rules/no-native-events-binding
				element.removeEventListener('load', onLoad);
				// eslint-disable-next-line @bitrix24/bitrix24-rules/no-native-events-binding
				element.removeEventListener('error', onError);
			};
			// eslint-disable-next-line @bitrix24/bitrix24-rules/no-native-events-binding
			element.addEventListener('load', onLoad);
			// eslint-disable-next-line @bitrix24/bitrix24-rules/no-native-events-binding
			element.addEventListener('error', onError);
		});
		return withTimeout(loaded, 'slider API').finally(cleanup);
	}
	async function useTemplateSliderApi(frameWindow, frameDocument) {
		const existing = findSliderApiScript(frameDocument);
		if (!existing) {
			return null;
		}

		// Dynamically inserted scripts can still be loading after DOMContentLoaded.
		if (existing.async) {
			try {
				await waitForSliderScript(existing);
			} catch (error) {
				if (error.message === 'High contrast: slider API timed out') {
					if (findSliderApiScript(frameDocument) === existing) {
						existing.remove();
					}
					throw error;
				}
			}
			const api = frameWindow.BX?.Intranet?.Bitrix24?.HighContrast;
			if (api?.receiveConfirmed) {
				return api;
			}
		}
		// The script has finished but did not install its facade, or raised load error.
		existing.remove();
		return null;
	}
	async function injectSliderApi(frameWindow, frameDocument) {
		if (!frameWindow.BX) {
			throw new Error('High contrast: slider kernel is unavailable');
		}
		const element = frameDocument.createElement('script');
		element.src = apiUrl;
		if (assetUrls.neutralizer) {
			element.dataset.hcNeutralizerUrl = assetUrls.neutralizer;
		}
		if (assetUrls.context) {
			element.dataset.hcContextUrl = assetUrls.context;
		}
		element.dataset.hcPaletteAssets = JSON.stringify(paletteAssets);
		try {
			const loaded = waitForSliderScript(element);
			frameDocument.head.append(element);
			await loaded;
		} catch (error) {
			element.remove();
			throw error;
		}
		const api = frameWindow.BX?.Intranet?.Bitrix24?.HighContrast;
		if (!api?.receiveConfirmed) {
			throw new Error('High contrast: slider API is unavailable');
		}
		return api;
	}
	async function loadSliderApi(frameWindow, frameDocument) {
		if (!apiUrl) {
			throw new Error('High contrast: slider API is unavailable');
		}
		if (frameDocument.readyState === 'loading') {
			// Parser-inserted template scripts, including the kernel, finish before this event.
			await waitForDOMContentLoaded(frameDocument, 'slider document');
		}
		const api = frameWindow.BX?.Intranet?.Bitrix24?.HighContrast;
		if (api?.receiveConfirmed) {
			return api;
		}
		const templateApi = await useTemplateSliderApi(frameWindow, frameDocument);
		if (templateApi) {
			return templateApi;
		}
		return injectSliderApi(frameWindow, frameDocument);
	}
	function ensureSliderApi(frameWindow) {
		const frameDocument = frameWindow.document;
		const api = frameWindow.BX?.Intranet?.Bitrix24?.HighContrast;
		if (api?.receiveConfirmed) {
			return Promise.resolve(api);
		}
		const existingLoad = sliderApiLoads.get(frameDocument);
		if (existingLoad) {
			return existingLoad;
		}
		const load = loadSliderApi(frameWindow, frameDocument);
		sliderApiLoads.set(frameDocument, load);
		void load.then(() => sliderApiLoads.delete(frameDocument), () => sliderApiLoads.delete(frameDocument));
		return load;
	}
	function waitForSliderKernel(frameWindow) {
		let timer = null;
		const ready = new Promise(resolve => {
			const check = () => {
				try {
					const frameDocument = frameWindow.document;
					if (frameDocument.URL === 'about:blank') {
						const targetUrl = frameWindow.frameElement?.src;
						if (targetUrl && new URL(targetUrl, document.baseURI).origin !== window.location.origin) {
							resolve(false);
							return;
						}
					} else {
						if (frameWindow.location.origin !== window.location.origin) {
							resolve(false);
							return;
						}
						if (frameWindow.BX) {
							resolve(true);
							return;
						}

						// A loaded document without the kernel is not a template page and never gets one.
						if (frameDocument.readyState === 'complete') {
							resolve(false);
							return;
						}
					}
				} catch {
					resolve(false);
					return;
				}
				timer = setTimeout(check, 25);
			};
			check();
		});
		return withTimeout(ready, 'slider kernel').finally(() => clearTimeout(timer));
	}
	async function receiveSliderConfirmed(frameWindow, api, enabled) {
		let timer = null;
		const leftOrigin = new Promise(resolve => {
			const check = () => {
				try {
					if (frameWindow.location.origin !== window.location.origin) {
						resolve();
						return;
					}
				} catch {
					resolve();
					return;
				}
				timer = setTimeout(check, 25);
			};
			check();
		});
		try {
			await Promise.race([api.receiveConfirmed(enabled), leftOrigin]);
		} catch (error) {
			try {
				if (frameWindow.location.origin !== window.location.origin) {
					return;
				}
			} catch {
				return;
			}
			throw error;
		} finally {
			clearTimeout(timer);
		}
	}
	async function synchronizeSlider(slider, enabled, version = null) {
		let frameWindow = null;
		try {
			frameWindow = slider.getFrameWindow?.();
		} catch {
			return;
		}
		if (!frameWindow || frameWindow === window || !(await waitForSliderKernel(frameWindow))) {
			return;
		}
		try {
			// Navigation can replace the document or make the frame cross-origin while we wait.
			if (frameWindow.document.URL === 'about:blank' || frameWindow.location.origin !== window.location.origin) {
				return;
			}
		} catch {
			return;
		}
		let api = null;
		try {
			api = await ensureSliderApi(frameWindow);
		} catch (error) {
			try {
				if (frameWindow.location.origin !== window.location.origin) {
					return;
				}
			} catch {
				return;
			}
			throw error;
		}
		if (version !== null && version !== stateVersion) {
			return;
		}
		await receiveSliderConfirmed(frameWindow, api, enabled);
	}
	async function synchronizeOpenSliders(enabled) {
		const sliders = BX.SidePanel?.Instance?.getOpenSliders?.() || [];
		const results = await Promise.allSettled(sliders.map(slider => synchronizeSlider(slider, enabled)));
		const failure = results.find(result => result.status === 'rejected');
		if (failure) {
			throw failure.reason;
		}
	}

	// A template slider document has already rendered the server option; a slider without
	// a same-origin frame has no document to synchronize.
	function needsServerState(slider) {
		try {
			const frameWindow = slider.getFrameWindow?.();
			if (!frameWindow || frameWindow === window || frameWindow.location.origin !== window.location.origin) {
				return false;
			}
			return !frameWindow.BX?.Intranet?.Bitrix24?.HighContrast?.receiveConfirmed;
		} catch {
			return false;
		}
	}
	function onFutureSliderLoad(event) {
		if (!futureSliderEmitter) {
			return;
		}
		const slider = event.getData?.()[0]?.getSlider?.() || event.getSlider?.();
		if (!slider || !needsServerState(slider)) {
			return;
		}
		void applyQueue.catch(() => {}).then(async () => {
			// eslint-disable-next-line @bitrix24/bitrix24-rules/no-classlist
			if (!futureSliderEmitter || !document.documentElement.classList.contains(hook)) {
				return;
			}
			const version = stateVersion;
			const enabled = await getAuthoritativeState();
			if (futureSliderEmitter && version === stateVersion) {
				await synchronizeSlider(slider, enabled, version);
			}
		}).catch(error => console.error(error));
	}
	function updateFutureSliderSubscription(enabled) {
		if (!enabled) {
			futureSliderEmitter?.unsubscribe('SidePanel.Slider:onLoad', onFutureSliderLoad);
			futureSliderEmitter = null;
			return;
		}
		if (futureSliderEmitter) {
			return;
		}
		const emitter = BX.Event?.EventEmitter;
		if (emitter?.subscribe && emitter?.unsubscribe) {
			emitter.subscribe('SidePanel.Slider:onLoad', onFutureSliderLoad);
			futureSliderEmitter = emitter;
		}
	}

	// eslint-disable-next-line @bitrix24/bitrix24-rules/no-classlist
	updateFutureSliderSubscription(document.documentElement.classList.contains(hook));

	// Shows a state the server holds here and then in the open sliders, also before a write rejects.
	// A slider that delegated the write receives it through its apply queue while its own write
	// waits in the write queue, so the two never wait for each other.
	async function applyConfirmedToOpenDocuments(enabled) {
		stateVersion++;
		await applyConfirmed(enabled);
		await synchronizeOpenSliders(enabled);
	}

	// Server confirmations share one apply queue. User writes have a separate queue so
	// a delegated write cannot block a parent notification sent back to this frame.
	function receiveConfirmed(enabled) {
		stateVersion++;
		const operation = applyQueue.catch(() => {}).then(() => applyConfirmed(enabled));
		applyQueue = operation;
		return operation;
	}
	async function performSetEnabled(enabled) {
		const parent = await getParentCoordinator();
		if (parent) {
			try {
				await parent.setEnabled(enabled);
			} catch (error) {
				// The parent may have applied a reconciled state despite rejecting.
				try {
					await receiveConfirmed(parent.isEnabled());
				} catch {
					// Preserve the parent error.
				}
				throw error;
			}
			return receiveConfirmed(enabled);
		}
		const operation = applyQueue.catch(() => {}).then(async () => {
			let response = null;
			try {
				response = await BX.ajax.runAction('intranet.highcontrastmode.set', {
					json: {
						enabled
					}
				});
			} catch (error) {
				// A lost response may follow a successful POST. Read the server and show
				// its state before rejecting; the next call still performs its own POST.
				try {
					await applyConfirmedToOpenDocuments(await getAuthoritativeState());
				} catch {
					// Preserve the POST error.
				}
				throw error;
			}
			const confirmed = response?.data?.enabled;
			if (confirmed !== enabled) {
				// eslint-disable-next-line @bitrix24/bitrix24-rules/no-typeof
				if (typeof confirmed === 'boolean') {
					// The server stored another value; show what it holds before rejecting.
					try {
						await applyConfirmedToOpenDocuments(confirmed);
					} catch {
						// Preserve the confirmation error.
					}
				}
				throw new Error('High contrast: invalid server confirmation');
			}
			await applyConfirmedToOpenDocuments(enabled);
		});
		applyQueue = operation;
		return operation;
	}
	function setEnabled(enabled) {
		// eslint-disable-next-line @bitrix24/bitrix24-rules/no-typeof
		if (typeof enabled !== 'boolean') {
			return Promise.reject(new TypeError('High contrast: enabled must be boolean'));
		}
		stateVersion++;
		// Serialize user requests before parent discovery. Incoming parent notifications use
		// the separate apply queue, so a parent can still synchronize this child.
		const operation = writeQueue.catch(() => {}).then(() => performSetEnabled(enabled));
		writeQueue = operation;
		return operation;
	}
	const HighContrast = Object.freeze({
		setEnabled,
		// eslint-disable-next-line @bitrix24/bitrix24-rules/no-classlist
		isEnabled: () => document.documentElement.classList.contains(hook),
		receiveConfirmed
	});

	exports.HighContrast = HighContrast;

})(this.BX.Intranet.Bitrix24 = this.BX.Intranet.Bitrix24 || {});
//# sourceMappingURL=high-contrast-api.bundle.js.map
