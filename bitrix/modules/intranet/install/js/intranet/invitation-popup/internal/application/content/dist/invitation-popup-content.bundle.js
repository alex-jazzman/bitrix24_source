/* eslint-disable */
this.BX = this.BX || {};
this.BX.Intranet = this.BX.Intranet || {};
(function (exports, main_core, ui_buttons, ui_iconSet_api_core, ui_buttons_icons, ui_iconSet_outline, ui_iconSet_solid, ui_notification, ui_system_alert, ui_system_typography, ui_hint, ui_system_input, humanresources_entitySelector, intranet_departmentControl, intranet_invitationInput, intranet_invitationMassPopup, intranet_invitationSuccessPopup, intranet_invitationRestorePopup, ui_analytics) {
	'use strict';

	const AnalyticsEvent = Object.freeze({
		CopyLink: 'copy_invitation_link',
		InviteSubmit: 'invite_submit',
		DrawerOpen: 'drawer_open'
	});

	function trackPopupAction(event, options) {
		try {
			ui_analytics.sendData({
				tool: 'Invitation',
				category: 'invitation',
				event,
				c_section: options.section,
				...(options.subSection === undefined ? {} : {
					c_sub_section: options.subSection
				})
			});
		} catch {
		}
	}

	const DEPARTMENTS_ACTION = 'intranet.v2.Invitation.getInvitationPopupDepartments';
	const LINK_COMPONENT = 'bitrix:intranet.invitation';
	const LINK_ACTION = 'getInviteLink';
	const SEND_ACTION = 'inviteWithGroupDp';
	const RESTORE_ACTION = 'restoreFiredUsers';

	function normalizeLinkCapability(data) {
		if (!main_core.Type.isPlainObject(data)) {
			throw new TypeError('Invalid invitation link response.');
		}
		const source = data;
		const link = main_core.Type.isStringFilled(source.invitationLink) ? source.invitationLink : source.link;
		return {
			available: source.available === true,
			unavailabilityReason: main_core.Type.isStringFilled(source.unavailabilityReason) ? source.unavailabilityReason : null,
			registerEnabled: source.registerEnabled === true,
			link: main_core.Type.isStringFilled(link) ? link : null
		};
	}
	function normalizeDeliveryResult(data) {
		if (!main_core.Type.isPlainObject(data)) {
			throw new TypeError('Invalid invitation response.');
		}
		const source = data;
		if (!main_core.Type.isArray(source.invitedUserIds) || !source.invitedUserIds.every(id => main_core.Type.isNumber(id) && Number.isInteger(id) && id > 0) || source.isRestoreUsersAccessAvailable !== undefined && !main_core.Type.isBoolean(source.isRestoreUsersAccessAvailable) || source.firedUserList !== undefined && (!main_core.Type.isArray(source.firedUserList) || !source.firedUserList.every(user => {
			return main_core.Type.isPlainObject(user) && main_core.Type.isString(user.login) && (source.isRestoreUsersAccessAvailable !== true || main_core.Type.isNumber(user.id) && Number.isInteger(user.id) && user.id > 0 && main_core.Type.isString(user.name));
		}))) {
			throw new TypeError('Invalid invitation response.');
		}
		return {
			status: source.invitedUserIds.length > 0 ? 'success' : 'nochange',
			invitedUserIds: source.invitedUserIds,
			firedUserList: source.firedUserList ?? [],
			isRestoreUsersAccessAvailable: source.isRestoreUsersAccessAvailable === true
		};
	}

	class InvitationService {
		async getDepartments(departmentIds) {
			const response = await main_core.ajax.runAction(DEPARTMENTS_ACTION, {
				data: {
					departmentIds
				}
			});
			return normalizeDepartmentSnapshot(response?.data);
		}
		async getLinkCapability(departmentIds, source) {
			const response = await main_core.ajax.runComponentAction(LINK_COMPONENT, LINK_ACTION, {
				mode: 'ajax',
				data: {
					departmentsId: departmentIds,
					analyticsType: 'by_link',
					source
				}
			});
			return normalizeLinkCapability(response?.data);
		}
		async sendInvitations(invitations, departmentIds, source) {
			const response = await main_core.ajax.runComponentAction(LINK_COMPONENT, SEND_ACTION, {
				mode: 'ajax',
				method: 'post',
				data: {
					invitations,
					departmentIds,
					workgroupIds: [],
					tab: 'email',
					analyticsData: {
						section: source,
						source,
						type: 'default',
						event: AnalyticsEvent.InviteSubmit
					}
				}
			});
			return normalizeDeliveryResult(response?.data);
		}
		async restoreFiredUsers(request, analyticsData) {
			const response = await main_core.ajax.runComponentAction(LINK_COMPONENT, RESTORE_ACTION, {
				mode: 'ajax',
				method: 'post',
				data: {
					...request,
					analyticsData
				}
			});
			return normalizeRestoredUserIds(response?.data);
		}
	}
	const invitationService = new InvitationService();
	function normalizeRestoredUserIds(data) {
		if (!main_core.Type.isPlainObject(data)) {
			throw new TypeError('Invalid restore users response.');
		}
		const source = data;
		if (!main_core.Type.isArray(source.restoredUserIds) || !source.restoredUserIds.every(id => {
			const isSupportedType = main_core.Type.isNumber(id) || main_core.Type.isString(id) && /^\d+$/.test(id);
			return isSupportedType && Number.isSafeInteger(Number(id)) && Number(id) > 0;
		})) {
			throw new TypeError('Invalid restore users response.');
		}
		return source.restoredUserIds.map(id => Number(id));
	}
	function normalizeDepartmentSnapshot(data) {
		if (!main_core.Type.isPlainObject(data)) {
			throw new TypeError('Invalid department response.');
		}
		const source = data;
		const rootDepartment = normalizeDepartmentItem(source.rootDepartment);
		const companyRootDepartment = normalizeDepartmentItem(source.companyRootDepartment);
		const departmentList = main_core.Type.isArray(source.departmentList) ? source.departmentList.map(item => normalizeDepartmentItem(item)).filter(item => item !== null) : [];
		return {
			rootDepartment,
			companyRootDepartment,
			departmentList
		};
	}
	function normalizeDepartmentItem(value) {
		if (!main_core.Type.isPlainObject(value)) {
			return null;
		}
		const item = value;
		const id = Number(item.id);
		const name = main_core.Type.isStringFilled(item.name) ? item.name : '';
		if (!Number.isInteger(id) || id <= 0 || !main_core.Type.isStringFilled(name)) {
			return null;
		}
		return {
			id,
			name,
			accessCode: main_core.Type.isString(item.accessCode) ? item.accessCode : ''
		};
	}

	const COMMON_ERROR_PHRASE = 'INTRANET_INVITATION_POPUP_CONTENT_ERROR_COMMON';
	function getInvitationErrorPhrase(code) {
		return code === 'delivery_unavailable' ? COMMON_ERROR_PHRASE : undefined;
	}
	function message(code) {
		return main_core.Loc.getMessage(code) ?? '';
	}
	function normalizeErrorMessage(value) {
		return main_core.Type.isStringFilled(value) ? main_core.Text.decode(main_core.util.strip_tags(value.replaceAll(/<br\s*\/?>/gi, '\n'))).trim() : '';
	}

	function detectChannel(value, isPhoneAvailable = true) {
		if (main_core.Validation.isEmail(value)) {
			return 'email';
		}
		return isPhoneAvailable && BX.PhoneNumber.getValidNumberRegex().test(value) ? 'phone' : null;
	}
	function createInvitationPayload(channel, value) {
		return channel === 'email' ? {
			EMAIL: value
		} : {
			PHONE: value
		};
	}

	const CONTACT_ERROR_PHRASES = {
		EMAIL_EXIST_ERROR: 'INTRANET_INVITE_DIALOG_INPUT_EMAIL_EXIST_ERROR',
		PHONE_EXIST_ERROR: 'INTRANET_INVITE_DIALOG_INPUT_PHONE_EXIST_ERROR',
		EMAIL_INVALID_ERROR: 'INTRANET_INVITE_DIALOG_VALIDATE_ERROR_EMAIL',
		PHONE_INVALID_ERROR: 'INTRANET_INVITE_DIALOG_VALIDATE_ERROR_PHONE'
	};
	function prepareContacts(rows, isPhoneAvailable) {
		const contacts = [];
		const errors = [];
		for (const row of rows) {
			const value = row.value.trim();
			if (value === '') {
				continue;
			}
			const channel = detectChannel(value, isPhoneAvailable);
			if (!channel) {
				errors.push({
					clientId: row.clientId,
					reason: 'invalid'
				});
				continue;
			}
			contacts.push({
				clientId: row.clientId,
				channel,
				payload: createInvitationPayload(channel, value)
			});
		}
		if (errors.length === 0 && contacts.length === 0 && rows.length > 0) {
			errors.push({
				clientId: rows[0].clientId,
				reason: 'empty'
			});
		}
		return {
			contacts: errors.length > 0 ? [] : contacts,
			errors
		};
	}
	function mapContactErrors(errors, prepared) {
		const result = [];
		for (const error of errors) {
			const phrase = CONTACT_ERROR_PHRASES[error.code ?? ''] ?? getInvitationErrorPhrase(error.code);
			const message = normalizeErrorMessage(error.message);
			const values = error.customData?.emailList ?? error.customData?.phoneList;
			const index = error.customData?.invitationIndex ?? -1;
			for (const [contactIndex, item] of prepared.entries()) {
				const value = item.payload.EMAIL ?? item.payload.PHONE;
				const matchesValue = main_core.Type.isArray(values) && main_core.Type.isString(value) && values.includes(value);
				const matchesIndex = Number.isInteger(index) && contactIndex === index;
				if (phrase && (matchesValue || matchesIndex)) {
					result.push({
						clientId: item.clientId,
						phrase
					});
				} else if (matchesIndex && main_core.Type.isStringFilled(message)) {
					result.push({
						clientId: item.clientId,
						message
					});
				}
			}
		}
		return result;
	}

	const REJECTED_ERROR_CODES = new Set(['EMAIL_EXIST_ERROR', 'PHONE_EXIST_ERROR', 'EMAIL_INVALID_ERROR', 'PHONE_INVALID_ERROR']);
	class InvitationWorkflow {
		static getDepartments(departmentIds) {
			return invitationService.getDepartments(departmentIds);
		}
		static getLinkCapability(departmentIds, source) {
			return invitationService.getLinkCapability(departmentIds, source);
		}
		static async sendInvitations(contacts, context) {
			let outcome = null;
			try {
				outcome = {
					...(await invitationService.sendInvitations(contacts.map(({
						payload
					}) => payload), context.departmentIds, context.source)),
					errors: []
				};
			} catch (error) {
				const errors = getInvitationErrors(error);
				outcome = {
					status: isRejected(errors) ? 'rejected' : 'unknown',
					invitedUserIds: [],
					firedUserList: [],
					isRestoreUsersAccessAvailable: false,
					errors
				};
			}
			return this.prepareResult(outcome, context, contacts);
		}
		static prepareResult(outcome, context, contacts = []) {
			const isFailure = outcome.status === 'rejected' || outcome.status === 'unknown';
			const contactErrors = isFailure ? mapContactErrors(outcome.errors, contacts) : [];
			const firstInvalidContact = contacts.find(contact => {
				return contactErrors.some(error => error.clientId === contact.clientId);
			});
			const globalError = isFailure && contactErrors.length === 0 ? prepareGlobalError(outcome.errors, outcome.status === 'unknown') : {
				resultPhrase: null,
				resultMessage: null
			};
			return {
				completion: {
					openingId: context.openingId,
					operationId: context.operationId,
					variant: context.variant,
					source: context.source,
					status: outcome.status,
					invitedUserIds: outcome.status === 'success' ? outcome.invitedUserIds : []
				},
				contactErrors,
				firstInvalidClientId: firstInvalidContact?.clientId ?? null,
				...globalError,
				shouldClearContacts: !isFailure && contacts.length > 0,
				shouldFinish: outcome.status === 'success',
				restore: !isFailure && outcome.firedUserList.length > 0 ? {
					userList: outcome.firedUserList,
					isRestoreUsersAccessAvailable: outcome.isRestoreUsersAccessAvailable,
					departmentIds: context.departmentIds,
					workgroupIds: []
				} : null
			};
		}
		static restoreFiredUsers(request, analyticsData) {
			return invitationService.restoreFiredUsers(request, analyticsData);
		}
		static trackAction(event, options) {
			trackPopupAction(event, options);
		}
	}
	function prepareGlobalError(errors, isUnknown) {
		for (const {
			code,
			message
		} of errors) {
			const phrase = getInvitationErrorPhrase(code);
			if (phrase) {
				return {
					resultPhrase: phrase,
					resultMessage: null
				};
			}
			const text = normalizeErrorMessage(message);
			if (text !== '') {
				return {
					resultPhrase: null,
					resultMessage: text
				};
			}
		}
		return {
			resultPhrase: isUnknown ? 'INTRANET_INVITATION_POPUP_CONTENT_SEND_UNKNOWN' : COMMON_ERROR_PHRASE,
			resultMessage: null
		};
	}
	function isRejected(errors) {
		return errors.length > 0 && errors.every(({
			code
		}) => main_core.Type.isString(code) && REJECTED_ERROR_CODES.has(code));
	}
	function getInvitationErrors(error) {
		if (!main_core.Type.isPlainObject(error)) {
			return [];
		}
		const source = error;
		if (!main_core.Type.isArray(source.errors)) {
			return [];
		}
		return source.errors.map(item => normalizeInvitationError(item)).filter(item => item !== null);
	}
	function normalizeInvitationError(value) {
		if (!main_core.Type.isPlainObject(value)) {
			return null;
		}
		const source = value;
		const customData = main_core.Type.isPlainObject(source.customData) ? normalizeInvitationErrorCustomData(source.customData) : undefined;
		return {
			code: main_core.Type.isString(source.code) ? source.code : undefined,
			message: main_core.Type.isString(source.message) ? source.message : undefined,
			customData
		};
	}
	function normalizeInvitationErrorCustomData(source) {
		return {
			emailList: normalizeStringList(source.emailList),
			phoneList: normalizeStringList(source.phoneList),
			invitationIndex: main_core.Type.isNumber(source.invitationIndex) && Number.isInteger(source.invitationIndex) ? source.invitationIndex : undefined
		};
	}
	function normalizeStringList(value) {
		return main_core.Type.isArray(value) && value.every(item => main_core.Type.isString(item)) ? value : undefined;
	}

	const SLIDER_PATH = '/bitrix/services/main/ajax.php';
	function openFullInvitationSlider(popup, restoreFocus, configuredUrl, departmentIds = [], source = 'headerPopup') {
		const sidePanel = BX?.SidePanel?.Instance;
		if (!main_core.Type.isFunction(sidePanel?.open)) {
			return false;
		}
		const link = getCanonicalSliderUrl(departmentIds, configuredUrl, source);
		const isOpened = sidePanel.open(link, {
			cacheable: false,
			allowChangeHistory: false,
			width: 1100,
			focusTrap: {
				restoreFocus
			}
		}) === true;
		if (isOpened) {
			popup.close('slider');
		}
		return isOpened;
	}
	function getCanonicalSliderUrl(departmentIds, configuredUrl, source) {
		const url = new main_core.Uri(main_core.Type.isStringFilled(configuredUrl) ? configuredUrl : SLIDER_PATH);
		url.removeQueryParam('action', 'c', 'mode', 'analyticsLabel[source]', 'SITE_ID', 'departments[]', 'departments');
		url.setQueryParams({
			action: 'getSliderContent',
			c: 'bitrix:intranet.invitation',
			mode: 'ajax',
			'analyticsLabel[source]': source
		});
		const siteId = main_core.Loc.getMessage('SITE_ID');
		if (main_core.Type.isStringFilled(siteId)) {
			url.setQueryParam('SITE_ID', siteId);
		}
		const selectedDepartmentIds = departmentIds.map(id => Number(id)).filter(id => Number.isInteger(id) && id > 0);
		const departmentsQuery = selectedDepartmentIds.map(id => `departments[]=${encodeURIComponent(String(id))}`).join('&');
		if (!main_core.Type.isStringFilled(departmentsQuery)) {
			return url.toString();
		}
		const [baseUrl, fragment = ''] = url.toString().split('#');
		const separator = url.getQuery() === '' ? '?' : '&';
		const hash = fragment === '' ? '' : `#${fragment}`;
		return `${baseUrl}${separator}${departmentsQuery}${hash}`;
	}

	async function copyText(value) {
		if (navigator.clipboard?.writeText) {
			const writeText = navigator.clipboard.writeText.bind(navigator.clipboard);
			await new Promise((resolve, reject) => {
				setTimeout(() => {
					try {
						writeText(value).then(resolve).catch(reject);
					} catch (error) {
						reject(error);
					}
				}, 0);
			});
			return;
		}
		if (BX?.clipboard?.copy?.(value) !== true) {
			throw new Error('Clipboard copy failed.');
		}
	}

	class PopupInput {
		#value = '';
		#ariaLabel = '';
		#placeholder = '';
		#readonly = false;
		#dataTestId = '';
		#onInput = null;
		#root = null;
		#inputControl = null;
		#inputId = `intranet-invitation-popup-input-${main_core.Text.getRandom(8)}`;
		#errorId = `intranet-invitation-popup-input-error-${main_core.Text.getRandom(8)}`;
		constructor(options = {}) {
			this.#value = options.value ?? '';
			this.#ariaLabel = options.ariaLabel ?? '';
			this.#placeholder = options.placeholder ?? '';
			this.#readonly = options.readonly === true;
			this.#dataTestId = options.dataTestId ?? '';
			this.#onInput = options.onInput ?? null;
		}
		render() {
			this.#inputControl = new ui_system_input.Input({
				value: this.#value,
				ariaLabel: this.#ariaLabel,
				placeholder: this.#placeholder,
				readonly: this.#readonly,
				size: ui_system_input.InputSize.Lg,
				design: ui_system_input.InputDesign.Grey,
				stretched: true,
				dataTestId: this.#dataTestId,
				inputId: this.#inputId,
				errorId: this.#errorId,
				ariaDescribedBy: this.#errorId,
				onInput: () => {
					this.#value = this.#inputControl?.getValue() ?? '';
					this.#onInput?.();
				}
			});
			const input = this.#inputControl.render();
			const root = main_core.Tag.render`
			<div class="intranet-invitation-popup-content__input-wrapper">
				${input}
			</div>
		`;
			this.#root = root;
			return root;
		}
		getValue() {
			return this.#inputControl?.getValue() ?? this.#value;
		}
		setValue(value) {
			this.#value = value;
			this.#inputControl?.setValue(value);
		}
		focus() {
			this.#inputControl?.focus();
		}
		setError(value) {
			const hasError = main_core.Type.isStringFilled(value);
			this.#inputControl?.setError(value);
			if (this.#root) {
				main_core.Dom.toggleClass(this.#root, '--error', hasError);
			}
		}
		setDesign(value) {
			this.#inputControl?.setDesign(value);
		}
	}

	const HEADER_IMAGES_PATH = '/bitrix/js/intranet/invitation-popup/internal/application/content/src/images';
	const MAX_CONTACT_ROWS = 5;
	const HEADER_ASSETS = {
		link: {
			src: `${HEADER_IMAGES_PATH}/header-link.webp`,
			srcSet: `${HEADER_IMAGES_PATH}/header-link.webp 1x, ${HEADER_IMAGES_PATH}/header-link@2x.webp 2x`,
			width: 100,
			height: 80
		},
		contact: {
			src: `${HEADER_IMAGES_PATH}/header-contact.webp`,
			srcSet: `${HEADER_IMAGES_PATH}/header-contact.webp 1x, ${HEADER_IMAGES_PATH}/header-contact@2x.webp 2x`,
			width: 96,
			height: 96
		}
	};
	class InvitationPopupApplication {
		#popup;
		#options;
		#shell;
		#root = null;
		#body = null;
		#departmentSlot = null;
		#departmentControl = null;
		#departmentHintPopup = null;
		#departmentHintKeydownHandler = event => {
			if (event.key === 'Escape') {
				event.preventDefault();
				event.stopPropagation();
				this.#departmentHint.hide();
			}
		};
		#departmentHintCloseHandler = () => {
			main_core.Event.unbind(window, 'keydown', this.#departmentHintKeydownHandler, true);
		};
		#departmentHint = ui_hint.Hint.createInstance({
			popupParameters: {
				events: {
					onShow: event => {
						this.#departmentHintPopup = event.getTarget();
						main_core.Event.bind(window, 'keydown', this.#departmentHintKeydownHandler, true);
					},
					onPopupClose: this.#departmentHintCloseHandler,
					onPopupDestroy: this.#departmentHintCloseHandler
				}
			}
		});
		#rows = [];
		#submitButton = null;
		#addContactButton = null;
		#linkInput = null;
		#copyButton = null;
		#linkStatus = null;
		#isSubmitting = false;
		#isCopying = false;
		#isLinkLoading = false;
		#activeVariant = null;
		#activeBodyState = null;
		#linkRequestId = 0;
		#linkVersion = 0;
		#copyAttemptId = 0;
		#destroyed = false;
		#departmentChangeHandler = () => {
			if (!this.#destroyed && this.#activeVariant === 'link') {
				void this.#refreshLinkForCurrentDepartments();
			}
		};
		constructor(options) {
			this.#popup = options.popup;
			this.#options = options.options;
			this.#shell = options.shell;
		}
		render() {
			if (this.#destroyed) {
				return;
			}
			void this.#prepareAndReveal();
		}
		destroy() {
			if (this.#destroyed) {
				return;
			}
			this.#destroyed = true;
			this.#departmentHint.hide();
			this.#departmentHintCloseHandler();
			this.#departmentHintPopup?.destroy();
			this.#departmentHintPopup = null;
			this.#destroyDepartmentControl();
			this.#rows = [];
			this.#submitButton = null;
			this.#addContactButton = null;
			this.#linkInput = null;
			this.#copyButton = null;
			this.#linkStatus = null;
			this.#body = null;
			this.#departmentSlot = null;
			this.#activeVariant = null;
			this.#activeBodyState = null;
			if (main_core.Type.isDomNode(this.#root)) {
				main_core.Dom.remove(this.#root);
			}
			this.#root = null;
		}
		#isStopped() {
			return this.#destroyed || this.#popup.isClosed();
		}
		#destroyDepartmentControl() {
			if (this.#departmentControl === null) {
				return;
			}
			this.#departmentControl.unsubscribe('onChange', this.#departmentChangeHandler);
			this.#departmentControl.destroy();
			this.#departmentControl = null;
		}
		async #prepareAndReveal() {
			let prepared = null;
			try {
				prepared = this.#options.variant === 'link' ? await this.#prepareLinkInitialView() : await this.#prepareContactInitialView();
			} catch {
				this.#destroyDepartmentControl();
				if (!this.#isStopped()) {
					this.#shell.showError();
				}
				return;
			}
			if (this.#isStopped() || prepared === null) {
				return;
			}
			this.#root = this.#createRoot(prepared.variant, prepared.asset);
			this.#setDepartmentContent(prepared.departmentContent);
			this.#setBody(prepared.body, prepared.bodyState);
			if (this.#isStopped()) {
				return;
			}
			this.#shell.setContent(this.#root);
			this.#track(AnalyticsEvent.DrawerOpen, `popup_${prepared.variant}`);
		}
		async #prepareLinkInitialView() {
			const departmentContent = await this.#prepareDepartmentContent();
			if (this.#isStopped()) {
				return null;
			}
			const capability = await InvitationWorkflow.getLinkCapability(this.#getDepartmentIds(), this.#options.source).catch(() => null);
			if (this.#isStopped()) {
				return null;
			}
			const variant = capability?.available === false && capability.unavailabilityReason === 'register_disabled' ? 'contact' : 'link';
			const assets = await this.#preloadInitialAssets(variant);
			if (this.#isStopped()) {
				return null;
			}
			if (variant === 'contact') {
				return {
					variant,
					bodyState: 'contact',
					departmentContent,
					body: this.#renderContactVariant(),
					asset: assets.header
				};
			}
			if (capability?.available && main_core.Type.isStringFilled(capability.link)) {
				return {
					variant,
					bodyState: 'link-ready',
					departmentContent,
					body: this.#renderLinkReady(capability.link),
					asset: assets.header
				};
			}
			return {
				variant,
				bodyState: 'link-error',
				departmentContent,
				body: this.#renderError(message(capability === null ? 'INTRANET_INVITATION_POPUP_CONTENT_ERROR_COMMON' : 'INTRANET_INVITATION_POPUP_CONTENT_ERROR_LINK')),
				asset: assets.header
			};
		}
		async #prepareContactInitialView() {
			const departmentContent = await this.#prepareDepartmentContent();
			if (this.#isStopped()) {
				return null;
			}
			const assets = await this.#preloadInitialAssets('contact');
			return this.#isStopped() ? null : {
				variant: 'contact',
				bodyState: 'contact',
				departmentContent,
				body: this.#renderContactVariant(),
				asset: assets.header
			};
		}
		async #prepareDepartmentContent() {
			try {
				const departments = await InvitationWorkflow.getDepartments(this.#options.departmentIds);
				if (this.#isStopped()) {
					return null;
				}
				return this.#renderDepartmentBlock(departments);
			} catch {
				this.#destroyDepartmentControl();
				return this.#isStopped() ? null : this.#renderDepartmentError();
			}
		}
		#renderLinkReady(link) {
			this.#linkInput = new ui_system_input.Input({
				design: ui_system_input.InputDesign.Primary,
				size: ui_system_input.InputSize.Lg,
				stretched: true,
				readonly: true,
				type: 'url',
				ariaLabel: message('INTRANET_INVITATION_POPUP_CONTENT_LINK_LABEL'),
				dataTestId: 'intranet-invitation-popup-link-input'
			});
			this.#linkInput.setValue(link);
			this.#linkVersion++;
			this.#linkStatus = main_core.Tag.render`
			<div class="intranet-invitation-popup-content__status" role="status" aria-live="polite"></div>
		`;
			this.#copyButton = this.#createPrimaryButton(message('INTRANET_INVITATION_POPUP_CONTENT_COPY'), () => {
				void this.#copyCurrentLink();
			}, 'intranet-invitation-popup-copy-link', '--copy', ui_iconSet_api_core.Outline.COPY);
			return main_core.Tag.render`
			<div class="intranet-invitation-popup-content__link" data-testid="intranet-invitation-popup-link">
				<div class="intranet-invitation-popup-content__card">
					${this.#renderCardHead(message('INTRANET_INVITATION_POPUP_CONTENT_LINK_CARD_TITLE'), message('INTRANET_INVITATION_POPUP_CONTENT_LINK_CARD_DESCRIPTION'))}
					<div class="intranet-invitation-popup-content__link-row">
						<div class="intranet-invitation-popup-content__link-input">
							${this.#linkInput.render()}
						</div>
						${this.#copyButton.render()}
					</div>
					${this.#linkStatus}
				</div>
				${this.#renderOtherMethodsButton()}
			</div>
		`;
		}
		#renderContactVariant() {
			this.#linkInput = null;
			this.#copyButton = null;
			this.#linkStatus = null;
			this.#rows = [];
			this.#addContactButton = null;
			const list = main_core.Tag.render`
			<div class="intranet-invitation-popup-content__contacts" data-testid="intranet-invitation-popup-contact-list"></div>
		`;
			this.#addContactButton = this.#createSecondaryButton(message('INTRANET_INVITATION_POPUP_CONTENT_ADD_ROW'), () => {
				if (this.#rows.length >= MAX_CONTACT_ROWS) {
					this.#openMassInvitePopup();
					return;
				}
				const {
					container
				} = this.#createContactRow();
				main_core.Dom.append(container, list);
				this.#updateAddContactButtonState();
				this.#animateRow(container, 'in', () => this.#scheduleRecenter());
			}, '--add-contact', ui_buttons.AirButtonStyle.PLAIN_ACCENT, ui_iconSet_api_core.Outline.CIRCLE_PLUS);
			this.#submitButton = this.#createPrimaryButton(message('INTRANET_INVITATION_POPUP_CONTENT_SEND'), () => {
				void this.#sendInvitations();
			}, 'intranet-invitation-popup-contact-submit', '--submit', ui_iconSet_api_core.Outline.SEND);
			main_core.Dom.append(this.#createContactRow({
				clientId: 'local-email-1',
				dataTestId: 'intranet-invitation-popup-contact-email'
			}).container, list);
			return main_core.Tag.render`
			<div class="intranet-invitation-popup-content__contact" data-testid="intranet-invitation-popup-contact">
				<div
					class="intranet-invitation-popup-content__contact-error"
					data-testid="intranet-invitation-popup-contact-error"
					role="alert"
				></div>
				<div class="intranet-invitation-popup-content__card">
					${this.#renderCardHead(message('INTRANET_INVITATION_POPUP_CONTENT_CONTACT_CARD_TITLE'), message('INTRANET_INVITATION_POPUP_CONTENT_CONTACT_CARD_DESCRIPTION'))}
					<div class="intranet-invitation-popup-content__contact-fields">
						${list}
						<div class="intranet-invitation-popup-content__contact-add">
							${this.#addContactButton.render()}
						</div>
					</div>
					${this.#submitButton.render()}
				</div>
				${this.#renderOtherMethodsButton()}
			</div>
		`;
		}
		#createContactRow(options = {}) {
			const clientId = options.clientId ?? `client-${main_core.Text.getRandom(8)}`;
			const status = main_core.Tag.render`
			<div class="intranet-invitation-popup-content__row-status" aria-live="polite"></div>
		`;
			const input = new PopupInput({
				ariaLabel: this.#getContactPlaceholder(),
				placeholder: this.#getContactPlaceholder(),
				dataTestId: options.dataTestId ?? 'intranet-invitation-popup-contact-input',
				onInput: () => {
					input.setError('');
					status.textContent = '';
				}
			});
			const lastNameInput = this.#createProfileNameInput(message('INTRANET_INVITATION_POPUP_CONTENT_LAST_NAME'), 'intranet-invitation-popup-last-name-input', status);
			const nameInput = this.#createProfileNameInput(message('INTRANET_INVITATION_POPUP_CONTENT_NAME'), 'intranet-invitation-popup-name-input', status);
			const removeButton = this.#rows.length > 0 ? this.#renderRemoveRowButton(() => row) : main_core.Tag.render`<span class="intranet-invitation-popup-content__row-remove-slot"></span>`;
			const container = main_core.Tag.render`
			<div class="intranet-invitation-popup-content__row" data-client-id="${main_core.Text.encode(clientId)}">
				<div class="intranet-invitation-popup-content__row-field">
					${input.render()}
					<div class="intranet-invitation-popup-content__row-name">${lastNameInput.render()}</div>
					<div class="intranet-invitation-popup-content__row-name">${nameInput.render()}</div>
					${removeButton}
				</div>
				${status}
			</div>
		`;
			const row = {
				clientId,
				input,
				lastNameInput,
				nameInput,
				statusNode: status,
				container
			};
			this.#rows.push(row);
			return row;
		}
		#createProfileNameInput(text, dataTestId, status) {
			return new PopupInput({
				ariaLabel: text,
				placeholder: text,
				dataTestId,
				onInput: () => {
					main_core.Dom.clean(status);
				}
			});
		}
		#renderRemoveRowButton(getRow) {
			const text = message('INTRANET_INVITATION_POPUP_CONTENT_ROW_REMOVE');
			const button = main_core.Tag.render`
			<button type="button" class="intranet-invitation-popup-content__row-remove"></button>
		`;
			main_core.Dom.attr(button, {
				'aria-label': text,
				title: text
			});
			new ui_iconSet_api_core.Icon({
				icon: ui_iconSet_api_core.Outline.CROSS_M,
				size: 20
			}).renderTo(button);
			main_core.Event.bind(button, 'click', () => {
				if (this.#isSubmitting) {
					return;
				}
				const row = getRow();
				this.#rows = this.#rows.filter(item => item !== row);
				this.#updateAddContactButtonState();
				this.#rows[this.#rows.length - 1]?.input.focus();
				this.#animateRow(row.container, 'out', () => {
					main_core.Dom.remove(row.container);
					this.#scheduleRecenter();
				});
			});
			return button;
		}
		#animateRow(container, direction, onDone) {
			const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
			if (reducedMotion || !main_core.Type.isFunction(container.animate)) {
				onDone();
				return;
			}
			const collapsed = {
				height: '0px',
				opacity: 0,
				marginTop: '-10px'
			};
			const expanded = {
				height: `${container.offsetHeight}px`,
				opacity: 1,
				marginTop: '0px'
			};
			main_core.Dom.style(container, 'overflow', 'hidden');
			const animation = container.animate(direction === 'in' ? [collapsed, expanded] : [expanded, collapsed], {
				duration: 200,
				easing: 'ease-out',
				fill: direction === 'out' ? 'forwards' : 'none'
			});
			animation.onfinish = () => {
				main_core.Dom.style(container, 'overflow', null);
				onDone();
			};
		}
		async #sendInvitations() {
			if (this.#isSubmitting || this.#isStopped()) {
				return;
			}
			this.#setContactError('');
			const prepared = this.#collectRowsForSending();
			if (prepared.length === 0) {
				return;
			}
			const operationId = `operation-${Date.now()}-${main_core.Text.getRandom(6)}`;
			const departmentIds = this.#getDepartmentIds();
			this.#isSubmitting = true;
			this.#setSubmitWaiting(true);
			try {
				const result = await InvitationWorkflow.sendInvitations(prepared, {
					openingId: this.#popup.openingId,
					operationId,
					variant: this.#options.variant,
					source: this.#options.source,
					departmentIds
				});
				if (this.#isStopped()) {
					return;
				}
				await this.#displayInvitationResult(result);
			} finally {
				if (!this.#isStopped()) {
					this.#setSubmitWaiting(false);
				}
				this.#isSubmitting = false;
			}
		}
		async #displayInvitationResult(result) {
			for (const error of result.contactErrors) {
				const row = this.#rows.find(item => item.clientId === error.clientId);
				row?.input.setError('phrase' in error ? message(error.phrase) : error.message);
			}
			this.#rows.find(row => row.clientId === result.firstInvalidClientId)?.input.focus();
			if (result.resultMessage !== null) {
				this.#setContactError(result.resultMessage);
			} else if (result.resultPhrase !== null) {
				this.#setContactError(message(result.resultPhrase));
			}
			if (result.shouldClearContacts) {
				this.#rows.forEach(({
					input
				}) => input.setValue(''));
			}
			await this.#popup.emitOperationComplete(result.completion);
			if (this.#isStopped()) {
				return;
			}
			if (result.shouldFinish) {
				this.#popup.close();
				new intranet_invitationSuccessPopup.SuccessInvitePopup().show();
			}
			if (result.restore !== null) {
				new intranet_invitationRestorePopup.RestoreFiredUsersPopup({
					...result.restore,
					transport: this.#createRestoreTransport(),
					restoreFocusElement: this.#getRestoreFocusElement()
				}).show();
			}
		}
		#collectRowsForSending() {
			for (const row of this.#rows) {
				row.input.setError('');
				row.statusNode.textContent = '';
			}
			const result = prepareContacts(this.#rows.map(row => ({
				clientId: row.clientId,
				value: row.input.getValue()
			})), this.#isPhoneInvitationAvailable());
			for (const error of result.errors) {
				const row = this.#rows.find(item => item.clientId === error.clientId);
				row?.input.setError(error.reason === 'empty' ? this.#getContactEmptyError() : this.#getContactValidationError());
			}
			this.#rows.find(row => row.clientId === result.errors[0]?.clientId)?.input.focus();
			return result.contacts.map(contact => {
				const row = this.#rows.find(item => item.clientId === contact.clientId);
				const payload = {
					...contact.payload
				};
				const lastName = row?.lastNameInput.getValue().trim() ?? '';
				const name = row?.nameInput.getValue().trim() ?? '';
				if (lastName !== '') {
					payload.LAST_NAME = lastName;
				}
				if (name !== '') {
					payload.NAME = name;
				}
				return {
					...contact,
					payload
				};
			});
		}
		#createRoot(variant, asset) {
			const root = main_core.Tag.render`
			<div
				class="intranet-invitation-popup-content --${variant}"
				data-testid="intranet-invitation-popup-content"
			>
				${this.#renderHeader(asset)}
				<div class="intranet-invitation-popup-content__department-slot"></div>
				<div class="intranet-invitation-popup-content__body"></div>
			</div>
		`;
			this.#departmentSlot = root.querySelector('.intranet-invitation-popup-content__department-slot');
			this.#body = root.querySelector('.intranet-invitation-popup-content__body');
			return root;
		}
		#renderHeader(asset) {
			return main_core.Tag.render`
			<div class="intranet-invitation-popup-content__header">
				<div class="intranet-invitation-popup-content__header-main">
					<div class="intranet-invitation-popup-content__title">
						<span>${message('INTRANET_INVITATION_POPUP_CONTENT_TITLE')}</span>
					</div>
					<div class="intranet-invitation-popup-content__description">
						${message('INTRANET_INVITATION_POPUP_CONTENT_DEPARTMENT_HINT')}
					</div>
				</div>
				<div class="intranet-invitation-popup-content__visual" aria-hidden="true">
					${asset?.node ?? ''}
				</div>
			</div>
		`;
		}
		#renderDepartmentBlock(departments) {
			const selectedDepartments = departments.departmentList;
			const rootDepartment = getNativeRootDepartment(departments);
			if (selectedDepartments.length === 0 && rootDepartment === null && departments.companyRootDepartment === null) {
				return null;
			}
			const container = main_core.Tag.render`
			<div class="intranet-invitation-popup-content__department">
				<div class="intranet-invitation-popup-content__department-control"></div>
			</div>
		`;
			const controlContainer = container.querySelector('.intranet-invitation-popup-content__department-control');
			try {
				this.#departmentControl = new intranet_departmentControl.DepartmentControl({
					rootDepartment,
					departmentList: selectedDepartments,
					allowEmptyDepartmentSelection: selectedDepartments.length === 0 && rootDepartment === null,
					title: '',
					description: '',
					entitiesType: [intranet_departmentControl.EntityType.DEPARTMENT],
					groupOptions: {},
					preselectedItems: [],
					addButtonCaption: message('INTRANET_INVITATION_POPUP_CONTENT_DEPARTMENT_SELECT'),
					showDepartmentCreationFooter: true,
					showDepartmentCreationFooterInRecentTab: true,
					showDepartmentCreationFooterInSearchTab: true,
					dialogOptions: {
						alwaysShowLabels: true
					},
					id: 'intranet-invitation-popup-department-control'
				});
				this.#departmentControl.renderTo(controlContainer);
				this.#departmentControl.subscribe('onChange', this.#departmentChangeHandler);
			} catch {
				const fallbackDepartments = selectedDepartments.length > 0 ? selectedDepartments : rootDepartment ? [rootDepartment] : [];
				this.#destroyDepartmentControl();
				main_core.Dom.append(main_core.Tag.render`
				<div class="intranet-invitation-popup-content__department-fallback">
					${main_core.Text.encode(formatDepartmentNames(fallbackDepartments))}
				</div>
			`, controlContainer);
			}
			return container;
		}
		#renderDepartmentError() {
			return main_core.Tag.render`
			<div class="intranet-invitation-popup-content__department">
				<div class="intranet-invitation-popup-content__department-fallback --error" role="alert">
					${message('INTRANET_INVITATION_POPUP_CONTENT_ERROR_COMMON')}
				</div>
			</div>
		`;
		}
		#renderCardHead(title, description) {
			return main_core.Tag.render`
			<div class="intranet-invitation-popup-content__card-head">
				<div class="intranet-invitation-popup-content__card-title">${title}</div>
				<div class="intranet-invitation-popup-content__card-description">${description}</div>
			</div>
		`;
		}
		#renderOtherMethodsButton() {
			return new ui_buttons.Button({
				text: message('INTRANET_INVITATION_POPUP_CONTENT_OTHER_METHODS'),
				useAirDesign: true,
				style: ui_buttons.AirButtonStyle.OUTLINE_NO_ACCENT,
				size: ui_buttons.ButtonSize.LARGE,
				icon: ui_buttons.ButtonIcon.CHEVRON_RIGHT_S,
				collapsedIcon: ui_buttons.ButtonIcon.CHEVRON_RIGHT_S,
				noCaps: true,
				iconPosition: 'right',
				className: 'intranet-invitation-popup-content__method --other-methods',
				onclick: () => {
					InvitationWorkflow.trackAction(AnalyticsEvent.DrawerOpen, {
						section: `popup_${this.#activeVariant}`
					});
					return openFullInvitationSlider(this.#popup, this.#getRestoreFocusElement(), undefined, this.#getDepartmentIds(), this.#options.source);
				}
			}).render();
		}
		#setBody(content, state) {
			if (!this.#body) {
				return;
			}
			this.#activeBodyState = state;
			this.#activeVariant = state === 'contact' ? 'contact' : 'link';
			if (this.#root) {
				main_core.Dom.removeClass(this.#root, this.#activeVariant === 'link' ? '--contact' : '--link');
				main_core.Dom.addClass(this.#root, `--${this.#activeVariant}`);
			}
			main_core.Dom.clean(this.#body);
			main_core.Dom.append(content, this.#body);
		}
		#setDepartmentContent(content) {
			if (!this.#departmentSlot) {
				return;
			}
			main_core.Dom.clean(this.#departmentSlot);
			if (content) {
				main_core.Dom.append(content, this.#departmentSlot);
			}
		}
		#renderError(text) {
			this.#linkInput = null;
			this.#copyButton = null;
			this.#linkStatus = null;
			return main_core.Tag.render`
			<div
				class="intranet-invitation-popup-content__state --error"
				role="alert"
				data-testid="intranet-invitation-popup-link-error"
			>
				${text}
			</div>
		`;
		}
		#setContactError(text) {
			const node = this.#root?.querySelector('.intranet-invitation-popup-content__contact-error');
			if (!node || text === '' && !node.hasChildNodes()) {
				return;
			}
			main_core.Dom.clean(node);
			if (text !== '') {
				const content = ui_system_typography.Text.render(text, {
					size: 'sm',
					className: 'intranet-invitation-popup-content__contact-error-text'
				});
				main_core.Dom.append(new ui_system_alert.Alert({
					design: ui_system_alert.AlertDesign.tintedAlert,
					content
				}).render(), node);
			}
			this.#scheduleRecenter();
		}
		#createPrimaryButton(text, onclick, testId, modifier, icon) {
			return new ui_buttons.Button({
				text,
				color: ui_buttons.ButtonColor.PRIMARY,
				size: ui_buttons.ButtonSize.LARGE,
				useAirDesign: true,
				style: ui_buttons.AirButtonStyle.FILLED,
				icon,
				noCaps: true,
				className: getButtonClassName(modifier),
				props: testId ? {
					'data-testid': testId
				} : {},
				onclick: (button, event) => {
					onclick(button, event);
					return {};
				}
			});
		}
		#createSecondaryButton(text, onclick, modifier, style = ui_buttons.AirButtonStyle.PLAIN, icon) {
			return new ui_buttons.Button({
				text,
				size: ui_buttons.ButtonSize.LARGE,
				useAirDesign: true,
				style,
				icon,
				noCaps: true,
				className: getButtonClassName(modifier),
				onclick: (button, event) => {
					onclick(button, event);
					return {};
				}
			});
		}
		#setSubmitWaiting(waiting) {
			if (waiting) {
				this.#submitButton?.setState(ui_buttons.ButtonState.WAITING);
			} else {
				this.#submitButton?.setState(null);
			}
		}
		async #copyCurrentLink() {
			if (this.#isStopped() || this.#isCopying || this.#isLinkLoading) {
				return;
			}
			const link = this.#linkInput?.getValue().trim() ?? '';
			if (!main_core.Type.isStringFilled(link)) {
				this.#setLinkStatus(message('INTRANET_INVITATION_POPUP_CONTENT_COPY_ERROR'));
				return;
			}
			const button = this.#copyButton;
			const linkVersion = this.#linkVersion;
			const linkRequestId = this.#linkRequestId;
			const attemptId = ++this.#copyAttemptId;
			this.#isCopying = true;
			button?.setState(ui_buttons.ButtonState.WAITING);
			this.#setLinkStatus('');
			try {
				await copyText(link);
				if (!this.#isCurrentCopyAttempt(attemptId, linkVersion, linkRequestId, link)) {
					return;
				}
				button?.setStyle(ui_buttons.AirButtonStyle.FILLED_SUCCESS);
				button?.setText(message('INTRANET_INVITATION_POPUP_CONTENT_COPY_DONE'));
				button?.setIcon(ui_iconSet_api_core.Solid.CHECK);
				this.#track(AnalyticsEvent.CopyLink, 'by_link');
			} catch {
				if (this.#isCurrentCopyAttempt(attemptId, linkVersion, linkRequestId, link)) {
					this.#setLinkStatus(message('INTRANET_INVITATION_POPUP_CONTENT_COPY_ERROR'));
				}
			} finally {
				if (attemptId === this.#copyAttemptId) {
					this.#isCopying = false;
					if (!this.#isStopped()) {
						button?.setState(null);
					}
				}
			}
		}
		#isCurrentCopyAttempt(attemptId, linkVersion, linkRequestId, link) {
			return !this.#isStopped() && !this.#isLinkLoading && this.#copyAttemptId === attemptId && this.#linkVersion === linkVersion && this.#linkRequestId === linkRequestId && this.#linkInput?.getValue().trim() === link;
		}
		async #refreshLinkForCurrentDepartments() {
			if (this.#isStopped() || this.#activeVariant !== 'link') {
				return;
			}
			const requestId = ++this.#linkRequestId;
			this.#setLinkPending(true);
			this.#setLinkStatus('');
			try {
				const capability = await InvitationWorkflow.getLinkCapability(this.#getDepartmentIds(), this.#options.source);
				if (!this.#isCurrentLinkRequest(requestId)) {
					return;
				}
				this.#applyLinkCapability(capability);
			} catch {
				if (this.#isCurrentLinkRequest(requestId)) {
					this.#showLinkError('INTRANET_INVITATION_POPUP_CONTENT_ERROR_COMMON');
				}
			} finally {
				if (this.#isCurrentLinkRequest(requestId)) {
					this.#setLinkPending(false);
				}
			}
		}
		#isCurrentLinkRequest(requestId) {
			return !this.#isStopped() && requestId === this.#linkRequestId;
		}
		#applyLinkCapability(capability) {
			if (capability.available && main_core.Type.isStringFilled(capability.link)) {
				if (this.#activeBodyState === 'link-ready') {
					this.#applyLink(capability.link);
				} else {
					this.#setBody(this.#renderLinkReady(capability.link), 'link-ready');
					this.#scheduleRecenter();
				}
				this.#setLinkPending(false);
				this.#setLinkStatus('');
				return;
			}
			if (!capability.available && capability.unavailabilityReason === 'register_disabled') {
				this.#setBody(this.#renderContactVariant(), 'contact');
				this.#scheduleRecenter();
				return;
			}
			this.#showLinkError('INTRANET_INVITATION_POPUP_CONTENT_ERROR_LINK');
		}
		#showLinkError(messageCode) {
			this.#setBody(this.#renderError(message(messageCode)), 'link-error');
		}
		#applyLink(link) {
			const previousLink = this.#linkInput?.getValue() ?? '';
			this.#linkInput?.setValue(link);
			if (previousLink !== link) {
				this.#linkVersion++;
				this.#resetCopyButton();
			}
		}
		#resetCopyButton() {
			this.#copyButton?.setStyle(ui_buttons.AirButtonStyle.FILLED);
			this.#copyButton?.setText(message('INTRANET_INVITATION_POPUP_CONTENT_COPY'));
			this.#copyButton?.setIcon(ui_iconSet_api_core.Outline.COPY);
		}
		#setLinkStatus(text) {
			if (this.#linkStatus) {
				this.#linkStatus.textContent = text;
			}
		}
		#setLinkPending(isPending) {
			this.#isLinkLoading = isPending;
			this.#linkInput?.setReadonly(true);
			this.#linkInput?.setDesign(isPending ? ui_system_input.InputDesign.Disabled : ui_system_input.InputDesign.Primary);
			if (isPending) {
				this.#isCopying = false;
				this.#copyAttemptId++;
				this.#copyButton?.setState(ui_buttons.ButtonState.DISABLED);
				this.#copyButton?.setDisabled(true);
				return;
			}
			this.#copyButton?.setDisabled(false);
			this.#copyButton?.setState(null);
		}
		#updateAddContactButtonState() {
			const isLimitReached = this.#rows.length >= MAX_CONTACT_ROWS;
			this.#addContactButton?.setText(message(isLimitReached ? 'INTRANET_INVITATION_POPUP_CONTENT_MASS_INVITE' : 'INTRANET_INVITATION_POPUP_CONTENT_ADD_ROW'));
			this.#addContactButton?.setState(null);
			const list = this.#rows[0]?.container.parentElement;
			if (list) {
				main_core.Dom.toggleClass(list, '--multiple', this.#rows.length > 1);
			}
		}
		#openMassInvitePopup() {
			const source = this.#options.source;
			const selectedDepartmentIds = this.#getDepartmentIds();
			const departmentControl = {
				getValues: () => [...selectedDepartmentIds],
				getGroupValues: () => []
			};
			new intranet_invitationMassPopup.InviteEmailPopup({
				departmentControl,
				inviteType: intranet_invitationInput.InvitationInputType.ALL,
				analytics: {
					getDataForAction: type => ({
						section: source,
						source,
						type
					})
				},
				transport: this.#createRestoreTransport(),
				formatServerErrorMessage: (text, code) => {
					const phrase = getInvitationErrorPhrase(code);
					return phrase ? message(phrase) : normalizeErrorMessage(text);
				},
				initialContacts: this.#rows.map(({
					input
				}) => input.getValue()).filter(value => main_core.Type.isStringFilled(value)),
				onInviteSuccess: response => {
					if (this.#isStopped()) {
						return;
					}
					void this.#displayInvitationResult(InvitationWorkflow.prepareResult({
						status: 'success',
						invitedUserIds: response.data.invitedUserIds,
						firedUserList: [],
						isRestoreUsersAccessAvailable: false,
						errors: []
					}, {
						openingId: this.#popup.openingId,
						operationId: `operation-${Date.now()}-${main_core.Text.getRandom(6)}`,
						variant: this.#options.variant,
						source,
						departmentIds: selectedDepartmentIds
					}));
				}
			}).show();
		}
		#scheduleRecenter() {
			const schedule = window.requestAnimationFrame ?? (callback => window.setTimeout(callback, 0));
			schedule(() => {
				if (!this.#isStopped()) {
					this.#shell.recenter();
				}
			});
		}
		async #preloadInitialAssets(variant) {
			return {
				header: await this.#preloadAsset(HEADER_ASSETS[variant])
			};
		}
		async #preloadAsset(asset) {
			const image = new Image(asset.width, asset.height);
			image.className = 'intranet-invitation-popup-content__visual-image';
			image.decoding = 'async';
			image.alt = '';
			image.draggable = false;
			image.src = asset.src;
			if (asset.srcSet) {
				image.srcset = asset.srcSet;
			}
			try {
				if (main_core.Type.isFunction(image.decode)) {
					await image.decode();
					if (image.naturalWidth > 0) {
						return {
							...asset,
							node: image
						};
					}
					throw new Error('Invitation popup asset failed to load.');
				}
				if (image.complete && image.naturalWidth > 0) {
					return {
						...asset,
						node: image
					};
				}
				await new Promise((resolve, reject) => {
					image.onload = () => resolve();
					image.onerror = () => reject(new Error('Invitation popup asset failed to load.'));
				});
				if (image.naturalWidth > 0) {
					return {
						...asset,
						node: image
					};
				}
				throw new Error('Invitation popup asset failed to load.');
			} catch {
				throw new Error('Invitation popup asset failed to load.');
			}
		}
		#getRestoreFocusElement() {
			return main_core.Type.isDomNode(this.#options.bindElement) ? this.#options.bindElement : undefined;
		}
		#isPhoneInvitationAvailable() {
			return main_core.Extension.getSettings('intranet.invitation-input').get('isInvitationByPhoneAvailable', false) === true;
		}
		#getContactPlaceholder() {
			return this.#isPhoneInvitationAvailable() ? message('INTRANET_INVITATION_POPUP_CONTENT_CONTACT_PLACEHOLDER') : message('INTRANET_INVITE_DIALOG_INVITE_POPUP_INPUT_EMAIL_PLACEHOLDER');
		}
		#getContactValidationError() {
			return this.#isPhoneInvitationAvailable() ? message('INTRANET_INVITATION_POPUP_CONTENT_ROW_ERROR') : message('INTRANET_INVITE_DIALOG_VALIDATE_ERROR_EMAIL');
		}
		#getContactEmptyError() {
			return this.#isPhoneInvitationAvailable() ? message('INTRANET_INVITE_DIALOG_EMPTY_ERROR_EMAIL_AND_PHONE') : message('INTRANET_INVITE_DIALOG_VALIDATE_ERROR_EMAIL');
		}
		#getDepartmentIds() {
			const selected = this.#departmentControl === null ? null : this.#departmentControl.getValues();
			if (main_core.Type.isArray(selected)) {
				const selectedDepartmentIds = selected.map(id => Number(id)).filter(id => Number.isInteger(id) && id > 0);
				if (selectedDepartmentIds.length > 0) {
					return selectedDepartmentIds;
				}
				return selectedDepartmentIds;
			}
			return this.#options.departmentIds;
		}
		#createRestoreTransport() {
			return {
				onError: error => {
					const text = normalizeErrorMessage(error?.errors?.[0]?.message);
					BX.UI.Notification.Center.notify({
						content: main_core.Text.encode(text || message('INTRANET_INVITATION_POPUP_CONTENT_ERROR_COMMON'))
					});
				},
				send: (request, handleError, analyticsData) => {
					return InvitationWorkflow.restoreFiredUsers(request.data, analyticsData).then(restoredUserIds => ({
						data: {
							restoredUserIds
						}
					})).catch(error => {
						handleError(error);
						throw error;
					});
				}
			};
		}
		#track(event, subSection) {
			InvitationWorkflow.trackAction(event, {
				section: this.#options.source,
				subSection
			});
		}
	}
	function getNativeRootDepartment(departments) {
		if (departments.rootDepartment === null) {
			return null;
		}
		return departments.rootDepartment.id === departments.companyRootDepartment?.id ? null : departments.rootDepartment;
	}
	function formatDepartmentNames(departments) {
		return departments.map(department => department.name).filter(name => main_core.Type.isStringFilled(name)).join(', ');
	}
	function getButtonClassName(modifier) {
		return ['intranet-invitation-popup-content__button', modifier].filter(className => main_core.Type.isStringFilled(className)).join(' ');
	}

	exports.InvitationPopupApplication = InvitationPopupApplication;

})(this.BX.Intranet.InvitationPopupInternal = this.BX.Intranet.InvitationPopupInternal || {}, BX, BX.UI, BX.UI.IconSet, BX, window, window, BX.UI.Notification, BX.UI.System.Alert, BX.UI.System.Typography, BX.UI, BX.UI.System.Input, BX.HumanResources.EntitySelector, BX.Intranet, BX.Intranet, BX.Intranet, BX.Intranet, BX.Intranet, BX.UI.Analytics);
//# sourceMappingURL=invitation-popup-content.bundle.js.map
