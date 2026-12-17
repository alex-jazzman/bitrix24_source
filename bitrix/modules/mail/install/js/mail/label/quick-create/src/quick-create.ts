import { Dom, Event, Loc, Tag, Text, Type } from 'main.core';
import { LiveAnnouncer } from 'ui.a11y';
import { AirButtonStyle, Button, type ButtonOptions } from 'ui.buttons';
import { Dialog } from 'ui.system.dialog';
import { Input } from 'ui.system.input';
import { Menu, type MenuItemOptions, type MenuOptions } from 'ui.system.menu';

import { apiClient, type LabelDto } from 'mail.label.core';
import { ColorSelect } from 'mail.label.form-controls';

import './css/quick-create.css';

const ALL_MAILBOXES = 0;

export type QuickCreateMailbox = {
	id: number,
	name: string,
};

export type QuickCreateOptions = {
	// The mailbox the label belongs to; 0 keeps it visible in every mailbox of the user.
	mailboxId?: number,
	mailboxes?: QuickCreateMailbox[],
	onCreated?: (label: LabelDto) => void,
	// The automatic rules are the reason the full form exists; the dialog only shows the way there.
	onAdvanced?: (draft: { name: string, color: string, mailboxId: number }) => void,
};

/**
 * Creating a label without leaving the mail screen. The dialog asks for the same things the full
 * form opens with — the name, the mailbox and the color — and leaves the automatic rules to it.
 */
export class QuickCreate
{
	#options: QuickCreateOptions;
	#mailboxes: QuickCreateMailbox[];
	#mailboxId: number;
	#dialog: Dialog | null = null;

	#input: Input;
	#inputContainer: HTMLElement;
	#mailboxContainer: HTMLElement;
	#colorContainer: HTMLElement;
	#errorElement: HTMLElement;
	#mailboxInput: Input | null = null;
	#mailboxMenu: Menu | null = null;
	#colorSelect: ColorSelect | null = null;

	#submitButton: Button;
	#cancelButton: Button;
	#advancedButton: HTMLButtonElement | null = null;
	#isSubmitting: boolean = false;

	constructor(options: QuickCreateOptions)
	{
		this.#options = options;
		this.#mailboxes = options.mailboxes ?? [];
		this.#mailboxId = options.mailboxId ?? ALL_MAILBOXES;

		this.#input = new Input({
			label: Loc.getMessage('MAIL_LABEL_QUICK_CREATE_NAME_LABEL') ?? '',
			placeholder: Loc.getMessage('MAIL_LABEL_QUICK_CREATE_NAME_PLACEHOLDER') ?? '',
			ariaLabel: Loc.getMessage('MAIL_LABEL_QUICK_CREATE_NAME_LABEL') ?? '',
			dataTestId: 'label-quick-create-name',
		});

		this.#inputContainer = Tag.render`<div class="mail-label-quick-create__field"></div>`;
		this.#mailboxContainer = Tag.render`<div class="mail-label-quick-create__field"></div>`;
		this.#colorContainer = Tag.render`<div class="mail-label-quick-create__field"></div>`;
		this.#errorElement = Tag.render`
			<div class="mail-label-quick-create__error" role="alert" data-testid="label-quick-create-error"></div>
		`;

		// The button option types declare every field required, so a partial set needs the cast.
		this.#submitButton = new Button({
			useAirDesign: true,
			style: AirButtonStyle.FILLED,
			text: Loc.getMessage('MAIL_LABEL_QUICK_CREATE_SUBMIT') ?? '',
			dataset: { testid: 'label-quick-create-submit' },
		} as unknown as ButtonOptions);
		Event.bind(this.#submitButton.getContainer(), 'click', (): void => {
			void this.#submit();
		});

		this.#cancelButton = new Button({
			useAirDesign: true,
			style: AirButtonStyle.PLAIN_NO_ACCENT,
			text: Loc.getMessage('MAIL_LABEL_QUICK_CREATE_CANCEL') ?? '',
			dataset: { testid: 'label-quick-create-cancel' },
		} as unknown as ButtonOptions);
		Event.bind(this.#cancelButton.getContainer(), 'click', (): void => this.close());
		Event.bind(document, 'click', this.#handleDocumentClick, true);
		Event.bind(document, 'keyup', this.#handleDocumentKeyup, true);
	}

	show(): void
	{
		if (this.#dialog === null)
		{
			this.#dialog = new Dialog({
				title: Loc.getMessage('MAIL_LABEL_QUICK_CREATE_TITLE') ?? '',
				subtitle: Loc.getMessage('MAIL_LABEL_QUICK_CREATE_DESCRIPTION') ?? '',
				content: this.#render(),
				hasOverlay: true,
				closeByEsc: true,
				closeByClickOutside: true,
				leftButtons: [this.#submitButton, this.#cancelButton],
			});

			// The options type of the dialog wants every event at once; the name is asked for on its own.
			this.#dialog.subscribe('onAfterShow', (): void => this.#focusName());
		}

		this.#dialog.show();
	}

	close(): void
	{
		if (!this.#isSubmitting)
		{
			this.#dialog?.hide();
		}
	}

	destroy(): void
	{
		Event.unbind(document, 'click', this.#handleDocumentClick, true);
		Event.unbind(document, 'keyup', this.#handleDocumentKeyup, true);
		this.#mailboxMenu?.destroy();
		this.#mailboxMenu = null;
		this.#colorSelect?.destroy();
		this.#colorSelect = null;
		this.#dialog?.hide();
		this.#dialog = null;
	}

	#render(): HTMLElement
	{
		const content = Tag.render`
			<!-- The dialog is white in every portal theme, so it declares the content context itself:
			     without it the label palette resolves in the edge context, where a light color turns
			     translucent and disappears. -->
			<div class="mail-label-quick-create --ui-context-content-light" data-testid="label-quick-create">
				${this.#inputContainer}
				${this.#errorElement}
				${this.#mailboxContainer}
				${this.#colorContainer}
				<div class="mail-label-quick-create__footer">
					${this.#renderAdvancedLink()}
				</div>
			</div>
		`;

		Dom.append(this.#input.render(), this.#inputContainer);
		this.#bindNameField();
		this.#renderMailboxControl();
		this.#colorSelect = new ColorSelect({ container: this.#colorContainer });

		return content;
	}

	#bindNameField(): void
	{
		const field = this.#nameField();
		if (field)
		{
			Event.bind(field, 'input', (): void => this.#clearError());
			Event.bind(field, 'keydown', this.#handleNameKeydown);
		}
	}

	#nameField(): HTMLInputElement | null
	{
		const field = this.#inputContainer.querySelector('.ui-system-input-value');

		return field instanceof HTMLInputElement ? field : null;
	}

	#focusName(): void
	{
		this.#nameField()?.focus();
	}

	#nameValue(): string
	{
		return this.#nameField()?.value.trim() ?? '';
	}

	/**
	 * A label belongs either to one mailbox or to all of them at once, and the choice reads here the
	 * same way it does in the full form.
	 */
	#renderMailboxControl(): void
	{
		this.#mailboxInput = new Input({
			label: Loc.getMessage('MAIL_LABEL_QUICK_CREATE_MAILBOX_LABEL') ?? '',
			ariaLabel: Loc.getMessage('MAIL_LABEL_QUICK_CREATE_MAILBOX_LABEL') ?? '',
			value: this.#mailboxName(this.#mailboxId),
			dropdown: true,
			readonly: true,
			dataTestId: 'label-quick-create-mailbox',
			onClick: (): void => this.#openMailboxMenu(),
		});

		Dom.append(this.#mailboxInput.render(), this.#mailboxContainer);
	}

	#openMailboxMenu(): void
	{
		if (this.#mailboxMenu === null)
		{
			this.#mailboxMenu = new Menu({
				bindElement: this.#mailboxContainer,
				items: this.#buildMailboxItems(),
				// The menu option types declare every field required, so a partial set needs the cast.
			} as unknown as MenuOptions);
		}
		else
		{
			this.#mailboxMenu.updateItems(this.#buildMailboxItems());
		}

		this.#mailboxMenu.show(this.#mailboxContainer);
	}

	#buildMailboxItems(): MenuItemOptions[]
	{
		const items = [this.#mailboxItem(ALL_MAILBOXES, this.#allMailboxesName())];
		for (const mailbox of this.#mailboxes)
		{
			items.push(this.#mailboxItem(mailbox.id, mailbox.name));
		}

		return items;
	}

	#mailboxItem(mailboxId: number, title: string): MenuItemOptions
	{
		return {
			id: String(mailboxId),
			title,
			isSelected: this.#mailboxId === mailboxId,
			onClick: (): void => this.#selectMailbox(mailboxId),
			// The menu option types declare every field required, so a partial set needs the cast.
		} as unknown as MenuItemOptions;
	}

	#selectMailbox(mailboxId: number): void
	{
		this.#mailboxId = mailboxId;
		this.#mailboxInput?.setValue(this.#mailboxName(mailboxId));
	}

	#mailboxName(mailboxId: number): string
	{
		if (mailboxId === ALL_MAILBOXES)
		{
			return this.#allMailboxesName();
		}

		const mailbox = this.#mailboxes.find((candidate: QuickCreateMailbox): boolean => candidate.id === mailboxId);

		return mailbox?.name ?? this.#allMailboxesName();
	}

	#allMailboxesName(): string
	{
		return Loc.getMessage('MAIL_LABEL_QUICK_CREATE_MAILBOX_ALL') ?? '';
	}

	#renderAdvancedLink(): HTMLElement
	{
		const button = Tag.render`
			<button
				type="button"
				class="mail-label-quick-create__advanced"
				data-testid="label-quick-create-advanced"
			>${Text.encode(Loc.getMessage('MAIL_LABEL_QUICK_CREATE_ADVANCED') ?? '')}</button>
		` as HTMLButtonElement;
		this.#advancedButton = button;
		Event.bind(button, 'click', this.#handleAdvanced);

		return button;
	}

	#handleNameKeydown = (event: KeyboardEvent): void => {
		if (event.key === 'Enter')
		{
			event.preventDefault();
			void this.#submit();
		}
	};

	#handleAdvanced = (): void => {
		if (this.#isSubmitting)
		{
			return;
		}

		const draft = {
			name: this.#nameValue(),
			color: this.#colorSelect?.getValue() ?? '',
			mailboxId: this.#mailboxId,
		};
		this.close();
		this.#options.onAdvanced?.(draft);
	};

	#handleDocumentClick = (event: MouseEvent): void => {
		if (!this.#isSubmitting || !(event.target instanceof Element))
		{
			return;
		}

		const dialog = this.#errorElement.closest('.ui-system-dialog');
		const isCloseButton = event.target.closest('.ui-system-dialog__header-close-btn') !== null;
		if (dialog === null || !dialog.contains(event.target) || isCloseButton)
		{
			event.preventDefault();
			event.stopImmediatePropagation();
		}
	};

	#handleDocumentKeyup = (event: KeyboardEvent): void => {
		if (this.#isSubmitting && event.key === 'Escape')
		{
			event.preventDefault();
			event.stopImmediatePropagation();
		}
	};

	async #submit(): Promise<void>
	{
		if (this.#isSubmitting)
		{
			return;
		}

		const name = this.#nameValue();
		if (name === '')
		{
			this.#showError(Loc.getMessage('MAIL_LABEL_QUICK_CREATE_ERROR_EMPTY') ?? '');
			this.#focusName();

			return;
		}

		this.#setSubmitting(true);

		try
		{
			const label = await apiClient.add(name, this.#mailboxId, this.#colorSelect?.getValue() ?? '');
			LiveAnnouncer.announce(
				Loc.getMessage('MAIL_LABEL_QUICK_CREATE_ANNOUNCE_CREATED', { '#TITLE#': name }) ?? '',
			);
			this.#dialog?.hide();
			this.#options.onCreated?.(label);
		}
		catch (response)
		{
			this.#showError(this.#extractError(response));
		}
		finally
		{
			this.#setSubmitting(false);
		}
	}

	#setSubmitting(isSubmitting: boolean): void
	{
		this.#isSubmitting = isSubmitting;
		this.#submitButton.setWaiting(isSubmitting);
		this.#cancelButton.setDisabled(isSubmitting);
		if (this.#advancedButton)
		{
			this.#advancedButton.disabled = isSubmitting;
		}

		const closeButton = this.#errorElement
			.closest('.ui-system-dialog')
			?.querySelector('.ui-system-dialog__header-close-btn');
		if (closeButton instanceof HTMLButtonElement)
		{
			closeButton.disabled = isSubmitting;
		}
	}

	#showError(message: string): void
	{
		this.#errorElement.textContent = message;
	}

	#clearError(): void
	{
		this.#errorElement.textContent = '';
	}

	// The server names what went wrong — the limit of labels, a name already taken; a request that
	// failed without a message still has to say something.
	#extractError(response: unknown): string
	{
		const message = (response as { errors?: Array<{ message?: string }> })?.errors?.[0]?.message;

		return Type.isStringFilled(message)
			? message
			: (Loc.getMessage('MAIL_LABEL_QUICK_CREATE_ERROR_GENERIC') ?? '');
	}
}
