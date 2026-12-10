import { Loc, Tag, Text } from 'main.core';
import { AirButtonStyle, Button } from 'ui.buttons';
import { TagSelector } from 'ui.entity-selector';
import { Dialog } from 'ui.system.dialog';

import './publication-request-popup.css';

const POPUP_WIDTH = 540;

export class PublicationRequestPopup
{
	#options;
	#selector;
	#dialog;
	#sendButton;
	#cancelButton;
	#stayButton;
	#comment;
	#error;
	#exitError = null;
	#recipientId = null;
	#isSending = false;
	#isExiting = false;
	#isSent = false;
	#isSelectorReleased = false;
	#resolve = null;

	static open(options)
	{
		return new this(options).open();
	}

	constructor(options)
	{
		this.#options = options;
		this.#selector = new TagSelector({
			multiple: false,
			addButtonCaption: Loc.getMessage('BIZPROCDESIGNER_EDITOR_REQUEST_PUBLICATION_SELECT'),
			dialogOptions: {
				enableSearch: true,
				entities: [{
					id: 'user',
					substituteEntityId: 'bizproc-template-publisher',
					options: { templateId: options.templateId },
				}],
				events: {
					'Item:onSelect': (event) => this.#selectRecipient(event.getData().item),
					'Item:onDeselect': () => this.#selectRecipient(null),
				},
			},
		});
		this.#sendButton = new Button({
			text: Loc.getMessage('BIZPROCDESIGNER_EDITOR_REQUEST_PUBLICATION_SEND'),
			useAirDesign: true,
			style: AirButtonStyle.FILLED,
			dataset: { testid: 'bizprocdesigner-publication-request-send' },
		});
		this.#sendButton.setDisabled(true);
		this.#sendButton.bindEvent('click', () => {
			void this.#send();
		});

		const form = this.#createForm();
		this.#comment = form.querySelector('textarea');
		this.#error = form.querySelector('[data-role="error"]');
		this.#cancelButton = this.#createCancelButton();
		this.#dialog = new Dialog({
			title: Loc.getMessage('BIZPROCDESIGNER_EDITOR_REQUEST_PUBLICATION_TITLE'),
			content: form,
			width: POPUP_WIDTH,
			hasOverlay: true,
			disableScrolling: true,
			hasCloseButton: false,
			closeByEsc: false,
			closeByClickOutside: false,
			centerButtons: [this.#cancelButton, this.#sendButton],
			events: { onHide: () => this.#finish() },
		});
	}

	open()
	{
		return new Promise((resolve) => {
			this.#resolve = resolve;
			this.#dialog.show();
		}).finally(() => this.#releaseSelector());
	}

	#createForm()
	{
		const form = Tag.render`
			<div class="bizprocdesigner-publication-request" data-testid="bizprocdesigner-publication-request-popup">
				<p class="bizprocdesigner-publication-request__description">
					${Text.encode(Loc.getMessage('BIZPROCDESIGNER_EDITOR_REQUEST_PUBLICATION_DESCRIPTION') ?? '')}
				</p>
				<label class="bizprocdesigner-publication-request__label">
					${Text.encode(Loc.getMessage('BIZPROCDESIGNER_EDITOR_REQUEST_PUBLICATION_RECIPIENT') ?? '')}
				</label>
				<div data-testid="bizprocdesigner-publication-request-selector"></div>
				<label class="bizprocdesigner-publication-request__label"
					for="bizprocdesigner-publication-request-comment">
					${Text.encode(Loc.getMessage('BIZPROCDESIGNER_EDITOR_REQUEST_PUBLICATION_COMMENT') ?? '')}
				</label>
				<textarea id="bizprocdesigner-publication-request-comment"
					class="bizprocdesigner-publication-request__comment"
					data-testid="bizprocdesigner-publication-request-comment" rows="4"></textarea>
				<div class="bizprocdesigner-publication-request__error" data-role="error" role="alert" hidden></div>
			</div>
		`;
		this.#selector.renderTo(
			form.querySelector('[data-testid="bizprocdesigner-publication-request-selector"]'),
		);

		return form;
	}

	#createCancelButton()
	{
		const button = new Button({
			text: Loc.getMessage('BIZPROCDESIGNER_EDITOR_REQUEST_PUBLICATION_CANCEL'),
			useAirDesign: true,
			style: AirButtonStyle.OUTLINE,
			dataset: { testid: 'bizprocdesigner-publication-request-cancel' },
		});
		button.bindEvent('click', () => this.#dialog.hide());

		return button;
	}

	#selectRecipient(item)
	{
		const id = Number(item?.getId());
		this.#recipientId = Number.isInteger(id) && id > 0 ? id : null;
		this.#sendButton.setDisabled(this.#recipientId === null || this.#isSending);
	}

	async #send()
	{
		if (this.#isSending || this.#isSent || this.#recipientId === null)
		{
			return;
		}

		this.#isSending = true;
		this.#cancelButton.setDisabled(true);
		this.#sendButton.setDisabled(true);
		this.#sendButton.setWaiting();
		this.#error.hidden = true;
		try
		{
			await this.#options.onSend(this.#recipientId, this.#comment.value.trim());
			this.#isSent = true;
			this.#showSuccess();
		}
		catch (error)
		{
			const refusal = error;
			const hasServerVerdict = Array.isArray(refusal?.errors)
				&& refusal.errors.length > 0
				&& refusal.errors[0].code !== 'NETWORK_ERROR';
			this.#showError(hasServerVerdict
				? refusal.errors?.[0]?.message ?? Loc.getMessage('BIZPROCDESIGNER_EDITOR_REQUEST_PUBLICATION_SEND_ERROR')
				: Loc.getMessage('BIZPROCDESIGNER_EDITOR_REQUEST_PUBLICATION_UNCERTAIN_ERROR'));
		}
		finally
		{
			this.#isSending = false;
			this.#cancelButton.setDisabled(false);
			this.#sendButton.setWaiting(false);
			this.#sendButton.setDisabled(this.#isSent || this.#recipientId === null);
		}
	}

	#showSuccess()
	{
		this.#releaseSelector();
		const content = Tag.render`
			<div class="bizprocdesigner-publication-request" data-testid="bizprocdesigner-publication-request-popup">
				<p data-testid="bizprocdesigner-publication-request-success">
					${Text.encode(Loc.getMessage('BIZPROCDESIGNER_EDITOR_REQUEST_PUBLICATION_SENT') ?? '')}
				</p>
				<div class="bizprocdesigner-publication-request__error" data-role="exit-error" role="alert" hidden></div>
			</div>
		`;
		this.#exitError = content.querySelector('[data-role="exit-error"]');
		this.#dialog.setContent(content);
		this.#stayButton = new Button({
			text: Loc.getMessage('BIZPROCDESIGNER_EDITOR_REQUEST_PUBLICATION_STAY'),
			useAirDesign: true,
			style: AirButtonStyle.OUTLINE,
			dataset: { testid: 'bizprocdesigner-publication-request-stay' },
		});
		this.#stayButton.bindEvent('click', () => {
			if (!this.#isExiting)
			{
				this.#dialog.hide();
			}
		});
		const exitButton = new Button({
			text: Loc.getMessage('BIZPROCDESIGNER_EDITOR_REQUEST_PUBLICATION_EXIT'),
			useAirDesign: true,
			style: AirButtonStyle.FILLED,
			dataset: { testid: 'bizprocdesigner-publication-request-exit' },
		});
		exitButton.bindEvent('click', () => {
			void this.#exit(exitButton);
		});
		this.#dialog.setCenterButtons([this.#stayButton, exitButton]);
	}

	async #exit(button)
	{
		if (this.#isExiting)
		{
			return;
		}

		this.#isExiting = true;
		this.#stayButton.setDisabled(true);
		button.setWaiting();
		try
		{
			if (!await this.#options.onExit())
			{
				this.#showExitError();
			}
		}
		catch
		{
			this.#showExitError();
		}
		finally
		{
			button.setWaiting(false);
			this.#stayButton.setDisabled(false);
			this.#isExiting = false;
		}
	}

	#showExitError()
	{
		const error = this.#exitError;
		if (error)
		{
			error.textContent = Loc.getMessage('BIZPROCDESIGNER_EDITOR_REQUEST_PUBLICATION_EXIT_ERROR') ?? '';
			error.hidden = false;
		}
	}

	#showError(message)
	{
		this.#error.textContent = message ?? '';
		this.#error.hidden = false;
	}

	#finish()
	{
		this.#releaseSelector();
		this.#resolve?.();
		this.#resolve = null;
	}

	#releaseSelector()
	{
		if (!this.#isSelectorReleased)
		{
			this.#isSelectorReleased = true;
			this.#selector.getDialog()?.destroy();
		}
	}
}
