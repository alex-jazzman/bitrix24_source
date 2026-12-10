import { Event, Loc, Tag, Text, Type } from 'main.core';
import { Dialog } from 'ui.system.dialog';
import { Input, InputDesign, InputSize } from 'ui.system.input';
import { AirButtonStyle, Button, ButtonSize } from 'ui.buttons';
import { Outline } from 'ui.icon-set.api.core';
import { Center as NotificationCenter } from 'ui.notification';
import 'ui.icon-set.outline';
import 'clipboard';

import { type CatalogItem } from '../tab-controller';
import { getCatalogBrand } from '../utils/settings';
import { deleteCatalogApplication, keptCard, type CatalogDeleteOutcome } from './catalog-delete-api';
import { CatalogDeleteOpenPlatformLink } from './catalog-delete-open-platform-link';
import { isTitleConfirmed, normalizeTitle } from './title-confirmation';

type CatalogDeleteDialogOptions = {
	item: CatalogItem,
	onOutcome: (outcome: CatalogDeleteOutcome) => void,
	request?: (catalogItemId: number) => Promise<CatalogDeleteOutcome>,
};

const DIALOG_WIDTH = 440;

export class CatalogDeleteDialog
{
	#itemId: number;
	#editUrl: string | null;
	#reference: string;
	#onOutcome: (outcome: CatalogDeleteOutcome) => void;
	#request: (catalogItemId: number) => Promise<CatalogDeleteOutcome>;
	#dialog: Dialog | null = null;
	#input: Input | null = null;
	#deleteButton: Button | null = null;
	#inFlight: boolean = false;

	constructor(options: CatalogDeleteDialogOptions)
	{
		this.#itemId = options.item.id;
		this.#editUrl = Type.isStringFilled(options.item.editUrl) ? options.item.editUrl : null;
		this.#reference = String(options.item.title ?? '');
		this.#onOutcome = options.onOutcome;
		this.#request = options.request ?? deleteCatalogApplication;
	}

	show(): void
	{
		if (this.#dialog !== null)
		{
			return;
		}

		this.#dialog = this.#createDialog();
		this.#syncControls();
		this.#dialog.show();
	}

	hide(): void
	{
		const dialog = this.#dialog;
		this.#dialog = null;
		dialog?.hide();
	}

	#createDialog(): Dialog
	{
		this.#input = new Input({
			value: '',
			label: Loc.getMessage('VIBECODECONNECTOR_CATALOG_DELETE_CONFIRM_INPUT_LABEL'),
			ariaLabel: Loc.getMessage('VIBECODECONNECTOR_CATALOG_DELETE_CONFIRM_INPUT_LABEL'),
			size: InputSize.Md,
			stretched: true,
			dataTestId: 'vibecode-catalog-delete-confirm-input',
			onInput: () => this.#syncControls(),
		});

		this.#deleteButton = new Button({
			text: Loc.getMessage('VIBECODECONNECTOR_CATALOG_DELETE_CONFIRM_DELETE'),
			size: ButtonSize.MEDIUM,
			style: AirButtonStyle.FILLED_ALERT,
			useAirDesign: true,
			dataset: { testid: 'vibecode-catalog-delete-confirm-submit' },
			onclick: () => this.#submit(),
		});

		const cancelButton = new Button({
			text: Loc.getMessage('VIBECODECONNECTOR_CATALOG_DELETE_CONFIRM_CANCEL'),
			size: ButtonSize.MEDIUM,
			style: AirButtonStyle.OUTLINE,
			useAirDesign: true,
			dataset: { testid: 'vibecode-catalog-delete-confirm-cancel' },
			onclick: () => this.hide(),
		});

		const leftButtons = this.#editUrl === null ? [] : [new CatalogDeleteOpenPlatformLink(this.#editUrl)];

		const dialog = new Dialog({
			title: Loc.getMessage('VIBECODECONNECTOR_CATALOG_DELETE_DIALOG_TITLE'),
			content: this.#renderContent(),
			width: DIALOG_WIDTH,
			hasOverlay: true,
			closeByEsc: true,
			closeByClickOutside: true,
			leftButtons,
			rightButtons: [cancelButton, this.#deleteButton],
			events: {
				onAfterShow: () => this.#input?.focus(),
				onHide: () => this.#forget(dialog),
			},
		});

		return dialog;
	}

	#forget(dialog: Dialog): void
	{
		if (this.#dialog === dialog)
		{
			this.#dialog = null;
		}
	}

	#renderContent(): HTMLElement
	{
		const warningMessageId = getCatalogBrand() === 'alaio'
			? 'VIBECODECONNECTOR_CATALOG_DELETE_CONFIRM_TEXT_ALAIO'
			: 'VIBECODECONNECTOR_CATALOG_DELETE_CONFIRM_TEXT_BITRIX24';

		const copyButton = new Button({
			icon: Outline.COPY,
			size: ButtonSize.SMALL,
			style: AirButtonStyle.PLAIN_NO_ACCENT,
			useAirDesign: true,
			dataset: { testid: 'vibecode-catalog-delete-confirm-copy' },
			props: { 'aria-label': Loc.getMessage('VIBECODECONNECTOR_CATALOG_DELETE_COPY_TITLE_ARIA') },
			onclick: () => this.#copyReference(),
		});

		const inputNode = this.#input.render();
		Event.bind(inputNode, 'keydown', (event: KeyboardEvent) => this.#handleKeyDown(event));

		return Tag.render`
			<div class="vibecode-catalog__delete-confirm" data-testid="vibecode-catalog-delete-confirm">
				<div class="vibecode-catalog__delete-confirm-text ui-text --sm">${Loc.getMessage(warningMessageId)}</div>
				<div class="vibecode-catalog__delete-confirm-hint ui-text --sm" data-testid="vibecode-catalog-delete-confirm-hint">${Loc.getMessage('VIBECODECONNECTOR_CATALOG_DELETE_CONFIRM_HINT')}</div>
				<div class="vibecode-catalog__delete-confirm-reference">
					<div class="vibecode-catalog__delete-confirm-title ui-text --sm" data-testid="vibecode-catalog-delete-confirm-title">${Text.encode(this.#reference)}</div>
					${copyButton.render()}
				</div>
				${inputNode}
			</div>
		`;
	}

	#handleKeyDown(event: KeyboardEvent): void
	{
		if (event.key !== 'Enter' || event.isComposing)
		{
			return;
		}

		event.preventDefault();
		this.#submit();
	}

	#isConfirmed(): boolean
	{
		return isTitleConfirmed(this.#input?.getValue() ?? '', this.#reference);
	}

	#syncControls(): void
	{
		this.#deleteButton?.setDisabled(this.#inFlight || !this.#isConfirmed());
		this.#input?.setDesign(this.#inFlight ? InputDesign.Disabled : InputDesign.Grey);
	}

	async #submit(): Promise<void>
	{
		if (this.#inFlight || !this.#isConfirmed())
		{
			return;
		}

		this.#inFlight = true;
		this.#syncControls();

		const outcome = await this.#requestOutcome();
		this.#inFlight = false;
		this.hide();
		this.#onOutcome(outcome);
	}

	async #requestOutcome(): Promise<CatalogDeleteOutcome>
	{
		try
		{
			return await this.#request(this.#itemId);
		}
		catch
		{
			return keptCard('unknown');
		}
	}

	async #copyReference(): Promise<void>
	{
		try
		{
			await this.#writeToClipboard();
			NotificationCenter.notify({ content: Loc.getMessage('VIBECODECONNECTOR_CATALOG_DELETE_COPY_SUCCESS') });
		}
		catch
		{
			NotificationCenter.notify({ content: Loc.getMessage('VIBECODECONNECTOR_CATALOG_DELETE_COPY_ERROR') });
		}
	}

	async #writeToClipboard(): Promise<void>
	{
		const text = normalizeTitle(this.#reference);

		if (await this.#writeWithClipboardApi(text))
		{
			return;
		}

		if (BX.clipboard.copy(text) !== true)
		{
			throw new Error('Clipboard copy failed');
		}
	}

	async #writeWithClipboardApi(text: string): Promise<boolean>
	{
		if (!Type.isFunction(navigator.clipboard?.writeText))
		{
			return false;
		}

		try
		{
			await navigator.clipboard.writeText(text);

			return true;
		}
		catch
		{
			return false;
		}
	}
}
