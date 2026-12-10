/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, ui_hint) {
	'use strict';

	const instances = new WeakMap();

	/**
	 * The text of a hint as `ui.hint` renders it for the mouse.
	 */
	function getHintHtml(node) {
		let text = node.getAttribute('data-hint') ?? '';
		if (!node.hasAttribute('data-hint-html')) {
			text = main_core.Text.encode(text);
		}
		return text.trim().replaceAll(/\r?\n/g, '<br>');
	}

	/**
	 * Shows the `ui.hint` of a carrier by the focus and hides it when the focus leaves or by Esc.
	 * A root has one helper: a grid that redraws its rows binds the same root again and keeps one manager.
	 * The hint hides at once, without its anchor: for an interactive anchor the manager closes the hint a moment later,
	 * and by then it would close the hint the next focused carrier has just shown.
	 */
	class FocusHint {
		#root;
		#options;
		#ownManager = null;
		#shown = null;
		#handlers = [];
		static bind(root, options = {}) {
			if (!main_core.Type.isDomNode(root)) {
				return null;
			}
			const existing = instances.get(root);
			if (existing) {
				existing.#initMouse();
				return existing;
			}
			const instance = new FocusHint(root, options);
			instances.set(root, instance);
			return instance;
		}
		constructor(root, options) {
			this.#root = root;
			this.#options = options;
			if (main_core.Type.isPlainObject(options.popupParameters)) {
				this.#ownManager = ui_hint.Hint.createInstance({
					popupParameters: options.popupParameters
				});
				this.#initMouse();
			}
			this.#listen('focusin', this.#onFocusIn);
			this.#listen('focusout', this.#onFocusOut);
			this.#listen('keydown', this.#onKeyDown);
		}
		getManager() {
			if (main_core.Type.isFunction(this.#options.getManager)) {
				return this.#options.getManager();
			}
			return this.#ownManager ?? ui_hint.Hint;
		}
		show(node = this.#root) {
			const manager = this.getManager();
			const getText = main_core.Type.isFunction(this.#options.getText) ? this.#options.getText : getHintHtml;
			const html = getText(node);
			if (!manager || !main_core.Type.isStringFilled(html)) {
				return false;
			}
			if (this.#shown && (this.#shown.node !== node || this.#shown.manager !== manager)) {
				this.hide();
			}
			manager.show(node, html, node.hasAttribute('data-hint-center'), false);
			this.#shown = {
				node,
				manager
			};
			return true;
		}
		hide() {
			if (!this.#shown) {
				return false;
			}
			const {
				manager
			} = this.#shown;
			this.#shown = null;
			manager.hide();
			return true;
		}
		isShown() {
			return this.#shown !== null;
		}

		/**
		 * A hint the caller showed another way, by the pointer, belongs to the node: blur and Esc hide it.
		 */
		adopt(node) {
			const manager = this.getManager();
			if (manager) {
				this.#shown = {
					node,
					manager
				};
			}
		}

		/**
		 * The hint is gone by other means, by the pointer leaving: there is nothing to hide.
		 */
		forget() {
			this.#shown = null;
		}
		destroy() {
			this.#handlers.forEach(([eventName, handler]) => main_core.Event.unbind(this.#root, eventName, handler));
			this.#handlers = [];
			this.hide();
			if (instances.get(this.#root) === this) {
				instances.delete(this.#root);
			}
		}
		#listen(eventName, handler) {
			const bound = handler.bind(this);
			this.#handlers.push([eventName, bound]);
			main_core.Event.bind(this.#root, eventName, bound);
		}
		#initMouse() {
			this.#ownManager?.init?.(this.#root);
		}
		#getCarrier(target) {
			if (!main_core.Type.isElementNode(target) || !this.#root.contains(target)) {
				return null;
			}
			const {
				selector
			} = this.#options;
			if (!main_core.Type.isStringFilled(selector)) {
				return this.#root;
			}
			const carrier = target.closest(selector);
			return carrier && this.#root.contains(carrier) ? carrier : null;
		}
		#onFocusIn(event) {
			const carrier = this.#getCarrier(event.target);
			if (!carrier) {
				return;
			}
			if (this.#options.focusVisibleOnly && !carrier.matches(':focus-visible')) {
				return;
			}
			if (main_core.Type.isFunction(this.#options.canShow) && !this.#options.canShow(carrier)) {
				return;
			}
			this.show(carrier);
		}
		#onFocusOut(event) {
			if (this.#shown && this.#shown.node.contains(event.target)) {
				this.hide();
			}
		}
		#onKeyDown(event) {
			if (event.key !== 'Escape' || !this.#shown || !this.#shown.node.contains(event.target)) {
				return;
			}

			// Only a hidden hint takes Esc away: otherwise it belongs to the slider or the window around.
			if (this.hide()) {
				if (this.#options.escapePreventsDefault) {
					event.preventDefault();
				}
				event.stopPropagation();
			}
		}
	}

	exports.FocusHint = FocusHint;

})(this.BX.BIConnector = this.BX.BIConnector || {}, BX, BX.UI);
//# sourceMappingURL=focus-hint.bundle.js.map
