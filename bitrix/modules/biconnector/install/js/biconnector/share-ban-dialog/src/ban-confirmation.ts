import { Loc, Tag, Text } from 'main.core';
import { Loader } from 'main.loader';
import { AirButtonStyle, Button, ButtonSize, type ButtonOptions } from 'ui.buttons';
import { Dialog, type DialogOptions } from 'ui.system.dialog';
import { DialogA11y } from 'biconnector.dialog-a11y';

import { phrase } from './phrase';

export type BanConfirmationOptions = {
	opener?: HTMLElement | null,
};

export type ShareSummary = {
	activeCount: number,
	isBanned: boolean,
	title: string,
};

// Shows a loader until the summary is set: the confirm button is unavailable while the text is unknown.
export class BanConfirmation
{
	#dialog: Dialog;
	#a11y: DialogA11y;
	#confirmButton: Button;
	#cancelButton: Button;
	#loadingLabel: HTMLElement;
	#result: Promise<boolean>;
	#isConfirmed: boolean = false;
	#isClosed: boolean = false;
	#isClosedByCaller: boolean = false;

	constructor(options: BanConfirmationOptions = {})
	{
		const confirmText = phrase('BICONNECTOR_SHARE_BAN_DIALOG_BAN_BUTTON');
		this.#confirmButton = createButton(confirmText, AirButtonStyle.FILLED, () => {
			this.#isConfirmed = true;
			this.#dialog.hide();
		});
		this.#confirmButton.setDisabled(true);

		const loaderNode: HTMLElement = Tag.render`<div class="biconnector-share-ban-dialog-popup-loader"></div>`;
		void new Loader({ target: loaderNode, size: 40 }).show();
		// The title names the report and comes with the summary: until then the window is named by this text.
		this.#loadingLabel = Tag.render`
			<span class="biconnector-share-ban-dialog-visually-hidden">
				${Text.encode(phrase('BICONNECTOR_SHARE_BAN_DIALOG_NAME_ARIA'))}
			</span>
		`;
		const contentNode: HTMLElement = Tag.render`<div>${loaderNode}${this.#loadingLabel}</div>`;

		const cancelText = phrase('BICONNECTOR_SHARE_BAN_DIALOG_CANCEL');
		this.#cancelButton = createButton(cancelText, AirButtonStyle.PLAIN, () => this.#dialog.hide());
		this.#dialog = new Dialog({
			content: contentNode,
			centerButtons: [
				this.#confirmButton,
				this.#cancelButton,
			],
			hasOverlay: true,
			width: 480,
		} as DialogOptions);

		this.#a11y = DialogA11y.bind(this.#dialog, contentNode, {
			...(options.opener ? { opener: options.opener } : {}),
			labelNode: () => this.#getLabelNode(),
			initialFocus: () => this.#cancelButton.getContainer(),
			announce: phrase('BICONNECTOR_SHARE_BAN_DIALOG_LOADING_ARIA'),
		});

		this.#result = new Promise((resolve) => {
			this.#dialog.subscribe('onHide', () => {
				this.#isClosed = true;
				resolve(this.#isConfirmed);
			});
		});
	}

	show(): void
	{
		this.#dialog.show();
	}

	setSummary(summary: ShareSummary): void
	{
		const content = buildBanContent(summary);
		this.#dialog.setTitle(phrase('BICONNECTOR_SHARE_BAN_DIALOG_BAN_TITLE', { '#TITLE#': summary.title }));
		this.#dialog.setContent(
			Tag.render`<div class="biconnector-share-ban-dialog-popup-content">${content}</div>`,
		);
		this.#confirmButton.setDisabled(false);
		this.#a11y.refresh();
		this.#a11y.announce(content);
	}

	#getLabelNode(): HTMLElement | null
	{
		const container = this.#cancelButton.getContainer().closest('.ui-system-dialog');
		const title = container?.querySelector('.ui-system-dialog__header-left')?.firstElementChild;
		if (title instanceof HTMLElement && title.textContent?.trim() !== '')
		{
			return title;
		}

		return this.#loadingLabel.isConnected ? this.#loadingLabel : null;
	}

	getResult(): Promise<boolean>
	{
		return this.#result;
	}

	close(): void
	{
		if (!this.#isClosed)
		{
			this.#isClosedByCaller = true;
			this.#dialog.hide();
		}
	}

	isClosed(): boolean
	{
		return this.#isClosed;
	}

	isCancelled(): boolean
	{
		return this.#isClosed && !this.#isClosedByCaller;
	}
}

function buildBanContent(summary: ShareSummary): string
{
	if (summary.activeCount <= 0)
	{
		return phrase('BICONNECTOR_SHARE_BAN_DIALOG_BAN_TEXT_EMPTY');
	}

	const countLine = Loc.getMessagePlural('BICONNECTOR_SHARE_BAN_DIALOG_BAN_TEXT_COUNT', summary.activeCount, {
		'#COUNT#': String(summary.activeCount),
	}) ?? '';

	return `${countLine} ${phrase('BICONNECTOR_SHARE_BAN_DIALOG_BAN_TEXT_ACTIVE')}`;
}

function createButton(text: string, style: ButtonOptions['style'], onClick: () => void): Button
{
	const options: Partial<ButtonOptions> = {
		text,
		size: ButtonSize.LARGE,
		style,
		useAirDesign: true,
		onclick: (): {} => {
			onClick();

			return {};
		},
	};

	return new Button(options as ButtonOptions);
}
