import { Dom, Loc } from 'main.core';
import { PopupManager, type Popup } from 'main.popup';
import { FocusTrap } from 'ui.a11y';
import { AirButtonStyle, Button } from 'ui.buttons';
import { Dialog } from 'ui.system.dialog';

import './publish-confirmation-dialog.css';

const DIALOG_WIDTH = 420;
// The consequences keep the look of this window wherever they are built: the callers hand over a node
// with their own text and nothing else, so the class goes on here and not in each of them.
const CONSEQUENCES_CLASS = 'editor-chart-publish-consequences';
const POPUP_SELECTOR = '.popup-window';
const OVERLAY_ID_PREFIX = 'popup-window-overlay-';

export type PublishConfirmationOptions = {
	title: string,
	// The consequences of the publication, already built: the dialog only shows them and names them as
	// its own description, so the id of the node is expected to be there.
	consequences: HTMLElement,
	// Where the focus goes when the dialog is over. A function, because it is resolved at that moment:
	// by then the surface the publication was started from may have been re-created by a render.
	focusOwner: () => ?HTMLElement,
	// The wording of the two answers, for an operation that is not a publication. Left out, the dialog
	// speaks of publishing - every caller that publishes keeps the words it already had.
	confirmText?: ?string,
	cancelText?: ?string,
	// An operation that takes the running scheme away instead of publishing one: the agreement is then
	// the alerting button of the design system, so a loss is not offered in the button of a gain.
	isAlert?: boolean,
	// Where the keyboard starts once the dialog is shown. 'cancel' puts it on the refusal, for an operation
	// where a press of Enter right after the gesture that asked must not agree to a loss. Left out, the
	// trap decides, as it always did.
	initialFocus?: 'cancel',
};

/**
 * The question every publication asks before it goes through: the consequences named by the server, an
 * agreement to them and a refusal. The window itself is the dialog of the design system - the same one
 * the choice of the audience just before it is shown in - so the two steps of one publication look like
 * one thing and the answer is named by what it does rather than by "continue".
 */
export class PublishConfirmationDialog
{
	#options: PublishConfirmationOptions;
	#dialog: Dialog;
	#cancelButton: Button;
	#resolve: ((agreed: boolean) => void) | null = null;
	#focusTrap: FocusTrap | null = null;

	static open(options: PublishConfirmationOptions): Promise<boolean>
	{
		return new this(options).open();
	}

	constructor(options: PublishConfirmationOptions)
	{
		this.#options = options;
		Dom.addClass(this.#options.consequences, CONSEQUENCES_CLASS);
		this.#dialog = this.#createDialog();
	}

	open(): Promise<boolean>
	{
		return new Promise((resolve) => {
			this.#resolve = resolve;
			this.#dialog.show();
			// Both need the popup, and it exists only once the dialog has been shown: it is built by
			// the show and kept private by ui.system.dialog.
			this.#describeDialog();
			this.#holdFocus();
			this.#answerOnDestroy();
		});
	}

	/**
	 * Closes the dialog from outside, as a refusal: the operation it asks about has become impossible
	 * while it was open. Safe to call again and after an answer - an agreement given stays an agreement.
	 */
	close(): void
	{
		this.#dialog.hide();
		// The hide answers through onHide; a popup no longer shown does not emit it, so the answer and the
		// release are given here too - both happen only once.
		this.#finish(false);
		this.#releaseFocus();
	}

	#createDialog(): Dialog
	{
		const confirmButton = new Button({
			text: this.#options.confirmText
				?? Loc.getMessage('BIZPROCDESIGNER_EDITOR_PUBLISH_CONFIRM_PUBLISH'),
			useAirDesign: true,
			style: this.#options.isAlert === true ? AirButtonStyle.FILLED_ALERT : AirButtonStyle.FILLED,
			dataset: { testid: 'bizprocdesigner-publish-confirm' },
		});

		const cancelButton = new Button({
			text: this.#options.cancelText
				?? Loc.getMessage('BIZPROCDESIGNER_EDITOR_PUBLISH_CONFIRM_CANCEL'),
			useAirDesign: true,
			style: AirButtonStyle.PLAIN,
			dataset: { testid: 'bizprocdesigner-publish-cancel' },
		});
		this.#cancelButton = cancelButton;

		const dialog = new Dialog({
			title: this.#options.title,
			content: this.#options.consequences,
			width: DIALOG_WIDTH,
			hasOverlay: true,
			// The publisher is agreeing to an irreversible operation: it is ended by an answer, by the
			// cross or by Escape, and never by a click that happened to land beside the window.
			closeByClickOutside: false,
			closeByEsc: true,
			centerButtons: [confirmButton, cancelButton],
			events: {
				// Escape and the cross end the publication the same way as the refusal does, and the
				// keyboard is let go of on every way out alike - an agreement included.
				onHide: () => {
					this.#finish(false);
					this.#releaseFocus();
				},
			},
		});

		confirmButton.bindEvent('click', () => {
			this.#finish(true);
			dialog.hide();
		});
		cancelButton.bindEvent('click', () => dialog.hide());

		return dialog;
	}

	/**
	 * The consequences are the description of the dialog, and the platform names a description by the id
	 * of its node: the attribute goes on the window itself, the node stays inside it. The question is the
	 * name of the dialog, and ui.system.dialog draws its header itself without telling the popup of it -
	 * so a screen reader would meet an unnamed window, and the name is given here.
	 */
	#describeDialog(): void
	{
		const container = this.#popupContainer();
		if (container === null)
		{
			return;
		}

		Dom.attr(container, 'aria-label', this.#options.title);
		Dom.attr(container, 'aria-describedby', this.#options.consequences.id);
	}

	/**
	 * The keyboard must not leave a dialog of an irreversible operation, and the focus must come back to
	 * the surface that started the publication. The platform gives a popup a trap of its own only where
	 * the portal switched that setting on, and ui.system.dialog builds its popup without asking for one -
	 * so the trap is made here, exactly as the platform makes it: the background goes inert, the overlay
	 * is marked as belonging to this trap so it is not switched off together with the background, and the
	 * target of the return is named instead of being whatever the browser left behind.
	 */
	#holdFocus(): void
	{
		const container = this.#popupContainer();
		if (container === null)
		{
			return;
		}

		const platformTrap = this.#popup()?.getFocusTrap() ?? null;
		if (platformTrap !== null)
		{
			platformTrap.setRestoreFocus(this.#options.focusOwner);
			// The platform trap is activated only when the opening animation is over, and it leaves a focus
			// already inside the window where it is - so the refusal is focused right away.
			this.#refusalElement()?.focus({ preventScroll: true });

			return;
		}

		const refusal = this.#refusalElement();
		const initialFocus = ['[data-autofocus]', 'container'];
		this.#focusTrap = new FocusTrap(container, {
			initialFocus: refusal === null ? initialFocus : [() => refusal, ...initialFocus],
			isolateOutside: true,
			restoreFocus: this.#options.focusOwner,
		});

		const overlay = document.getElementById(`${OVERLAY_ID_PREFIX}${container.id}`);
		if (overlay !== null)
		{
			Dom.attr(overlay, 'data-focus-trap', this.#focusTrap.getId());
		}

		this.#focusTrap.activate();
	}

	// A popup destroyed while shown is gone without a hide: the answer and the keyboard would be left
	// hanging on it. After a hide the popup is destroyed too, and then there is nothing left to do.
	#answerOnDestroy(): void
	{
		this.#popup()?.subscribeOnce('onDestroy', () => {
			this.#finish(false);
			this.#releaseFocus();
		});
	}

	#releaseFocus(): void
	{
		// Deactivating is what gives the focus back, so it happens on the way out and only once.
		this.#focusTrap?.destroy();
		this.#focusTrap = null;
	}

	#refusalElement(): ?HTMLElement
	{
		return this.#options.initialFocus === 'cancel' ? this.#cancelButton.getContainer() : null;
	}

	#popupContainer(): ?HTMLElement
	{
		return this.#options.consequences.closest(POPUP_SELECTOR) ?? null;
	}

	#popup(): ?Popup
	{
		const container = this.#popupContainer();

		return container === null ? null : (PopupManager.getPopupById(container.id) ?? null);
	}

	// Answers once: an agreement closes the dialog, and the hide that follows it must not turn the
	// answer into a refusal.
	#finish(agreed: boolean): void
	{
		const resolve = this.#resolve;
		if (resolve === null)
		{
			return;
		}

		this.#resolve = null;
		resolve(agreed);
	}
}
