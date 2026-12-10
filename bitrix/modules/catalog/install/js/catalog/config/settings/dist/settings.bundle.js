/* eslint-disable */
this.BX = this.BX || {};
this.BX.Catalog = this.BX.Catalog || {};
(function (exports, catalog_storeEnableWizard, main_core, main_core_events, main_popup, ui_buttons, ui_formElements_field, catalog_storeA11y, ui_progressbar, ui_alerts, ui_section, ui_formElements_view, ui_notification, catalog_externalCatalogPlacement, catalog_toolAvailabilityManager, ui_label) {
	'use strict';

	const HIDDEN_CLASS = 'ui-button-panel-wrapper-hide';

	/**
	 * Keeps the buttons of a hidden ui.button.panel out of the tab order and the accessibility tree.
	 *
	 * BX.UI.ButtonPanel hides the panel by a class that only makes it transparent, so its buttons
	 * stay focusable. The panel fires no event on show and hide, so the inert state follows
	 * the class of the container through a MutationObserver.
	 */
	function makeButtonPanelAccessible(container) {
		if (!main_core.Type.isDomNode(container)) {
			return;
		}
		const syncInert = () => {
			container.toggleAttribute('inert', main_core.Dom.hasClass(container, HIDDEN_CLASS));
		};
		syncInert();
		new MutationObserver(syncInert).observe(container, {
			attributes: true,
			attributeFilter: ['class']
		});
	}
	function getButtonPanelContainer() {
		const container = BX.UI?.ButtonPanel?.getContainer?.();
		if (main_core.Type.isDomNode(container)) {
			return container;
		}
		return document.getElementById('ui-button-panel-save')?.closest('.ui-button-panel-wrapper') ?? null;
	}

	/**
	 * Gives the header of a collapsible ui.section the semantics of a disclosure button: a tab stop,
	 * role="button", aria-expanded and aria-controls, toggling by Enter and Space.
	 *
	 * ui.section toggles the section by a click on a plain <div> and fires no event, so aria-expanded
	 * follows the open-state class of the wrapper through a MutationObserver: it stays in sync with
	 * a click as well as with the keyboard, and the methods of the section are left untouched.
	 */
	function makeSectionAccessible(section) {
		if (!section || section.canCollapse !== true || main_core.Type.isStringFilled(section.singleLink?.href)) {
			return;
		}
		const wrapper = section.render();
		const header = wrapper.querySelector(':scope > .ui-section__header');
		if (!header || main_core.Dom.hasClass(header, '--hidden') || header.getAttribute('role') === 'button') {
			return;
		}
		const body = wrapper.querySelector(':scope > .ui-section__section-body_inner');
		if (body && !main_core.Type.isStringFilled(body.id)) {
			body.id = `${section.getId()}_body`;
		}
		main_core.Dom.attr(header, {
			role: 'button',
			tabindex: '0',
			'aria-controls': body ? body.id : null
		});
		main_core.Dom.addClass(header, 'catalog-settings-section-header');
		const icon = header.querySelector('.ui-section__collapse-icon');
		if (icon) {
			main_core.Dom.attr(icon, 'aria-hidden', 'true');
		}
		const syncExpanded = () => {
			main_core.Dom.attr(header, 'aria-expanded', section.isOpen === true ? 'true' : 'false');
		};
		syncExpanded();
		new MutationObserver(syncExpanded).observe(wrapper, {
			attributes: true,
			attributeFilter: ['class']
		});
		main_core.Event.bind(header, 'keydown', event => {
			if (event.target !== header || event.key !== 'Enter' && event.key !== ' ') {
				return;
			}

			// Space scrolls the page by default.
			event.preventDefault();
			section.toggle();
		});
	}

	const ATTRIBUTE = 'data-catalog-settings-helper';
	const boundDocuments = new WeakSet();

	/**
	 * The opening tag of a link to a helpdesk article. A link without href gets no focus, so the link
	 * keeps href="#" and the delegated handler of bindHelperLinks() opens the article instead.
	 * An explicit tabindex also includes the link in WebKit's default Tab navigation.
	 * The markup is a string because it goes into texts that ui components render themselves.
	 */
	function helperLinkOpenTag(redirect, className = 'ui-section__link') {
		return `<a href="#" tabindex="0" class="${className} catalog-store-a11y-focusable" ` + `${ATTRIBUTE}="${main_core.Text.encode(redirect)}">`;
	}
	function helperLink(redirect, text, className = 'ui-section__link') {
		return `${helperLinkOpenTag(redirect, className)}${text}</a>`;
	}

	/**
	 * Opens the helpdesk for every helper link of the document, wherever it is rendered: hints and
	 * alerts of the page, and the warnings added later.
	 */
	function bindHelperLinks(targetDocument) {
		if (!targetDocument || boundDocuments.has(targetDocument)) {
			return;
		}
		boundDocuments.add(targetDocument);
		main_core.Event.bind(targetDocument, 'click', event => {
			const link = event.target instanceof Element ? event.target.closest(`a[${ATTRIBUTE}]`) : null;
			if (!link) {
				return;
			}
			event.preventDefault();
			top.BX?.Helper?.show(link.getAttribute(ATTRIBUTE));
		});
	}

	class ProductSettingsUpdater {
		constructor(params) {
			this.url = '/bitrix/tools/catalog/product_settings.php';
			this.stepOptions = {
				ajaxSessionID: '',
				maxExecutionTime: 30,
				maxOperationCounter: 10
			};
			this.finish = false;
			this.currentState = {
				counter: 0,
				operationCounter: 0,
				errorCounter: 0,
				lastID: 0
			};
			this.ajaxParams = {
				operation: 'Y'
			};
			this.iblocks = [];
			this.iblockIndex = -1;
			this.stepOptions.ajaxSessionID = 'productSettings';
			this.currentState.counter = 0;
			this.events = params.events;
			this.settings = params.settings;
		}
		nextStep() {
			for (let key in this.stepOptions) {
				if (this.stepOptions.hasOwnProperty(key)) {
					this.ajaxParams[key] = this.stepOptions[key];
				}
			}
			for (let key in this.currentState) {
				if (this.currentState.hasOwnProperty(key)) {
					this.ajaxParams[key] = this.currentState[key];
				}
			}
			this.ajaxParams.sessid = BX.bitrix_sessid();
			this.ajaxParams.lang = BX.message('LANGUAGE_ID');
			BX.ajax.loadJSON(this.url, this.ajaxParams, BX.proxy(this.nextStepResult, this));
		}
		nextStepResult(result) {
			if (BX.type.isPlainObject(result)) {
				this.currentState.lastID = result.lastID;
				this.stepOptions.maxOperationCounter = result.maxOperationCounter;
				this.currentState.operationCounter = parseInt(result.operationCounter, 10);
				if (isNaN(this.currentState.operationCounter)) {
					this.currentState.operationCounter = 0;
				}
				this.currentState.errorCounter = parseInt(result.errorCounter, 10);
				if (isNaN(this.currentState.errorCounter)) {
					this.currentState.errorCounter = 0;
				}
				if (this.events.onProgress) {
					this.events.onProgress({
						allCnt: result.allCounter,
						doneCnt: result.allOperationCounter,
						currentIblockName: this.iblocks[this.iblockIndex].NAME
					});
				}
				if (this.finish) {
					this.finishOperation();
				} else {
					this.checkOperation(result.finishOperation);
				}
			}
		}
		finishOperation() {
			this.currentState.operationCounter = 0;
			this.currentState.errorCounter = 0;
			this.currentState.lastID = 0;
			this.finish = false;
			if (this.events.onComplete) {
				this.events.onComplete();
			}
		}
		startOperation() {
			BX.ajax.loadJSON(this.url, {
				sessid: BX.bitrix_sessid(),
				changeSettings: 'Y',
				...this.settings
			}, BX.proxy(this.changeSettingsResult, this));
		}
		changeSettingsResult(result) {
			if (!BX.type.isPlainObject(result)) {
				return;
			}
			if (result.success === 'Y') {
				this.loadIblockList();
			} else {
				this.stopOperation();
			}
		}
		stopOperation() {
			this.finish = true;
		}
		checkIblockIndex() {
			return !(this.iblocks.length === 0 || this.iblockIndex < 0 || this.iblockIndex >= this.iblocks.length);
		}
		loadIblockList() {
			BX.ajax.loadJSON(this.url, {
				sessid: BX.bitrix_sessid(),
				getIblock: 'Y'
			}, result => {
				if (BX.type.isArray(result)) {
					this.iblocks = result;
					if (this.iblocks.length > 0) {
						this.iblockIndex = 0;
						this.iblockReindex();
					} else {
						this.stopOperation();
					}
				}
			});
		}
		iblockReindex() {
			if (this.finish || !this.checkIblockIndex()) {
				return;
			}
			this.initStep();
			this.nextStep();
		}
		initStep() {
			this.currentState.iblockId = this.iblocks[this.iblockIndex].ID;
			this.currentState.counter = this.iblocks[this.iblockIndex].COUNT;
			this.currentState.operationCounter = 0;
			this.currentState.errorCounter = 0;
			this.currentState.lastID = 0;
		}
		checkOperation(result) {
			if (!!result) {
				this.iblockIndex++;
				if (this.iblockIndex >= this.iblocks.length || this.currentState.errorCounter > 0) {
					this.finishOperation();
					if (this.currentState.errorCounter == 0) {
						this.finalRequest();
					}
				} else {
					this.initStep();
					this.nextStep();
				}
			} else {
				this.nextStep();
			}
		}
		finalRequest() {
			let iblockList = [];
			if (this.iblocks.length > 0) {
				for (let i = 0; i < this.iblocks.length; i++) {
					iblockList[iblockList.length] = this.iblocks[i].ID;
				}
				BX.ajax.get(this.url, {
					sessid: BX.bitrix_sessid(),
					finalRequest: 'Y',
					iblockList
				});
			}
		}
	}

	class ProductUpdater {
		#settings;
		#currentIblockName = null;
		#allCount = 0;
		#doneCount = 0;
		#onComplete;
		#elements = {};
		constructor(props) {
			this.#settings = props.settings;
			this.#onComplete = props.onComplete;
			new ProductSettingsUpdater({
				settings: this.#settings,
				events: {
					onProgress: data => {
						this.#currentIblockName = data.currentIblockName;
						this.#allCount = data.allCnt;
						this.#doneCount = data.doneCnt;
						this.#redraw();
					},
					onComplete: () => {
						this.#onComplete();
					}
				}
			}).startOperation();
		}
		#getProgressWidth() {
			let width = 0;
			if (this.#allCount > 0) {
				width = Math.round(this.#doneCount / this.#allCount * 100);
			}
			return `${width}%`;
		}
		#redraw() {
			this.#elements.text.innerHTML = main_core.Loc.getMessage('CAT_CONFIG_SETTINGS_OUT_OF').replace('#PROCESSED#', this.#doneCount).replace('#TOTAL#', this.#allCount);
			this.#elements.currentIblock.innerHTML = main_core.Loc.getMessage('CAT_CONFIG_SETTINGS_PRODUCT_SETTINGS_CURRENT_CATALOG').replace('#CATALOG_NAME#', this.#currentIblockName);
			main_core.Dom.style(this.#elements.progressBar, 'width', this.#getProgressWidth());
		}
		render() {
			const processedText = main_core.Loc.getMessage('CAT_CONFIG_SETTINGS_OUT_OF').replace('#PROCESSED#', this.#doneCount).replace('#TOTAL#', this.#allCount);
			this.#elements.text = main_core.Tag.render`
			<div class="ui-progressbar-text-after">
				${processedText}
			</div>
		`;
			this.#elements.currentIblock = main_core.Tag.render`
			<div style="padding-top: 10px;">
			</div>
		`;
			this.#elements.progressBar = main_core.Tag.render`
			<div class="ui-progressbar-bar"></div>
		`;
			main_core.Dom.style(this.#elements.progressBar, 'width', this.#getProgressWidth());
			return main_core.Tag.render`
			<div>
				<div class="ui-progressbar ui-progressbar-column">
					<div style="font-weight: bold;" class="ui-progressbar-text-before">
						${main_core.Loc.getMessage('CAT_CONFIG_SETTINGS_PRODUCT_SETTINGS_UPDATE_TITLE')}
					</div>
					<div class="ui-progressbar-track">
						${this.#elements.progressBar}
					</div>
					${this.#elements.text}
				</div>
				<div style="color: rgb(83, 92, 105); font-size: 12px;">
					${main_core.Loc.getMessage('CAT_CONFIG_SETTINGS_PRODUCT_SETTINGS_UPDATE_WAIT')}
					${this.#elements.currentIblock}
				</div>
			</div>
		`;
		}
	}

	/**
	 * Locks the <select> of a ui.form-elements.view Selector shown as disabled (isFieldDisabled): Selector
	 * only adds a class and cancels mousedown, so the keyboard could still focus the field and change
	 * the value. The native disabled state takes the field out of the Tab order, blocks the keyboard
	 * and is announced by screen readers.
	 *
	 * A disabled control is not submitted, while the save of the settings still reads the value,
	 * so a hidden input with the same name carries the current one.
	 */
	function lockSelectorKeepingValue(selector) {
		const select = selector.getInputNode();
		if (!select || select.disabled) {
			return;
		}
		const hiddenInput = main_core.Tag.render`
		<input type="hidden" name="${main_core.Text.encode(select.name)}" value="${main_core.Text.encode(select.value)}">
	`;
		// The wrapper of the field is built once and reused by render().
		main_core.Dom.append(hiddenInput, selector.getSelector());
		select.disabled = true;
	}

	class CostPriceCalculation {
		#parentPage;
		#costPriceCalculationParams;
		constructor(params) {
			this.#costPriceCalculationParams = params.costPriceCalculationParams;
			this.#parentPage = params.parentPage;
		}
		buildSection() {
			const section = new ui_section.Section({
				title: main_core.Loc.getMessage('CAT_CONFIG_SETTINGS_COST_PRICE_CALCULATION_SECTION_TITLE'),
				titleIconClasses: 'ui-icon-set --numbered-list',
				isOpen: true
			});
			const costPriceCalculationSection = new ui_formElements_field.SettingsSection({
				parent: this.#parentPage,
				section
			});
			section.append(new ui_section.Row({
				content: new ui_alerts.Alert({
					text: `
							${main_core.Loc.getMessage('CAT_CONFIG_SETTINGS_COST_PRICE_CALCULATION_SECTION_HINT')}
							${helperLink('redirect=detail&code=17858278', main_core.Loc.getMessage('INTRANET_SETTINGS_CANCEL_MORE'))}
						`,
					inline: true,
					size: ui_alerts.AlertSize.SMALL,
					color: ui_alerts.AlertColor.PRIMARY
				}).getContainer()
			}).render());
			const selector = new ui_formElements_view.Selector({
				label: main_core.Loc.getMessage('CAT_CONFIG_SETTINGS_COST_PRICE_CALCULATION_METHOD'),
				name: 'costPriceCalculationMethod',
				items: this.#costPriceCalculationParams.items,
				hints: this.#costPriceCalculationParams.hints,
				isFieldDisabled: true
			});
			selector.getInputNode().id = selector.getName();
			selector.getInputNode().setAttribute('required', 'required');
			lockSelectorKeepingValue(selector);
			main_core.Event.bind(selector.getInputNode(), 'change', () => {
				const alert = new ui_alerts.Alert({
					text: `
					${main_core.Loc.getMessage('CAT_CONFIG_SETTINGS_COST_PRICE_CALCULATION_SECTION_WARNING')}
					${helperLink('redirect=detail&code=17858278', main_core.Loc.getMessage('INTRANET_SETTINGS_CANCEL_MORE'))}
				`,
					inline: true,
					size: ui_alerts.AlertSize.SMALL,
					color: ui_alerts.AlertColor.WARNING
				}).getContainer();
				const row = new ui_section.Row({
					content: alert
				}).render();
				section.prepend(row);
			});
			new ui_formElements_field.SettingsRow({
				parent: costPriceCalculationSection,
				child: new ui_formElements_field.SettingsField({
					fieldView: selector
				})
			});
			return costPriceCalculationSection;
		}
	}

	class ModeStatus {
		#isInventoryManagementEnabled;
		#is1cRestricted;
		#currentMode;
		#onecStatusUrl;
		#rootElement;
		constructor(params) {
			this.#isInventoryManagementEnabled = params.isInventoryManagementEnabled;
			this.#is1cRestricted = params.is1cRestricted;
			this.#currentMode = params.currentMode;
			this.#onecStatusUrl = params.onecStatusUrl;
			this.#rootElement = main_core.Tag.render`
			<div id="inventoryManagementStatus">
			</div>
		`;
		}
		initialize() {
			let statusText = '';
			let statusColor = '';
			let labelStatus = '';
			if (this.#currentMode === catalog_storeEnableWizard.ModeList.MODE_1C) {
				if (this.#isInventoryManagementEnabled) {
					statusText = main_core.Loc.getMessage('CAT_CONFIG_SETTINGS_MODE_STATUS_CHECKING');
					statusColor = ui_label.LabelColor.LIGHT;
					labelStatus = 'loading';
					catalog_externalCatalogPlacement.ExternalCatalogPlacement.create().initialize().then(() => {
						this.update({
							text: main_core.Loc.getMessage('CAT_CONFIG_SETTINGS_MODE_STATUS_CONNECTED'),
							color: ui_label.LabelColor.LIGHT_GREEN
						});
					}).catch(() => {
						this.update({
							text: main_core.Loc.getMessage('CAT_CONFIG_SETTINGS_MODE_STATUS_1C_NOT_CONNECTED'),
							color: ui_label.LabelColor.LIGHT_RED
						});
					});
				} else {
					statusText = main_core.Loc.getMessage('CAT_CONFIG_SETTINGS_MODE_STATUS_1C_NOT_CONNECTED');
					statusColor = ui_label.LabelColor.LIGHT;
				}
			}
			const label = new ui_label.Label({
				text: statusText,
				color: statusColor,
				size: ui_label.LabelSize.LG,
				fill: true,
				status: labelStatus
			});
			this.#render(label);
			return this.#rootElement;
		}
		#refreshAppLink() {
			main_core.ajax.runComponentAction('bitrix:catalog.config.settings', 'refreshAppLink', {
				mode: 'class'
			}).then(response => {
				if (!response.data) {
					return;
				}
				this.#onecStatusUrl = response.data;
			});
		}
		#refreshStatus() {
			catalog_externalCatalogPlacement.ExternalCatalogPlacement.create().reset();
		}
		update({
			text,
			color
		}) {
			if (!this.#rootElement) {
				return;
			}
			const label = new ui_label.Label({
				text,
				color,
				size: ui_label.LabelSize.LG,
				fill: true
			});
			this.#render(label);
		}
		#render(label) {
			const settingsLinkElement = this.#getSettingsLinkElement();
			const labelElement = label.render();
			let clickHandler = () => {};
			if (this.#is1cRestricted) {
				clickHandler = event => {
					event.preventDefault();
					catalog_toolAvailabilityManager.OneCPlanRestrictionSlider.show();
				};
			} else if (this.#onecStatusUrl.type === 'app') {
				clickHandler = event => {
					event.preventDefault();
					top.BX.rest.AppLayout.openApplication(this.#onecStatusUrl.value, {
						source: 'inventory-management'
					}, false, () => {
						this.#refreshStatus();
						this.initialize();
					});
				};
			} else {
				clickHandler = event => {
					event.preventDefault();
					BX.SidePanel.Instance.open(this.#onecStatusUrl.value, {
						customLeftBoundary: 0,
						cacheable: false,
						loader: 'market:detail',
						width: 1162,
						events: {
							onClose: () => {
								this.#refreshAppLink();
								this.#refreshStatus();
								this.initialize();
							}
						}
					});
				};
			}
			main_core.Event.bind(settingsLinkElement, 'click', clickHandler);
			main_core.Dom.clean(this.#rootElement);
			main_core.Dom.append(labelElement, this.#rootElement);
			main_core.Dom.append(settingsLinkElement, this.#rootElement);
		}
		#getSettingsLinkElement() {
			const before = this.#is1cRestricted ? '<span class="tariff-lock"></span>' : '';
			return main_core.Tag.render`
			<span class="catalog-settings-inventory-management-mode-settings-container">
				${before}
				<a href="${this.#onecStatusUrl.value}" class="catalog-settings-inventory-management-mode-settings" data-slider-ignore-autobinding="true">
					${main_core.Loc.getMessage('CAT_CONFIG_SETTINGS_MODE_STATUS_SETTINGS')}
				</a>
			</span>
		`;
		}
	}

	class Mode {
		#parentPage;
		#inventoryManagementParams;
		#configCatalogSource = null;
		#inventoryManagementDisabler = null;
		constructor(params) {
			this.#parentPage = params.parentPage;
			this.#inventoryManagementParams = params.inventoryManagementParams;
			this.#configCatalogSource = params.configCatalogSource;
			this.#inventoryManagementDisabler = new catalog_storeEnableWizard.Disabler({
				hasConductedDocumentsOrQuantities: this.#inventoryManagementParams.hasConductedDocumentsOrQuantities,
				events: {
					onDisabled: () => {
						this.#parentPage.onInventoryManagementModeChanged({
							isEnabled: false,
							mode: catalog_storeEnableWizard.ModeList.MODE_B24
						});
					}
				}
			});
		}
		buildSection() {
			const section = new ui_section.Section({
				title: main_core.Loc.getMessage('CAT_CONFIG_SETTINGS_MODE_SECTION_TITLE'),
				titleIconClasses: 'ui-icon-set --settings',
				isOpen: true
			});
			const modeSection = new ui_formElements_field.SettingsSection({
				parent: this.#parentPage,
				section
			});
			section.append(new ui_section.Row({
				content: this.#getCurrentModeBlock()
			}).render());
			return modeSection;
		}
		openInventoryManagementSlider() {
			let sliderUrl = '/bitrix/components/bitrix/catalog.store.enablewizard/slider.php';
			if (this.#configCatalogSource) {
				sliderUrl += `?inventoryManagementSource=${this.#configCatalogSource}`;
			}
			new catalog_storeEnableWizard.EnableWizardOpener().open(sliderUrl, {
				urlParams: {
					analyticsContextSection: catalog_storeEnableWizard.AnalyticsContextList.SETTINGS
				}
			}).then(slider => {
				if (!slider) {
					return;
				}
				const isEnabled = slider.getData().get('isInventoryManagementEnabled');
				const mode = slider.getData().get('inventoryManagementMode');
				if (isEnabled !== undefined && isEnabled !== this.#inventoryManagementParams.isEnabled || mode !== undefined && mode !== this.#inventoryManagementParams.currentMode) {
					this.#parentPage.onInventoryManagementModeChanged({
						isEnabled,
						mode
					});
					document.querySelector('.catalog-settings-inventory-management-mode-wrapper')?.scrollIntoView();
					if (this.#inventoryManagementParams.isEnabled && isEnabled && mode !== this.#inventoryManagementParams.currentMode) {
						ui_notification.UI.Notification.Center.notify({
							content: main_core.Loc.getMessage('CAT_CONFIG_SETTINGS_MODE_CHANGED')
						});
						this.#parentPage.updateDataAfterSave();
					}
				}
			});
		}
		#getCurrentModeBlock() {
			const isInventoryManagementEnabled = this.#inventoryManagementParams.isEnabled;
			const currentMode = this.#inventoryManagementParams.currentMode;
			const is1cRestricted = this.#inventoryManagementParams.is1cRestricted;
			let modeLogo = '';
			if (currentMode === catalog_storeEnableWizard.ModeList.MODE_1C) {
				modeLogo = main_core.Tag.render`
				<div class="catalog-settings-inventory-management-mode-external-logo"></div>
			`;
			} else {
				modeLogo = main_core.Loc.getMessage('CAT_CONFIG_SETTINGS_B24_LOGO').replace('[color]', '<span class="catalog-settings-inventory-management-mode-b24-numbers">').replace('[/color]', '</span>');
				modeLogo = main_core.Tag.render`
				<span class="catalog-settings-inventory-management-mode-b24-name">${modeLogo}</span>
			`;
			}
			const changeModeButton = new ui_buttons.Button({
				text: main_core.Loc.getMessage('CAT_CONFIG_SETTINGS_MODE_CHANGE'),
				color: ui_buttons.ButtonColor.LIGHT,
				onclick: (button, event) => {
					this.#sendEvent('disable_clicked');
					this.openInventoryManagementSlider();
				}
			});
			const toggleButton = new ui_buttons.Button({
				text: isInventoryManagementEnabled ? main_core.Loc.getMessage('CAT_CONFIG_SETTINGS_MODE_DISABLE') : main_core.Loc.getMessage('CAT_CONFIG_SETTINGS_MODE_ENABLE'),
				color: isInventoryManagementEnabled ? ui_buttons.ButtonColor.LIGHT : ui_buttons.ButtonColor.PRIMARY,
				onclick: (button, event) => {
					if (isInventoryManagementEnabled) {
						this.#sendEvent('change_mode_clicked');
						this.#inventoryManagementDisabler.open();
					} else {
						this.openInventoryManagementSlider();
					}
				},
				round: !isInventoryManagementEnabled
			});
			const showChangeModeButton = this.#inventoryManagementParams.availableModes.includes(catalog_storeEnableWizard.ModeList.MODE_1C) && isInventoryManagementEnabled;
			let descriptionContent = main_core.Loc.getMessage('CAT_CONFIG_SETTINGS_B24_MODE_DESCRIPTION');
			let descriptionClass = 'catalog-settings-inventory-management-mode-description';
			if (currentMode === catalog_storeEnableWizard.ModeList.MODE_1C) {
				const onecStatusUrl = this.#inventoryManagementParams.onecStatusUrl;
				descriptionContent = new ModeStatus({
					currentMode,
					isInventoryManagementEnabled,
					onecStatusUrl,
					is1cRestricted
				}).initialize();
				descriptionClass = 'catalog-settings-inventory-management-mode-status';
			}
			return main_core.Tag.render`
			<div>
				<div class="catalog-settings-inventory-management-mode-wrapper">
					<div class="catalog-settings-inventory-management-mode-inner">
						<div class="catalog-settings-inventory-management-mode-selected ${isInventoryManagementEnabled ? '' : '--disabled'}">
							<div class="catalog-settings-inventory-management-mode-name">${modeLogo}</div>
							<div class="${descriptionClass}">
								${descriptionContent}
							</div>
						</div>
						<div class="catalog-settings-inventory-management-mode-buttons">
							${showChangeModeButton ? changeModeButton.render() : ''}
							${toggleButton.render()}
						</div>
					</div>
				</div>
				<div>
					<p class="catalog-settings-inventory-management-mode-warning">
						${main_core.Loc.getMessage('CAT_CONFIG_SETTINGS_MODE_CHANGE_WARNING').replace('[break]', '<br/>')}
					</p>
					${this.#getHelpLink()}
				</div>
			</div>
		`;
		}
		#sendEvent(event) {
			main_core.Runtime.loadExtension('ui.analytics').then(exports => {
				const {
					sendData
				} = exports;
				sendData({
					tool: 'inventory',
					category: 'settings',
					c_section: 'settings',
					p1: `mode_${this.#inventoryManagementParams.currentMode}`,
					event
				});
			});
		}
		#getHelpLink() {
			const result = main_core.Tag.render`
			<a href="#" tabindex="0"
				class="catalog-settings-inventory-management-mode-help ui-section__link catalog-store-a11y-focusable">
				${main_core.Loc.getMessage('CAT_CONFIG_SETTINGS_MODE_HELP')}
			</a>
		`;
			main_core.Event.bind(result, 'click', event => {
				event.preventDefault();
				if (top.BX && top.BX.Helper) {
					const helpCode = this.#inventoryManagementParams.availableModes.length > 1 ? '20233748' : '15992592';
					top.BX.Helper.show(`redirect=detail&code=${helpCode}`);
				}
			});
			return result;
		}
	}

	/**
	 * Turns on the keyboard mode of the switcher that a Checker renders: role="switch", a tab stop,
	 * aria-checked and toggling by Space and Enter. Checker creates its switcher without it.
	 *
	 * Switcher.init() on the node it already rendered keeps that node, its children and the hidden
	 * input, but resets the handlers, the input name and the state to the options: they are passed
	 * back unchanged, so the submitted value and the events of the field stay the same.
	 */
	function makeCheckerAccessible(checker) {
		const switcher = checker.switcher;
		// The label of the field is its visible title: it names the switch.
		const name = checker.getLabel();
		if (!switcher || !main_core.Type.isStringFilled(name)) {
			return checker;
		}
		switcher.init({
			node: switcher.getNode(),
			attributeName: switcher.getAttributeName(),
			handlers: switcher.handlers,
			inputName: switcher.getInputName(),
			checked: switcher.isChecked(),
			disabled: switcher.isDisabled(),
			accessible: true,
			ariaLabel: name
		});
		return checker;
	}

	class Products {
		#parentPage;
		#values;
		constructor(params) {
			this.#parentPage = params.parentPage;
			this.#values = params.values;
		}
		buildSection() {
			const productsSection = new ui_formElements_field.SettingsSection({
				parent: this.#parentPage,
				section: {
					title: main_core.Loc.getMessage('CAT_CONFIG_SETTINGS_PRODUCTS_SECTION_TITLE'),
					titleIconClasses: 'ui-icon-set --cubes-3',
					isOpen: true
				}
			});
			new ui_formElements_field.SettingsRow({
				parent: productsSection,
				child: new ui_formElements_field.SettingsField({
					fieldView: makeCheckerAccessible(new ui_formElements_view.Checker({
						inputName: 'defaultSubscribe',
						title: main_core.Loc.getMessage('CAT_CONFIG_SETTINGS_DEFAULT_SUBSCRIBE'),
						checked: this.#values.defaultSubscribe === 'Y'
					}))
				})
			});
			const isInventoryManagementEnabled = this.#values.isEnabledInventoryManagement;
			const isEmptyCostPriceCalculationMethod = this.#values.costPriceCalculationMethod.current === '';
			const isCanBuyZeroInDocsVisible = isInventoryManagementEnabled && isEmptyCostPriceCalculationMethod;
			if (isCanBuyZeroInDocsVisible) {
				new ui_formElements_field.SettingsRow({
					parent: productsSection,
					child: new ui_formElements_field.SettingsField({
						fieldView: makeCheckerAccessible(new ui_formElements_view.Checker({
							inputName: 'checkRightsOnDecreaseStoreAmount',
							title: main_core.Loc.getMessage('CAT_CONFIG_SETTINGS_DEFAULT_CAN_BUY_ZERO_IN_DOCS'),
							checked: this.#values.checkRightsOnDecreaseStoreAmount === 'Y',
							hintOn: main_core.Loc.getMessage('CAT_CONFIG_SETTINGS_DEFAULT_CAN_BUY_ZERO_IN_DOCS_HINT').replace('[link]', helperLinkOpenTag('redirect=detail&code=15706692&anchor=products')).replace('[/link]', '</a>')
						}))
					})
				});
			}
			new ui_formElements_field.SettingsRow({
				parent: productsSection,
				child: new ui_formElements_field.SettingsField({
					fieldView: makeCheckerAccessible(new ui_formElements_view.Checker({
						inputName: 'defaultProductVatIncluded',
						title: main_core.Loc.getMessage('CAT_CONFIG_SETTINGS_SET_VAT_IN_PRICE_FOR_NEW_PRODUCTS'),
						checked: this.#values.defaultProductVatIncluded === 'Y'
					}))
				})
			});
			const isDefaultCanBuyZeroVisible = this.#values.isReservationUsed && this.#values.hasAccessToChangeCanBuyZero;
			if (isDefaultCanBuyZeroVisible) {
				new ui_formElements_field.SettingsRow({
					parent: productsSection,
					child: new ui_formElements_field.SettingsField({
						fieldView: makeCheckerAccessible(new ui_formElements_view.Checker({
							inputName: 'defaultCanBuyZero',
							title: main_core.Loc.getMessage('CAT_CONFIG_SETTINGS_DEFAULT_CAN_BUY_ZERO'),
							checked: this.#values.defaultCanBuyZero === 'Y',
							hintOn: main_core.Loc.getMessage('CAT_CONFIG_SETTINGS_DEFAULT_CAN_BUY_ZERO_HINT')
						}))
					})
				});
			}
			const initDefaultQuantityTrace = this.#values.defaultQuantityTrace;
			const isDefaultQuantityTraceVisible = initDefaultQuantityTrace === 'Y' && !isInventoryManagementEnabled;
			if (isDefaultQuantityTraceVisible) {
				const defaultQuantityTraceChecker = makeCheckerAccessible(new ui_formElements_view.Checker({
					inputName: 'defaultQuantityTrace',
					title: main_core.Loc.getMessage('CAT_CONFIG_SETTINGS_DEFAULT_QUANTITY_TRACE'),
					checked: this.#values.defaultQuantityTrace === 'Y'
				}));
				new ui_formElements_field.SettingsRow({
					parent: productsSection,
					child: new ui_formElements_field.SettingsField({
						fieldView: defaultQuantityTraceChecker
					})
				});
				main_core_events.EventEmitter.subscribe(defaultQuantityTraceChecker.switcher, 'toggled', () => {
					if (defaultQuantityTraceChecker.isChecked()) {
						return;
					}
					this.#showQuantityTracePopup();
				});
			}
			if (this.#values.canEnableProductCardSlider) {
				const canEnableProductCardSliderChecker = makeCheckerAccessible(new ui_formElements_view.Checker({
					inputName: 'productCardSliderEnabled',
					title: main_core.Loc.getMessage('CAT_CONFIG_SETTINGS_PRODUCT_CARD_ENABLE_NEW_CARD'),
					checked: this.#values.productCardSliderEnabled === 'Y'
				}));
				new ui_formElements_field.SettingsRow({
					parent: productsSection,
					child: new ui_formElements_field.SettingsField({
						fieldView: canEnableProductCardSliderChecker
					})
				});
				main_core_events.EventEmitter.subscribe(canEnableProductCardSliderChecker.switcher, 'toggled', () => {
					if (!canEnableProductCardSliderChecker.isChecked()) {
						return;
					}
					this.#showNewCardPopup(canEnableProductCardSliderChecker);
				});
			}
			Object.keys(this.#values.vats.hints).forEach(hint => {
				this.#values.vats.hints[hint] = this.#values.vats.hints[hint].replace('#MORE_DETAILS#', `
				${helperLink('redirect=detail&code=15706692&anchor=products', main_core.Loc.getMessage('CAT_CONFIG_SETTINGS_MODE_HELP'))}
			`);
			});
			const vatSelector = new ui_formElements_view.Selector({
				label: main_core.Loc.getMessage('CAT_CONFIG_SETTINGS_DEFAULT_VAT'),
				name: 'defaultProductVatId',
				items: this.#values.vats.items,
				hints: this.#values.vats.hints
			});
			vatSelector.getInputNode().id = vatSelector.getName();
			new ui_formElements_field.SettingsRow({
				parent: productsSection,
				child: new ui_formElements_field.SettingsField({
					fieldView: vatSelector
				})
			});
			return productsSection;
		}
		#showQuantityTracePopup() {
			const warnPopup = new main_popup.Popup(null, null, catalog_storeA11y.withDialogDefaults({
				events: {
					onPopupClose: () => warnPopup.destroy()
				},
				content: main_core.Tag.render`
				<div class="catalog-settings-popup-content">
					<h3>
						${main_core.Loc.getMessage('CAT_CONFIG_SETTINGS_TURN_OFF_QUANTITY_TRACE_TITLE')}
					</h3>
					<div class="catalog-settings-popup-text">
						${main_core.Loc.getMessage('CAT_CONFIG_SETTINGS_TURN_OFF_QUANTITY_TRACE_TEXT')}
					</div>
				</div>
			`,
				maxWidth: 500,
				overlay: true,
				buttons: [new ui_buttons.Button({
					text: main_core.Loc.getMessage('CAT_CONFIG_SETTINGS_CLOSE'),
					color: ui_buttons.Button.Color.PRIMARY,
					onclick: () => warnPopup.close()
				})]
			}, main_core.Loc.getMessage('CAT_CONFIG_SETTINGS_TURN_OFF_QUANTITY_TRACE_TITLE')));
			warnPopup.show();
		}
		#showNewCardPopup(checker) {
			const askPopup = this.#values.isBitrix24 === 'Y' ? this.#createWarningProductCardPopupForBitrix24(checker) : this.#createWarningProductCardPopupForBUS(checker);
			askPopup.show();
		}
		#createWarningProductCardPopupForBitrix24(checker) {
			const askPopup = this.#createWarningProductCardPopup(main_core.Loc.getMessage('CAT_CONFIG_SETTINGS_PRODUCT_CARD_ENABLE_NEW_CARD_ASK_TEXT'), [new ui_buttons.Button({
				text: main_core.Loc.getMessage('CAT_CONFIG_SETTINGS_PRODUCT_CARD_ENABLE_NEW_CARD_ASK_DISAGREE'),
				color: ui_buttons.Button.Color.PRIMARY,
				onclick: () => {
					checker.switcher.toggle();
					askPopup.close();
				}
			}), new ui_buttons.Button({
				text: main_core.Loc.getMessage('CAT_CONFIG_SETTINGS_PRODUCT_CARD_ENABLE_NEW_CARD_ASK_AGREE'),
				onclick: () => askPopup.close()
			})], {
				onPopupShow: () => {
					const helpdeskLink = document.getElementById('catalog-settings-new-productcard-popup-helpdesk');
					if (helpdeskLink) {
						// The link comes from the phrase without href and would get no focus.
						helpdeskLink.setAttribute('href', '#');
						main_core.Dom.addClass(helpdeskLink, 'catalog-store-a11y-focusable');
						main_core.Event.bind(helpdeskLink, 'click', event => {
							event.preventDefault();
							top.BX.Helper.show('redirect=detail&code=11657084');
						});
					}
				}
			});
			return askPopup;
		}
		#createWarningProductCardPopupForBUS(checker) {
			const askPopup = this.#createWarningProductCardPopup(main_core.Loc.getMessage('CAT_CONFIG_SETTINGS_PRODUCT_CARD_ENABLE_NEW_CARD_ASK_BUS_TEXT').replace('#HELP_LINK#', this.#values.busProductCardHelpLink), [new ui_buttons.Button({
				text: main_core.Loc.getMessage('CAT_CONFIG_SETTINGS_PRODUCT_CARD_ENABLE_NEW_CARD_ASK_AGREE'),
				color: ui_buttons.Button.Color.SUCCESS,
				onclick: () => askPopup.close()
			}), new ui_buttons.Button({
				text: main_core.Loc.getMessage('CAT_CONFIG_SETTINGS_PRODUCT_CARD_ENABLE_NEW_CARD_ASK_BUS_DISAGREE'),
				color: ui_buttons.Button.Color.LINK,
				onclick: () => {
					checker.switcher.toggle();
					askPopup.close();
				}
			})]);
			return askPopup;
		}
		#createWarningProductCardPopup(contentText, buttons, events = {}) {
			const popupParams = {
				events: {
					onPopupClose: () => askPopup.destroy(),
					...events
				},
				content: main_core.Tag.render`
				<div class="catalog-settings-new-productcard-popup-content">
					${contentText}
				</div>
			`,
				className: 'catalog-settings-new-productcard-popup',
				titleBar: main_core.Loc.getMessage('CAT_CONFIG_SETTINGS_PRODUCT_CARD_ENABLE_NEW_CARD_ASK_TITLE'),
				maxWidth: 800,
				overlay: true,
				buttons
			};
			const askPopup = new main_popup.Popup(null, null, catalog_storeA11y.withDialogDefaults(popupParams, popupParams.titleBar));
			return askPopup;
		}
		updateValues(newValues) {
			Object.assign(this.#values, newValues);
		}
	}

	class ReservationMode extends ui_formElements_view.BaseField {
		#mode;
		#period;
		constructor(params) {
			super(params);
			this.#mode = params.mode;
			this.#period = params.period;
		}
		prefixId() {
			return 'reservation_';
		}
		renderContentField() {
			return main_core.Tag.render`
			<div id="${this.getId()}" class="ui-section__field-selector --field-separator">
				<div class="ui-section__field-container">
					<div class="ui-section__field-inline-box catalog-settings-reservation-inline-box">
						<label class="ui-section__field-label catalog-settings-reservation-label" for="${this.#mode.fieldName}">${this.#mode.setting.name}</label> 
						<div class="ui-section__field-inline-label-separator"></div>
						<label class="ui-section__field-label catalog-settings-reservation-label" for="${this.#period.fieldName}">${this.#period.setting.name}</label>
					</div>
					<div class="ui-section__field-inline-box catalog-settings-reservation-inline-box">
						<div class="ui-section__field">
							<div class="${this.#getModeSelectorClasses()}">
								<div class="ui-ctl-after ui-ctl-icon-angle"></div>
								${this.#buildModeSelector()}
							</div>
						</div>
						<div class="ui-section__field-inline-separator"></div>
						<div class="${this.#getPeriodClasses()}">
							${this.#buildPeriodInput()}
						</div>
					</div>
				</div>
			</div>
		`;
		}
		#getModeSelectorClasses() {
			let result = 'ui-ctl ui-ctl-w100 ui-ctl-after-icon ui-ctl-dropdown';
			if (this.#mode.setting.disabled) {
				result += ' ui-ctl-disabled';
			}
			return result;
		}
		#buildModeSelector() {
			const options = [];
			for (const {
				code,
				name
			} of this.#mode.setting.values) {
				let selectedAttr = '';
				if (code === this.#mode.value) {
					selectedAttr = 'selected';
				}
				options.push(main_core.Tag.render`<option ${selectedAttr} value="${code}">${name}</option>`);
			}
			const selector = main_core.Dom.create('select', {
				attrs: {
					class: 'ui-ctl-element',
					disabled: this.#mode.setting.disabled
				},
				children: options
			});
			selector.name = this.#mode.fieldName;
			selector.id = this.#mode.fieldName;
			return selector;
		}
		#getPeriodClasses() {
			let result = 'ui-section__hint';
			if (this.#period.setting.disabled) {
				result += ' ui-ctl-disabled';
			}
			return result;
		}
		#buildPeriodInput() {
			const periodInput = main_core.Tag.render`
			<input
				value="${main_core.Text.encode(this.#period.value)}"
				name="${this.#period.fieldName}"
				id="${this.#period.fieldName}"
				type="text"
				class="ui-ctl-element"
			>
		`;
			if (this.#period.setting.disabled) {
				periodInput.disabled = true;
			}
			return periodInput;
		}
	}

	class ReservationSection {
		#reservationEntities;
		#parentPage;
		static MODE_FIELD_NAME = 'reservationSettings[deal][mode]';
		static PERIOD_FIELD_NAME = 'reservationSettings[deal][period]';
		static AUTO_WRITE_OFF_FIELD_NAME = 'reservationSettings[deal][autoWriteOffOnFinalize]';
		constructor(params) {
			this.#reservationEntities = params.reservationEntities;
			this.#parentPage = params.parentPage;
		}

		// todo: implement actual dynamic settings from the scheme parameter when reservation in other entities is implemented
		buildSection() {
			const section = new ui_section.Section({
				title: main_core.Loc.getMessage('CAT_CONFIG_SETTINGS_RESERVATION_SECTION_TITLE'),
				titleIconClasses: 'ui-icon-set --proposal-settings',
				isOpen: true
			});
			const settingsSection = new ui_formElements_field.SettingsSection({
				parent: this.#parentPage,
				section
			});
			const dealSettings = this.#reservationEntities[0]?.settings;
			if (!dealSettings) {
				return settingsSection;
			}
			const storeControlMode = this.#parentPage.getValue('storeControlMode');
			section.append(new ui_section.Row({
				content: new ui_alerts.Alert({
					text: storeControlMode === catalog_storeEnableWizard.ModeList.MODE_B24 ? `
							${main_core.Loc.getMessage('CAT_CONFIG_SETTINGS_RESERVATION_SECTION_DESCRIPTION')}
							${helperLink('redirect=detail&code=15706692&anchor=reservation', main_core.Loc.getMessage('INTRANET_SETTINGS_CANCEL_MORE'))}
						` : main_core.Loc.getMessage('CAT_CONFIG_SETTINGS_RESERVATION_SECTION_DESCRIPTION_1C'),
					inline: true,
					size: ui_alerts.AlertSize.SMALL,
					color: ui_alerts.AlertColor.PRIMARY
				}).getContainer()
			}).render());
			if (storeControlMode === catalog_storeEnableWizard.ModeList.MODE_B24) {
				const modeFieldName = ReservationSection.MODE_FIELD_NAME;
				const modeSetting = dealSettings.scheme.find(schemeElement => {
					return schemeElement.code === 'mode';
				});
				const modeValue = dealSettings.values.mode;
				const periodFieldName = ReservationSection.PERIOD_FIELD_NAME;
				const periodSetting = dealSettings.scheme.find(schemeElement => {
					return schemeElement.code === 'period';
				});
				const periodValue = dealSettings.values.period;
				new ui_formElements_field.SettingsRow({
					row: {
						separator: 'bottom',
						className: '--block'
					},
					parent: settingsSection,
					child: new ui_formElements_field.SettingsField({
						fieldView: new ReservationMode({
							mode: {
								fieldName: modeFieldName,
								setting: modeSetting,
								value: modeValue
							},
							period: {
								fieldName: periodFieldName,
								setting: periodSetting,
								value: periodValue
							}
						})
					})
				});
			}
			const autoWriteOffSetting = dealSettings.scheme.find(schemeElement => {
				return schemeElement.code === 'autoWriteOffOnFinalize';
			});
			const autoWriteOffValue = dealSettings.values.autoWriteOffOnFinalize;
			const checker = makeCheckerAccessible(new ui_formElements_view.Checker({
				inputName: ReservationSection.AUTO_WRITE_OFF_FIELD_NAME,
				title: autoWriteOffSetting.name,
				checked: autoWriteOffValue,
				hintOn: autoWriteOffSetting.description,
				isFieldDisabled: autoWriteOffSetting.disabled,
				hideSeparator: true
			}));
			new ui_formElements_field.SettingsRow({
				parent: settingsSection,
				child: new ui_formElements_field.SettingsField({
					fieldView: checker
				})
			});
			return settingsSection;
		}
	}

	class CatalogPage extends ui_formElements_field.BaseSettingsPage {
		#productUpdaterPopup = null;
		#initialData = {};
		#slider = null;
		constructor() {
			super();
			this.titlePage = main_core.Loc.getMessage('CAT_CONFIG_SETTINGS_TITLE');
			this.descriptionPage = main_core.Loc.getMessage('CAT_CONFIG_SETTINGS_DESCRIPTION');
			main_core_events.EventEmitter.subscribe(main_core_events.EventEmitter.GLOBAL_TARGET, 'button-click', event => {
				this.#save();
			});
			this.#slider = BX.SidePanel.Instance.getTopSlider();
		}

		// temporary methods, to be removed after the page is integrated with the intranet settings
		static init(settings) {
			const page = new CatalogPage();
			page.setData(settings);
			page.#initialData = settings;
			const permission = Boolean(settings.hasAccessToCatalogSettings) || Boolean(settings.hasAccessToReservationSettings);
			page.setPermission({
				canRead: () => permission,
				canEdit: () => permission
			});
			makeButtonPanelAccessible(getButtonPanelContainer());
			return page;
		}
		#getDataForSaving() {
			return BX.ajax.prepareForm(this.getFormNode()).data;
		}

		// this method will probably need to be overridden to include the saveProductSettings part
		#save() {
			const isNegativeBalancePopupShown = this.#showNegativeBalancePopupIfNeeded();
			if (isNegativeBalancePopupShown) {
				return;
			}
			this.#saveProductSettings().then(() => {
				const data = this.#getDataForSaving();
				return main_core.ajax.runComponentAction('bitrix:catalog.config.settings', 'save', {
					mode: 'class',
					data: {
						data
					}
				});
			}).then(this.#onSaveSuccess.bind(this));
		}
		#resetSaveButton() {
			const saveButton = document.getElementById('ui-button-panel-save');
			main_core.Dom.removeClass(saveButton, 'ui-btn-wait');
		}
		onChange() {
			BX.UI.ButtonPanel.show();
		}
		#onSaveSuccess() {
			BX.UI.ButtonPanel.hide();
			this.#resetSaveButton();
			this.updateDataAfterSave();
			BX.SidePanel.Instance.postMessage(window, 'BX.Crm.Config.Catalog:onAfterSaveSettings');
		}
		// end temporary methods

		#saveProductSettings() {
			if (!this.#didProductSettingsChange()) {
				return Promise.resolve();
			}
			const newData = this.#getDataForSaving();
			const productUpdaterOptions = {
				settings: {
					default_quantity_trace: newData.defaultQuantityTrace,
					default_can_buy_zero: newData.defaultCanBuyZero,
					default_subscribe: newData.defaultSubscribe
				}
			};
			return new Promise(resolve => {
				productUpdaterOptions.onComplete = () => {
					resolve();
					if (this.#needProgressBarOnProductsUpdating()) {
						this.#productUpdaterPopup.destroy();
					}
				};
				const productUpdater = new ProductUpdater(productUpdaterOptions).render();
				if (this.#needProgressBarOnProductsUpdating()) {
					this.#productUpdaterPopup = new main_popup.Popup({
						content: productUpdater,
						width: 310,
						overlay: true,
						padding: 17,
						animation: 'fading-slide',
						angle: false
					});
					this.#productUpdaterPopup.show();
				}
			});
		}
		#didProductSettingsChange() {
			const newData = this.#getDataForSaving();
			const affectedSettings = ['defaultQuantityTrace', 'defaultCanBuyZero', 'defaultSubscribe', 'checkRightsOnDecreaseStoreAmount'];
			const productSettingsResult = affectedSettings.find(code => {
				return newData[code] !== undefined && newData[code] !== this.getValue(code);
			});
			const costPriceCalculationMethodResult = newData.costPriceCalculationMethod !== undefined && newData.costPriceCalculationMethod !== this.getValue('costPriceCalculationMethod').current;
			return Boolean(productSettingsResult) || costPriceCalculationMethodResult;
		}
		#needProgressBarOnProductsUpdating() {
			return this.getValue('productsCount') > 500;
		}
		getType() {
			return 'catalog';
		}
		appendSections(contentNode) {
			bindHelperLinks(contentNode.ownerDocument);
			if (this.#isReservationUsed() && this.getValue('hasAccessToReservationSettings')) {
				const reservationSection = this.#buildReservationSection();
				reservationSection.renderTo(contentNode);
				makeSectionAccessible(reservationSection.getSectionView());
			}
			if (this.#isStoreBatchUsed() && this.getValue('hasAccessToCatalogSettings')) {
				const costPriceCalculationSection = this.#buildCostPriceCalculationSection();
				costPriceCalculationSection.renderTo(contentNode);
				makeSectionAccessible(costPriceCalculationSection.getSectionView());
			}
			if (this.getValue('hasAccessToCatalogSettings')) {
				const productsSection = this.#buildProductsSection();
				productsSection.renderTo(contentNode);
				makeSectionAccessible(productsSection.getSectionView());
				const modeSection = this.#buildModeSection();
				modeSection.renderTo(contentNode);
				makeSectionAccessible(modeSection.getSectionView());
			}
		}
		#buildReservationSection() {
			const storeControlMode = this.getValue('storeControlMode');
			const reservationEntities = this.getValue('reservationEntities');
			for (const reservationEntity of reservationEntities) {
				for (const schemeItem of reservationEntity.settings.scheme) {
					if (['mode', 'period'].includes(schemeItem.code)) {
						schemeItem.disabled = storeControlMode === catalog_storeEnableWizard.ModeList.MODE_1C;
					}
				}
				if (storeControlMode === catalog_storeEnableWizard.ModeList.MODE_1C) {
					reservationEntity.settings.values.mode = 'onAddToDocument';
				}
			}
			const reservationSection = new ReservationSection({
				parentPage: this,
				reservationEntities
			});
			return reservationSection.buildSection();
		}
		#buildCostPriceCalculationSection() {
			const costPriceCalculationSection = new CostPriceCalculation({
				parentPage: this,
				costPriceCalculationParams: this.getValue('costPriceCalculationMethod')
			});
			return costPriceCalculationSection.buildSection();
		}
		#buildProductsSection() {
			const values = {};
			['defaultSubscribe', 'isEnabledInventoryManagement', 'costPriceCalculationMethod', 'checkRightsOnDecreaseStoreAmount', 'defaultProductVatIncluded', 'defaultCanBuyZero', 'defaultQuantityTrace', 'canEnableProductCardSlider', 'isBitrix24', 'productCardSliderEnabled', 'showNegativeStoreAmountPopup', 'storeBalancePopupLink', 'hasAccessToChangeCanBuyZero', 'busProductCardHelpLink', 'vats'].forEach(code => {
				values[code] = this.getValue(code);
			});
			values.isReservationUsed = this.#isReservationUsed();
			const productsSection = new Products({
				parentPage: this,
				values
			});
			return productsSection.buildSection();
		}
		#buildModeSection() {
			const modeSection = new Mode({
				parentPage: this,
				inventoryManagementParams: {
					isEnabled: this.getValue('isEnabledInventoryManagement'),
					currentMode: this.getValue('storeControlMode'),
					availableModes: this.getValue('storeControlAvailableModes'),
					onecStatusUrl: this.getValue('onecStatusUrl'),
					is1cRestricted: this.getValue('is1cRestricted'),
					hasConductedDocumentsOrQuantities: this.getValue('hasConductedDocumentsOrQuantities')
				},
				configCatalogSource: this.getValue('configCatalogSource')
			});
			return modeSection.buildSection();
		}
		onInventoryManagementModeChanged({
			isEnabled,
			mode
		}) {
			if (this.#slider) {
				this.#slider.getData().set('isInventoryManagementChanged', true);
				if (mode) {
					this.#slider.getData().set('inventoryManagementMode', mode);
					if (mode === catalog_storeEnableWizard.ModeList.MODE_1C) {
						this.#initialData.is1cRestricted = false;
					}
				}
			}
			this.#initialData.isEnabledInventoryManagement = isEnabled;
			if (mode && this.getValue('storeControlAvailableModes')?.includes(mode)) {
				this.#initialData.storeControlMode = mode;
			}
			this.#initialData.defaultQuantityTrace = isEnabled ? 'Y' : 'N';
			this.setData(this.#initialData);
		}
		#showNegativeBalancePopupIfNeeded() {
			if (!this.#getDataForSaving().costPriceCalculationMethod || !this.getValue('showNegativeStoreAmountPopup')) {
				return false;
			}
			const text = main_core.Loc.getMessage('CAT_CONFIG_SETTINGS_NEGATIVE_STORE_BALANCE_POPUP_TEXT', {
				'#STORE_BALANCE_LIST_LINK#': '<help-link></help-link>'
			});
			const content = main_core.Tag.render`
			<div class="catalog-settings-popup-content">
				<div class="catalog-settings-popup-text">
					${text}
				</div>
			</div>
		`;
			if (!main_core.Type.isUndefined(top.BX.SidePanel.Instance) && main_core.Type.isStringFilled(this.getValue('storeBalancePopupLink'))) {
				const balanceInfoLink = main_core.Tag.render`
				<a href="#" class="ui-form-link">
					${main_core.Loc.getMessage('CAT_CONFIG_SETTINGS_NEGATIVE_STORE_BALANCE_POPUP_LINK')}
				</a>
			`;
				main_core.Event.bind(balanceInfoLink, 'click', () => {
					top.BX.SidePanel.Instance.open(String(this.getValue('storeBalancePopupLink')), {
						requestMethod: 'post',
						cacheable: false
					});
				});
				main_core.Dom.replace(content.querySelector('help-link'), balanceInfoLink);
			}
			const popup = new main_popup.Popup(catalog_storeA11y.withDialogDefaults({
				id: 'catalog_settings_document_negative_balance_popup',
				content,
				overlay: true,
				buttons: [new ui_buttons.Button({
					text: main_core.Loc.getMessage('CAT_CONFIG_SETTINGS_RETURN'),
					color: ui_buttons.ButtonColor.DANGER,
					onclick: (button, event) => {
						this.#resetSaveButton();
						popup.destroy();
					}
				})]
			}, content.textContent.replaceAll(/\s+/g, ' ').trim()));
			popup.show();
			return true;
		}
		#isReservationUsed() {
			return this.getValue('isEnabledInventoryManagement') || this.getValue('defaultQuantityTrace') === 'Y';
		}
		#isStoreBatchUsed() {
			return this.getValue('isStoreBatchUsed') || this.getValue('hasAccessToCatalogSettings');
		}

		// reads the data from the form element and updates the page object's #data
		updateDataAfterSave() {
			this.setData(this.#convertFormDataToObjectData());
		}
		#convertFormDataToObjectData() {
			const formData = this.#getDataForSaving();
			const objectData = this.#initialData;

			// reservation
			if (formData.reservationSettings) {
				formData.reservationSettings.deal.autoWriteOffOnFinalize = formData.reservationSettings.deal.autoWriteOffOnFinalize === 'Y';
				Object.assign(objectData.reservationEntities[0].settings.values, formData.reservationSettings.deal);
			}

			// cost price calculation
			if (formData.costPriceCalculationMethod) {
				objectData.costPriceCalculationMethod.items.forEach(item => {
					item.selected = item.value === formData.costPriceCalculationMethod;
				});
			}

			// product settings
			if (formData.defaultProductVatId) {
				objectData.vats.items.forEach(item => {
					item.selected = Number(item.value) === Number(formData.defaultProductVatId);
				});
			}
			const options = ['defaultSubscribe', 'checkRightsOnDecreaseStoreAmount', 'defaultProductVatIncluded', 'defaultCanBuyZero', 'defaultQuantityTrace', 'productCardSliderEnabled'];
			options.forEach(option => {
				if (formData[option]) {
					objectData[option] = formData[option];
				}
			});
			return objectData;
		}
	}

	class Slider {
		static URL = '/crm/configs/catalog/';
		static URL_RIGHTS = '/shop/settings/permissions/';
		static open(source = null, options = {}) {
			Slider.closePopup();
			let url = Slider.URL;
			if (main_core.Type.isStringFilled(source)) {
				url += `?configCatalogSource=${source}`;
			}
			main_core_events.EventEmitter.subscribe('SidePanel.Slider:onMessage', event => {
				const [data] = event.getData();
				if (data.eventId === 'BX.Crm.Config.Catalog:onAfterSaveSettings') {
					main_core_events.EventEmitter.emit(window, 'onCatalogSettingsSave');
				}
			});
			if (!options.events) {
				options.events = {};
			}
			if (!options.events.onClose) {
				options.events.onClose = event => {
					if (event.getSlider()?.getData().get('isInventoryManagementChanged')) {
						if (event.getSlider().getData().get('inventoryManagementMode') === catalog_storeEnableWizard.ModeList.MODE_1C) {
							top.document.location = '/crm/';
						} else {
							document.location.reload();
						}
					}
				};
			}
			return new Promise(resolve => {
				BX.SidePanel.Instance.open(url, {
					title: main_core.Loc.getMessage('CAT_CONFIG_SETTINGS_TITLE'),
					width: 1000,
					allowChangeHistory: false,
					cacheable: false,
					...options
				});
			});
		}
		static openRigthsSlider() {
			Slider.closePopup();
			return new Promise(resolve => {
				BX.SidePanel.Instance.open(Slider.URL_RIGHTS, {});
			});
		}
		static openSeoSlider(url) {
			Slider.closePopup();
			return new Promise(resolve => {
				BX.SidePanel.Instance.open(url, {
					width: 1000,
					allowChangeHistory: false,
					cacheable: false
				});
			});
		}
		static closePopup() {
			BX.PopupWindowManager?.getPopups().forEach(popup => {
				popup.close();
			});
		}
	}

	class CatalogSettings {
		#page;
		constructor(settings) {
			this.#page = CatalogPage.init(settings);
			this.#page.subscribe('change', this.#onEventChangeData.bind(this));
		}
		render() {
			return this.#page.getPage();
		}
		#onEventChangeData() {
			this.#page.onChange();
		}
	}

	exports.CatalogSettings = CatalogSettings;
	exports.Slider = Slider;

})(this.BX.Catalog.Config = this.BX.Catalog.Config || {}, BX.Catalog.Store, BX, BX.Event, BX.Main, BX.UI, BX.UI.FormElements, BX.Catalog.StoreA11y, BX.UI, BX.UI, BX.UI, BX.UI.FormElements, BX.UI.Notification, BX.Catalog, BX.Catalog, BX.UI);
//# sourceMappingURL=settings.bundle.js.map
