/* eslint-disable */
this.BX = this.BX || {};
this.BX.Crm = this.BX.Crm || {};
(function (exports, main_core, ui_buttons, ui_hint, ui_stepprocessing, ui_system_typography) {
	'use strict';

	class InvoiceExport {
		#container;
		#canExport;
		#exportableCount;
		#processParams;
		#helpdeskCode;
		#smartInvoiceUrl;
		#root = null;
		#exportButton = null;
		#permissionHint = null;
		#articleLink = null;
		#process = null;
		#processActive = false;
		#destroyed = false;
		constructor(options) {
			if (!main_core.Type.isElementNode(options.container)) {
				throw new TypeError('InvoiceExport: container must be an element');
			}
			this.#container = options.container;
			this.#canExport = options.canExport === true;
			const exportableCount = main_core.Type.isStringFilled(options.exportableCount) ? Number(options.exportableCount) : options.exportableCount;
			const validCount = main_core.Type.isInteger(exportableCount) && exportableCount >= 0 ? exportableCount : null;
			this.#exportableCount = this.#canExport ? validCount : 0;
			this.#processParams = options.processParams;
			this.#helpdeskCode = options.helpdeskCode;
			this.#smartInvoiceUrl = options.smartInvoiceUrl;
		}
		render() {
			if (this.#destroyed || this.#root !== null) {
				return;
			}
			const root = main_core.Tag.render`
			<section class="crm-old-invoice-export --ui-context-content-light" data-testid="crm-old-invoice-export">
			</section>
		`;
			const content = main_core.Tag.render`<div class="crm-old-invoice-export__content"></div>`;
			const description = ui_system_typography.Text.render(main_core.Loc.getMessage('CRM_OLD_INVOICE_EXPORT_DATA_SAVED') ?? '', {
				tag: 'p',
				size: 'lg',
				className: 'crm-old-invoice-export__description'
			});
			description.append(document.createTextNode(' '), this.#renderImportHint(), main_core.Tag.render`<br>`, this.#renderArticleLink());
			content.append(ui_system_typography.Headline.render(main_core.Loc.getMessage('CRM_OLD_INVOICE_EXPORT_TITLE') ?? '', {
				tag: 'h1',
				size: 'xl',
				className: 'crm-old-invoice-export__title'
			}), description);
			this.#exportButton = new ui_buttons.Button({
				text: main_core.Loc.getMessage('CRM_OLD_INVOICE_EXPORT_BUTTON') ?? '',
				useAirDesign: true,
				style: ui_buttons.AirButtonStyle.FILLED,
				size: ui_buttons.ButtonSize.MEDIUM,
				disabled: !this.#canExport || this.#processParams === null,
				dataset: {
					testid: 'crm-old-invoice-export-button'
				},
				onclick: this.#startExport
			});
			const button = this.#exportButton.render();
			if (this.#canExport) {
				content.append(button);
			} else {
				const permissionHint = main_core.Tag.render`<span tabindex="0" role="group"></span>`;
				const message = main_core.Loc.getMessage('CRM_OLD_INVOICE_EXPORT_NO_PERMISSION') ?? '';
				permissionHint.dataset.hint = message;
				permissionHint.dataset.hintNoIcon = 'y';
				permissionHint.setAttribute('aria-label', message);
				permissionHint.append(button);
				ui_hint.Hint.initNode(permissionHint);
				main_core.Event.bind(permissionHint, 'focus', this.#showPermissionHint);
				main_core.Event.bind(permissionHint, 'blur', this.#hidePermissionHint);
				this.#permissionHint = permissionHint;
				content.append(permissionHint);
			}
			if (this.#exportableCount !== null) {
				const languageId = (main_core.Loc.getMessage('LANGUAGE_ID') || 'en').split('\uFEFF')[0] || 'en';
				const locale = languageId === 'kz' ? 'kk-KZ' : languageId;
				const count = ui_system_typography.Text.render(main_core.Loc.getMessage('CRM_OLD_INVOICE_EXPORT_COUNT', {
					'#COUNT#': new Intl.NumberFormat(locale).format(this.#exportableCount)
				}) ?? '', {
					tag: 'p',
					size: 'md',
					className: 'crm-old-invoice-export__count'
				});
				count.dataset.testid = 'crm-old-invoice-export-count';
				content.append(count);
			}
			root.append(content);
			this.#container.append(root);
			this.#root = root;
		}
		destroy() {
			if (this.#destroyed) {
				return;
			}
			this.#destroyed = true;
			this.#exportButton?.unbindEvent('click');
			if (this.#permissionHint !== null) {
				main_core.Event.unbind(this.#permissionHint, 'focus', this.#showPermissionHint);
				main_core.Event.unbind(this.#permissionHint, 'blur', this.#hidePermissionHint);
				ui_hint.Hint.hide(this.#permissionHint);
				this.#permissionHint = null;
			}
			if (this.#articleLink !== null) {
				main_core.Event.unbind(this.#articleLink, 'click', this.#handleArticleClick);
			}
			if (this.#process !== null) {
				ui_stepprocessing.ProcessManager.delete(this.#process.getId());
				this.#process = null;
			}
			this.#root?.remove();
			this.#root = null;
		}
		#renderImportHint() {
			const hint = main_core.Loc.getMessage('CRM_OLD_INVOICE_EXPORT_IMPORT_HINT') ?? '';
			const fragment = document.createDocumentFragment();
			if (!hint.includes('[link]') || !hint.includes('[/link]')) {
				fragment.append(document.createTextNode(hint));
				return fragment;
			}
			const link = main_core.Tag.render`
			<a class="crm-old-invoice-export__smart-invoices" data-testid="crm-old-invoice-export-smart-invoices"></a>
		`;
			try {
				const url = new URL(this.#smartInvoiceUrl, document.baseURI);
				if (url.protocol !== 'http:' && url.protocol !== 'https:') {
					throw new TypeError('Unsupported invoice URL');
				}
				link.href = url.href;
			} catch {
				fragment.append(document.createTextNode(hint.replaceAll(/\[\/?link]/g, '')));
				return fragment;
			}
			return this.#renderLinkedText(hint, link);
		}
		#renderArticleLink() {
			const link = main_core.Tag.render`
			<a class="crm-old-invoice-export__article" href="#" data-testid="crm-old-invoice-export-article"></a>
		`;
			main_core.Event.bind(link, 'click', this.#handleArticleClick);
			this.#articleLink = link;
			return this.#renderLinkedText(main_core.Loc.getMessage('CRM_OLD_INVOICE_EXPORT_ARTICLE') ?? '', link);
		}
		#renderLinkedText(message, link) {
			const fragment = document.createDocumentFragment();
			const start = message.indexOf('[link]');
			const end = message.indexOf('[/link]');
			if (start < 0 || end < start) {
				main_core.Dom.adjust(link, {
					text: message
				});
				fragment.append(link);
				return fragment;
			}
			main_core.Dom.adjust(link, {
				text: message.slice(start + '[link]'.length, end)
			});
			fragment.append(document.createTextNode(message.slice(0, start)), link, document.createTextNode(message.slice(end + '[/link]'.length)));
			return fragment;
		}
		#handleArticleClick = event => {
			event.preventDefault();
			const helper = main_core.Reflection.getClass('top.BX.Helper');
			if (!this.#destroyed && helper !== null) {
				helper.show(`redirect=detail&code=${encodeURIComponent(this.#helpdeskCode)}`);
			}
		};
		#showPermissionHint = () => {
			if (this.#permissionHint !== null) {
				ui_hint.Hint.show(this.#permissionHint, main_core.Text.encode(this.#permissionHint.dataset.hint ?? ''), false, true);
			}
		};
		#hidePermissionHint = () => {
			if (this.#permissionHint !== null) {
				ui_hint.Hint.hide(this.#permissionHint);
			}
		};
		#startExport = () => {
			if (this.#destroyed || this.#processActive || !this.#canExport || this.#processParams === null) {
				return;
			}
			if (this.#process !== null) {
				ui_stepprocessing.ProcessManager.delete(this.#process.getId());
				this.#process = null;
			}
			this.#processActive = true;
			const serverHandlers = this.#processParams.handlers ?? {};
			const processOptions = {
				...this.#processParams,
				messages: {
					...this.#processParams.messages,
					DialogTitle: main_core.Loc.getMessage('CRM_OLD_INVOICE_EXPORT_BUTTON') ?? ''
				},
				showButtons: {
					start: false,
					stop: true,
					close: true
				},
				handlers: {
					...serverHandlers,
					[ui_stepprocessing.ProcessCallback.StateChanged]: (state, result) => {
						serverHandlers.StateChanged?.(state, result);
						if ([ui_stepprocessing.ProcessState.completed, ui_stepprocessing.ProcessState.stopped, ui_stepprocessing.ProcessState.error].includes(state)) {
							this.#processActive = false;
						}
					},
					dialogClosed: () => {
						this.#process = null;
						this.#processActive = false;
						if (!this.#destroyed) {
							this.#exportButton?.getContainer().focus();
						}
					}
				}
			};
			this.#process = ui_stepprocessing.ProcessManager.create(processOptions);
			this.#process.showDialog();
			this.#process.start();
		};
	}

	exports.InvoiceExport = InvoiceExport;

})(this.BX.Crm.OldEntityView = this.BX.Crm.OldEntityView || {}, BX, BX.UI, BX.UI, BX.UI.StepProcessing, BX.UI.System.Typography);
//# sourceMappingURL=invoice-export.bundle.js.map
