/* eslint-disable */
this.BX = this.BX || {};
this.BX.Intranet = this.BX.Intranet || {};
(function (exports) {
	'use strict';

	// This bundle runs before the page's main.core extension and owns mutable DOM state.
	/* eslint-disable
		 @bitrix24/bitrix24-rules/no-classlist,
		 @bitrix24/bitrix24-rules/no-native-events-binding,
		 no-param-reassign,
		 max-lines-per-function
	*/
	const contentLight = '--ui-context-content-light';
	const otherContexts = ['--ui-context-edge-dark', '--ui-context-edge-light', '--ui-context-content-dark'];
	const selectors = {
		body: 'body',
		leftMenu: '.app__left-menu',
		menuItems: '#menu-items-block',
		rightBar: '#right-bar'
	};
	const chatEvents = ['SidePanel.Slider:onOpening', 'IM.Layout:onLayoutChange'];
	const hook = '--ui-context-high-contrast';
	const HighContrastContext = {
		applied: false,
		state: null,
		isApplied() {
			return this.applied;
		},
		apply() {
			if (this.applied) {
				return;
			}
			this.applied = true;
			const state = {
				watched: new Map(),
				emitter: null,
				initialize: null,
				bindChatMenu: null
			};
			this.state = state;
			document.documentElement.classList.add(hook);
			const currentTheme = () => {
				const body = document.body;
				if (body?.classList.contains('bitrix24-light-theme')) {
					return 'light';
				}
				if (body?.classList.contains('bitrix24-dark-theme')) {
					return 'dark';
				}
				if (body?.classList.contains('bitrix24-default-theme')) {
					return 'default';
				}
				return null;
			};
			const serverClasses = element => element === document.body ? (element.dataset.hcBaseClasses || '').split(/\s+/).filter(name => otherContexts.includes(name) || name === 'bitrix24-light-theme') : [];
			const normalize = entry => {
				if (!this.applied || this.state !== state) {
					return;
				}
				const {
					element
				} = entry;
				const incoming = otherContexts.filter(name => element.classList.contains(name));
				if (incoming.length > 0) {
					entry.saved = new Set(incoming);
				}
				if (element === document.body) {
					const theme = currentTheme();
					if (theme && theme !== entry.theme) {
						entry.theme = theme;
						entry.saved = new Set([theme === 'light' ? '--ui-context-edge-dark' : '--ui-context-edge-light']);
						entry.lightTheme = theme === 'light';
					} else if (element.classList.contains('bitrix24-light-theme')) {
						entry.lightTheme = true;
					}
				}
				const displaced = element === document.body ? [...otherContexts, 'bitrix24-light-theme'] : otherContexts;
				if (!element.classList.contains(contentLight) || displaced.some(name => element.classList.contains(name))) {
					element.classList.remove(...displaced);
					element.classList.add(contentLight);
				}
			};
			state.normalize = normalize;
			const restore = entry => {
				entry.observer.disconnect();
				if (!entry.hadContentLight) {
					entry.element.classList.remove(contentLight);
				}
				if (entry.element.id === 'right-bar') {
					const count = window.BX?.SidePanel?.Instance?.getOpenSlidersCount?.();
					if (Number.isInteger(count)) {
						entry.saved = new Set(count > 0 ? ['--ui-context-edge-dark'] : []);
					}
				}

				// The menu toggles its dark edge together with sliding mode on the app root. Dropping the edge
				// from a normalized element leaves no class for normalize to record, so follow the app root.
				const app = entry.element.id === 'menu-items-block' ? document.querySelector('.js-app') : null;
				if (app?.classList.contains('menu-sliding-mode')) {
					entry.saved.add('--ui-context-edge-dark');
				} else if (app) {
					entry.saved.delete('--ui-context-edge-dark');
				}
				entry.element.classList.add(...entry.saved);
				if (entry.element === document.body && entry.lightTheme) {
					entry.element.classList.add('bitrix24-light-theme');
				}
			};
			state.restore = restore;
			const watch = (key, element) => {
				const previous = state.watched.get(key);
				if (previous?.element === element) {
					return;
				}
				if (previous) {
					restore(previous);
					state.watched.delete(key);
				}
				if (!element || !this.applied || this.state !== state) {
					return;
				}
				const savedContexts = otherContexts.filter(name => element.classList.contains(name));
				const base = serverClasses(element);
				const baseContexts = base.filter(name => otherContexts.includes(name));
				const isBody = element === document.body;
				const baseLightTheme = base.includes('bitrix24-light-theme');
				const entry = {
					element,
					saved: new Set([...savedContexts, ...baseContexts]),
					hadContentLight: element.classList.contains(contentLight) && base.length === 0,
					lightTheme: isBody && (element.classList.contains('bitrix24-light-theme') || baseLightTheme),
					theme: isBody ? currentTheme() || (baseLightTheme ? 'light' : null) : null
				};
				entry.observer = new MutationObserver(() => normalize(entry));
				entry.observer.observe(element, {
					attributes: true,
					attributeFilter: ['class']
				});
				state.watched.set(key, entry);
				normalize(entry);
			};
			state.bindChatMenu = () => watch('chatMenu', document.getElementById('im-chat-menu'));
			state.initialize = () => {
				if (!this.applied || this.state !== state) {
					return;
				}
				for (const [key, selector] of Object.entries(selectors)) {
					watch(key, document.querySelector(selector));
				}
				state.bindChatMenu();
				state.emitter = window.BX?.Event?.EventEmitter;
				for (const name of chatEvents) {
					state.emitter?.subscribe(name, state.bindChatMenu);
				}
			};
			if (document.readyState === 'loading') {
				document.addEventListener('DOMContentLoaded', state.initialize, {
					once: true
				});
			} else {
				state.initialize();
			}
		},
		remove() {
			if (!this.applied) {
				return;
			}
			const state = this.state;
			for (const entry of state.watched.values()) {
				state.normalize(entry);
			}
			this.applied = false;
			this.state = null;
			document.removeEventListener('DOMContentLoaded', state.initialize);
			for (const name of chatEvents) {
				state.emitter?.unsubscribe(name, state.bindChatMenu);
			}
			for (const entry of state.watched.values()) {
				state.restore(entry);
			}
			state.watched.clear();
			document.body?.removeAttribute('data-hc-base-classes');
			document.documentElement.classList.remove(hook);
		}
	};

	// The server hook is checked before main.core helpers are guaranteed to exist.
	/* eslint-disable @bitrix24/bitrix24-rules/no-classlist */
	// The full document carries the hook on <html>; the slider wrapper needs an
	// explicit server marker. A late API load has neither until POST is confirmed.
	if (document.currentScript?.dataset.hcServerEnabled === 'true' || document.documentElement.classList.contains('--ui-context-high-contrast')) {
		HighContrastContext.apply();
	}

	exports.HighContrastContext = HighContrastContext;

})(this.BX.Intranet.Bitrix24 = this.BX.Intranet.Bitrix24 || {});
//# sourceMappingURL=high-contrast-context.bundle.js.map
