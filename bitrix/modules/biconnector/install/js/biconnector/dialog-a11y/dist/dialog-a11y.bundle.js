/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, ui_a11y, ui_system_dialog) {
	'use strict';

	const DIALOG_SELECTOR = '.ui-system-dialog';
	const TITLE_SELECTOR = '.ui-system-dialog__header-left';
	const CLOSE_BUTTON_SELECTOR = '.ui-system-dialog__header-close-btn';
	const NARROW_CLASS = 'biconnector-dialog-a11y--narrow';
	class DialogA11y {
		#contentNode;
		#options;
		#opener;
		#container = null;
		#focusTrap = null;
		#announcer = null;
		#isRestoreSkipped = false;
		static bind(dialog, contentNode, options = {}) {
			return new DialogA11y(dialog, contentNode, options);
		}
		constructor(dialog, contentNode, options = {}) {
			if (!(dialog instanceof ui_system_dialog.Dialog) || !main_core.Type.isElementNode(contentNode)) {
				throw new TypeError('DialogA11y: a dialog of ui.system.dialog and its content node are expected');
			}
			this.#contentNode = contentNode;
			this.#options = main_core.Type.isPlainObject(options) ? options : {};
			this.#opener = this.#options.opener === undefined ? DialogA11y.#getActiveElement() : this.#options.opener;
			dialog.subscribe('onShow', this.#handleShow.bind(this));
			dialog.subscribe('onAfterShow', this.#handleAfterShow.bind(this));
			dialog.subscribe('onAfterHide', this.#handleAfterHide.bind(this));
		}
		getOpener() {
			return this.#opener;
		}

		/**
		 * A modal window hides the page behind it from some screen readers, a live region of the body included,
		 * so the window says its phrases from a region of its own.
		 */
		announce(message, politeness = 'polite') {
			this.#announcer?.announce(message, politeness);
		}
		getAnnouncer() {
			return this.#announcer;
		}

		/**
		 * ui.system.dialog draws its header, content and buttons anew on setTitle and setContent: the name,
		 * the name of the close button and a focus that stood in the replaced nodes are put back. A focus parked on
		 * the window itself, for want of its initial element, goes on to that element once it is there.
		 */
		refresh() {
			const container = this.#container;
			if (!container?.isConnected) {
				return;
			}
			this.#applyName(container);
			this.#nameCloseButton(container);
			const activeElement = document.activeElement;
			if (!activeElement || activeElement === document.body || activeElement === container || !activeElement.isConnected) {
				this.#applyInitialFocus(container);
			}
		}
		skipRestore() {
			this.#isRestoreSkipped = true;
		}
		static #getActiveElement() {
			const activeElement = document.activeElement;
			return activeElement && activeElement !== document.body ? activeElement : null;
		}
		#getContainer() {
			return this.#contentNode.closest(DIALOG_SELECTOR);
		}

		// The width is limited before the popup adjusts its position, so the narrowed dialog stays centered.
		#handleShow() {
			const container = this.#getContainer();
			if (!container || this.#options.narrow !== true || main_core.Dom.hasClass(container, NARROW_CLASS)) {
				return;
			}
			this.#setWidthVariable(container, '--biconnector-dialog-a11y-min-width', main_core.Dom.style(container, 'minWidth'));
			this.#setWidthVariable(container, '--biconnector-dialog-a11y-max-width', main_core.Dom.style(container, 'maxWidth'));
			main_core.Dom.addClass(container, NARROW_CLASS);
		}
		#setWidthVariable(container, name, value) {
			if (main_core.Type.isString(value) && /^\d+(\.\d+)?px$/.test(value)) {
				main_core.Dom.style(container, name, value);
			}
		}
		#handleAfterShow() {
			const container = this.#getContainer();
			if (!container) {
				return;
			}
			this.#container = container;
			this.#applyName(container);
			this.#nameCloseButton(container);
			this.#announcer?.destroy();
			this.#announcer = new ui_a11y.LiveAnnouncer({
				container
			});
			if (main_core.Type.isStringFilled(this.#options.announce)) {
				this.#announcer.announce(this.#options.announce);
			}
			this.#applyInitialFocus(container);
			if (!this.#hasPlatformFocusTrap(container)) {
				this.#focusTrap = new ui_a11y.FocusTrap(container, {
					initialFocus: false,
					restoreFocus: false
				});
				this.#focusTrap.activate({
					initialFocus: false
				});
			}
		}
		#applyName(container) {
			const labelNode = this.#getLabelNode(container);
			if (labelNode) {
				if (!main_core.Type.isStringFilled(labelNode.id)) {
					labelNode.setAttribute('id', `biconnector-dialog-a11y-title-${main_core.Text.getRandom(8).toLowerCase()}`);
				}
				container.setAttribute('aria-labelledby', labelNode.id);
				container.removeAttribute('aria-label');
				return;
			}
			if (main_core.Type.isStringFilled(this.#options.label)) {
				container.setAttribute('aria-label', this.#options.label);
				container.removeAttribute('aria-labelledby');
			}
		}
		#nameCloseButton(container) {
			const closeButton = container.querySelector(CLOSE_BUTTON_SELECTOR);
			const name = main_core.Loc.getMessage('BICONNECTOR_DIALOG_A11Y_CLOSE_ARIA');
			if (closeButton && main_core.Type.isStringFilled(name)) {
				closeButton.setAttribute('aria-label', name);
			}
		}
		#getLabelNode(container) {
			if (main_core.Type.isFunction(this.#options.labelNode)) {
				const node = this.#options.labelNode();
				if (main_core.Type.isElementNode(node)) {
					return node;
				}
			}
			if (main_core.Type.isStringFilled(this.#options.label)) {
				return null;
			}
			const title = container.querySelector(TITLE_SELECTOR)?.firstElementChild;
			return title && main_core.Type.isStringFilled(title.textContent.trim()) ? title : null;
		}
		#applyInitialFocus(container) {
			const target = main_core.Type.isFunction(this.#options.initialFocus) ? this.#options.initialFocus() : null;
			if (main_core.Type.isElementNode(target) && container.contains(target) && !target.matches(CLOSE_BUTTON_SELECTOR) && ui_a11y.InteractivityChecker.isFocusable(target)) {
				target.focus({
					preventScroll: true
				});
				return;
			}
			container.setAttribute('tabindex', '-1');
			container.focus({
				preventScroll: true
			});
		}

		// The platform marks the overlay of the dialog it guards with its own focus trap.
		#hasPlatformFocusTrap(container) {
			const overlay = document.getElementById(`popup-window-overlay-${container.id}`);
			return Boolean(overlay?.hasAttribute('data-focus-trap'));
		}
		#handleAfterHide() {
			if (this.#focusTrap) {
				this.#focusTrap.deactivate();
				this.#focusTrap.destroy();
				this.#focusTrap = null;
			}
			const container = this.#container;
			this.#container = null;
			this.#announcer?.destroy();
			this.#announcer = null;
			if (this.#isRestoreSkipped) {
				this.#isRestoreSkipped = false;
				return;
			}
			if (!this.#isFocusLost(container)) {
				return;
			}
			const opener = this.#opener;
			if (opener?.isConnected && ui_a11y.InteractivityChecker.isFocusable(opener)) {
				opener.focus({
					preventScroll: true
				});
				return;
			}

			// The mouse does not need a lost focus looked for, and a field it lands in shows. A screen reader in its
			// browse mode presses with no keydown and no pointerdown: the input stays unknown and the focus is looked for.
			if (ui_a11y.FocusMonitor.Instance.getLastInputModality() === 'pointer') {
				return;
			}
			const target = main_core.Type.isFunction(this.#options.restoreTarget) ? this.#options.restoreTarget() : null;
			if (main_core.Type.isElementNode(target) && target.isConnected && ui_a11y.InteractivityChecker.isFocusable(target)) {
				target.focus({
					preventScroll: true
				});
				return;
			}
			ui_a11y.FocusMonitor.Instance.restoreFocus();
		}
		#isFocusLost(container) {
			const activeElement = document.activeElement;
			return activeElement === null || activeElement === document.body || !activeElement.isConnected || Boolean(container?.contains(activeElement));
		}
	}

	exports.DialogA11y = DialogA11y;

})(this.BX.BIConnector = this.BX.BIConnector || {}, BX, BX.UI.Accessibility, BX.UI.System);
//# sourceMappingURL=dialog-a11y.bundle.js.map
