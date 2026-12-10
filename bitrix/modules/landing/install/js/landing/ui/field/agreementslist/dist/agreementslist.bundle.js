/* eslint-disable */
this.BX = this.BX || {};
this.BX.Landing = this.BX.Landing || {};
this.BX.Landing.UI = this.BX.Landing.UI || {};
(function (exports, ui_designTokens, ui_designTokens_air, ui_hint, main_core, main_popup, landing_ui_field_basefield, ui_draganddrop_draggable, landing_ui_field_radiobuttonfield, landing_ui_field_smallswitch, landing_ui_field_textareafield, landing_ui_form_formsettingsform, crm_form_client, landing_ui_component_listitem, landing_ui_component_actionpanel, main_loader, landing_backend, landing_ui_panel_formsettingspanel, main_sidepanel, ui_buttons) {
	'use strict';

	const PERSONAL_DATA_AGREEMENT_CODE = 'crm_def';
	function getAgreementBehaviorType(agreement) {
		if (agreement.acceptBySubmit === true) {
			return 'type5';
		}
		if (agreement.checked === true && agreement.required === true) {
			return 'type1';
		}
		if (agreement.checked === false && agreement.required === true) {
			return 'type2';
		}
		if (agreement.checked === true && agreement.required === false) {
			return 'type3';
		}
		return 'type4';
	}
	function getInitialAgreementBehavior(agreementCode, isNewForm) {
		if (agreementCode === PERSONAL_DATA_AGREEMENT_CODE && isNewForm) {
			return {
				acceptBySubmit: true
			};
		}
		return {
			checked: true,
			required: true,
			acceptBySubmit: false
		};
	}

	function createLazyLegalDocumentFacade(options, onLoaded = () => {})
	{
		let facade = null;
		let document = null;
		const savedHandlers = new Set();
		const load = () => {
			facade ??= main_core.Runtime.loadExtension('crm.legal-document').then(({ LegalDocument }) => {
				onLoaded(LegalDocument);
				document = new LegalDocument(options);
				for (const subscription of savedHandlers)
				{
					subscription.unsubscribe = document.onDocumentSaved(subscription.handler);
				}

				return document;
			});

			return facade;
		};

		return {
			openCatalog: async () => (await load()).openCatalog(),
			openCard: async (cardOptions) => (await load()).openCard(cardOptions),
			selectVersion: async (selectionOptions) => (await load()).selectVersion(selectionOptions),
			onDocumentSaved: (handler) => {
				const subscription = { handler, unsubscribe: document?.onDocumentSaved(handler) ?? null };
				savedHandlers.add(subscription);

				return () => {
					savedHandlers.delete(subscription);
					subscription.unsubscribe?.();
				};
			},
		};
	}

	function isLocalPath(value)
	{
		return main_core.Type.isStringFilled(value) && value.startsWith('/') && !value.startsWith('//');
	}

	async function loadVersionChoices(formId, cursor, query)
	{
		const response = await main_core.ajax.runAction('crm.v2.LegalRegistry.Catalog.choices', {
			data: { formId, cursor, limit: 50, query },
		});
		const envelope = response.data;
		const nextCursor = envelope?.data?.nextCursor ?? null;
		if (!envelope || !Array.isArray(envelope.errors) || envelope.errors.length > 0
			|| !Array.isArray(envelope.data?.choices)
			|| (nextCursor !== null && (!Number.isSafeInteger(nextCursor) || nextCursor <= 0)))
		{
			throw new Error('Invalid version choices response');
		}

		return { choices: envelope.data.choices, nextCursor };
	}

	function renderChoicesError(content, load)
	{
		main_core.Dom.clean(content);
		content.append(main_core.Dom.create('div', {
			attrs: { role: 'alert' },
			text: main_core.Loc.getMessage('CRM_LEGAL_DOCUMENT_CATALOG_UNAVAILABLE'),
		}));
		new ui_buttons.Button({ text: main_core.Loc.getMessage('CRM_LEGAL_DOCUMENT_RELOAD'), onclick: load }).renderTo(content);
	}

	function renderChoicesLoading(content)
	{
		main_core.Dom.clean(content);
		content.append(main_core.Dom.create('div', {
			attrs: { role: 'status' },
			text: main_core.Loc.getMessage('CRM_LEGAL_DOCUMENT_LOADING'),
		}));
	}

	function mountChoicesPage(content, page, options, facade, LegalDocument, navigation, onSelected)
	{
		return LegalDocument.mountVersionSelector(content, {
			choices: page.choices,
			searchQuery: navigation.query,
			nextCursor: page.nextCursor,
			expectedSourceRevision: options.expectedSourceRevision,
			verifyAction: 'crm.v2.LegalRegistry.Catalog.verifyVersion',
			openCard: (cardOptions) => facade.openCard({ ...cardOptions, formId: options.formId }),
			onSearch: navigation.search,
			onNextPage: navigation.next,
			onReload: navigation.reload,
			onSelected,
		});
	}

	function createLegalDocumentIntegration(bootstrap)
	{
		if (bootstrap?.enabled !== true || !isLocalPath(bootstrap.catalogUrl) || !isLocalPath(bootstrap.cardUrl))
		{
			return null;
		}

		let closeSelector = null;
		let legalDocumentClass = null;
		const facade = createLazyLegalDocumentFacade({
			catalogUrl: bootstrap.catalogUrl,
			cardUrl: bootstrap.cardUrl,
			openSlider: (url) => main_sidepanel.SidePanel.Instance.open(url, { cacheable: false }),
			chooseVersion: (options) => new Promise((resolve) => {
				closeSelector?.();
				const content = main_core.Dom.create('div', { attrs: { 'data-testid': 'crm-legal-version-selector' } });
				const sliderUrl = `crm-legal-version-selector-${main_core.Text.getRandom()}`;
				let mounted = null;
				let disposed = false;
				let generation = 0;
				let cursor = null;
				let query = '';
				const dispose = () => {
					if (disposed)
					{
						return;
					}

					disposed = true;
					generation++;
					mounted?.unmount();
					mounted = null;
					closeSelector = null;
					resolve(null);
				};

				const close = () => {
					dispose();
					main_sidepanel.SidePanel.Instance.getSlider(sliderUrl)?.close();
				};
				closeSelector = close;
				const load = async (pageCursor = cursor, searchQuery = query) => {
					if (disposed)
					{
						return;
					}

					cursor = pageCursor;
					query = searchQuery;
					const current = ++generation;
					mounted?.unmount();
					mounted = null;
					renderChoicesLoading(content);
					try
					{
						const page = await loadVersionChoices(options.formId, pageCursor, searchQuery);
						if (disposed || current !== generation)
						{
							return;
						}

						main_core.Dom.clean(content);
						mounted = mountChoicesPage(content, page, options, facade, legalDocumentClass, {
							query: searchQuery,
							search: (value) => load(null, value),
							next: () => load(page.nextCursor, searchQuery),
							reload: () => load(pageCursor, searchQuery),
						}, (selection) => {
							resolve({ ...selection, status: 'published' });
							close();
						});
						if (page.choices.length === 0)
						{
							content.append(main_core.Dom.create('div', { text: main_core.Loc.getMessage('CRM_LEGAL_DOCUMENT_EMPTY') }));
						}
					}
					catch
					{
						if (!disposed && current === generation)
						{
							renderChoicesError(content, () => {
								void load();
							});
						}
					}
				};
				main_sidepanel.SidePanel.Instance.open(sliderUrl, {
					cacheable: false,
					contentCallback: () => {
						void load();

						return Promise.resolve(content);
					},
					events: { onClose: dispose, onDestroy: dispose },
				});
			}),
		}, (LegalDocument) => {
			legalDocumentClass = LegalDocument;
		});

		return {
			enabled: true,
			capabilities: bootstrap.capabilities,
			facade,
			destroy: () => closeSelector?.(),
		};
	}

	const BEHAVIORS = {
		type1: { checked: true, required: true },
		type2: { checked: false, required: true },
		type3: { checked: true, required: false },
		type4: { checked: false, required: false },
	};

	function copyBindings(bindings)
	{
		return {
			expectedSourceRevision: bindings.expectedSourceRevision,
			items: bindings.items
				.map((item) => ({
					documentId: item.documentId,
					versionId: item.versionId,
					checked: item.checked,
					required: item.required,
					order: item.order,
					notice: item.notice,
				}))
				.sort((left, right) => left.order - right.order)
				.map((item, order) => ({ ...item, order })),
		};
	}

	class LegalDocumentsAdapter
	{
		#formId;
		#bindings;
		#capabilities;
		#facade;
		#onChange;
		#onRefresh;
		#unsubscribe = null;
		#destroyed = false;
		#requestGeneration = 0;

		constructor(options)
		{
			this.#formId = options.formId;
			this.#bindings = copyBindings(options.bindings);
			this.#capabilities = {
				canRead: options.capabilities?.canRead === true,
				canEdit: options.capabilities?.canEdit === true,
				canBind: options.capabilities?.canBind === true,
			};
			this.#facade = options.facade
				?? (options.facadeOptions ? createLazyLegalDocumentFacade(options.facadeOptions) : null);
			this.#onChange = options.onChange ?? (() => {});
			this.#onRefresh = options.onRefresh ?? (() => {});
			if (this.#facade && this.#capabilities.canRead)
			{
				this.#unsubscribe = this.#facade.onDocumentSaved(() => {
					if (!this.#destroyed)
					{
						this.#onRefresh();
					}
				});
			}
		}

		getCapabilities()
		{
			return { ...this.#capabilities };
		}

		getValue()
		{
			return copyBindings(this.#bindings);
		}

		getBehaviorOptions()
		{
			return ['type1', 'type2', 'type3', 'type4'];
		}

		getBehavior(documentId)
		{
			const item = this.#bindings.items.find((binding) => binding.documentId === documentId);
			if (!item)
			{
				return null;
			}

			return this.getBehaviorOptions().find((behavior) => {
				const flags = BEHAVIORS[behavior];

				return flags.checked === item.checked && flags.required === item.required;
			}) ?? null;
		}

		openCatalog()
		{
			if (this.#destroyed || !this.#capabilities.canRead)
			{
				return null;
			}

			return this.#facade?.openCatalog();
		}

		openCard(documentId, versionId)
		{
			if (this.#destroyed || !this.#capabilities.canEdit)
			{
				return null;
			}

			return this.#facade?.openCard(documentId
				? { documentId, versionId, formId: this.#formId || undefined }
				: undefined);
		}

		async selectVersion()
		{
			if (this.#destroyed || !this.#capabilities.canBind || !this.#facade || this.#formId <= 0)
			{
				return null;
			}

			const requestGeneration = ++this.#requestGeneration;
			const selected = await this.#facade.selectVersion({
				formId: this.#formId,
				expectedSourceRevision: this.#bindings.expectedSourceRevision,
			});
			if (
				this.#destroyed
				|| requestGeneration !== this.#requestGeneration
				|| !selected
				|| selected.expectedSourceRevision !== this.#bindings.expectedSourceRevision
				|| !Number.isSafeInteger(selected.documentId)
				|| !Number.isSafeInteger(selected.versionId)
			)
			{
				return null;
			}

			const existing = this.#bindings.items.find((item) => item.documentId === selected.documentId);
			if (existing)
			{
				existing.versionId = selected.versionId;
			}
			else
			{
				this.#bindings.items.push({
					documentId: selected.documentId,
					versionId: selected.versionId,
					checked: false,
					required: true,
					order: this.#bindings.items.length,
					notice: '',
				});
			}

			this.#emit();

			return selected;
		}

		setBehavior(documentId, behavior)
		{
			if (!Object.prototype.hasOwnProperty.call(BEHAVIORS, behavior))
			{
				throw new RangeError('Unsupported legal document behavior');
			}

			const item = this.#getEditableItem(documentId);
			Object.assign(item, BEHAVIORS[behavior]);
			this.#emit();
		}

		setNotice(documentId, notice)
		{
			const item = this.#getEditableItem(documentId);
			item.notice = notice;
			this.#emit();
		}

		reorder(documentId, targetOrder)
		{
			this.#requireBinding();
			const items = this.#bindings.items;
			const currentOrder = items.findIndex((item) => item.documentId === documentId);
			if (currentOrder < 0)
			{
				return;
			}

			const nextOrder = Math.max(0, Math.min(items.length - 1, targetOrder));
			items.splice(nextOrder, 0, items.splice(currentOrder, 1)[0]);
			this.#bindings.items = items.map((item, order) => ({ ...item, order }));
			this.#emit();
		}

		remove(documentId)
		{
			this.#requireBinding();
			this.#bindings.items = this.#bindings.items
				.filter((item) => item.documentId !== documentId)
				.map((item, order) => ({ ...item, order }));
			this.#emit();
		}

		reload(bindings)
		{
			if (!this.#destroyed)
			{
				this.#requestGeneration++;
				this.#bindings = copyBindings(bindings);
			}
		}

		destroy()
		{
			this.#destroyed = true;
			this.#requestGeneration++;
			this.#unsubscribe?.();
			this.#unsubscribe = null;
		}

		#getEditableItem(documentId)
		{
			this.#requireBinding();
			const item = this.#bindings.items.find((binding) => binding.documentId === documentId);
			if (!item)
			{
				throw new RangeError('Legal document binding not found');
			}

			return item;
		}

		#requireBinding()
		{
			if (this.#destroyed || !this.#capabilities.canBind)
			{
				throw new Error('Legal document binding unavailable');
			}
		}

		#emit()
		{
			this.#onChange(this.getValue());
		}
	}

	let legalDocumentIntegrationFactory = null;
	/**
	 * @memberOf BX.Landing.UI.Field
	 */
	class AgreementsList extends landing_ui_field_basefield.BaseField {
		constructor(options) {
			super(options);
			this.setEventNamespace('BX.Landing.UI.Field.AgreementsList');
			this.legalDocumentIntegration = options.legalDocumentIntegration || legalDocumentIntegrationFactory?.(options.formOptions) || createLegalDocumentIntegration(options.formOptions?.data?.legalDocumentIntegration) || null;
			this.legalDocumentEnabled = this.legalDocumentIntegration?.enabled === true && Boolean(this.legalDocumentIntegration.facade || this.legalDocumentIntegration.facadeOptions);
			this.legalDocumentErrors = new Map();
			this.legalDocumentCreationPending = false;
			this.legalDocumentNoticeEditing = false;
			this.onSelectAgreementClick = this.onSelectAgreementClick.bind(this);
			this.onCreateAgreementClick = this.onCreateAgreementClick.bind(this);
			this.onUserConsentEditSave = this.onUserConsentEditSave.bind(this);
			this.onUserConsentEditCancel = this.onUserConsentEditCancel.bind(this);
			this.onItemRemoveClick = this.onItemRemoveClick.bind(this);
			this.onDragEnd = this.onDragEnd.bind(this);
			this.items = [];
			this.destroyed = false;
			this.hintBindings = [];
			this.legalDocumentsAdapter = this.createLegalDocumentsAdapter();
			main_core.Dom.attr(this.layout, 'data-testid', 'landing-agreements-root');
			main_core.Dom.replace(this.input, this.getListContainer());
			main_core.Dom.append(this.getActionsContainer(), this.layout);
			if (this.legalDocumentEnabled && this.legalDocumentsAdapter?.getCapabilities().canRead) {
				main_core.Dom.append(this.getLegalDocumentsContainer(), this.layout);
				this.renderLegalDocuments();
			}
			if (this.legalDocumentEnabled) {
				const capabilities = this.legalDocumentsAdapter.getCapabilities();
				main_core.Dom.attr(this.getSelectAgreementButton(), 'aria-disabled', String(!capabilities.canBind));
				main_core.Dom.attr(this.getCreateAgreementButton(), 'aria-disabled', String(!capabilities.canEdit));
			}
			void this.showAgreementLoader();
			crm_form_client.FormClient.getInstance().prepareOptions(this.options.formOptions, {
				agreements: this.options.value
			}).then(result => {
				if (this.destroyed) {
					return;
				}
				this.replaceItems(result.data.agreements, this.options.value);
				this.emit('onChange', {
					skipPrepare: true
				});
			}).catch(errors => {
				if (!this.destroyed) {
					this.options.value.forEach(agreement => this.addItem(agreement, false));
					this.emit('onError', {
						errors
					});
				}
			}).finally(() => {
				void this.hideAgreementLoader();
			});
			this.draggable = new ui_draganddrop_draggable.Draggable({
				context: window.parent,
				container: this.getListContainer(),
				draggable: '.landing-ui-component-list-item',
				dragElement: '.landing-ui-button-icon-drag',
				type: ui_draganddrop_draggable.Draggable.MOVE,
				offset: {
					y: -62
				}
			});
			this.draggable.subscribe('end', this.onDragEnd);
			const addCustomEvent = main_core.Reflection.getClass('top.BX.addCustomEvent');
			addCustomEvent(window.top, 'main-user-consent-to-list', this.onUserConsentEditCancel);
			addCustomEvent(window.top, 'main-user-consent-saved', this.onUserConsentEditSave);
		}
		static configureLegalDocuments(factory) {
			legalDocumentIntegrationFactory = main_core.Type.isFunction(factory) ? factory : null;
		}
		createLegalDocumentsAdapter() {
			if (!this.legalDocumentEnabled) {
				return null;
			}
			const bindings = this.options.formOptions?.data?.legalDocuments;
			const formId = Number(this.options.formOptions?.id || 0);
			const capabilities = this.legalDocumentIntegration.capabilities || {};
			return new LegalDocumentsAdapter({
				formId,
				bindings: main_core.Type.isPlainObject(bindings) && main_core.Type.isArray(bindings.items) ? {
					...bindings,
					// The editor bootstrap serializes PHP null as an empty string.
					expectedSourceRevision: bindings.expectedSourceRevision === '' ? null : bindings.expectedSourceRevision
				} : {
					items: [],
					expectedSourceRevision: null
				},
				facade: this.legalDocumentIntegration.facade,
				facadeOptions: this.legalDocumentIntegration.facadeOptions,
				capabilities: {
					canRead: capabilities.canRead === true,
					canEdit: capabilities.canEdit === true,
					canBind: capabilities.canBind === true && formId > 0
				},
				onChange: value => {
					this.emit('onChange', {
						skipPrepare: true,
						debouncePreview: this.legalDocumentNoticeEditing,
						legalDocuments: value
					});
				},
				onRefresh: () => {
					if (this.legalDocumentCreationPending) {
						this.legalDocumentCreationPending = false;
						this.showLegalDocumentCreated();
					}
					this.legalDocumentIntegration.onRefresh?.();
				}
			});
		}
		getAgreementsList() {
			return this.cache.remember('agreementsList', () => {
				return this.options.agreementsList || [];
			});
		}
		setAgreementsList(agreements) {
			this.cache.set('agreementsList', agreements);
		}
		isNewForm() {
			return !this.options.formOptions.id;
		}
		supportsAcceptBySubmit() {
			const data = this.options.formOptions?.data;
			return data?.schemaVersion >= 2 && data.acceptBySubmitEnabled === true;
		}
		getInitialAgreementBehavior(agreementCode) {
			const behavior = getInitialAgreementBehavior(agreementCode, this.isNewForm() && this.supportsAcceptBySubmit());
			if (this.options.formOptions?.data?.agreementNoticeSupported === true && agreementCode !== PERSONAL_DATA_AGREEMENT_CODE) {
				return {
					...behavior,
					agreementNoticeEnabled: false,
					agreementNoticeText: ''
				};
			}
			return behavior;
		}
		loadAgreementsList() {
			return landing_backend.Backend.getInstance().action('Form::getAgreements').then(agreements => {
				return main_core.Runtime.orderBy(agreements, ['id'], ['asc']);
			});
		}
		getAgreementById(id) {
			return this.getAgreementsList().find(agreement => {
				return String(id) === String(agreement.id);
			});
		}
		addItem(itemOptions, available = true) {
			if (this.destroyed || this.items.some(item => String(item.options.id) === String(itemOptions.id))) {
				return;
			}
			const item = this.createItem(itemOptions, available);
			item.appendTo(this.getListContainer());
			this.items.push(item);
		}
		replaceItems(agreements, value) {
			this.items.forEach(item => this.destroyItem(item));
			this.items = [];
			value.forEach(agreement => {
				const prepared = agreements.find(item => String(item.id) === String(agreement.id));
				this.addItem(prepared || agreement, Boolean(prepared));
			});
		}
		getListContainer() {
			return this.cache.remember('listContainer', () => {
				return main_core.Tag.render`<div class="landing-ui-field-agreements-list-container" data-testid="landing-agreements-list"></div>`;
			});
		}
		getActionsContainer() {
			return this.cache.remember('actionsContainer', () => {
				return main_core.Tag.render`
				<div class="landing-ui-field-agreements-list-actions-container">
					${this.getSelectAgreementButton()}
					${this.getCreateAgreementButton()}
					${this.legalDocumentEnabled ? this.getLegacyAgreementActions() : ''}
				</div>
			`;
			});
		}
		getLegacyAgreementActions() {
			return this.cache.remember('legacyAgreementActions', () => main_core.Tag.render`
			<div class="landing-ui-field-agreements-list-legacy-actions">
				<span class="landing-ui-field-agreements-list-actions-button" role="button" tabindex="0"
					data-testid="landing-agreements-legacy-select-btn"
					onclick="${this.onLegacySelectAgreementClick.bind(this)}"
					onkeydown="${this.onActionKeyDown.bind(this)}">
					${main_core.Loc.getMessage('LANDING_LEGAL_DOCUMENT_LEGACY_SELECT')}
				</span>
				<span class="landing-ui-field-agreements-list-actions-button" role="button" tabindex="0"
					data-testid="landing-agreements-legacy-create-btn"
					onclick="${this.onLegacyCreateAgreementClick.bind(this)}"
					onkeydown="${this.onActionKeyDown.bind(this)}">
					${main_core.Loc.getMessage('LANDING_LEGAL_DOCUMENT_LEGACY_CREATE')}
				</span>
			</div>
		`);
		}
		getSelectAgreementButton() {
			return this.cache.remember('selectAgreementButton', () => {
				return main_core.Tag.render`
				<span class="landing-ui-field-agreements-list-actions-button" role="button" tabindex="0"
						data-testid="landing-agreements-select-btn" onclick="${this.onSelectAgreementClick}"
						onkeydown="${this.onActionKeyDown.bind(this)}">
					${main_core.Loc.getMessage('LANDING_AGREEMENT_LIST_SELECT_BUTTON_LABEL')}
				</span>
			`;
			});
		}
		getCreateAgreementButton() {
			return this.cache.remember('createAgreementButton', () => {
				return main_core.Tag.render`
				<span class="landing-ui-field-agreements-list-actions-button" role="button" tabindex="0"
						data-testid="landing-agreements-create-btn" onclick="${this.onCreateAgreementClick}"
						onkeydown="${this.onActionKeyDown.bind(this)}">
					${main_core.Loc.getMessage('LANDING_AGREEMENT_LIST_CREATE_BUTTON_LABEL')}
				</span>
			`;
			});
		}
		onActionKeyDown(event) {
			if (event.key === 'Enter' || event.key === ' ') {
				event.preventDefault();
				event.currentTarget.click();
			}
		}
		getSelectedAgreements() {
			return [...this.getListContainer().children].map(item => {
				return main_core.Dom.attr(item, 'data-value');
			});
		}
		getAgreementsMenu() {
			return this.cache.remember('agreementsMenu', () => {
				const menu = new main_popup.Menu({
					bindElement: this.legalDocumentEnabled ? this.getLegacyAgreementActions().querySelector('[data-testid="landing-agreements-legacy-select-btn"]') : this.getSelectAgreementButton(),
					autoHide: true,
					maxWidth: 400,
					maxHeight: 205,
					events: {
						onPopupShow: () => {
							clearTimeout(this.menuPositionTimer);
							this.menuPositionTimer = setTimeout(() => {
								if (this.destroyed) {
									return;
								}
								main_core.Dom.style(menu.getMenuContainer(), {
									left: '0px',
									right: 'auto',
									top: '30px'
								});
							});
						}
					}
				});
				main_core.Dom.attr(menu.getMenuContainer(), 'data-testid', 'landing-agreements-select-menu');
				this.getAgreementsList().filter(agreement => {
					return !this.items.some(item => {
						return String(item.options.id) === String(agreement.id);
					});
				}).forEach(agreement => {
					menu.addMenuItem({
						id: agreement.id,
						dataset: {
							testid: `landing-agreements-select-item-${agreement.id}`
						},
						text: agreement.name,
						onclick: this.onAgreementsMenuItemClick.bind(this, agreement)
					});
				});
				main_core.Dom.append(menu.getMenuContainer(), this.getActionsContainer());
				return menu;
			});
		}
		refreshAgreementsMenu() {
			clearTimeout(this.menuPositionTimer);
			const agreementsMenu = this.cache.get('agreementsMenu');
			if (agreementsMenu) {
				agreementsMenu.close();
				agreementsMenu.destroy();
				this.cache.delete('agreementsMenu');
			}
		}
		createItemForm(agreement, agreementCode) {
			const personal = this.isPersonalDataAgreement(agreement, agreementCode);
			const acceptBySubmitEnabled = this.supportsAcceptBySubmit();
			const acceptBySubmitAllowed = acceptBySubmitEnabled && (main_core.Type.isBoolean(agreement.acceptBySubmitAllowed) ? agreement.acceptBySubmitAllowed : agreementCode === PERSONAL_DATA_AGREEMENT_CODE);
			const typeField = new landing_ui_field_radiobuttonfield.RadioButtonField({
				selector: 'type',
				value: getAgreementBehaviorType({
					...agreement,
					acceptBySubmit: acceptBySubmitAllowed && agreement.acceptBySubmit === true
				}),
				items: [{
					id: 'type1',
					title: main_core.Loc.getMessage('LANDING_AGREEMENT_FORM_TYPE_FIELD_ITEM_1'),
					icon: 'landing-ui-agreement-type-1-icon'
				}, {
					id: 'type2',
					title: main_core.Loc.getMessage('LANDING_AGREEMENT_FORM_TYPE_FIELD_ITEM_2'),
					icon: 'landing-ui-agreement-type-2-icon'
				}, ...(acceptBySubmitEnabled ? [{
					id: 'type5',
					title: main_core.Loc.getMessage('LANDING_AGREEMENT_FORM_TYPE_FIELD_ITEM_5'),
					icon: 'landing-ui-agreement-type-5-icon',
					disabled: !acceptBySubmitAllowed
				}] : []), {
					id: 'type3',
					title: main_core.Loc.getMessage('LANDING_AGREEMENT_FORM_TYPE_FIELD_ITEM_3'),
					icon: 'landing-ui-agreement-type-3-icon'
				}, {
					id: 'type4',
					title: main_core.Loc.getMessage('LANDING_AGREEMENT_FORM_TYPE_FIELD_ITEM_4'),
					icon: 'landing-ui-agreement-type-4-icon'
				}]
			});
			this.configureBehaviorAccessibility(typeField);
			this.updateOptionalBehaviors(typeField, personal);
			const notice = this.createNoticeFields(agreement, agreementCode, typeField);
			const actions = [{
				id: 'edit',
				text: main_core.Loc.getMessage('LANDING_AGREEMENT_EDIT_BUTTON_LABEL'),
				onClick: () => this.editAgreement(agreement)
			}];
			if (this.options.formOptions?.data?.canViewAcceptedList === true) {
				actions.push({
					id: 'list',
					text: main_core.Loc.getMessage('LANDING_AGREEMENT_CONSENTS_BUTTON_LABEL'),
					onClick: () => this.openConsentsList(agreement)
				});
			}
			const form = new landing_ui_form_formsettingsform.FormSettingsForm({
				id: agreement.id,
				title: main_core.Loc.getMessage('LANDING_AGREEMENT_FORM_TITLE'),
				onChange: event => {
					if (this.destroyed) {
						return;
					}
					this.updateOptionalBehaviors(typeField, personal);
					this.updateBehaviorAccessibility(typeField);
					notice.update();
					this.emit('onChange', {
						...event.getData(),
						skipPrepare: true
					});
				},
				serializeModifier(value) {
					const type = value.type === 'type5' && !acceptBySubmitAllowed ? 'type1' : value.type;
					const behavior = {
						type5: {
							checked: true,
							required: true,
							acceptBySubmit: true
						},
						type1: {
							checked: true,
							required: true,
							acceptBySubmit: false
						},
						type2: {
							checked: false,
							required: true,
							acceptBySubmit: false
						},
						type3: {
							checked: true,
							required: false,
							acceptBySubmit: false
						},
						type4: {
							checked: false,
							required: false,
							acceptBySubmit: false
						}
					}[type];
					if (!behavior) {
						return {};
					}
					return {
						...behavior,
						...notice.serialize(value)
					};
				},
				fields: [typeField, ...notice.fields, new landing_ui_component_actionpanel.ActionPanel({
					left: actions
				})]
			});
			main_core.Dom.attr(form.getLayout(), 'data-testid', `landing-agreements-behavior-form-${agreement.id}`);
			return form;
		}
		configureBehaviorAccessibility(typeField) {
			const layout = typeField.getLayout();
			main_core.Dom.attr(layout, 'role', 'radiogroup');
			main_core.Dom.attr(layout, 'aria-label', main_core.Loc.getMessage('LANDING_AGREEMENT_FORM_TITLE'));
			layout.querySelectorAll('[data-value]').forEach(card => {
				main_core.Dom.attr(card, 'role', 'radio');
				main_core.Event.bind(card, 'keydown', event => {
					if (event.key === 'Enter' || event.key === ' ') {
						event.preventDefault();
						card.click();
						return;
					}
					const direction = {
						ArrowRight: 1,
						ArrowDown: 1,
						ArrowLeft: -1,
						ArrowUp: -1
					}[event.key];
					if (!direction) {
						return;
					}
					event.preventDefault();
					const cards = [...layout.querySelectorAll('[data-value]')];
					const index = cards.indexOf(card);
					for (let offset = 1; offset <= cards.length; offset += 1) {
						const next = cards[(index + direction * offset + cards.length) % cards.length];
						if (next.getAttribute('aria-disabled') !== 'true') {
							next.focus();
							next.click();
							break;
						}
					}
				});
			});
			this.updateBehaviorAccessibility(typeField);
		}
		updateBehaviorAccessibility(typeField) {
			typeField.getLayout().querySelectorAll('[data-value]').forEach(card => {
				const selected = main_core.Dom.attr(card, 'data-value') === typeField.getValue();
				main_core.Dom.attr(card, 'aria-checked', String(selected));
				main_core.Dom.attr(card, 'tabindex', selected || card.getAttribute('aria-disabled') === 'true' ? '0' : '-1');
			});
		}
		isPersonalDataAgreement(agreement, agreementCode) {
			return main_core.Type.isBoolean(agreement.isPersonalDataAgreement) ? agreement.isPersonalDataAgreement : agreementCode === PERSONAL_DATA_AGREEMENT_CODE;
		}
		createNoticeFields(agreement, agreementCode, typeField) {
			const supported = this.options.formOptions?.data?.agreementNoticeSupported === true;
			const enabled = this.supportsAcceptBySubmit();
			const personal = this.isPersonalDataAgreement(agreement, agreementCode);
			if (!supported || !enabled || personal) {
				return {
					fields: [],
					update: () => {},
					serialize: () => ({})
				};
			}
			const textField = new landing_ui_field_textareafield.TextareaField({
				selector: 'agreementNoticeText',
				title: main_core.Loc.getMessage('LANDING_AGREEMENT_NOTICE_TEXT_FIELD_LABEL'),
				className: 'landing-ui-field-agreements-list-notice-text',
				content: '',
				height: 120,
				onValueChange: () => {
					const maximum = this.options.formOptions?.data?.agreementNoticeTextMaxLength;
					if (Number.isInteger(maximum) && maximum > 0) {
						textField.input.value = [...textField.input.value].slice(0, maximum).join('');
					}
				}
			});
			main_core.Event.bind(textField.input, 'input', () => textField.emit('onChange', {
				debouncePreview: true
			}));
			textField.input.value = agreement.agreementNoticeText || main_core.Loc.getMessage('LANDING_AGREEMENT_NOTICE_DEFAULT_TEXT') || '';
			main_core.Dom.attr(textField.input, 'data-testid', `landing-agreements-notice-text-${agreement.id}`);
			const helpLayout = main_core.Tag.render`
			<details class="landing-ui-field-agreements-list-notice-help">
				<summary>${main_core.Text.encode(main_core.Loc.getMessage('LANDING_AGREEMENT_NOTICE_HELP_LINK_TEXT') || '')}</summary>
				<div class="landing-ui-field-agreements-list-notice-help-text">
					${main_core.Text.encode(main_core.Loc.getMessage('LANDING_AGREEMENT_NOTICE_HELP_TEXT') || '')}
				</div>
			</details>
		`;
			main_core.Dom.attr(helpLayout, 'data-testid', `landing-agreements-notice-help-${agreement.id}`);
			main_core.Event.bind(helpLayout, 'click', event => {
				if (!event.target.closest('summary')) {
					helpLayout.open = !helpLayout.open;
				}
			});
			main_core.Dom.append(helpLayout, textField.getLayout());
			const switchField = new landing_ui_field_smallswitch.SmallSwitch({
				selector: 'agreementNoticeEnabled',
				title: main_core.Loc.getMessage('LANDING_AGREEMENT_NOTICE_SWITCH_LABEL'),
				className: 'landing-ui-field-agreements-list-notice-switch',
				value: agreement.agreementNoticeEnabled === true
			});
			const switchLayout = switchField.getLayout();
			main_core.Dom.prepend(switchField.slider, switchField.label);
			main_core.Dom.prepend(switchField.checkbox, switchField.label);
			let disabledHintKey = null;
			main_core.Dom.attr(switchField.checkbox, 'data-testid', `landing-agreements-notice-switch-${agreement.id}`);
			const update = () => {
				const available = supported && enabled && !personal && ['type3', 'type4'].includes(typeField.getValue());
				if (supported && enabled && !personal && !['type3', 'type4'].includes(typeField.getValue()) && switchField.getValue()) {
					switchField.setValue(false);
					switchField.adjustLabel();
				}
				switchField.checkbox.disabled = !available;
				main_core.Dom.attr(switchLayout, 'aria-disabled', String(!available));
				main_core.Dom.attr(switchLayout, 'tabindex', available ? null : '0');
				main_core.Dom.toggleClass(switchLayout, '--disabled', !available);
				const showText = available && switchField.getValue();
				main_core.Dom.style(textField.getLayout(), 'display', showText ? null : 'none');
				if (!showText) {
					helpLayout.open = false;
				}
				const key = available ? null : 'LANDING_AGREEMENT_NOTICE_DISABLED_REQUIRED_HINT';
				if (disabledHintKey !== key) {
					disabledHintKey = key;
					this.removeHint(switchLayout);
					if (!available) {
						this.bindHint(switchLayout, main_core.Loc.getMessage(key) || '', 'top');
					}
				}
			};
			update();
			return {
				fields: [switchField, textField],
				update,
				serialize: value => supported && !personal ? {
					agreementNoticeEnabled: value.agreementNoticeEnabled === true,
					agreementNoticeText: String(value.agreementNoticeText || '').trim()
				} : {}
			};
		}
		removeHint(element) {
			this.hintBindings = this.hintBindings.filter(binding => {
				if (binding.element === element) {
					binding.destroy();
					return false;
				}
				return true;
			});
		}
		updateOptionalBehaviors(typeField, personal) {
			const disabled = personal && typeField.getValue() === 'type5';
			typeField.options.items.filter(item => item.id === 'type3' || item.id === 'type4').forEach(item => {
				if (item.disabled === disabled) {
					return;
				}
				item.disabled = disabled;
				const element = typeField.getLayout().querySelector(`[data-value="${item.id}"]`);
				main_core.Dom.toggleClass(element, 'landing-ui-disabled', disabled);
				main_core.Dom.attr(element, 'aria-disabled', String(disabled));
				main_core.Dom.attr(element, 'tabindex', disabled ? '0' : '-1');
				main_core.Dom.style(element, 'pointer-events', disabled ? 'auto' : null);
				this.removeHint(element);
				const hint = main_core.Loc.getMessage('LANDING_AGREEMENT_NOTICE_DISABLED_ACCEPT_BY_SUBMIT_HINT');
				if (disabled && main_core.Type.isStringFilled(hint)) {
					this.bindHint(element, hint);
				}
			});
		}
		getAgreementLoader() {
			return this.cache.remember('agreementLoader', () => {
				return new main_loader.Loader({
					size: 50,
					mode: 'inline',
					offset: {
						top: '5px',
						left: '225px'
					}
				});
			});
		}
		showAgreementLoader() {
			if (this.destroyed) {
				return Promise.resolve();
			}
			const loader = this.getAgreementLoader();
			const container = this.getListContainer();
			main_core.Dom.append(loader.layout, container);
			return loader.show(container);
		}
		hideAgreementLoader() {
			const loader = this.cache.get('agreementLoader');
			if (this.destroyed || !loader) {
				return Promise.resolve();
			}
			main_core.Dom.remove(loader.layout);
			return loader.hide();
		}
		onAgreementsMenuItemClick(itemOptions) {
			if (this.destroyed) {
				return;
			}
			void this.showAgreementLoader();
			crm_form_client.FormClient.getInstance().prepareOptions(this.options.formOptions, {
				agreements: [{
					id: itemOptions.id,
					...this.getInitialAgreementBehavior(itemOptions.code)
				}]
			}).then(result => {
				if (this.destroyed) {
					return;
				}
				const agreement = result.data.agreements.find(item => String(item.id) === String(itemOptions.id));
				if (agreement) {
					this.addItem(agreement);
					this.emit('onChange', {
						skipPrepare: true
					});
				}
			}).catch(errors => {
				if (!this.destroyed) {
					this.emit('onError', {
						errors
					});
				}
			}).finally(() => {
				void this.hideAgreementLoader();
			});
			this.refreshAgreementsMenu();
		}
		onSelectAgreementClick(event) {
			event.preventDefault();
			if (this.legalDocumentEnabled) {
				void this.selectLegalDocumentVersion();
				return;
			}
			this.onLegacySelectAgreementClick(event);
		}
		onLegacySelectAgreementClick(event) {
			event.preventDefault();
			if (this.destroyed) {
				return;
			}
			const menu = this.getAgreementsMenu();
			if (menu.getPopupWindow().isShown()) {
				menu.close();
			} else {
				menu.show();
			}
		}
		onCreateAgreementClick(event) {
			event.preventDefault();
			if (this.legalDocumentEnabled) {
				if (this.legalDocumentsAdapter?.getCapabilities().canEdit) {
					this.legalDocumentCreationPending = true;
					Promise.resolve(this.legalDocumentsAdapter.openCard()).catch(error => {
						if (!this.destroyed) {
							this.legalDocumentCreationPending = false;
							this.setLegalDocumentError(0);
							this.emit('onError', {
								errors: [error]
							});
						}
					});
				}
				return;
			}
			this.onLegacyCreateAgreementClick(event);
		}
		onLegacyCreateAgreementClick(event) {
			event.preventDefault();
			this.editAgreement({
				id: 0
			});
		}
		async selectLegalDocumentVersion() {
			if (this.destroyed || !this.legalDocumentsAdapter?.getCapabilities().canBind) {
				return;
			}
			try {
				const selected = await this.legalDocumentsAdapter.selectVersion();
				if (selected && !this.destroyed) {
					this.legalDocumentErrors.delete(selected.documentId);
					this.renderLegalDocuments();
				}
			} catch (error) {
				if (!this.destroyed) {
					this.setLegalDocumentError(0);
					this.emit('onError', {
						errors: [error]
					});
				}
			}
		}
		getLegalDocumentsContainer() {
			return this.cache.remember('legalDocumentsContainer', () => main_core.Tag.render`
			<section class="landing-ui-field-agreements-list-documents"
				data-testid="landing-agreements-legal-documents"
				aria-label="${main_core.Loc.getMessage('LANDING_LEGAL_DOCUMENT_SECTION')}">
				<h3>${main_core.Loc.getMessage('LANDING_LEGAL_DOCUMENT_SECTION')}</h3>
				<div data-testid="landing-agreements-document-items"></div>
				<p class="landing-ui-field-agreements-list-document-error" role="alert"
					data-testid="landing-agreements-document-common-error" hidden></p>
			</section>
		`);
		}
		createLegalDocumentButton(label, testId, onClick) {
			const button = document.createElement('button');
			button.type = 'button';
			button.className = 'landing-ui-field-agreements-list-document-button';
			button.textContent = label;
			button.dataset.testid = testId;
			main_core.Event.bind(button, 'click', onClick);
			return button;
		}
		renderLegalDocuments() {
			if (this.destroyed || !this.legalDocumentsAdapter) {
				return;
			}
			const section = this.getLegalDocumentsContainer();
			const list = section.querySelector('[data-testid="landing-agreements-document-items"]');
			this.unbindLayout(list);
			main_core.Dom.clean(list);
			const bindings = this.legalDocumentsAdapter.getValue();
			const canBind = this.legalDocumentsAdapter.getCapabilities().canBind;
			for (const item of bindings.items) {
				const row = document.createElement('div');
				row.className = 'landing-ui-field-agreements-list-document';
				row.dataset.testid = `landing-agreements-document-${item.documentId}`;
				row.dataset.versionId = String(item.versionId);
				const title = document.createElement('strong');
				title.dataset.testid = 'landing-agreements-selected-document';
				title.textContent = main_core.Loc.getMessage('LANDING_LEGAL_DOCUMENT_ITEM', {
					'#DOCUMENT_ID#': item.documentId,
					'#VERSION_ID#': item.versionId
				});
				row.append(title);
				if (canBind) {
					row.append(this.createLegalDocumentControls(item, bindings.items.length));
				}
				const error = this.legalDocumentErrors.get(item.documentId);
				if (error) {
					const message = document.createElement('p');
					message.className = 'landing-ui-field-agreements-list-document-error';
					message.setAttribute('role', 'alert');
					message.textContent = error;
					row.append(message);
				}
				list.append(row);
			}
			const commonError = section.querySelector('[data-testid="landing-agreements-document-common-error"]');
			commonError.textContent = this.legalDocumentErrors.get(0) || '';
			commonError.hidden = !commonError.textContent;
			if (bindings.items.length === 0 && commonError.hidden) {
				section.remove();
			} else if (!section.isConnected) {
				main_core.Dom.append(section, this.layout);
			}
		}
		createLegalDocumentControls(item, count) {
			const controls = document.createElement('div');
			controls.className = 'landing-ui-field-agreements-list-document-controls';
			const behavior = document.createElement('select');
			behavior.dataset.testid = `landing-agreements-document-behavior-${item.documentId}`;
			behavior.setAttribute('aria-label', main_core.Loc.getMessage('LANDING_LEGAL_DOCUMENT_BEHAVIOR', {
				'#DOCUMENT_ID#': item.documentId
			}));
			for (const type of this.legalDocumentsAdapter.getBehaviorOptions()) {
				const option = document.createElement('option');
				option.value = type;
				option.textContent = main_core.Loc.getMessage(`LANDING_LEGAL_DOCUMENT_BEHAVIOR_${type.toUpperCase()}`);
				behavior.append(option);
			}
			behavior.value = this.legalDocumentsAdapter.getBehavior(item.documentId) || 'type2';
			main_core.Event.bind(behavior, 'change', () => {
				this.legalDocumentsAdapter.setBehavior(item.documentId, behavior.value);
			});
			controls.append(behavior);
			const notice = document.createElement('textarea');
			notice.value = item.notice;
			notice.dataset.testid = `landing-agreements-document-notice-${item.documentId}`;
			notice.setAttribute('aria-label', main_core.Loc.getMessage('LANDING_LEGAL_DOCUMENT_NOTICE', {
				'#DOCUMENT_ID#': item.documentId
			}));
			main_core.Event.bind(notice, 'input', () => {
				this.legalDocumentNoticeEditing = true;
				this.legalDocumentsAdapter.setNotice(item.documentId, notice.value);
				this.legalDocumentNoticeEditing = false;
			});
			controls.append(notice);
			if (this.legalDocumentsAdapter.getCapabilities().canEdit) {
				controls.append(this.createLegalDocumentButton(main_core.Loc.getMessage('LANDING_LEGAL_DOCUMENT_EDIT', {
					'#DOCUMENT_ID#': item.documentId
				}), `landing-agreements-document-edit-${item.documentId}`, () => this.legalDocumentsAdapter.openCard(item.documentId, item.versionId)));
			}
			for (const [direction, key] of [[-1, 'UP'], [1, 'DOWN']]) {
				const button = this.createLegalDocumentButton(main_core.Loc.getMessage(`LANDING_LEGAL_DOCUMENT_MOVE_${key}`, {
					'#DOCUMENT_ID#': item.documentId
				}), `landing-agreements-document-move-${key.toLowerCase()}-${item.documentId}`, () => {
					this.legalDocumentsAdapter.reorder(item.documentId, item.order + direction);
					this.renderLegalDocuments();
					this.restoreLegalDocumentFocus(item.documentId, `landing-agreements-document-move-${key.toLowerCase()}-${item.documentId}`);
				});
				button.disabled = direction < 0 ? item.order === 0 : item.order === count - 1;
				controls.append(button);
			}
			controls.append(this.createLegalDocumentButton(main_core.Loc.getMessage('LANDING_LEGAL_DOCUMENT_REMOVE', {
				'#DOCUMENT_ID#': item.documentId
			}), `landing-agreements-document-remove-${item.documentId}`, () => {
				const remaining = this.legalDocumentsAdapter.getValue().items.filter(binding => binding.documentId !== item.documentId);
				const focusItem = remaining[Math.min(item.order, remaining.length - 1)];
				this.legalDocumentsAdapter.remove(item.documentId);
				this.renderLegalDocuments();
				if (focusItem) {
					this.restoreLegalDocumentFocus(focusItem.documentId, `landing-agreements-document-remove-${focusItem.documentId}`);
				} else {
					this.getSelectAgreementButton().focus();
				}
			}));
			return controls;
		}
		restoreLegalDocumentFocus(documentId, preferredTestId) {
			const row = this.getLegalDocumentsContainer().querySelector(`[data-testid="landing-agreements-document-${documentId}"]`);
			const preferred = row?.querySelector(`[data-testid="${preferredTestId}"]`);
			const fallback = row?.querySelector('button:not(:disabled)');
			if (preferred && !preferred.disabled) {
				preferred.focus();
			} else if (fallback) {
				fallback.focus();
			} else if (row) {
				row.tabIndex = -1;
				row.focus();
			}
		}
		setLegalDocumentError(documentId, message = null) {
			this.legalDocumentErrors.set(documentId, message || main_core.Loc.getMessage('LANDING_LEGAL_DOCUMENT_SAVE_CONFLICT'));
			this.renderLegalDocuments();
		}
		showLegalDocumentCreated() {
			const oldMessage = this.layout.querySelector('[data-testid="landing-agreements-created-message"]');
			oldMessage?.remove();
			const message = document.createElement('p');
			message.dataset.testid = 'landing-agreements-created-message';
			message.setAttribute('role', 'status');
			message.textContent = main_core.Loc.getMessage('LANDING_LEGAL_DOCUMENT_CREATED');
			this.getActionsContainer().append(message);
		}

		// eslint-disable-next-line class-methods-use-this
		onItemHeaderClick(agreement, event) {
			event.preventDefault();
			const {
				parentElement
			} = event.currentTarget;
			main_core.Dom.toggleClass(parentElement, 'landing-ui-field-agreements-list-item-active');
		}
		createItem(options, available = true) {
			const agreementListItem = this.getAgreementById(options.id);
			const item = new landing_ui_component_listitem.ListItem({
				id: options.id,
				title: agreementListItem?.name || options.content?.title || options.name || String(options.id),
				description: agreementListItem?.labelText || options.label || '',
				sourceOptions: options,
				draggable: true,
				editable: Boolean(agreementListItem) && available,
				removable: true,
				form: agreementListItem && available ? this.createItemForm(options, agreementListItem.code) : null,
				onRemove: this.onItemRemoveClick
			});
			if (item.options.editable) {
				main_core.Dom.attr(item.getEditButtonLayout(), 'data-testid', `landing-agreements-item-settings-${options.id}`);
			}
			main_core.Dom.attr(item.getRemoveButtonLayout(), 'data-testid', `landing-agreements-item-remove-${options.id}`);
			main_core.Dom.attr(item.getDragButtonLayout(), 'data-testid', `landing-agreements-item-drag-${options.id}`);
			return item;
		}
		setCurrentlyEdited(agreement) {
			this.cache.set('setCurrentlyEdited', agreement);
		}
		getCurrentlyEdited() {
			return this.cache.get('setCurrentlyEdited') || null;
		}

		// eslint-disable-next-line
		buildEditPath(agreementId) {
			return `/settings/configs/userconsent/edit/${agreementId}/?crm_webform_consent=Y`;
		}

		// eslint-disable-next-line
		buildConsentsListPath(agreementId) {
			return `/settings/configs/userconsent/consents/${agreementId}/`;
		}
		editAgreement(agreement) {
			if (this.destroyed) {
				return;
			}
			this.setCurrentlyEdited(agreement);
			const editPath = this.buildEditPath(agreement.id);
			BX.SidePanel.Instance.open(editPath, {
				cacheable: false,
				allowChangeHistory: false,
				events: {
					onClose: () => {
						if (this.getCurrentlyEdited() === agreement) {
							this.setCurrentlyEdited(null);
						}
					}
				}
			});
		}
		closeEditAgreementSlider() {
			const currentlyEdited = this.getCurrentlyEdited();
			this.setCurrentlyEdited(null);
			if (main_core.Type.isPlainObject(currentlyEdited)) {
				const path = this.buildEditPath(currentlyEdited.id);
				const slider = BX.SidePanel.Instance.getSlider(path);
				if (slider) {
					slider.close();
				}
			}
		}
		openConsentsList(agreement) {
			const editPath = this.buildConsentsListPath(agreement.id);
			BX.SidePanel.Instance.open(editPath, {
				cacheable: false,
				allowChangeHistory: false
			});
		}
		onUserConsentEditCancel() {
			if (!this.destroyed && this.getCurrentlyEdited()) {
				this.closeEditAgreementSlider();
			}
		}
		onUserConsentEditSave(payload) {
			const currentlyEdited = this.getCurrentlyEdited();
			if (this.destroyed || !currentlyEdited) {
				return;
			}
			const agreementId = payload?.agreementId;
			const hasAgreementId = Number.isInteger(agreementId) && agreementId > 0;
			if (payload !== undefined && !hasAgreementId) {
				return;
			}
			if (hasAgreementId && Number(currentlyEdited.id) !== 0 && String(currentlyEdited.id) !== String(agreementId)) {
				return;
			}
			this.closeEditAgreementSlider();
			void this.showAgreementLoader();
			return this.loadAgreementsList().then(agreements => {
				if (this.destroyed) {
					return;
				}
				this.setAgreementsList(agreements);
				landing_ui_panel_formsettingspanel.FormSettingsPanel.getInstance().setAgreements(agreements);
				this.refreshAgreementsMenu();
				if (!hasAgreementId) {
					this.getAgreementsMenu().show();
					return;
				}
				const value = this.getValue();
				if (Number(currentlyEdited.id) === 0) {
					const agreement = this.getAgreementById(agreementId);
					if (!agreement) {
						this.getAgreementsMenu().show();
						return;
					}
					if (!value.some(item => String(item.id) === String(agreementId))) {
						value.push({
							id: agreementId,
							...this.getInitialAgreementBehavior(agreement.code)
						});
					}
				}
				return crm_form_client.FormClient.getInstance().prepareOptions(this.options.formOptions, {
					agreements: value
				}).then(result => {
					if (this.destroyed) {
						return;
					}
					this.replaceItems(result.data.agreements, value);
					this.refreshAgreementsMenu();
					this.emit('onChange', {
						skipPrepare: true
					});
				});
			}).catch(errors => {
				if (!this.destroyed) {
					this.emit('onError', {
						errors
					});
				}
			}).finally(() => {
				void this.hideAgreementLoader();
			});
		}
		onItemRemoveClick(event) {
			if (this.destroyed) {
				return;
			}
			const value = event.getTarget().getValue();
			this.destroyItem(event.getTarget());
			this.items = this.items.filter(item => {
				return String(item.options.id) !== String(value.id);
			});
			this.refreshAgreementsMenu();
			this.emit('onItemRemove', {
				item: value
			});
			this.emit('onChange', {
				skipPrepare: true
			});
		}
		onDragEnd() {
			if (this.destroyed) {
				return;
			}
			const items = this.items;
			this.items = [];
			[...this.getListContainer().children].forEach(element => {
				const id = main_core.Dom.attr(element, 'data-id');
				const item = items.find(currentItem => {
					return String(currentItem.options.id) === String(id);
				});
				if (item) {
					this.items.push(item);
				}
			});
			this.emit('onChange', {
				skipPrepare: true
			});
		}
		bindHint(element, text, position = 'bottom') {
			const description = main_core.Tag.render`<span id="${main_core.Text.getRandom()}" hidden>${text}</span>`;
			main_core.Dom.append(description, element);
			main_core.Dom.attr(element, 'aria-describedby', description.id);
			main_core.Dom.attr(element, ui_hint.Hint.attributeInteractivityName, true);
			let popup = null;
			let popupContainer = null;
			let popupRole = null;
			let hideTimer = null;
			let cardHovered = false;
			let popupHovered = false;
			const ownerDocument = element.ownerDocument;
			const releasePopup = () => {
				clearTimeout(hideTimer);
				popupHovered = false;
				if (popupContainer) {
					main_core.Event.unbind(popupContainer, 'mouseenter', enterPopup);
					main_core.Event.unbind(popupContainer, 'mouseleave', leavePopup, true);
					main_core.Dom.attr(popupContainer, 'role', popupRole);
				}
				main_core.Event.unbind(ownerDocument, 'keydown', keydown, true);
				popup?.unsubscribe('onClose', releasePopup);
				popup?.unsubscribe('onDestroy', releasePopup);
				popup = null;
				popupContainer = null;
			};
			const hide = () => {
				clearTimeout(hideTimer);
				if (main_popup.PopupManager.getPopupById(ui_hint.Hint.id)?.bindElement === element) {
					ui_hint.Hint.hide();
				}
				releasePopup();
			};
			const scheduleHide = () => {
				clearTimeout(hideTimer);
				hideTimer = setTimeout(() => {
					if (!cardHovered && !popupHovered && ownerDocument.activeElement !== element) {
						hide();
					}
				}, 100);
			};
			const enterPopup = () => {
				popupHovered = true;
				clearTimeout(hideTimer);
			};
			const leavePopup = event => {
				if (popup?.bindElement === element) {
					event.stopImmediatePropagation();
					popupHovered = false;
					scheduleHide();
				}
			};
			const keydown = event => {
				if (event.key === 'Escape' && popup?.isShown() && popup.bindElement === element) {
					event.stopPropagation();
					hide();
				}
			};
			const show = () => {
				if (this.destroyed) {
					return;
				}
				releasePopup();
				ui_hint.Hint.show(element, text);
				popup = main_popup.PopupManager.getPopupById(ui_hint.Hint.id);
				if (position === 'top') {
					popup.adjustPosition({
						position: 'top',
						forceBindPosition: true
					});
				}
				popupContainer = popup.getPopupContainer();
				popupRole = main_core.Dom.attr(popupContainer, 'role');
				main_core.Dom.attr(popupContainer, 'role', 'tooltip');
				main_core.Event.bind(popupContainer, 'mouseenter', enterPopup);
				main_core.Event.bind(popupContainer, 'mouseleave', leavePopup, true);
				main_core.Event.bind(ownerDocument, 'keydown', keydown, true);
				popup.subscribe('onClose', releasePopup);
				popup.subscribe('onDestroy', releasePopup);
			};
			const enter = () => {
				cardHovered = true;
				show();
			};
			const leave = () => {
				cardHovered = false;
				scheduleHide();
			};
			const activate = event => {
				if (event.key === 'Enter' || event.key === ' ') {
					event.preventDefault();
					show();
				}
			};
			const destroy = () => {
				hide();
				main_core.Event.unbind(element, 'mouseenter', enter);
				main_core.Event.unbind(element, 'mouseleave', leave);
				main_core.Event.unbind(element, 'focus', show);
				main_core.Event.unbind(element, 'blur', scheduleHide);
				main_core.Event.unbind(element, 'click', show);
				main_core.Event.unbind(element, 'keydown', activate);
				main_core.Dom.attr(element, 'aria-describedby', null);
				main_core.Dom.attr(element, ui_hint.Hint.attributeInteractivityName, null);
				main_core.Dom.remove(description);
			};
			main_core.Event.bind(element, 'mouseenter', enter);
			main_core.Event.bind(element, 'mouseleave', leave);
			main_core.Event.bind(element, 'focus', show);
			main_core.Event.bind(element, 'blur', scheduleHide);
			main_core.Event.bind(element, 'click', show);
			main_core.Event.bind(element, 'keydown', activate);
			const binding = {
				element,
				destroy,
				show,
				hide
			};
			this.hintBindings.push(binding);
			return binding;
		}
		destroyItem(item) {
			const form = item.options.form;
			if (form) {
				const layout = form.getLayout();
				const popup = main_popup.PopupManager.getPopupById(ui_hint.Hint.id);
				if (popup && main_core.Type.isDomNode(popup.bindElement) && layout.contains(popup.bindElement)) {
					ui_hint.Hint.hide();
					popup.setBindElement(layout.ownerDocument.body);
				}
				this.hintBindings = this.hintBindings.filter(({
					element,
					destroy
				}) => {
					if (layout.contains(element)) {
						destroy();
						return false;
					}
					return true;
				});
				this.unbindLayout(layout);
				form.clear();
				form.unsubscribeAll('onChange');
			}
			item.unsubscribeAll('onRemove');
			item.unsubscribeAll('onFormChange');
			this.unbindLayout(item.getLayout());
			main_core.Dom.remove(item.getLayout());
		}
		unbindLayout(layout) {
			[layout, ...layout.querySelectorAll('*')].forEach(element => main_core.Event.unbindAll(element));
		}
		destroy() {
			if (this.destroyed) {
				return;
			}
			this.destroyed = true;
			this.legalDocumentsAdapter?.destroy();
			this.legalDocumentIntegration?.destroy?.();
			const removeCustomEvent = main_core.Reflection.getClass('top.BX.removeCustomEvent');
			removeCustomEvent(window.top, 'main-user-consent-to-list', this.onUserConsentEditCancel);
			removeCustomEvent(window.top, 'main-user-consent-saved', this.onUserConsentEditSave);
			this.closeEditAgreementSlider();
			this.refreshAgreementsMenu();
			this.draggable.unsubscribe('end', this.onDragEnd);
			this.draggable.destroy();
			this.draggable = null;
			this.items.forEach(item => this.destroyItem(item));
			this.items = [];
			const loader = this.cache.get('agreementLoader');
			if (loader) {
				loader.destroy();
				this.cache.delete('agreementLoader');
			}
			main_core.Event.unbind(this.input, 'paste', this.onPaste);
			this.unbindLayout(this.layout);
			this.unsubscribeAll('onChange');
			this.unsubscribeAll('onItemRemove');
			this.unsubscribeAll('onError');
			main_core.Dom.remove(this.layout);
		}
		getValue() {
			return this.items.map(item => item.getValue());
		}
	}

	exports.AgreementsList = AgreementsList;

})(this.BX.Landing.UI.Field = this.BX.Landing.UI.Field || {}, window, window, BX.UI, BX, BX.Main, BX.Landing.UI.Field, BX.UI.DragAndDrop, BX.Landing.UI.Field, BX.Landing.UI.Field, BX.Landing.UI.Field, BX.Landing.UI.Form, BX.Crm.Form, BX.Landing.UI.Component, BX.Landing.UI.Component, BX, BX.Landing, BX.Landing.UI.Panel, BX.SidePanel, BX.UI);
//# sourceMappingURL=agreementslist.bundle.js.map
