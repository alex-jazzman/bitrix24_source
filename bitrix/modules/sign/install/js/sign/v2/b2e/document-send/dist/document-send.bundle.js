/* eslint-disable */
this.BX = this.BX || {};
this.BX.Sign = this.BX.Sign || {};
this.BX.Sign.V2 = this.BX.Sign.V2 || {};
(function (exports, main_core, main_core_events, main_date, sign_v2_signSettings, sign_v2_b2e_userParty, sign_v2_b2e_reminderSelector, sign_type, main_loader, ui_entitySelector, sign_v2_api, sign_v2_documentSummary, sign_v2_langSelector, sign_v2_datetimeLimitSelector, sign_v2_helper, ui_progressbar, ui_system_input, sign_featureStorage, sign_v2_b2e_hcmLinkPartyChecker) {
	'use strict';

	const EntityTypes = Object.freeze({
		User: 'user',
		Company: 'company',
		Role: 'structure-node-role'
	});
	class Item {
		#api;
		#ui = {
			container: HTMLDivElement = null,
			avatar: HTMLDivElement = null,
			title: {
				container: HTMLDivElement = null,
				header: HTMLDivElement = null,
				footer: HTMLDivElement = null
			}
		};
		#dataDialog = null;
		#loader = null;
		#data = null;
		#viewData = null;
		constructor(data) {
			this.#api = new sign_v2_api.Api();
			this.#data = data;
			this.#ui.container = this.getLayout();
			if (main_core.Type.isStringFilled(data?.entityType) && main_core.Type.isInteger(data?.entityId)) {
				this.#load();
			}
		}
		setItemData(data) {
			if (this.#data.entityId === data.entityId && this.#data.entityType === data.entityType) {
				return;
			}
			this.#data = data;
			if (main_core.Type.isStringFilled(data?.entityType) && main_core.Type.isInteger(data?.entityId)) {
				this.#load();
			}
		}
		getLayout() {
			if (this.#ui.container) {
				return this.#ui.container;
			}
			const modifier = this.#data.entityType === EntityTypes.User ? ' --user' : '';
			this.#ui.avatar = main_core.Tag.render`<div class="sign-b2e-send__party_item-info-avatar${modifier}"></div>`;
			this.#ui.title.header = main_core.Tag.render`<div class="sign-b2e-send__party_item-info-header"></div>`;
			this.#ui.title.footer = main_core.Tag.render`<div class="sign-b2e-send__party_item-info-footer"></div>`;
			this.#ui.title.container = main_core.Tag.render`
			<div class="sign-b2e-send__party_item-info-title">
				${this.#ui.title.header}
				${this.#ui.title.footer}
			</div>
		`;
			this.#ui.container = main_core.Tag.render`
			<div class="sign-b2e-send__party_item-info">
				${this.#ui.avatar}
				${this.#ui.title.container}
			</div>
		`;
			return this.#ui.container;
		}
		async #load() {
			this.#showLoader();
			switch (this.#data.entityType) {
				case EntityTypes.Company:
					{
						await this.#loadCompany();
						break;
					}
				case EntityTypes.User:
					{
						await this.#loadUser();
						break;
					}
				case EntityTypes.Role:
					{
						await this.#loadRole();
						break;
					}
			}
			this.#refreshView();
			this.#hideLoader();
		}
		#loadCompany() {
			return this.#api.loadB2eCompanyList().then(data => {
				if (main_core.Type.isObject(data.companies) && main_core.Type.isArray(data.companies)) {
					const company = data.companies.filter(company => company.id === this.#data.entityId)[0] ?? null;
					if (company === null) {
						return;
					}
					const footer = main_core.Type.isBoolean(data?.showTaxId) && data?.showTaxId && company?.rqInn ? main_core.Loc.getMessage('SIGN_DOCUMENT_SUMMARY_COMPANY_INN', {
						'%innValue%': main_core.Text.encode(company?.rqInn)
					}) : null;
					this.#viewData = {
						header: company?.title,
						footer: footer,
						avatar: null
					};
					this.#refreshView();
				}
				this.#hideLoader();
			}).catch(response => {
				console.log(response);
			});
		}
		#loadUser() {
			return new Promise(resolve => {
				this.#dataDialog = new ui_entitySelector.Dialog({
					entities: [{
						id: EntityTypes.User
					}],
					events: {
						'onLoad': event => {
							const user = this.#dataDialog.getSelectedItems()[0] ?? null;
							if (main_core.Type.isObject(user)) {
								const lastName = user?.customData?.get('lastName') ?? '';
								this.#viewData = {
									header: user?.customData?.get('name') + ' ' + lastName,
									footer: user?.customData?.get('position') ?? '',
									avatar: user?.avatar ?? null
								};
								this.#refreshView();
							}
							this.#hideLoader();
							resolve();
						}
					},
					preselectedItems: [[EntityTypes.User, this.#data.entityId]]
				});
				this.#dataDialog.load();
			});
		}
		#loadRole() {
			return new Promise(resolve => {
				this.#dataDialog = new ui_entitySelector.Dialog({
					entities: [{
						id: EntityTypes.Role,
						dynamicLoad: true
					}],
					events: {
						'onLoad': event => {
							const data = this.#dataDialog.getSelectedItems()[0] ?? null;
							if (main_core.Type.isObject(data)) {
								this.#viewData = {
									header: data.title ?? '',
									footer: '',
									avatar: data?.avatar ?? null
								};
								this.#refreshView();
							}
							this.#hideLoader();
							resolve();
						}
					},
					preselectedItems: [[EntityTypes.Role, this.#data.entityId]]
				});
				this.#dataDialog.load();
			});
		}
		#refreshView() {
			if (this.#viewData?.avatar) {
				this.#ui.avatar.style.backgroundImage = `url("${this.#viewData.avatar}")`;
			}
			this.#ui.title.header.innerText = this.#viewData.header;
			this.#ui.title.header.title = this.#viewData.header;
			this.#ui.title.footer.innerText = this.#viewData.footer;
			this.#ui.title.footer.title = this.#viewData.footer;
		}
		#getLoader() {
			if (this.#loader) {
				return this.#loader;
			}
			this.#loader = new BX.Loader({
				target: this.#ui.container,
				mode: 'inline',
				size: 40
			});
			return this.#loader;
		}
		#hideLoader() {
			this.#ui.title.container.style.display = 'flex';
			this.#ui.avatar.style.display = 'block';
			this.#getLoader().hide();
		}
		#showLoader() {
			this.#ui.avatar.style.display = 'none';
			this.#ui.title.container.style.display = 'none';
			this.#getLoader().show(this.#ui.container);
		}
	}

	const REQUEST_NOT_FOUND = 'SIGN_WIZARD_REQUEST_NOT_FOUND';
	const COMPOSITION_CHANGED = 'SIGN_WIZARD_COMPOSITION_CHANGED';
	const CLIENT_CONNECTION_ERROR = 'SIGN_CLIENT_CONNECTION_ERROR';
	const OPERATION_STALE = 'SIGN_WIZARD_OPERATION_STALE';
	const DEFAULT_POLL_MAX_INTERVAL_MS = 15_000;

	function createStaleOperationError()
	{
		return Object.assign(new Error('Wizard operation is no longer active'), { code: OPERATION_STALE });
	}

	function createRequestId()
	{
		if (typeof globalThis.crypto.randomUUID === 'function')
		{
			return globalThis.crypto.randomUUID();
		}

		const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16));
		bytes[6] = (bytes[6] & 0x0F) | 0x40;
		bytes[8] = (bytes[8] & 0x3F) | 0x80;
		const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');

		return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
	}

	function hasErrorCode(error, code)
	{
		return error?.code === code
			|| error?.errors?.some((item) => item.code === code) === true
		;
	}

	function isDeterministicServerError(error)
	{
		return Array.isArray(error?.errors)
			&& error.errors.length > 0
			&& !hasErrorCode(error, CLIENT_CONNECTION_ERROR)
		;
	}

	function copyInput(input, requestId)
	{
		return {
			...input,
			documentIds: [...input.documentIds],
			signers: input.signers.map((selection) => ({ ...selection })),
			recipients: input.recipients.map((selection) => ({ ...selection })),
			deliveryMethods: [...input.deliveryMethods],
			requestId,
		};
	}

	function createDocumentIdsKey(documentIds)
	{
		return [...documentIds].sort((left, right) => left - right).join(':');
	}

	function createProgressKey(response)
	{
		return [
			response.signing.state,
			response.signing.sentCount,
			response.signing.failedCount,
			response.handOut.state,
			response.handOut.issuedCount,
			response.handOut.deliveredCount,
			response.handOut.failedCount,
		].join(':');
	}

	class WizardOperation
	{
		#api;
		#requestIdFactory;
		#payload = null;
		#requestId = null;
		#documentIdsKey = null;
		#restoredRequestId = null;
		#restoredRequestNotFound = false;
		#response = null;
		#attempted = false;
		#disposed = false;
		#generation = 0;
		#restoreGeneration = 0;
		#inFlight = null;
		#statusThrottleMs;
		#pollMaxIntervalMs;
		#lastStatusAt = 0;
		#now;
		#sleep;

		constructor(options = {})
		{
			this.#api = options.api ?? new sign_v2_api.Api().wizardRecipients;
			this.#requestIdFactory = options.requestIdFactory ?? createRequestId;
			this.#statusThrottleMs = Math.max(0, options.statusThrottleMs ?? 1000);
			this.#pollMaxIntervalMs = Math.max(
				this.#statusThrottleMs,
				options.pollMaxIntervalMs ?? DEFAULT_POLL_MAX_INTERVAL_MS,
			);
			this.#now = options.now ?? (() => Date.now());
			this.#sleep = options.sleep ?? ((delay) => new Promise((resolve) => {
				setTimeout(resolve, delay);
			}));
		}

		run(input)
		{
			if (this.#disposed)
			{
				return Promise.reject(new Error('Wizard operation is disposed'));
			}

			this.#selectDocumentContext(input.documentIds);

			if (this.#inFlight)
			{
				return this.#inFlight;
			}

			if (!this.#attempted && this.#payload === null)
			{
				this.#requestId = this.#requestIdFactory();
				this.#payload = copyInput(input, this.#requestId);
			}
			const generation = this.#generation;
			this.#inFlight = this.#executeRun(generation).finally(() => {
				if (generation === this.#generation)
				{
					this.#inFlight = null;
				}
			});

			return this.#inFlight;
		}

		refresh()
		{
			if (this.#disposed || !this.#getStatusRequestId())
			{
				return Promise.reject(new Error('Wizard operation is not available'));
			}

			if (this.#inFlight)
			{
				return this.#inFlight;
			}

			if (this.#response && this.#now() - this.#lastStatusAt < this.#statusThrottleMs)
			{
				return Promise.resolve(this.#response);
			}

			const generation = this.#generation;
			this.#inFlight = this.#readStatus(generation).finally(() => {
				if (generation === this.#generation)
				{
					this.#inFlight = null;
				}
			});

			return this.#inFlight;
		}

		async restore(documentIds)
		{
			if (this.#disposed)
			{
				return null;
			}

			this.#selectDocumentContext(documentIds);
			this.#generation += 1;
			this.#inFlight = null;
			const generation = this.#generation;
			const restoreGeneration = ++this.#restoreGeneration;
			const response = await this.#api.findByDocuments([...documentIds]);
			if (!this.#isCurrentRestore(generation, restoreGeneration))
			{
				return null;
			}

			if (response === null)
			{
				return response;
			}

			this.#restoredRequestId = response.requestId;
			this.#restoredRequestNotFound = false;
			this.#response = response;
			this.#attempted = true;

			try
			{
				const statusResponse = await this.#api.status(response.requestId);
				if (!this.#isCurrentRestore(generation, restoreGeneration))
				{
					return null;
				}

				this.#restoredRequestNotFound = false;
				this.#lastStatusAt = this.#now();
				this.#setResponse(statusResponse, generation);

				return statusResponse;
			}
			catch (error)
			{
				if (!this.#isCurrentRestore(generation, restoreGeneration))
				{
					return null;
				}

				if (hasErrorCode(error, REQUEST_NOT_FOUND))
				{
					this.#restoredRequestNotFound = true;

					return response;
				}

				throw error;
			}
		}

		async waitForCompletion(initialResponse, onUpdate, shouldContinue = () => true)
		{
			let response = initialResponse;
			let progressKey = createProgressKey(response);
			let pollIntervalMs = this.#statusThrottleMs;
			this.#assertWaitAvailable(shouldContinue);
			await onUpdate(response);
			this.#assertWaitAvailable(shouldContinue);
			while (!this.#disposed && shouldContinue() && !this.#isTerminal(response))
			{
				// eslint-disable-next-line no-await-in-loop
				await this.#sleep(pollIntervalMs);
				this.#assertWaitAvailable(shouldContinue);
				try
				{
					// eslint-disable-next-line no-await-in-loop
					response = await this.refresh();
				}
				catch (error)
				{
					if (hasErrorCode(error, OPERATION_STALE))
					{
						throw createStaleOperationError();
					}

					throw error;
				}
				const nextProgressKey = createProgressKey(response);
				pollIntervalMs = nextProgressKey === progressKey
					? Math.min(this.#pollMaxIntervalMs, Math.max(this.#statusThrottleMs, pollIntervalMs * 2))
					: this.#statusThrottleMs
				;
				progressKey = nextProgressKey;
				this.#assertWaitAvailable(shouldContinue);
				// eslint-disable-next-line no-await-in-loop
				await onUpdate(response);
				this.#assertWaitAvailable(shouldContinue);
			}

			return response;
		}

		dispose()
		{
			if (this.#disposed)
			{
				return;
			}

			this.#disposed = true;
			this.#generation += 1;
			this.#restoreGeneration += 1;
			this.#inFlight = null;
		}

		getResponse()
		{
			return this.#response;
		}

		async #executeRun(generation)
		{
			try
			{
				if (this.#restoredRequestNotFound)
				{
					this.#restoredRequestId = null;
					this.#restoredRequestNotFound = false;
				}
				else if (this.#attempted)
				{
					const statusResponse = await this.#readAttemptedStatus(generation);
					if (statusResponse)
					{
						return statusResponse;
					}
				}

				if (this.#payload === null)
				{
					throw new Error('Wizard operation payload is not available');
				}

				this.#attempted = true;
				const response = await this.#api.run(this.#payload);
				if (!this.#isCurrent(generation))
				{
					throw createStaleOperationError();
				}

				this.#restoredRequestId = null;
				this.#restoredRequestNotFound = false;
				this.#setResponse(response, generation);

				return response;
			}
			catch (error)
			{
				if (
					this.#isCurrent(generation)
					&& (hasErrorCode(error, COMPOSITION_CHANGED) || isDeterministicServerError(error))
				)
				{
					this.#resetAttempt();
				}

				throw error;
			}
		}

		async #readAttemptedStatus(generation)
		{
			if (!this.#attempted)
			{
				return null;
			}

			try
			{
				return await this.#readStatus(generation);
			}
			catch (error)
			{
				if (!hasErrorCode(error, REQUEST_NOT_FOUND))
				{
					throw error;
				}

				if (this.#isCurrent(generation))
				{
					this.#restoredRequestId = null;
				}

				return null;
			}
		}

		async #readStatus(generation)
		{
			const response = await this.#api.status(this.#getStatusRequestId());
			if (!this.#isCurrent(generation))
			{
				throw createStaleOperationError();
			}

			this.#restoredRequestNotFound = false;
			this.#lastStatusAt = this.#now();
			this.#setResponse(response, generation);

			return response;
		}

		#getStatusRequestId()
		{
			return this.#restoredRequestId ?? this.#requestId;
		}

		#selectDocumentContext(documentIds)
		{
			const documentIdsKey = createDocumentIdsKey(documentIds);
			if (this.#documentIdsKey !== null && documentIdsKey !== this.#documentIdsKey)
			{
				this.#generation += 1;
				this.#restoreGeneration += 1;
				this.#inFlight = null;
				this.#payload = null;
				this.#requestId = null;
				this.#restoredRequestId = null;
				this.#restoredRequestNotFound = false;
				this.#response = null;
				this.#attempted = false;
				this.#lastStatusAt = 0;
			}

			this.#documentIdsKey = documentIdsKey;
		}

		#resetAttempt()
		{
			this.#payload = null;
			this.#requestId = null;
			this.#restoredRequestId = null;
			this.#restoredRequestNotFound = false;
			this.#response = null;
			this.#attempted = false;
			this.#lastStatusAt = 0;
		}

		#setResponse(response, generation)
		{
			if (this.#isCurrent(generation))
			{
				this.#response = response;
			}
		}

		#isCurrent(generation)
		{
			return !this.#disposed && generation === this.#generation;
		}

		#isCurrentRestore(generation, restoreGeneration)
		{
			return this.#isCurrent(generation) && restoreGeneration === this.#restoreGeneration;
		}

		#isTerminal(response)
		{
			const terminal = new Set(['done', 'error', 'skipped']);

			return terminal.has(response.signing.state) && terminal.has(response.handOut.state);
		}

		#assertWaitAvailable(shouldContinue)
		{
			if (this.#disposed || !shouldContinue())
			{
				throw createStaleOperationError();
			}
		}
	}

	function hasWizardErrorCode(error, code) {
		return error?.code === code || error?.errors?.some(item => item.code === code) === true;
	}
	async function runWizardOrLegacy(operation, input, legacyRun) {
		if (!input.enabled) {
			await legacyRun();
			return null;
		}
		return operation.run(input);
	}
	function isWizardOperationSuccessful(response) {
		const terminalStates = new Set(['done', 'skipped']);
		return terminalStates.has(response.signing.state) && terminalStates.has(response.handOut.state) && response.signing.failedCount === 0 && response.handOut.failedCount === 0;
	}
	const wizardOperationProgressByState = Object.freeze({
		pending: 0,
		running: 50,
		done: 100,
		error: 100
	});
	function getWizardOperationProgress(response) {
		const activeStates = [response.signing.state, response.handOut.state].filter(state => state !== 'skipped');
		if (activeStates.length === 0) {
			return 100;
		}
		const progress = activeStates.reduce((sum, state) => sum + (wizardOperationProgressByState[state] ?? 0), 0);
		return Math.round(progress / activeStates.length);
	}
	const ReminderSelectorOptionsByRole = {
		[sign_type.MemberRole.assignee]: {
			preSelectedType: sign_type.Reminder.oncePerDay
		},
		[sign_type.MemberRole.signer]: {
			preSelectedType: sign_type.Reminder.twicePerDay
		}
	};
	const idleCommunication = 'idle';

	// UX hint only, the actual limit is enforced by the server
	const documentMessageMaxLength = 2000;
	const documentMessageRowsQuantity = 4;

	// The step is completed by a single button, so every source that can block it is kept apart:
	// the step stays blocked while at least one source is invalid.
	const CompletionBlocker = Object.freeze({
		dateSignUntil: 'dateSignUntil',
		hcmLink: 'hcmLink',
		documentMessage: 'documentMessage',
		operationFailure: 'operationFailure'
	});
	class DocumentSend extends main_core_events.EventEmitter {
		events = Object.freeze({
			onTemplateComplete: 'onTemplateComplete'
		});
		#ui = {
			container: HTMLDivElement = null,
			employeesTitle: HTMLParagraphElement
		};
		#communicationSelectedOption = {
			company: {
				id: 'company',
				option: idleCommunication
			},
			employee: {
				id: 'employee',
				option: idleCommunication
			},
			validation: {
				id: 'validation',
				option: idleCommunication
			}
		};
		#items = {
			company: Item,
			representative: Item,
			employees: sign_v2_b2e_userParty.UserParty,
			reviewers: sign_v2_b2e_userParty.UserParty,
			editor: Item
		};
		#partiesData = null;
		#documentSummary;
		#documentData;
		#langSelector;
		#dateTimeLimitSelector = null;
		#progress;
		#progressOverlay;
		#progressContainer;
		#itemsToHide = [];
		#reminderSelectorByRole = {};
		#documentMode;
		#initiatedByType;
		#isExistingTemplate = false;
		#isOpenedFromRobot = false;
		#templateFolderId = 0;
		#documentMessageInput = null;
		#documentMessageField = null;
		#documentMessageCounter = null;
		#documentMessageCounterId = `sign-document-send-message-counter-${main_core.Text.getRandom()}`;
		#documentMessageErrorId = `sign-document-send-message-error-${main_core.Text.getRandom()}`;
		#isDocumentMessageValid = true;
		// The text the document carries on the server: it is read from the document when the step gets
		// its data and it is what the field is compared against before a write.
		#storedDocumentMessage = '';
		#isDocumentMessageHydrated = false;
		#isReminderTypesHydrated = false;
		#completionBlockers = new Set();
		#analytics;
		#hcmLinkPartyChecker = null;
		#provider = null;
		#wizardOperation;
		#restorePromise = Promise.resolve(null);
		#restoreDocumentIdsKey = null;
		#restoreDocumentIds = [];
		#restoreGeneration = 0;
		#restoreError = null;
		#hasRestoredOperation = false;
		#failedOperationRequestId = null;
		#recipientSelection = null;
		constructor(documentSendConfig, dependencies = {}) {
			super();
			this.setEventNamespace('BX.Sign.V2.B2e.DocumentSend');
			this.#items.company = new Item({
				entityType: EntityTypes.Company
			});
			this.#items.representative = new Item({
				entityType: EntityTypes.User
			});
			this.#items.editor = new Item({
				entityType: EntityTypes.User
			});
			this.#items.employees = new sign_v2_b2e_userParty.UserParty({
				mode: 'view',
				role: sign_type.MemberRole.signer
			});
			this.#items.reviewers = new sign_v2_b2e_userParty.UserParty({
				mode: 'view',
				role: sign_type.MemberRole.reviewer
			});
			this.#documentSummary = new sign_v2_documentSummary.DocumentSummary({
				events: {
					changeTitle: event => {
						const data = event.getData();
						this.emit('changeTitle', data);
					},
					showEditor: event => {
						const data = event.getData();
						this.emit('showEditor', data);
					},
					showPlaceholderEditor: event => {
						this.emit('showPlaceholderEditor', event.getData());
					}
				}
			});
			const {
				region,
				languages,
				documentMode,
				initiatedByType,
				isOpenedFromRobot,
				analytics,
				templateFolderId
			} = documentSendConfig;
			this.#isOpenedFromRobot = isOpenedFromRobot;
			this.#langSelector = new sign_v2_langSelector.LangSelector(region, languages);
			this.#documentData = {};
			this.#analytics = analytics;
			this.#documentMode = documentMode;
			this.#initiatedByType = initiatedByType;
			this.#templateFolderId = templateFolderId;
			this.#wizardOperation = dependencies.wizardOperation ?? new WizardOperation();
			this.#ui.employeesTitle = main_core.Tag.render`
			<p class="sign-b2e-send__party_signing-employees">
				${main_core.Loc.getMessage('SIGN_SEND_SIGNING_EMPLOYEES', {
			'#CNT#': 0
		})}
			</p>
		`;
			this.#progress = new ui_progressbar.ProgressBar({
				maxValue: 100,
				value: 0,
				colorTrack: '#dfe3e6'
			});
			[sign_type.MemberRole.assignee, sign_type.MemberRole.signer].forEach(role => {
				this.#getOrCreateReminderSelectorForRole(role);
			});
			if (!this.#isTemplateMode()) {
				this.#hcmLinkPartyChecker = new sign_v2_b2e_hcmLinkPartyChecker.HcmLinkPartyChecker({
					api: new sign_v2_api.Api()
				});
				this.#hcmLinkPartyChecker.subscribe('updateValidation', event => this.#onHcmLinkCheckerUpdateValidation(event));
				// The composition of the members belongs to the wizard above, so the request is passed on.
				this.#hcmLinkPartyChecker.subscribe('memberRemovedFromSigning', event => this.emit('memberRemovedFromSigning', event.getData()));
			}
			if (!this.#isTemplateMode()) {
				this.#dateTimeLimitSelector = new sign_v2_datetimeLimitSelector.DatetimeLimitSelector();
				this.#dateTimeLimitSelector.subscribe('beforeDateModify', () => {
					this.#setCompletionBlocker(CompletionBlocker.dateSignUntil, true);
				}).subscribe('afterDateModify', () => {
					this.#setCompletionBlocker(CompletionBlocker.dateSignUntil, false);
				});
			}
		}
		get documentData() {
			return this.#documentData;
		}
		set hcmLinkEnabled(value) {
			this.#hcmLinkPartyChecker?.setEnabled(value);
		}
		set documentData(documentData) {
			documentData.forEach(data => {
				const {
					uid,
					id,
					title,
					blocks,
					externalId,
					isTemplate,
					entityId,
					urls,
					hasPlaceholders
				} = data;
				this.#documentSummary.addItem(uid, {
					uid,
					id,
					title,
					blocks,
					externalId,
					isTemplate,
					entityId,
					urls,
					hasPlaceholders
				});
			});
			this.#documentData = documentData;
			if (!this.#isTemplateMode()) {
				const documentIds = [...documentData.values()].map(({
					id
				}) => id);
				const documentIdsKey = [...documentIds].sort((left, right) => left - right).join(':');
				if (documentIdsKey !== this.#restoreDocumentIdsKey) {
					this.#restoreDocumentIdsKey = documentIdsKey;
					this.#restoreDocumentIds = [...documentIds];
					this.#startRestore();
				}
			}
			const uids = [...documentData.values()].map(data => data.uid);
			const lastUid = [...documentData.values()].pop().uid;
			const documentGroupUids = [...documentData.keys()];
			this.#langSelector.setDocumentUids(uids);
			if (!main_core.Type.isNull(this.#dateTimeLimitSelector)) {
				this.#dateTimeLimitSelector.setDocumentUids(uids);
				const untilDate = documentData?.values().next().value?.dateSignUntilUserTime;
				if (untilDate) {
					this.#dateTimeLimitSelector.setDate(new Date(untilDate));
				}
			}
			this.#items.employees.setDocumentUid(lastUid);
			this.#items.reviewers.setDocumentUid(lastUid);
			this.#hydrateDocumentMessage(documentData?.values().next().value?.inviteMessage);
			this.#hcmLinkPartyChecker?.setDocumentGroupUids(documentGroupUids);
			void this.#hcmLinkPartyChecker?.check();
		}

		// A document opened by the wizard keeps the language it was saved with, so the selector must
		// show that language instead of the portal region default. A template being created has nothing
		// saved yet, hence the restore is driven by the caller that opens a saved document and not by
		// the data itself.
		restoreSavedLanguage() {
			if (!this.#isTemplateMode()) {
				return;
			}

			// documents of a group share one language, so the first one tells what is stored
			this.#langSelector.setLangId(this.#documentData.values().next().value?.langId);
		}

		// The reminder frequency is stored on the members, and a template copy carries the frequency of
		// the source template: left unread, the selectors would show their defaults and completing the
		// step would write those defaults over the copied values. Only the first arrival that actually
		// carries members hydrates the selectors: a later one must not overwrite the user choice, and an
		// empty one must not count as done.
		hydrateReminderTypesFromMembers(members) {
			if (this.#isReminderTypesHydrated || !this.#isTemplateMode() || !main_core.Type.isArrayFilled(members)) {
				return;
			}
			Object.keys(this.#reminderSelectorByRole).forEach(role => {
				const reminderType = members.find(member => member.role === role)?.reminderType;
				if (main_core.Type.isStringFilled(reminderType)) {
					this.#reminderSelectorByRole[role].setType(reminderType);
				}
			});
			this.#isReminderTypesHydrated = true;
		}

		// The wizard can be opened again on a document whose message is already stored: without reading
		// the text back the field would look empty while the invitations still carry it, and emptying
		// the field would not clear anything. Documents of a group share one message, so the first one
		// tells what is stored. Only the first data arrival fills the field: the later ones come from
		// the same load and must not overwrite what the user has typed by then.
		#hydrateDocumentMessage(storedMessage) {
			if (this.#isDocumentMessageHydrated) {
				return;
			}
			this.#isDocumentMessageHydrated = true;
			this.#storedDocumentMessage = storedMessage ?? '';
			if (!main_core.Type.isNull(this.#documentMessageInput)) {
				this.#fillFieldWithStoredDocumentMessage();
				this.#updateDocumentMessageCounter();
			}
		}

		// The stored text is written by a user, so it reaches the field through setValue and only after
		// the input is rendered: the value option of ui.system.input goes into the markup of the
		// textarea as it is.
		#fillFieldWithStoredDocumentMessage() {
			this.#documentMessageInput.setValue(this.#storedDocumentMessage);
		}
		#getProgressAnimateLayout() {
			const createDocumentOverlapLayout = docsCount => {
				return main_core.Tag.render`
				<div class="sign-b2e-overlay__overlap-docs">
					${Array.from({
				length: docsCount
			}).map(() => {
				return main_core.Tag.render`
							<div class="sign-b2e-overlay__overlap-doc"></div>
						`;
			})}
				</div>
			`;
			};
			return main_core.Tag.render`
			<div class="sign-b2e-overlay__animate-layout">
				${createDocumentOverlapLayout(4)}
				${createDocumentOverlapLayout(3)}
			</div>
		`;
		}
		getLayout() {
			const layout = main_core.Tag.render`
			<div class="sign-b2e-send">
				<h1 class="sign-b2e-settings__header">${main_core.Loc.getMessage('SIGN_DOCUMENT_SEND_HEADER_1')}</h1>
			</div>
		`;
			const summaryTitle = this.#isTemplateMode() ? main_core.Loc.getMessage('SIGN_DOCUMENT_SUMMARY_TEMPLATE_TITLE') : main_core.Loc.getMessage('SIGN_DOCUMENT_SUMMARY_TITLE');
			this.#itemsToHide = [];
			const summaryLayout = main_core.Tag.render`
			<div class="sign-b2e-settings__item">
				<p class="sign-b2e-settings__item_title">
					${summaryTitle}
				</p>
				${this.#documentSummary.getLayout()}
				${this.#renderLangAndDateContainer()}
			</div>
		`;
			this.#itemsToHide.push(summaryLayout);
			let usersLayout = null;
			if (!this.#isTemplateMode()) {
				usersLayout = main_core.Tag.render`
				<div class="sign-b2e-settings__item" data-testid="sign-document-send-party-employees">
					<p class="sign-b2e-settings__item_title">
						${main_core.Loc.getMessage('SIGN_DOCUMENT_SEND_SECOND_PARTY')}
					</p>
					${this.#ui.employeesTitle}
					${this.#items.employees.getLayout()}
					<div class="sign-b2e-send__config-container">
						${this.#getCommunicationsLayout('employee')}
						${this.#getReminderSelectorLayout(sign_type.MemberRole.signer)}
					</div>
					${this.#hcmLinkPartyChecker.render()}
				</div>
			`;
				this.#itemsToHide.push(usersLayout);
			}
			const itemTitleText = this.#isTemplateMode() ? main_core.Loc.getMessage('SIGN_DOCUMENT_SEND_FIRST_PARTY_TEMPLATE') : main_core.Loc.getMessage('SIGN_DOCUMENT_SEND_FIRST_PARTY');
			const representativeLayout = this.#items.representative.getLayout();
			representativeLayout.dataset.testid = 'sign-document-send-party-representative';
			const companyLayout = main_core.Tag.render`
			<div class="sign-b2e-settings__item" data-testid="sign-document-send-party-company">
				<p class="sign-b2e-settings__item_title">
					${itemTitleText}
				</p>
				<div class="sign-b2e-send__company-items">
					<div class="sign-b2e-send__company-items_flex">
						<p class="sign-b2e-send__company-items_item-title">
							${main_core.Loc.getMessage('SIGN_SEND_SIGNING_COMPANY')}
						</p>
						<span class="sign-b2e-send__company-items_shrunk"></span>
						<p class="sign-b2e-send__company-items_item-title">
							${main_core.Loc.getMessage('SIGN_SEND_SIGNING_REPRESENTATIVE')}
						</p>
					</div>
					<div class="sign-b2e-send__company-items_flex">
						${this.#items.company.getLayout()}
						<span class="sign-b2e-send__company-items_shrunk sign-b2e-send__party-item-separator">
							&#43;
						</span>
						${representativeLayout}
					</div>
				</div>
				<div class="sign-b2e-send__config-container">
					${this.#getCommunicationsLayout('company')}
					${this.#getReminderSelectorLayout(sign_type.MemberRole.assignee)}
				</div>
			</div>
		`;
			this.#itemsToHide.push(companyLayout);
			main_core.Dom.append(summaryLayout, layout);
			const reviewerHeaderText = this.#isTemplateMode() ? main_core.Loc.getMessage('SIGN_SEND_SIGNING_VALIDATION_HEAD_REVIEWER_TEMPLATE') : main_core.Loc.getMessage('SIGN_SEND_SIGNING_VALIDATION_HEAD_REVIEWER');
			const validationTitles = {
				[sign_type.MemberRole.editor]: {
					header: main_core.Loc.getMessage('SIGN_SEND_SIGNING_VALIDATION_HEAD_EDITOR'),
					hint: main_core.Loc.getMessage('SIGN_SEND_SIGNING_VALIDATION_TITLE_EDITOR')
				}
			};
			this.#partiesData.validation.forEach(({
				role
			}) => {
				if (role === sign_type.MemberRole.reviewer) {
					return;
				}
				const roleBlockLayout = this.#items[role].getLayout();
				if (!roleBlockLayout) {
					return;
				}
				const {
					hint,
					header
				} = validationTitles[role];
				const validationLayout = this.#getPartyLayout(header, hint, roleBlockLayout, `sign-document-send-party-${role}`);
				this.#itemsToHide.push(validationLayout);
				main_core.Dom.append(validationLayout, layout);
			});
			if (this.#items.reviewers.getPreselectedUserData().length > 0) {
				const reviewerListLayout = main_core.Tag.render`
				<div class="sign-b2e-document-send-reviewers">
					${this.#items.reviewers.getLayout()}
				</div>
			`;
				const reviewersLayout = this.#getPartyLayout(reviewerHeaderText, main_core.Loc.getMessage('SIGN_SEND_SIGNING_VALIDATION_TITLE_REVIEWER_MSGVER_1'), reviewerListLayout, 'sign-document-send-party-reviewers');
				this.#itemsToHide.push(reviewersLayout);
				main_core.Dom.append(reviewersLayout, layout);
			}
			main_core.Dom.append(companyLayout, layout);
			if (!main_core.Type.isNull(usersLayout)) {
				main_core.Dom.append(usersLayout, layout);
			}
			const documentMessageLayout = this.#getDocumentMessageLayout();
			if (!main_core.Type.isNull(documentMessageLayout)) {
				main_core.Dom.append(documentMessageLayout, layout);
			}
			this.prepareProgressOverlay();
			sign_v2_helper.Hint.create(layout);
			return layout;
		}
		prepareProgressOverlay() {
			if (!main_core.Type.isElementNode(this.#progressOverlay)) {
				this.#progressContainer = main_core.Tag.render`<div class="send-b2e-progress-container"></div>`;
				this.#progress.renderTo(this.#progressContainer);
				this.#progressOverlay = this.#isTemplateMode() ? this.#getTemplateProgressOverlay() : this.#getProgressOverlay();
				main_core.Dom.style(this.#progressOverlay, 'display', 'none');
				this.emit('appendOverlay', {
					overlay: this.#progressOverlay
				});
			}
			if (this.#hasRestoredOperation) {
				this.#showRestoredOperation();
			}
		}
		#getPartyLayout(header, hint, layout, testId) {
			return main_core.Tag.render`
			<div class="sign-b2e-settings__item" data-testid="${testId}">
				<p class="sign-b2e-settings__item_title">
					${header}
				</p>
				<div class="sign-b2e-send__party_item">
					<p class="sign-b2e-send__company-items_item-title">
						${hint}
					</p>
					${layout}
					${this.#getCommunicationsLayout('validation')}
				</div>
			</div>
		`;
		}
		#getDocumentMessageLayout() {
			if (!this.#isDocumentMessageAvailable()) {
				return null;
			}
			const isInputCreatedHere = main_core.Type.isNull(this.#documentMessageInput);
			this.#documentMessageInput ??= new ui_system_input.Input({
				rowsQuantity: documentMessageRowsQuantity,
				resize: 'vertical',
				placeholder: main_core.Loc.getMessage('SIGN_DOCUMENT_SEND_MESSAGE_PLACEHOLDER'),
				ariaLabel: main_core.Loc.getMessage('SIGN_DOCUMENT_SEND_MESSAGE_TITLE'),
				onInput: () => this.#onDocumentMessageInput()
			});
			this.#documentMessageCounter ??= main_core.Tag.render`
			<div
				id="${this.#documentMessageCounterId}"
				class="sign-b2e-send__message_counter"
				data-testid="sign-document-send-message-counter"
			></div>
		`;
			const messageInputLayout = this.#documentMessageInput.render();
			if (isInputCreatedHere) {
				this.#fillFieldWithStoredDocumentMessage();
			}
			this.#updateDocumentMessageCounter();
			// the counter and the length error describe the field; ui.system.input has no option for that
			// and gives its error node no id, so the ids are set here, on the empty node: a live region
			// announces only the changes that happen after it is already in the DOM
			main_core.Dom.attr(messageInputLayout.querySelector('.ui-system-input-label.--error'), {
				id: this.#documentMessageErrorId,
				role: 'alert'
			});
			this.#documentMessageField ??= messageInputLayout.querySelector('textarea');
			main_core.Dom.attr(this.#documentMessageField, {
				'aria-describedby': `${this.#documentMessageCounterId} ${this.#documentMessageErrorId}`
			});
			const messageLayout = main_core.Tag.render`
			<div class="sign-b2e-settings__item" data-testid="sign-document-send-message">
				<p class="sign-b2e-settings__item_title">
					${main_core.Loc.getMessage('SIGN_DOCUMENT_SEND_MESSAGE_TITLE')}
				</p>
				<div class="sign-b2e-send__message">
					${messageInputLayout}
					${this.#documentMessageCounter}
				</div>
			</div>
		`;
			this.#itemsToHide.push(messageLayout);
			return messageLayout;
		}
		#isDocumentMessageAvailable() {
			// only the invitation of a company-initiated document carries the sender message
			return sign_featureStorage.FeatureStorage.isDocumentMessageEnabled() && !this.#isTemplateMode() && this.#initiatedByType === sign_type.DocumentInitiated.company;
		}
		#onDocumentMessageInput() {
			const isValid = this.#getDocumentMessageLength() <= documentMessageMaxLength;
			const isValidityChanged = isValid !== this.#isDocumentMessageValid;
			this.#isDocumentMessageValid = isValid;
			this.#updateDocumentMessageCounter();
			if (!isValidityChanged) {
				return;
			}
			this.#documentMessageInput.setError(isValid ? '' : main_core.Loc.getMessage('SIGN_DOCUMENT_SEND_MESSAGE_LENGTH_ERROR', {
				'#MAX_LENGTH#': documentMessageMaxLength
			}));
			main_core.Dom.attr(this.#documentMessageField, 'aria-invalid', isValid ? null : 'true');
			this.#setCompletionBlocker(CompletionBlocker.documentMessage, !isValid);
		}
		#updateDocumentMessageCounter() {
			// the counter shows the length the limit is checked against, so it never reports an error
			// on a message the server accepts
			const length = this.#getDocumentMessageLength();
			this.#documentMessageCounter.textContent = `${length}/${documentMessageMaxLength}`;
			main_core.Dom.toggleClass(this.#documentMessageCounter, '--error', !this.#isDocumentMessageValid);
		}
		#getDocumentMessage() {
			return this.#documentMessageInput?.getValue().trim() ?? '';
		}
		#getDocumentMessageLength() {
			// counted in characters of the trimmed value, exactly what is sent to the server
			return [...this.#getDocumentMessage()].length;
		}
		#renderLangAndDateContainer() {
			const showSignUntil = !main_core.Type.isNull(this.#dateTimeLimitSelector);
			const dateSignUntilLayout = showSignUntil ? this.#renderDateSignUntilSelectorLayout() : null;
			const goskeySignUntilNotice = showSignUntil && this.#provider?.code === sign_type.ProviderCode.goskey ? this.#renderGoskeyAlertForSignUntilSelector() : null;
			return main_core.Tag.render`
			<div class="sign-b2e-send__lang-dt-container">
				${this.#renderLangSelectorLayout()}
				${dateSignUntilLayout}
				${goskeySignUntilNotice}
			</div>
		`;
		}
		#renderLangSelectorLayout() {
			return main_core.Tag.render`
			<div class="sign-b2e-send__lang-selector">
				${this.#langSelector.getLayout()}
				<span
					data-hint="${main_core.Loc.getMessage('SIGN_DOCUMENT_SEND_LANG_SELECTOR_HINT')}"
				></span>
			</div>
		`;
		}
		#renderDateSignUntilSelectorLayout() {
			return main_core.Tag.render`
			<div class="sign-b2e-send__datetime-limit-selector">
				${this.#dateTimeLimitSelector.getLayout()}
				<span
					data-hint="${main_core.Loc.getMessage('SIGN_DOCUMENT_SEND_DATETIME_LIMIT_SELECTOR_HINT')}"
				></span>
			</div>
		`;
		}
		#renderGoskeyAlertForSignUntilSelector() {
			return main_core.Tag.render`
			<p class="sign-wizard__notice">
				${main_core.Loc.getMessage('SIGN_DOCUMENT_SEND_DATETIME_LIMIT_SELECTOR_GOSKEY_ALERT')}
			</p>
		`;
		}
		#getProgressOverlay() {
			const closeDescriptionText = main_core.Loc.getMessage('SIGN_SEND_CLOSE_DESCRIPTION');
			return main_core.Tag.render`
			<div class="send-b2e-overlay">
				<div class="sign-b2e-overlay-content">
					${this.#getProgressAnimateLayout()}
					<div class="sign-b2e-overlay-progress-title">
						${main_core.Loc.getMessage('SIGN_SEND_PROGRESS_TITLE')}
					</div>
					<div class="sign-b2e-overlay-close-description">
						${closeDescriptionText}
					</div>
					<div>
						${this.#getCloseBtn()}
					</div>
				</div>
				${this.#progressContainer}
			</div>
		`;
		}
		#getTemplateProgressOverlay() {
			const templateTitle = this.#isExistingTemplate ? main_core.Loc.getMessage('SIGN_SETTINGS_TEMPLATE_CHANGED') : main_core.Loc.getMessage('SIGN_SETTINGS_TEMPLATE_CREATED');
			return main_core.Tag.render`
			<div class="sign-b2e-template-status">
				<div class="sign-b2e-template-status-inner">
					<div class="sign-b2e-template-status-img"></div>
					<div class="sign-b2e-template-status-title">${templateTitle}</div>
					<div class="sign-b2e-template-status-info">${main_core.Loc.getMessage('SIGN_SETTINGS_TEMPLATE_CREATED_INFO')}</div>
					${this.#getAllTemplatesBtn()}
					</div>
			 </div>
		`;
		}
		setExistingTemplate() {
			this.#isExistingTemplate = true;
		}
		#getCloseBtn() {
			return main_core.Tag.render`
			<button
				class="ui-btn ui-btn-light-border ui-btn-round"
				onclick="${() => this.emit('close')}">
				${main_core.Loc.getMessage('SIGN_SEND_CLOSE_BTN')}
			</button>
		`;
		}
		#getAllTemplatesBtn() {
			if (this.#isOpenedFromRobot) {
				return null;
			}
			return main_core.Tag.render`
			<button class="ui-btn ui-btn-light-border ui-btn-round" onclick="BX.SidePanel.Instance.close();">
				${main_core.Loc.getMessage('SIGN_SETTINGS_TEMPLATES_LIST')}
			</button>
		`;
		}
		resetUserPartyPopup() {
			this.#items.employees.resetUserPartyPopup();
			this.#items.reviewers.resetUserPartyPopup();
			return this;
		}
		setProvider(provider) {
			this.#provider = provider;
			return this;
		}
		setPartiesData(parties) {
			this.#partiesData = parties;
			if (main_core.Type.isNumber(parties?.company?.entityId)) {
				this.#items.company.setItemData({
					entityId: parties?.company?.entityId,
					entityType: parties?.company?.entityType
				});
			}
			if (main_core.Type.isNumber(parties?.representative?.entityId)) {
				this.#items.representative.setItemData({
					entityId: parties?.representative?.entityId,
					entityType: parties?.representative?.entityType
				});
			}
			void this.#items.employees.setUserIds((parties?.employees ?? []).map(employee => {
				return {
					entityId: employee.entityId,
					entityType: employee.entityType
				};
			}));
			if (main_core.Type.isArrayFilled(parties?.validation)) {
				const reviewerIdList = [];
				parties.validation.forEach(party => {
					const {
						entityId,
						entityType,
						role
					} = party;
					if (role === sign_type.MemberRole.reviewer) {
						reviewerIdList.push({
							entityId,
							entityType
						});
						return;
					}
					this.#items[role].setItemData({
						entityId,
						entityType
					});
				});
				if (reviewerIdList.length > 0) {
					this.#items.reviewers.setUserIds(reviewerIdList);
				}
			}
			this.#refreshView();
			return this;
		}

		/**
		 * The composition of the members changed under an open send step - somebody was removed from the
		 * document while the step was on the screen. The list of the employees is built out of what the
		 * server answers, so asking it again is enough whichever way the member was picked.
		 *
		 * Unlike setPartiesData(), an empty selection is a valid state here: it has to clear the list
		 * instead of leaving it as it was.
		 */
		async refreshEmployees(employees) {
			this.#partiesData = {
				...this.#partiesData,
				employees
			};
			await this.#items.employees.setUserIds(employees);
			this.#refreshView();
		}
		async sendForSign() {
			const api = new sign_v2_api.Api();
			try {
				this.emit('disableBack');
				await this.#saveReminderTypesForRoles();
				if (this.#dateTimeLimitSelector) {
					await this.#dateTimeLimitSelector.saveSelectedDateForUids();
				}

				// the message must be stored before configure, otherwise invitations are sent without it
				await this.#saveDocumentMessage(api);
				let restoredResponse = await this.#restorePromise;
				if (this.#restoreError) {
					this.#startRestore();
					restoredResponse = await this.#restorePromise;
				}
				if (this.#restoreError) {
					throw this.#restoreError;
				}
				if (restoredResponse) {
					const successful = isWizardOperationSuccessful(restoredResponse);
					if (successful) {
						this.#showRestoredOperation();
						return true;
					}
					return this.#handleWizardOperationResult(restoredResponse);
				}
				this.#showProgressOverlay();
				const response = await runWizardOrLegacy(this.#wizardOperation, this.#getWizardOperationInput(), () => this.#runLegacyConfigure(api));
				if (response) {
					const result = await this.#wizardOperation.waitForCompletion(response, value => this.#progress.update(getWizardOperationProgress(value)));
					return this.#handleWizardOperationResult(result);
				}
				return true;
			} catch (ex) {
				console.error(ex);
				if (hasWizardErrorCode(ex, 'SIGN_WIZARD_COMPOSITION_CHANGED')) {
					this.emit('compositionChanged');
				}
				this.#hideProgressOverlay();
				this.emit('enableBack');
				return false;
			}
		}
		#handleWizardOperationResult(response) {
			if (isWizardOperationSuccessful(response)) {
				return true;
			}
			const shouldNotify = this.#failedOperationRequestId !== response.requestId;
			this.#failedOperationRequestId = response.requestId;
			this.#hasRestoredOperation = false;
			this.#setCompletionBlocker(CompletionBlocker.operationFailure, true);
			if (main_core.Type.isElementNode(this.#progressOverlay)) {
				this.#hideProgressOverlay();
			}
			this.emit('enableBack');
			if (shouldNotify) {
				window.top.BX.UI.Notification.Center.notify({
					content: main_core.Loc.getMessage('SIGN_JS_V2_API_ERROR_COMMON')
				});
			}
			return false;
		}
		setRecipientComposition(selection) {
			this.#recipientSelection = selection === null ? null : {
				...selection,
				signers: selection.signers.map(item => ({
					...item
				})),
				recipients: selection.recipients.map(item => ({
					...item
				})),
				deliveryMethods: [...selection.deliveryMethods]
			};
		}
		cancelWizardOperation() {
			this.#restoreGeneration += 1;
			const disposeOperation = this.#wizardOperation.dispose;
			disposeOperation.call(this.#wizardOperation);
		}
		#startRestore() {
			this.#restoreGeneration += 1;
			this.#restoreError = null;
			this.#hasRestoredOperation = false;
			this.#failedOperationRequestId = null;
			if (this.#completionBlockers.has(CompletionBlocker.operationFailure)) {
				this.#setCompletionBlocker(CompletionBlocker.operationFailure, false);
			}
			this.#restorePromise = this.#restoreWizardOperation([...this.#restoreDocumentIds], this.#restoreGeneration);
		}
		async #restoreWizardOperation(documentIds, generation) {
			if (!sign_featureStorage.FeatureStorage.isHandOutWizardEnabled() || !main_core.Type.isFunction(this.#wizardOperation.restore)) {
				return null;
			}
			try {
				const response = await this.#wizardOperation.restore(documentIds);
				if (generation !== this.#restoreGeneration) {
					return null;
				}
				if (response) {
					this.#hasRestoredOperation = true;
					this.#showRestoredOperation();
					const result = await this.#wizardOperation.waitForCompletion(response, value => this.#progress.update(getWizardOperationProgress(value)), () => generation === this.#restoreGeneration);
					if (generation !== this.#restoreGeneration) {
						return null;
					}
					this.#handleWizardOperationResult(result);
					return result;
				}
				return null;
			} catch (error) {
				if (generation !== this.#restoreGeneration) {
					return null;
				}
				this.#restoreError = error;
				console.error(error);
				return null;
			}
		}
		#showRestoredOperation() {
			if (!main_core.Type.isElementNode(this.#progressOverlay)) {
				return;
			}
			this.emit('disableBack');
			this.#showProgressOverlay(false);
		}
		#getWizardOperationInput() {
			return {
				documentIds: this.#getDocumentIds(),
				signers: this.#recipientSelection?.signers ?? [],
				recipients: this.#recipientSelection?.recipients ?? [],
				excludeRejected: this.#recipientSelection?.excludeRejected ?? false,
				includeExcluded: this.#recipientSelection?.includeExcluded ?? false,
				enabled: this.#recipientSelection?.enabled === true,
				deliveryMethods: this.#recipientSelection?.deliveryMethods ?? []
			};
		}
		async #runLegacyConfigure(api) {
			if (this.#isTemplateMode()) {
				const documentTemplateId = this.documentData.values().next().value.templateUid;
				const {
					template: {
						id: templateId
					}
				} = await api.template.completeTemplate(documentTemplateId, this.#templateFolderId);
				this.emit('onTemplateComplete', {
					templateId,
					templateUid: documentTemplateId
				});
				return;
			}
			if (this.#isGroupDocuments()) {
				const groupId = this.#getGroupIdFromGroup();
				const configureDocumentGroupPromise = api.configureDocumentGroup(groupId);
				const groupCheckFillAndStartProgressPromise = this.#groupCheckFillAndStartProgress(groupId);
				await Promise.all([configureDocumentGroupPromise, groupCheckFillAndStartProgressPromise]);
				return;
			}
			for (const [uid] of this.documentData) {
				const configureDocumentPromise = api.configureDocument(uid);
				const checkFillAndStartProgressPromise = this.#checkFillAndStartProgress(uid);

				// eslint-disable-next-line no-await-in-loop
				await Promise.all([configureDocumentPromise, checkFillAndStartProgressPromise]);
			}
		}
		async #saveDocumentMessage(api) {
			if (!this.#isDocumentMessageAvailable()) {
				return;
			}
			const message = this.#getDocumentMessage();
			// only a difference from the text the document carries is written: an emptied field clears
			// the stored text, and a field left as it was loaded costs no request
			if (message === this.#storedDocumentMessage) {
				return;
			}
			const messageToStore = message === '' ? null : message;
			if (this.#isGroupDocuments()) {
				await api.modifyInviteMessageForDocuments(this.#getDocumentIds(), messageToStore);
			} else {
				await api.modifyInviteMessage(this.#getFirstDocumentUidFromGroup(), messageToStore);
			}
			this.#storedDocumentMessage = message;
		}
		#getDocumentIds() {
			return [...this.documentData.values()].map(data => data.id);
		}
		deleteDocument(uid) {
			this.#documentSummary.deleteItem(uid);
		}
		setDocumentsBlock(documents) {
			const documentsObject = Object.fromEntries(documents);
			this.#documentSummary.setItems(documentsObject);
		}
		async #checkFillAndStartProgress(uid) {
			const api = new sign_v2_api.Api();
			let completed = false;
			while (!completed) {
				// eslint-disable-next-line no-await-in-loop
				const result = await api.getDocumentFillAndStartProgress(uid);
				completed = result.completed;
				this.#progress.update(Math.round(result.progress));
				// eslint-disable-next-line no-await-in-loop
				await this.#sleep(1000);
			}
		}
		async #groupCheckFillAndStartProgress(groupId) {
			const api = new sign_v2_api.Api();
			let completed = false;
			while (!completed) {
				// eslint-disable-next-line no-await-in-loop
				const result = await api.getDocumentGroupFillAndStartProgress(groupId);
				completed = result.completed;
				this.#progress.update(Math.round(result.progress));
				// eslint-disable-next-line no-await-in-loop
				await this.#sleep(2000);
			}
		}
		isDateTimeLimitSelectorValid() {
			return this.#dateTimeLimitSelector ? this.#dateTimeLimitSelector.isValid() : true;
		}
		refreshDateSignUntilBlocker() {
			this.#setCompletionBlocker(CompletionBlocker.dateSignUntil, !this.isDateTimeLimitSelectorValid());
		}
		#sleep(ms) {
			return new Promise(resolve => {
				setTimeout(resolve, ms);
			});
		}
		#refreshView() {
			this.#ui.employeesTitle.innerText = main_core.Loc.getMessage('SIGN_SEND_SIGNING_EMPLOYEES', {
				'#CNT#': this.#partiesData?.employees?.length ?? 0
			});
		}
		#getCommunicationsLayout(communicationChannelId) {
			return main_core.Tag.render`
			<div class="sign-b2e-send__communications">
				<span class="sign-b2e-send__communications_title">
					${main_core.Loc.getMessage('SIGN_DOCUMENT_SEND_COMMUNICATION_TITLE_MSGVER_1')}
				</span>
				<div class="sign-b2e-send__communications_communication-type">
					<span class="sign-b2e-send__communications_communication-type-text">
						${main_core.Loc.getMessage('SIGN_DOCUMENT_SEND_COMMUNICATION_CHANEL_IDLE')}
					</span>
					<span
						data-hint="${main_core.Loc.getMessage('SIGN_DOCUMENT_SEND_COMMUNICATION_CHANEL_HINT')}"
					></span>
				</div>
			</div>
		`;
		}
		#showProgressOverlay(resetProgress = true) {
			if (resetProgress) {
				this.#progress.update(0);
			}
			this.emit('hidePreview');
			this.#itemsToHide.forEach(item => main_core.Dom.hide(item));
			main_core.Dom.style(this.#progressOverlay, 'display', 'flex');
			this.emit('showOverlay');
		}
		#hideProgressOverlay() {
			this.#itemsToHide.forEach(item => main_core.Dom.show(item));
			this.emit('hideOverlay');
			main_core.Dom.style(this.#progressOverlay, 'display', 'none');
			this.emit('showPreview');
		}
		#getReminderSelectorLayout(role) {
			return main_core.Tag.render`
			<div class="sign-b2e-send__reminder-selector">
				${this.#getOrCreateReminderSelectorForRole(role).getLayout()}
				<span
					data-hint="${main_core.Loc.getMessage('SIGN_DOCUMENT_SEND_REMINDER_TYPE_SELECTOR_HINT')}"
				></span>
			</div>
		`;
		}
		#getOrCreateReminderSelectorForRole(role) {
			this.#reminderSelectorByRole[role] ??= new sign_v2_b2e_reminderSelector.ReminderSelector(ReminderSelectorOptionsByRole[role] ?? {});
			return this.#reminderSelectorByRole[role];
		}
		#saveReminderTypesForRoles() {
			const uid = this.#getFirstDocumentUidFromGroup();
			const promises = Object.entries(this.#reminderSelectorByRole).map(([role, selector]) => selector.save(uid, role));
			return Promise.all(promises);
		}
		#getFirstDocumentUidFromGroup() {
			return this.documentData.keys().next().value;
		}
		#isTemplateMode() {
			return sign_v2_signSettings.isTemplateMode(this.#documentMode);
		}
		#isGroupDocuments() {
			return this.documentData.size > 1;
		}
		#getGroupIdFromGroup() {
			return this.documentData.values().next().value.groupId;
		}
		#onHcmLinkCheckerUpdateValidation(event) {
			const isValid = event?.data ?? false;
			this.#setCompletionBlocker(CompletionBlocker.hcmLink, !isValid);
		}
		#setCompletionBlocker(reason, isBlocked) {
			if (isBlocked) {
				this.#completionBlockers.add(reason);
			} else {
				this.#completionBlockers.delete(reason);
			}
			this.emit(this.#completionBlockers.size === 0 ? 'enableComplete' : 'disableComplete');
		}
	}

	exports.DocumentSend = DocumentSend;
	exports.WizardOperation = WizardOperation;
	exports.getWizardOperationProgress = getWizardOperationProgress;
	exports.isWizardOperationSuccessful = isWizardOperationSuccessful;
	exports.runWizardOrLegacy = runWizardOrLegacy;

})(this.BX.Sign.V2.B2e = this.BX.Sign.V2.B2e || {}, BX, BX.Event, BX.Main, BX.Sign.V2, BX.Sign.V2.B2e, BX.Sign.V2.B2e, BX.Sign, BX, BX.UI.EntitySelector, BX.Sign.V2, BX.Sign.V2, BX.Sign.V2, BX.Sign.V2, BX.Sign.V2, BX.UI, BX.UI.System.Input, BX.Sign, BX.Sign.V2.B2e);
//# sourceMappingURL=document-send.bundle.js.map
