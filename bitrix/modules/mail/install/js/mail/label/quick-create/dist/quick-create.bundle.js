/* eslint-disable */
this.BX = this.BX || {};
this.BX.Mail = this.BX.Mail || {};
(function (exports, main_core, ui_a11y, ui_buttons, ui_system_dialog, ui_system_input, ui_system_menu, mail_label_core, mail_label_formControls) {
	'use strict';

	const ALL_MAILBOXES = 0;
	class QuickCreate {
		#options;
		#mailboxes;
		#mailboxId;
		#dialog = null;
		#input;
		#inputContainer;
		#mailboxContainer;
		#colorContainer;
		#errorElement;
		#mailboxInput = null;
		#mailboxMenu = null;
		#colorSelect = null;
		#submitButton;
		#cancelButton;
		#advancedButton = null;
		#isSubmitting = false;
		constructor(options) {
			this.#options = options;
			this.#mailboxes = options.mailboxes ?? [];
			this.#mailboxId = options.mailboxId ?? ALL_MAILBOXES;
			this.#input = new ui_system_input.Input({
				label: main_core.Loc.getMessage('MAIL_LABEL_QUICK_CREATE_NAME_LABEL') ?? '',
				placeholder: main_core.Loc.getMessage('MAIL_LABEL_QUICK_CREATE_NAME_PLACEHOLDER') ?? '',
				ariaLabel: main_core.Loc.getMessage('MAIL_LABEL_QUICK_CREATE_NAME_LABEL') ?? '',
				dataTestId: 'label-quick-create-name'
			});
			this.#inputContainer = main_core.Tag.render`<div class="mail-label-quick-create__field"></div>`;
			this.#mailboxContainer = main_core.Tag.render`<div class="mail-label-quick-create__field"></div>`;
			this.#colorContainer = main_core.Tag.render`<div class="mail-label-quick-create__field"></div>`;
			this.#errorElement = main_core.Tag.render`
			<div class="mail-label-quick-create__error" role="alert" data-testid="label-quick-create-error"></div>
		`;
			this.#submitButton = new ui_buttons.Button({
				useAirDesign: true,
				style: ui_buttons.AirButtonStyle.FILLED,
				text: main_core.Loc.getMessage('MAIL_LABEL_QUICK_CREATE_SUBMIT') ?? '',
				dataset: {
					testid: 'label-quick-create-submit'
				}
			});
			main_core.Event.bind(this.#submitButton.getContainer(), 'click', () => {
				void this.#submit();
			});
			this.#cancelButton = new ui_buttons.Button({
				useAirDesign: true,
				style: ui_buttons.AirButtonStyle.PLAIN_NO_ACCENT,
				text: main_core.Loc.getMessage('MAIL_LABEL_QUICK_CREATE_CANCEL') ?? '',
				dataset: {
					testid: 'label-quick-create-cancel'
				}
			});
			main_core.Event.bind(this.#cancelButton.getContainer(), 'click', () => this.close());
			main_core.Event.bind(document, 'click', this.#handleDocumentClick, true);
			main_core.Event.bind(document, 'keyup', this.#handleDocumentKeyup, true);
		}
		show() {
			if (this.#dialog === null) {
				this.#dialog = new ui_system_dialog.Dialog({
					title: main_core.Loc.getMessage('MAIL_LABEL_QUICK_CREATE_TITLE') ?? '',
					subtitle: main_core.Loc.getMessage('MAIL_LABEL_QUICK_CREATE_DESCRIPTION') ?? '',
					content: this.#render(),
					hasOverlay: true,
					closeByEsc: true,
					closeByClickOutside: true,
					leftButtons: [this.#submitButton, this.#cancelButton]
				});
				this.#dialog.subscribe('onAfterShow', () => this.#focusName());
			}
			this.#dialog.show();
		}
		close() {
			if (!this.#isSubmitting) {
				this.#dialog?.hide();
			}
		}
		destroy() {
			main_core.Event.unbind(document, 'click', this.#handleDocumentClick, true);
			main_core.Event.unbind(document, 'keyup', this.#handleDocumentKeyup, true);
			this.#mailboxMenu?.destroy();
			this.#mailboxMenu = null;
			this.#colorSelect?.destroy();
			this.#colorSelect = null;
			this.#dialog?.hide();
			this.#dialog = null;
		}
		#render() {
			const content = main_core.Tag.render`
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
			main_core.Dom.append(this.#input.render(), this.#inputContainer);
			this.#bindNameField();
			this.#renderMailboxControl();
			this.#colorSelect = new mail_label_formControls.ColorSelect({
				container: this.#colorContainer
			});
			return content;
		}
		#bindNameField() {
			const field = this.#nameField();
			if (field) {
				main_core.Event.bind(field, 'input', () => this.#clearError());
				main_core.Event.bind(field, 'keydown', this.#handleNameKeydown);
			}
		}
		#nameField() {
			const field = this.#inputContainer.querySelector('.ui-system-input-value');
			return field instanceof HTMLInputElement ? field : null;
		}
		#focusName() {
			this.#nameField()?.focus();
		}
		#nameValue() {
			return this.#nameField()?.value.trim() ?? '';
		}
		#renderMailboxControl() {
			this.#mailboxInput = new ui_system_input.Input({
				label: main_core.Loc.getMessage('MAIL_LABEL_QUICK_CREATE_MAILBOX_LABEL') ?? '',
				ariaLabel: main_core.Loc.getMessage('MAIL_LABEL_QUICK_CREATE_MAILBOX_LABEL') ?? '',
				value: this.#mailboxName(this.#mailboxId),
				dropdown: true,
				readonly: true,
				dataTestId: 'label-quick-create-mailbox',
				onClick: () => this.#openMailboxMenu()
			});
			main_core.Dom.append(this.#mailboxInput.render(), this.#mailboxContainer);
		}
		#openMailboxMenu() {
			if (this.#mailboxMenu === null) {
				this.#mailboxMenu = new ui_system_menu.Menu({
					bindElement: this.#mailboxContainer,
					items: this.#buildMailboxItems()
				});
			} else {
				this.#mailboxMenu.updateItems(this.#buildMailboxItems());
			}
			this.#mailboxMenu.show(this.#mailboxContainer);
		}
		#buildMailboxItems() {
			const items = [this.#mailboxItem(ALL_MAILBOXES, this.#allMailboxesName())];
			for (const mailbox of this.#mailboxes) {
				items.push(this.#mailboxItem(mailbox.id, mailbox.name));
			}
			return items;
		}
		#mailboxItem(mailboxId, title) {
			return {
				id: String(mailboxId),
				title,
				isSelected: this.#mailboxId === mailboxId,
				onClick: () => this.#selectMailbox(mailboxId)
			};
		}
		#selectMailbox(mailboxId) {
			this.#mailboxId = mailboxId;
			this.#mailboxInput?.setValue(this.#mailboxName(mailboxId));
		}
		#mailboxName(mailboxId) {
			if (mailboxId === ALL_MAILBOXES) {
				return this.#allMailboxesName();
			}
			const mailbox = this.#mailboxes.find(candidate => candidate.id === mailboxId);
			return mailbox?.name ?? this.#allMailboxesName();
		}
		#allMailboxesName() {
			return main_core.Loc.getMessage('MAIL_LABEL_QUICK_CREATE_MAILBOX_ALL') ?? '';
		}
		#renderAdvancedLink() {
			const button = main_core.Tag.render`
			<button
				type="button"
				class="mail-label-quick-create__advanced"
				data-testid="label-quick-create-advanced"
			>${main_core.Text.encode(main_core.Loc.getMessage('MAIL_LABEL_QUICK_CREATE_ADVANCED') ?? '')}</button>
		`;
			this.#advancedButton = button;
			main_core.Event.bind(button, 'click', this.#handleAdvanced);
			return button;
		}
		#handleNameKeydown = event => {
			if (event.key === 'Enter') {
				event.preventDefault();
				void this.#submit();
			}
		};
		#handleAdvanced = () => {
			if (this.#isSubmitting) {
				return;
			}
			const draft = {
				name: this.#nameValue(),
				color: this.#colorSelect?.getValue() ?? '',
				mailboxId: this.#mailboxId
			};
			this.close();
			this.#options.onAdvanced?.(draft);
		};
		#handleDocumentClick = event => {
			if (!this.#isSubmitting || !(event.target instanceof Element)) {
				return;
			}
			const dialog = this.#errorElement.closest('.ui-system-dialog');
			const isCloseButton = event.target.closest('.ui-system-dialog__header-close-btn') !== null;
			if (dialog === null || !dialog.contains(event.target) || isCloseButton) {
				event.preventDefault();
				event.stopImmediatePropagation();
			}
		};
		#handleDocumentKeyup = event => {
			if (this.#isSubmitting && event.key === 'Escape') {
				event.preventDefault();
				event.stopImmediatePropagation();
			}
		};
		async #submit() {
			if (this.#isSubmitting) {
				return;
			}
			const name = this.#nameValue();
			if (name === '') {
				this.#showError(main_core.Loc.getMessage('MAIL_LABEL_QUICK_CREATE_ERROR_EMPTY') ?? '');
				this.#focusName();
				return;
			}
			this.#setSubmitting(true);
			try {
				const label = await mail_label_core.apiClient.add(name, this.#mailboxId, this.#colorSelect?.getValue() ?? '');
				ui_a11y.LiveAnnouncer.announce(main_core.Loc.getMessage('MAIL_LABEL_QUICK_CREATE_ANNOUNCE_CREATED', {
					'#TITLE#': name
				}) ?? '');
				this.#dialog?.hide();
				this.#options.onCreated?.(label);
			} catch (response) {
				this.#showError(this.#extractError(response));
			} finally {
				this.#setSubmitting(false);
			}
		}
		#setSubmitting(isSubmitting) {
			this.#isSubmitting = isSubmitting;
			this.#submitButton.setWaiting(isSubmitting);
			this.#cancelButton.setDisabled(isSubmitting);
			if (this.#advancedButton) {
				this.#advancedButton.disabled = isSubmitting;
			}
			const closeButton = this.#errorElement.closest('.ui-system-dialog')?.querySelector('.ui-system-dialog__header-close-btn');
			if (closeButton instanceof HTMLButtonElement) {
				closeButton.disabled = isSubmitting;
			}
		}
		#showError(message) {
			this.#errorElement.textContent = message;
		}
		#clearError() {
			this.#errorElement.textContent = '';
		}
		#extractError(response) {
			const message = response?.errors?.[0]?.message;
			return main_core.Type.isStringFilled(message) ? message : main_core.Loc.getMessage('MAIL_LABEL_QUICK_CREATE_ERROR_GENERIC') ?? '';
		}
	}

	exports.QuickCreate = QuickCreate;

})(this.BX.Mail.Label = this.BX.Mail.Label || {}, BX, BX.UI.Accessibility, BX.UI, BX.UI.System, BX.UI.System.Input, BX.UI.System, BX.Mail.Label.Core, BX.Mail.Label.FormControls);
//# sourceMappingURL=quick-create.bundle.js.map
