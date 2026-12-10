import { Dom, Loc, Text, Type } from 'main.core';
import { FocusMonitor, FocusTrap, InteractivityChecker, LiveAnnouncer, type AriaLivePoliteness } from 'ui.a11y';
import { Dialog } from 'ui.system.dialog';

import './dialog-a11y.css';

type DialogA11yOptions = {
	labelNode?: () => ?HTMLElement,
	label?: string,
	announce?: string,
	initialFocus?: () => ?HTMLElement,
	opener?: ?HTMLElement,
	restoreTarget?: () => ?HTMLElement,
	narrow?: boolean,
};

const DIALOG_SELECTOR = '.ui-system-dialog';
const TITLE_SELECTOR = '.ui-system-dialog__header-left';
const CLOSE_BUTTON_SELECTOR = '.ui-system-dialog__header-close-btn';
const NARROW_CLASS = 'biconnector-dialog-a11y--narrow';

export class DialogA11y
{
	#contentNode: HTMLElement;
	#options: DialogA11yOptions;
	#opener: ?HTMLElement;
	#container: ?HTMLElement = null;
	#focusTrap: ?FocusTrap = null;
	#announcer: ?LiveAnnouncer = null;
	#isRestoreSkipped: boolean = false;

	static bind(dialog: Dialog, contentNode: HTMLElement, options: DialogA11yOptions = {}): DialogA11y
	{
		return new DialogA11y(dialog, contentNode, options);
	}

	constructor(dialog: Dialog, contentNode: HTMLElement, options: DialogA11yOptions = {})
	{
		if (!(dialog instanceof Dialog) || !Type.isElementNode(contentNode))
		{
			throw new TypeError('DialogA11y: a dialog of ui.system.dialog and its content node are expected');
		}

		this.#contentNode = contentNode;
		this.#options = Type.isPlainObject(options) ? options : {};
		this.#opener = this.#options.opener === undefined ? DialogA11y.#getActiveElement() : this.#options.opener;

		dialog.subscribe('onShow', this.#handleShow.bind(this));
		dialog.subscribe('onAfterShow', this.#handleAfterShow.bind(this));
		dialog.subscribe('onAfterHide', this.#handleAfterHide.bind(this));
	}

	getOpener(): ?HTMLElement
	{
		return this.#opener;
	}

	/**
	 * A modal window hides the page behind it from some screen readers, a live region of the body included,
	 * so the window says its phrases from a region of its own.
	 */
	announce(message: string, politeness: AriaLivePoliteness = 'polite'): void
	{
		this.#announcer?.announce(message, politeness);
	}

	getAnnouncer(): ?LiveAnnouncer
	{
		return this.#announcer;
	}

	/**
	 * ui.system.dialog draws its header, content and buttons anew on setTitle and setContent: the name,
	 * the name of the close button and a focus that stood in the replaced nodes are put back. A focus parked on
	 * the window itself, for want of its initial element, goes on to that element once it is there.
	 */
	refresh(): void
	{
		const container = this.#container;
		if (!container?.isConnected)
		{
			return;
		}

		this.#applyName(container);
		this.#nameCloseButton(container);

		const activeElement = document.activeElement;
		if (
			!activeElement
			|| activeElement === document.body
			|| activeElement === container
			|| !activeElement.isConnected
		)
		{
			this.#applyInitialFocus(container);
		}
	}

	skipRestore(): void
	{
		this.#isRestoreSkipped = true;
	}

	static #getActiveElement(): ?HTMLElement
	{
		const activeElement = document.activeElement;

		return activeElement && activeElement !== document.body ? activeElement : null;
	}

	#getContainer(): ?HTMLElement
	{
		return this.#contentNode.closest(DIALOG_SELECTOR);
	}

	// The width is limited before the popup adjusts its position, so the narrowed dialog stays centered.
	#handleShow(): void
	{
		const container = this.#getContainer();
		if (!container || this.#options.narrow !== true || Dom.hasClass(container, NARROW_CLASS))
		{
			return;
		}

		this.#setWidthVariable(container, '--biconnector-dialog-a11y-min-width', Dom.style(container, 'minWidth'));
		this.#setWidthVariable(container, '--biconnector-dialog-a11y-max-width', Dom.style(container, 'maxWidth'));
		Dom.addClass(container, NARROW_CLASS);
	}

	#setWidthVariable(container: HTMLElement, name: string, value: ?string): void
	{
		if (Type.isString(value) && /^\d+(\.\d+)?px$/.test(value))
		{
			Dom.style(container, name, value);
		}
	}

	#handleAfterShow(): void
	{
		const container = this.#getContainer();
		if (!container)
		{
			return;
		}

		this.#container = container;

		this.#applyName(container);
		this.#nameCloseButton(container);

		this.#announcer?.destroy();
		this.#announcer = new LiveAnnouncer({ container });
		if (Type.isStringFilled(this.#options.announce))
		{
			this.#announcer.announce(this.#options.announce);
		}

		this.#applyInitialFocus(container);

		if (!this.#hasPlatformFocusTrap(container))
		{
			this.#focusTrap = new FocusTrap(container, { initialFocus: false, restoreFocus: false });
			this.#focusTrap.activate({ initialFocus: false });
		}
	}

	#applyName(container: HTMLElement): void
	{
		const labelNode = this.#getLabelNode(container);
		if (labelNode)
		{
			if (!Type.isStringFilled(labelNode.id))
			{
				labelNode.setAttribute('id', `biconnector-dialog-a11y-title-${Text.getRandom(8).toLowerCase()}`);
			}

			container.setAttribute('aria-labelledby', labelNode.id);
			container.removeAttribute('aria-label');

			return;
		}

		if (Type.isStringFilled(this.#options.label))
		{
			container.setAttribute('aria-label', this.#options.label);
			container.removeAttribute('aria-labelledby');
		}
	}

	#nameCloseButton(container: HTMLElement): void
	{
		const closeButton = container.querySelector(CLOSE_BUTTON_SELECTOR);
		const name = Loc.getMessage('BICONNECTOR_DIALOG_A11Y_CLOSE_ARIA');
		if (closeButton && Type.isStringFilled(name))
		{
			closeButton.setAttribute('aria-label', name);
		}
	}

	#getLabelNode(container: HTMLElement): ?HTMLElement
	{
		if (Type.isFunction(this.#options.labelNode))
		{
			const node = this.#options.labelNode();
			if (Type.isElementNode(node))
			{
				return node;
			}
		}

		if (Type.isStringFilled(this.#options.label))
		{
			return null;
		}

		const title = container.querySelector(TITLE_SELECTOR)?.firstElementChild;

		return title && Type.isStringFilled(title.textContent.trim()) ? title : null;
	}

	#applyInitialFocus(container: HTMLElement): void
	{
		const target = Type.isFunction(this.#options.initialFocus) ? this.#options.initialFocus() : null;
		if (
			Type.isElementNode(target)
			&& container.contains(target)
			&& !target.matches(CLOSE_BUTTON_SELECTOR)
			&& InteractivityChecker.isFocusable(target)
		)
		{
			target.focus({ preventScroll: true });

			return;
		}

		container.setAttribute('tabindex', '-1');
		container.focus({ preventScroll: true });
	}

	// The platform marks the overlay of the dialog it guards with its own focus trap.
	#hasPlatformFocusTrap(container: HTMLElement): boolean
	{
		const overlay = document.getElementById(`popup-window-overlay-${container.id}`);

		return Boolean(overlay?.hasAttribute('data-focus-trap'));
	}

	#handleAfterHide(): void
	{
		if (this.#focusTrap)
		{
			this.#focusTrap.deactivate();
			this.#focusTrap.destroy();
			this.#focusTrap = null;
		}

		const container = this.#container;
		this.#container = null;
		this.#announcer?.destroy();
		this.#announcer = null;

		if (this.#isRestoreSkipped)
		{
			this.#isRestoreSkipped = false;

			return;
		}

		if (!this.#isFocusLost(container))
		{
			return;
		}

		const opener = this.#opener;
		if (opener?.isConnected && InteractivityChecker.isFocusable(opener))
		{
			opener.focus({ preventScroll: true });

			return;
		}

		// The mouse does not need a lost focus looked for, and a field it lands in shows. A screen reader in its
		// browse mode presses with no keydown and no pointerdown: the input stays unknown and the focus is looked for.
		if (FocusMonitor.Instance.getLastInputModality() === 'pointer')
		{
			return;
		}

		const target = Type.isFunction(this.#options.restoreTarget) ? this.#options.restoreTarget() : null;
		if (Type.isElementNode(target) && target.isConnected && InteractivityChecker.isFocusable(target))
		{
			target.focus({ preventScroll: true });

			return;
		}

		FocusMonitor.Instance.restoreFocus();
	}

	#isFocusLost(container: ?HTMLElement): boolean
	{
		const activeElement = document.activeElement;

		return (
			activeElement === null
			|| activeElement === document.body
			|| !activeElement.isConnected
			|| Boolean(container?.contains(activeElement))
		);
	}
}
