import { Loc, Tag, Type } from 'main.core';
import { Dialog as SystemDialog } from 'ui.system.dialog';
import { Text as TypographyText } from 'ui.system.typography';
import { resolveErrorHtml } from 'biconnector.error-message';
import { Center as NotificationCenter } from 'ui.notification';
import { DialogA11y } from 'biconnector.dialog-a11y';
import './css/loading-popup.css';

type LoadingPopupOptions = {
	loadingMessage?: string,
	errorMessage?: string,
	popupOptions?: Object,
	callbacks: LoadingPopupCallbacks,
	opener?: ?HTMLElement,
};

type LoadingPopupResult = {
	opener: ?HTMLElement,
};

type LoadingPopupCallbacks = {
	loadData: () => Promise<any>,
	checkData: (result: any) => boolean,
	onSuccess: (result: LoadingPopupResult) => any,
	onFail: (result: LoadingPopupResult) => any,
};

export class LoadingPopup
{
	#isPopupClosedByUser = false;
	#loadingPopup = null;
	#dialogA11y: ?DialogA11y = null;
	#contentNode: ?HTMLElement = null;
	#opener: ?HTMLElement | void;
	#loadingMessage: string;
	#errorMessage: string;
	#popupOptions: Object;
	#callbacks: LoadingPopupCallbacks;

	constructor(options: LoadingPopupOptions = {})
	{
		this.#loadingMessage = options.loadingMessage || Loc.getMessage('BICONNECTOR_LOADING_POPUP_LOAD_MESSAGE');
		this.#errorMessage = options.errorMessage || Loc.getMessage('BICONNECTOR_LOADING_POPUP_LOAD_ERROR');
		this.#opener = options.opener;

		const defaultOptions = this.#getDefaultPopupOptions();
		this.#popupOptions = {
			...defaultOptions,
			...options.popupOptions,
		};
		this.#callbacks = options.callbacks;
	}

	showLoadPopup(): void
	{
		this.#isPopupClosedByUser = false;
		this.#loadingPopup = new SystemDialog(this.#popupOptions);
		this.#bindA11y(this.#loadingPopup);
		this.#loadingPopup.show();

		this.#callbacks.loadData()
			.then((result) => {
				if (this.#isPopupClosedByUser)
				{
					return;
				}

				// The waiting is closed for the next window, so the focus goes there, not back to the opener.
				const opener = this.#dialogA11y?.getOpener() ?? null;
				this.#dialogA11y?.skipRestore();
				this.#hideLoadingPopup();

				if (this.#callbacks.checkData(result))
				{
					this.#callbacks.onSuccess({ opener });
				}
				else
				{
					this.#callbacks.onFail({ opener });
				}
			})
			.catch((response) => {
				this.#hideLoadingPopup();
				NotificationCenter.notify({
					content: resolveErrorHtml(response, this.#errorMessage),
				});
			});
	}

	#bindA11y(dialog: SystemDialog): void
	{
		this.#dialogA11y = null;

		const content = this.#popupOptions.content;
		const contentNode = Type.isElementNode(content) ? content : this.#contentNode;
		if (!Type.isElementNode(contentNode))
		{
			return;
		}

		const options = {
			label: this.#loadingMessage,
			announce: this.#loadingMessage,
			narrow: true,
		};
		if (this.#opener !== undefined)
		{
			options.opener = this.#opener;
		}

		this.#dialogA11y = DialogA11y.bind(dialog, contentNode, options);
	}

	#hideLoadingPopup(): void
	{
		if (this.#loadingPopup)
		{
			this.#loadingPopup.hide();
			this.#loadingPopup = null;
		}
	}

	#getDefaultPopupOptions(): Object
	{
		return {
			content: this.#getContent(),
			width: 400,
			height: 176,
			title: ' ',
			hasCloseButton: true,
			hasOverlay: true,
			disableScrolling: false,
			hasVerticalPadding: false,
			hasHorizontalPadding: false,
			events: {
				onHide: () => {
					this.#isPopupClosedByUser = true;
				},
			},
		};
	}

	#getContent(): HTMLElement
	{
		const loadingText = TypographyText.render(
			this.#loadingMessage,
			{ size: 'sm' },
		);

		this.#contentNode = Tag.render`
			<div class="biconnector-loading-popup">
				<div class="biconnector-loading-popup-spinner-wrapper">
					<img
						class="biconnector-loading-popup-spinner"
						src="/bitrix/js/biconnector/loading-popup/src/images/spinner.webp"
						alt=""
					/>
				</div>
				<div class="biconnector-loading-popup-text">
					${loadingText}
				</div>
			</div>
		`;

		return this.#contentNode;
	}
}
