import { Dom, Event, Loc, Reflection, Tag, Text as CoreText, Type } from 'main.core';
import { AirButtonStyle, Button, ButtonSize } from 'ui.buttons';
import { Hint } from 'ui.hint';
import {
	ProcessCallback,
	ProcessManager,
	ProcessState,
	type ProcessOptions,
} from 'ui.stepprocessing';
import { Headline, Text } from 'ui.system.typography';

import 'ui.design-tokens';
import 'ui.design-tokens.air';
import './invoice-export.css';

export type InvoiceExportOptions = {
	container: HTMLElement;
	canExport: boolean;
	exportableCount?: number | string | null;
	processParams: ProcessOptions | null;
	helpdeskCode: string;
	smartInvoiceUrl: string;
};

type ExportProcess = {
	getId(): string;
	showDialog(): ExportProcess;
	start(): ExportProcess;
};

export class InvoiceExport
{
	#container: HTMLElement;
	#canExport: boolean;
	#exportableCount: number | null;
	#processParams: ProcessOptions | null;
	#helpdeskCode: string;
	#smartInvoiceUrl: string;
	#root: HTMLElement | null = null;
	#exportButton: Button | null = null;
	#permissionHint: HTMLElement | null = null;
	#articleLink: HTMLAnchorElement | null = null;
	#process: ExportProcess | null = null;
	#processActive: boolean = false;
	#destroyed: boolean = false;

	constructor(options: InvoiceExportOptions)
	{
		if (!Type.isElementNode(options.container))
		{
			throw new TypeError('InvoiceExport: container must be an element');
		}

		this.#container = options.container;
		this.#canExport = options.canExport === true;
		const exportableCount = Type.isStringFilled(options.exportableCount)
			? Number(options.exportableCount)
			: options.exportableCount;
		const validCount = Type.isInteger(exportableCount) && exportableCount >= 0 ? exportableCount : null;
		this.#exportableCount = this.#canExport ? validCount : 0;
		this.#processParams = options.processParams;
		this.#helpdeskCode = options.helpdeskCode;
		this.#smartInvoiceUrl = options.smartInvoiceUrl;
	}

	render(): void
	{
		if (this.#destroyed || this.#root !== null)
		{
			return;
		}

		const root = Tag.render`
			<section class="crm-old-invoice-export --ui-context-content-light" data-testid="crm-old-invoice-export">
			</section>
		`;
		const content = Tag.render`<div class="crm-old-invoice-export__content"></div>`;
		const description = Text.render(Loc.getMessage('CRM_OLD_INVOICE_EXPORT_DATA_SAVED') ?? '', {
			tag: 'p',
			size: 'lg',
			className: 'crm-old-invoice-export__description',
		});
		description.append(
			document.createTextNode(' '),
			this.#renderImportHint(),
			Tag.render`<br>`,
			this.#renderArticleLink(),
		);
		content.append(
			Headline.render(Loc.getMessage('CRM_OLD_INVOICE_EXPORT_TITLE') ?? '', {
				tag: 'h1',
				size: 'xl',
				className: 'crm-old-invoice-export__title',
			}),
			description,
		);

		this.#exportButton = new Button({
			text: Loc.getMessage('CRM_OLD_INVOICE_EXPORT_BUTTON') ?? '',
			useAirDesign: true,
			style: AirButtonStyle.FILLED,
			size: ButtonSize.MEDIUM,
			disabled: !this.#canExport || this.#processParams === null,
			dataset: { testid: 'crm-old-invoice-export-button' },
			onclick: this.#startExport,
		});
		const button = this.#exportButton.render();
		if (this.#canExport)
		{
			content.append(button);
		}
		else
		{
			const permissionHint = Tag.render`<span tabindex="0" role="group"></span>`;
			const message = Loc.getMessage('CRM_OLD_INVOICE_EXPORT_NO_PERMISSION') ?? '';
			permissionHint.dataset.hint = message;
			permissionHint.dataset.hintNoIcon = 'y';
			permissionHint.setAttribute('aria-label', message);
			permissionHint.append(button);
			Hint.initNode(permissionHint);
			Event.bind(permissionHint, 'focus', this.#showPermissionHint);
			Event.bind(permissionHint, 'blur', this.#hidePermissionHint);
			this.#permissionHint = permissionHint;
			content.append(permissionHint);
		}

		if (this.#exportableCount !== null)
		{
			const languageId = (Loc.getMessage('LANGUAGE_ID') || 'en').split('\uFEFF')[0] || 'en';
			const locale = languageId === 'kz' ? 'kk-KZ' : languageId;
			const count = Text.render(Loc.getMessage('CRM_OLD_INVOICE_EXPORT_COUNT', {
				'#COUNT#': new Intl.NumberFormat(locale).format(this.#exportableCount),
			}) ?? '', {
				tag: 'p',
				size: 'md',
				className: 'crm-old-invoice-export__count',
			});
			count.dataset.testid = 'crm-old-invoice-export-count';
			content.append(count);
		}

		root.append(content);
		this.#container.append(root);
		this.#root = root;
	}

	destroy(): void
	{
		if (this.#destroyed)
		{
			return;
		}

		this.#destroyed = true;
		this.#exportButton?.unbindEvent('click');
		if (this.#permissionHint !== null)
		{
			Event.unbind(this.#permissionHint, 'focus', this.#showPermissionHint);
			Event.unbind(this.#permissionHint, 'blur', this.#hidePermissionHint);
			Hint.hide(this.#permissionHint);
			this.#permissionHint = null;
		}

		if (this.#articleLink !== null)
		{
			Event.unbind(this.#articleLink, 'click', this.#handleArticleClick);
		}

		if (this.#process !== null)
		{
			ProcessManager.delete(this.#process.getId());
			this.#process = null;
		}
		this.#root?.remove();
		this.#root = null;
	}

	#renderImportHint(): DocumentFragment
	{
		const hint = Loc.getMessage('CRM_OLD_INVOICE_EXPORT_IMPORT_HINT') ?? '';
		const fragment = document.createDocumentFragment();
		if (!hint.includes('[link]') || !hint.includes('[/link]'))
		{
			fragment.append(document.createTextNode(hint));

			return fragment;
		}

		const link = Tag.render`
			<a class="crm-old-invoice-export__smart-invoices" data-testid="crm-old-invoice-export-smart-invoices"></a>
		` as HTMLAnchorElement;
		try
		{
			const url = new URL(this.#smartInvoiceUrl, document.baseURI);
			if (url.protocol !== 'http:' && url.protocol !== 'https:')
			{
				throw new TypeError('Unsupported invoice URL');
			}
			link.href = url.href;
		}
		catch
		{
			fragment.append(document.createTextNode(hint.replaceAll(/\[\/?link]/g, '')));

			return fragment;
		}

		return this.#renderLinkedText(hint, link);
	}

	#renderArticleLink(): DocumentFragment
	{
		const link = Tag.render`
			<a class="crm-old-invoice-export__article" href="#" data-testid="crm-old-invoice-export-article"></a>
		` as HTMLAnchorElement;
		Event.bind(link, 'click', this.#handleArticleClick);
		this.#articleLink = link;

		return this.#renderLinkedText(Loc.getMessage('CRM_OLD_INVOICE_EXPORT_ARTICLE') ?? '', link);
	}

	#renderLinkedText(message: string, link: HTMLAnchorElement): DocumentFragment
	{
		const fragment = document.createDocumentFragment();
		const start = message.indexOf('[link]');
		const end = message.indexOf('[/link]');
		if (start < 0 || end < start)
		{
			Dom.adjust(link, { text: message });
			fragment.append(link);

			return fragment;
		}

		Dom.adjust(link, { text: message.slice(start + '[link]'.length, end) });
		fragment.append(
			document.createTextNode(message.slice(0, start)),
			link,
			document.createTextNode(message.slice(end + '[/link]'.length)),
		);

		return fragment;
	}

	#handleArticleClick = (event: MouseEvent): void => {
		event.preventDefault();
		const helper = Reflection.getClass('top.BX.Helper') as unknown as { show(code: string): void } | null;
		if (!this.#destroyed && helper !== null)
		{
			helper.show(`redirect=detail&code=${encodeURIComponent(this.#helpdeskCode)}`);
		}
	};

	#showPermissionHint = (): void => {
		if (this.#permissionHint !== null)
		{
			Hint.show(this.#permissionHint, CoreText.encode(this.#permissionHint.dataset.hint ?? ''), false, true);
		}
	};

	#hidePermissionHint = (): void => {
		if (this.#permissionHint !== null)
		{
			Hint.hide(this.#permissionHint);
		}
	};

	#startExport = (): void => {
		if (this.#destroyed || this.#processActive || !this.#canExport || this.#processParams === null)
		{
			return;
		}

		if (this.#process !== null)
		{
			ProcessManager.delete(this.#process.getId());
			this.#process = null;
		}

		this.#processActive = true;
		const serverHandlers = this.#processParams.handlers ?? {};
		const processOptions = {
			...this.#processParams,
			messages: {
				...this.#processParams.messages,
				DialogTitle: Loc.getMessage('CRM_OLD_INVOICE_EXPORT_BUTTON') ?? '',
			},
			showButtons: {
				start: false,
				stop: true,
				close: true,
			},
			handlers: {
				...serverHandlers,
				[ProcessCallback.StateChanged]: (state: string, result: unknown): void => {
					serverHandlers.StateChanged?.(state, result);
					if ([ProcessState.completed, ProcessState.stopped, ProcessState.error].includes(state))
					{
						this.#processActive = false;
					}
				},
				dialogClosed: (): void => {
					this.#process = null;
					this.#processActive = false;
					if (!this.#destroyed)
					{
						this.#exportButton?.getContainer().focus();
					}
				},
			},
		};
		this.#process = ProcessManager.create(processOptions as ProcessOptions) as unknown as ExportProcess;
		this.#process.showDialog();
		this.#process.start();
	};
}
