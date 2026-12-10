import { Dom, Loc, Tag, Text } from 'main.core';
import { type Popup, PopupManager } from 'main.popup';
import { FocusTrap, InteractivityChecker, LiveAnnouncer } from 'ui.a11y';
import { AirButtonStyle, Button, ButtonSize, ButtonState, CancelButton } from 'ui.buttons';
import { Dialog } from 'ui.system.dialog';
import { Text as TypographyText } from 'ui.system.typography';

import './disconnect-dialog.css';

const DIALOG_WIDTH = 470;

export type DisconnectDialogOptions = {
	companyTitle: string,
	triggerElement: HTMLElement | null,
	onConfirm: () => Promise<void>,
	onDismiss: () => void,
	resolveFocusFallback?: () => HTMLElement | null,
};

export class DisconnectDialog
{
	#options: DisconnectDialogOptions;
	#dialog: Dialog;
	#content: HTMLElement;
	#confirmButton: Button;
	#cancelButton: CancelButton;
	#popup: Popup | null = null;
	#closeButton: HTMLElement | null = null;
	#focusTrap: FocusTrap | null = null;
	#isConfirmed: boolean = false;

	static show(options: DisconnectDialogOptions): DisconnectDialog
	{
		const instance = new DisconnectDialog(options);
		instance.#dialog.show();

		return instance;
	}

	constructor(options: DisconnectDialogOptions)
	{
		this.#options = options;
		this.#content = this.#renderContent();
		this.#confirmButton = this.#createConfirmButton();
		this.#cancelButton = this.#createCancelButton();
		this.#dialog = this.#createDialog();
	}

	#renderContent(): HTMLElement
	{
		// The id links the popup container to its description; a random suffix keeps two live dialogs apart.
		const content = Tag.render`
			<div
				class="hr-hcmlink-disconnect-dialog"
				id="hr-hcmlink-disconnect-dialog-text-${Text.getRandom().toLowerCase()}"
				data-testid="hcmlink-disconnect-dialog-content"
			></div>
		`;

		Dom.append(
			TypographyText.render(
				Loc.getMessage('HUMANRESOURCES_HCMLINK_COMPANY_LIST_DISCONNECT_DIALOG_TEXT', {
					'#COMPANY_NAME#': this.#options.companyTitle,
				}),
				{ size: 'md', tag: 'p' },
			),
			content,
		);

		return content;
	}

	#createConfirmButton(): Button
	{
		return new Button({
			text: Loc.getMessage('HUMANRESOURCES_HCMLINK_COMPANY_LIST_DISCONNECT_DIALOG_CONFIRM'),
			useAirDesign: true,
			size: ButtonSize.LARGE,
			style: AirButtonStyle.FILLED_ALERT,
			props: { 'data-testid': 'hcmlink-disconnect-dialog-confirm-btn' },
			onclick: this.#handleConfirm,
		});
	}

	#createCancelButton(): CancelButton
	{
		return new CancelButton({
			// The preset substitutes its own text when the option is omitted.
			text: Loc.getMessage('HUMANRESOURCES_HCMLINK_COMPANY_LIST_DISCONNECT_DIALOG_CANCEL'),
			useAirDesign: true,
			size: ButtonSize.LARGE,
			style: AirButtonStyle.PLAIN,
			props: { 'data-testid': 'hcmlink-disconnect-dialog-cancel-btn' },
			onclick: (): void => this.#dialog.hide(),
		});
	}

	#createDialog(): Dialog
	{
		return new Dialog({
			title: Loc.getMessage('HUMANRESOURCES_HCMLINK_COMPANY_LIST_DISCONNECT_DIALOG_TITLE'),
			content: this.#content,
			width: DIALOG_WIDTH,
			hasOverlay: true,
			// Every way out is listed here on purpose: all of them are shut once the request is sent.
			hasCloseButton: true,
			closeByEsc: true,
			closeByClickOutside: true,
			centerButtons: [this.#confirmButton, this.#cancelButton],
			events: {
				onAfterShow: this.#handleAfterShow,
				onHide: this.#handleHide,
				onAfterHide: this.#handleAfterHide,
			},
		});
	}

	#handleConfirm = async (): Promise<void> => {
		if (this.#isConfirmed)
		{
			return;
		}

		this.#isConfirmed = true;
		this.#confirmButton.setState(ButtonState.WAITING);
		this.#lockExits();

		try
		{
			await this.#options.onConfirm();
		}
		catch
		{
			// The scenario reports its own failures: what reaches a click handler from here would only
			// become an unhandled rejection.
		}
		finally
		{
			this.#dialog.hide();
		}
	};

	// The request cannot be recalled, so from here on the dialog offers no way out: "do not
	// disconnect" pressed while the request is in flight would leave the user with a disconnected
	// integration they have just refused.
	#lockExits(): void
	{
		// Disabling the focused exit would drop the focus to the body, and both exits can hold it. The
		// confirmation button stays focusable while it waits and carries the state of the operation.
		this.#confirmButton.getContainer().focus();

		this.#cancelButton.setDisabled(true);

		if (this.#closeButton !== null)
		{
			this.#closeButton.disabled = true;
		}

		this.#popup?.setClosingByEsc(false);
		this.#popup?.setAutoHide(false);
	}

	#handleAfterShow = (): void => {
		const container = this.#content.closest('[role="dialog"]');
		if (container === null)
		{
			// ui.system.dialog changed its markup: keep the initial focus and compensate the missing
			// accessible name and description with a single announcement.
			this.#cancelButton.getContainer().focus();
			LiveAnnouncer.announce(
				`${Loc.getMessage('HUMANRESOURCES_HCMLINK_COMPANY_LIST_DISCONNECT_DIALOG_TITLE')} ${this.#content.textContent}`,
				'assertive',
			);

			return;
		}

		Dom.attr(container, {
			'data-testid': 'hcmlink-disconnect-dialog',
			'aria-label': Loc.getMessage('HUMANRESOURCES_HCMLINK_COMPANY_LIST_DISCONNECT_DIALOG_TITLE'),
			'aria-describedby': this.#content.id,
		});

		// main.popup renders the popup id as the id of its container, so the instance is reachable
		// from here - and with it the closing by Esc and by a click outside.
		this.#popup = PopupManager.getPopupById(container.id);

		// ui.system.dialog renders its close button without an accessible name; name it here until
		// the design system does it itself.
		this.#closeButton = container.querySelector('.ui-system-dialog__header-close-btn');
		if (this.#closeButton !== null)
		{
			Dom.attr(this.#closeButton, {
				'data-testid': 'hcmlink-disconnect-dialog-close-btn',
				'aria-label': Loc.getMessage('HUMANRESOURCES_HCMLINK_COMPANY_LIST_DISCONNECT_DIALOG_CLOSE'),
			});
		}

		this.#focusTrap = new FocusTrap(container, {
			isolateOutside: true,
			looped: true,
			initialFocus: (): HTMLElement => this.#cancelButton.getContainer(),
			restoreFocus: this.#resolveRestoreFocusTarget,
		});

		this.#focusTrap.activate();
	};

	#handleHide = (): void => {
		if (!this.#isConfirmed)
		{
			this.#options.onDismiss();
		}
	};

	#handleAfterHide = (): void => {
		this.#focusTrap?.destroy();
		this.#focusTrap = null;
		this.#popup = null;
		this.#closeButton = null;
	};

	#resolveRestoreFocusTarget = (): HTMLElement | null => {
		const { triggerElement, resolveFocusFallback } = this.#options;
		if (triggerElement !== null && InteractivityChecker.isFocusable(triggerElement))
		{
			return triggerElement;
		}

		const fallback = resolveFocusFallback?.() ?? null;
		if (fallback === null)
		{
			return null;
		}

		if (!fallback.hasAttribute('tabindex'))
		{
			Dom.attr(fallback, 'tabindex', '-1');
		}

		return fallback;
	};
}
