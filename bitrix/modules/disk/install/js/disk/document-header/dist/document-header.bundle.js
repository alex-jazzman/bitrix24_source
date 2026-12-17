/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, ui_system_typography, ui_a11y, ui_buttons, ui_iconSet_api_core, ui_iconSet_main, ui_notification, ui_notificationPanel, main_core_events, ui_analytics) {
	'use strict';

	const RenameRefusal = Object.freeze({
		InvalidName: 'invalidName',
		Refused: 'refused'
	});

	const HeaderElement = Object.freeze({
		Logo: 'logo',
		Name: 'name',
		ContentWarning: 'contentWarning',
		Rename: 'rename',
		SaveStatus: 'saveStatus',
		Boost: 'boost',
		Edit: 'edit',
		Presence: 'presence',
		BitrixGpt: 'bitrixGpt',
		Access: 'access',
		CopyLink: 'copyLink',
		Download: 'download',
		Presentation: 'presentation'
	});

	const objectTypes = ['document', 'board'];
	const modes = ['view', 'edit'];
	const headerElements = Object.values(HeaderElement);
	function mapCompositionDtoToModel(response) {
		if (!main_core.Type.isPlainObject(response)) {
			return null;
		}
		const dto = response;
		const objectType = matchValue(objectTypes, dto.objectType);
		const mode = matchValue(modes, dto.mode);
		if (objectType === null || mode === null || !main_core.Type.isArray(dto.elements) || !main_core.Type.isPlainObject(dto.object)) {
			return null;
		}
		const object = asRecord(dto.object);
		const urls = asRecord(dto.urls);
		const access = asRecord(dto.access);
		return {
			elements: dto.elements.filter(isHeaderElement),
			objectType,
			mode,
			object: {
				id: main_core.Text.toInteger(object.id),
				name: readString(object, 'name'),
				uniqueCode: readString(object, 'uniqueCode'),
				extension: readString(object, 'extension')
			},
			urls: {
				unifiedLink: readString(urls, 'unifiedLink'),
				download: readString(urls, 'download')
			},
			access: {
				controlType: readString(access, 'controlType')
			},
			editors: mapEditors(dto.editors),
			editRefusal: mapEditRefusal(dto.editRefusal),
			fileChat: mapFileChat(dto.fileChat)
		};
	}
	function mapPresenceDtoToModel(response) {
		if (!main_core.Type.isPlainObject(response)) {
			return null;
		}
		const dto = asRecord(response);
		if (!main_core.Type.isArray(dto.participants)) {
			return null;
		}
		return {
			revision: main_core.Text.toInteger(dto.revision),
			participants: dto.participants.filter(item => main_core.Type.isPlainObject(item)).map(item => mapParticipant(asRecord(item))).filter(participant => participant.name !== '')
		};
	}
	function mapRenameDto(response) {
		if (!main_core.Type.isPlainObject(response)) {
			return null;
		}
		const dto = asRecord(response);
		const name = readString(dto, 'name');
		return name === '' ? null : {
			name,
			editorSynchronized: dto.editorSynchronized === true
		};
	}
	function mapUnifiedLinkRenameDto(response) {
		if (!main_core.Type.isPlainObject(response)) {
			return null;
		}
		const object = asRecord(response).object;
		const name = main_core.Type.isPlainObject(object) ? readString(asRecord(object), 'name') : '';
		return name === '' ? null : {
			name,
			editorSynchronized: true
		};
	}
	function mapParticipant(participant) {
		return {
			id: main_core.Text.toInteger(participant.id),
			name: readString(participant, 'name'),
			avatar: readString(participant, 'avatar'),
			isGuest: participant.isGuest === true,
			isConfirming: participant.isConfirming === true
		};
	}
	function mapEditors(value) {
		if (!main_core.Type.isArray(value)) {
			return [];
		}
		return value.filter(item => main_core.Type.isPlainObject(item)).map(item => {
			const editor = asRecord(item);
			return {
				code: readString(editor, 'code'),
				name: readString(editor, 'name'),
				isDefault: editor.isDefault === true
			};
		});
	}
	function mapEditRefusal(value) {
		if (!main_core.Type.isPlainObject(value)) {
			return null;
		}
		const refusal = asRecord(value);
		const message = readString(refusal, 'message');
		return message === '' ? null : {
			code: readString(refusal, 'code'),
			message
		};
	}
	function isHeaderElement(value) {
		return headerElements.includes(value);
	}
	function matchValue(allowed, value) {
		return allowed.find(item => item === value) ?? null;
	}
	function asRecord(value) {
		return main_core.Type.isPlainObject(value) ? value : {};
	}
	function readString(source, key) {
		const value = source[key];
		return main_core.Type.isString(value) ? value : '';
	}
	function mapFileChat(value) {
		if (!main_core.Type.isPlainObject(value)) {
			return null;
		}
		const {
			fileId
		} = asRecord(value);
		return main_core.Type.isNumber(fileId) && Number.isSafeInteger(fileId) && fileId > 0 ? {
			fileId
		} : null;
	}

	const HeaderExtensionName = 'disk.document-header.internal.header';
	async function loadHeaderExtension() {
		try {
			const extension = await main_core.Runtime.loadExtension(HeaderExtensionName);
			return extension?.HeaderApplication ? extension : null;
		} catch {
			return null;
		}
	}

	function toEditableName(storedName, extension) {
		const suffix = `.${extension}`;
		return extension !== '' && storedName.endsWith(suffix) ? storedName.slice(0, -suffix.length) : storedName;
	}
	function toStoredName(editedName, extension) {
		return editedName === '' || extension === '' ? editedName : `${editedName}.${extension}`;
	}

	const HeaderWidthLevel = Object.freeze({
		Full: 'full',
		IconsOnly: 'iconsOnly',
		Essential: 'essential'
	});
	const CaptionsFitWidth = 960;
	const IconWordsFitWidth = 640;
	function resolveAdaptation(containerWidth) {
		const width = main_core.Type.isNumber(containerWidth) && containerWidth > 0
		? containerWidth : Number.POSITIVE_INFINITY;
		const showButtonCaptions = width > CaptionsFitWidth;
		const showIconWords = width > IconWordsFitWidth;
		return {
			level: resolveLevel(showButtonCaptions, showIconWords),
			showButtonCaptions,
			showEditCaption: showIconWords,
			showLogoName: showIconWords
		};
	}
	function observeContainerWidth(container, listener) {
		let currentLevel = null;
		const publish = width => {
			const adaptation = resolveAdaptation(width);
			if (adaptation.level === currentLevel) {
				return;
			}
			currentLevel = adaptation.level;
			listener(adaptation);
		};
		const observer = new ResizeObserver(([entry]) => {
			publish(entry.borderBoxSize?.[0]?.inlineSize ?? container.getBoundingClientRect().width);
		});
		observer.observe(container, {
			box: 'border-box'
		});
		publish(container.getBoundingClientRect().width);
		return () => observer.disconnect();
	}
	function resolveLevel(showButtonCaptions, showIconWords) {
		if (showButtonCaptions) {
			return HeaderWidthLevel.Full;
		}
		return showIconWords ? HeaderWidthLevel.IconsOnly : HeaderWidthLevel.Essential;
	}

	function renderHeaderShell(container, options) {
		const adaptation = resolveAdaptation(container.offsetWidth);
		const start = main_core.Dom.create('div', {
			props: {
				className: 'disk-document-header__start'
			}
		});
		main_core.Dom.append(renderLogo(options.logoUrl, adaptation.showLogoName), start);
		main_core.Dom.append(main_core.Dom.create('div', {
			props: {
				className: 'disk-document-header__divider'
			}
		}), start);
		main_core.Dom.append(renderName(options.objectName, options.shouldRenderNameAsPageHeading), start);
		const shell = main_core.Dom.create('div', {
			props: {
				className: 'disk-document-header'
			}
		});
		if (adaptation.level === HeaderWidthLevel.Essential) {
			main_core.Dom.addClass(shell, '--compact');
		}
		main_core.Dom.append(start, shell);
		main_core.Dom.append(shell, container);
		return () => {
			main_core.Dom.remove(shell);
		};
	}
	function renderLogo(logoUrl, showLogoName) {
		const label = main_core.Loc.getMessage('DISK_DOCUMENT_HEADER_LOGO_LABEL') ?? '';
		const logo = logoUrl === '' ? main_core.Dom.create('div', {
			attrs: {
				role: 'img'
			}
		}) : main_core.Dom.create('a', {
			attrs: {
				href: logoUrl,
				target: '_blank',
				rel: 'noopener'
			}
		});
		main_core.Dom.addClass(logo, 'disk-document-header__logo');
		main_core.Dom.attr(logo, 'aria-label', label);
		if (showLogoName) {
			const name = ui_system_typography.Headline.render(label, {
				size: 'md',
				tag: 'span',
				className: 'disk-document-header__logo-name'
			});
			main_core.Dom.append(name, logo);
		}
		main_core.Dom.append(main_core.Dom.create('span', {
			props: {
				className: 'disk-document-header__logo-clock'
			},
			attrs: {
				'aria-hidden': 'true'
			}
		}), logo);
		return logo;
	}
	function renderName(objectName, shouldRenderNameAsPageHeading) {
		const trigger = main_core.Dom.create(shouldRenderNameAsPageHeading ? 'div' : 'span', {
			props: {
				className: 'disk-document-header-object-name__trigger'
			}
		});
		main_core.Dom.append(ui_system_typography.Text.render(objectName, {
			size: 'lg',
			tag: shouldRenderNameAsPageHeading ? 'h1' : 'span',
			wrap: 'truncate',
			className: 'disk-document-header-object-name__text'
		}), trigger);
		const name = main_core.Dom.create('div', {
			props: {
				className: 'disk-document-header-object-name'
			}
		});
		main_core.Dom.append(trigger, name);
		return name;
	}

	const SessionBoundElements = new Set([HeaderElement.Presence]);
	function requiresDocumentSession(response) {
		const composition = mapCompositionDtoToModel(response);
		return composition === null || composition.elements.some(element => SessionBoundElements.has(element));
	}

	const FailureEvent = Object.freeze({
		Mount: 'mount',
		Load: 'load'
	});
	class DocumentHeader {
		#container;
		#context;
		#application = null;
		#removeShell = null;
		#loading = Promise.resolve();
		#isUnmounted = false;
		constructor(container, context) {
			this.#container = container;
			this.#context = context;
			const problems = validateMountContext(container, context);
			if (problems.length > 0) {
				reportFailure(FailureEvent.Mount, `the mount context is not usable: ${problems.join(', ')}`);
				return;
			}
			this.#drawShell();
			this.#loading = this.#load();
		}
		unmount() {
			this.#isUnmounted = true;
			this.#removeShell?.();
			this.#removeShell = null;
			this.#application?.unmount();
			this.#application = null;
		}
		async rename(newName) {
			await this.#loading;
			if (this.#application === null) {
				return {
					success: false,
					refusal: RenameRefusal.Refused,
					message: ''
				};
			}
			return this.#application.rename(newName);
		}
		async #load() {
			const extension = await loadHeaderExtension();
			if (extension === null) {
				reportFailure(FailureEvent.Load, `the extension ${HeaderExtensionName} is not available`);
				return;
			}
			if (this.#isUnmounted) {
				return;
			}
			this.#application = new extension.HeaderApplication(this.#container, this.#context);
		}
		#drawShell() {
			const composition = mapCompositionDtoToModel(this.#context.composition);
			if (composition === null) {
				return;
			}
			this.#removeShell = renderHeaderShell(this.#container, {
				logoUrl: this.#context.logoUrl,
				objectName: toEditableName(composition.object.name, composition.object.extension),
				shouldRenderNameAsPageHeading: this.#context.shouldRenderNameAsPageHeading === true
			});
		}
	}
	function validateMountContext(container, context) {
		if (!main_core.Type.isPlainObject(context)) {
			return ['context'];
		}
		const problems = [];
		if (!main_core.Type.isElementNode(container)) {
			problems.push('container');
		}
		if (requiresDocumentSession(context.composition) && !main_core.Type.isStringFilled(context.documentSessionHash)) {
			problems.push('documentSessionHash');
		}
		if (!isEditorAdapter(context.adapter)) {
			problems.push('adapter');
		}
		if (!main_core.Type.isStringFilled(context.boostContainerId)) {
			problems.push('boostContainerId');
		}
		if (!main_core.Type.isString(context.logoUrl)) {
			problems.push('logoUrl');
		}
		if (!main_core.Type.isString(context.editUrl)) {
			problems.push('editUrl');
		}
		if (context.sessionBoost !== null && !isSessionBoostContext(context.sessionBoost)) {
			problems.push('sessionBoost');
		}
		if (!main_core.Type.isBoolean(context.shouldShowPromoImmediately)) {
			problems.push('shouldShowPromoImmediately');
		}
		if (context.shouldRenderNameAsPageHeading !== undefined && !main_core.Type.isBoolean(context.shouldRenderNameAsPageHeading)) {
			problems.push('shouldRenderNameAsPageHeading');
		}
		if (context.presentationAdapter !== undefined && !isPresentationAdapter(context.presentationAdapter)) {
			problems.push('presentationAdapter');
		}
		if (context.editModeAdapter !== undefined && !isEditModeAdapter(context.editModeAdapter)) {
			problems.push('editModeAdapter');
		}
		if (context.unifiedLinkSignature !== undefined && !main_core.Type.isString(context.unifiedLinkSignature)) {
			problems.push('unifiedLinkSignature');
		}
		if (context.fileChatAdapter !== undefined && (!main_core.Type.isObject(context.fileChatAdapter) || !main_core.Type.isFunction(context.fileChatAdapter.run))) {
			problems.push('fileChatAdapter');
		}
		return problems;
	}
	function isSessionBoostContext(boost) {
		return main_core.Type.isPlainObject(boost) && main_core.Type.isBoolean(boost.shouldShowWidgetInstantly) && main_core.Type.isPlainObject(boost.widgetViewOption) && main_core.Type.isStringFilled(boost.widgetViewOption.category) && main_core.Type.isStringFilled(boost.widgetViewOption.name);
	}
	function isEditorAdapter(adapter) {
		return main_core.Type.isObject(adapter) && main_core.Type.isFunction(adapter.subscribeToSaveStatus) && main_core.Type.isFunction(adapter.retrySave) && main_core.Type.isFunction(adapter.canRetrySave);
	}
	function isPresentationAdapter(adapter) {
		return main_core.Type.isObject(adapter) && main_core.Type.isFunction(adapter.enter) && main_core.Type.isFunction(adapter.exit) && main_core.Type.isFunction(adapter.subscribeToState) && main_core.Type.isFunction(adapter.isActive);
	}
	function isEditModeAdapter(adapter) {
		return main_core.Type.isObject(adapter) && main_core.Type.isFunction(adapter.enter) && main_core.Type.isFunction(adapter.exit) && main_core.Type.isFunction(adapter.getState) && main_core.Type.isFunction(adapter.subscribeToState);
	}
	function reportFailure(event, detail) {
		console.error(`[disk.document-header] ${event} failed: ${detail}`);
	}

	const SaveStatusInjectionKey = 'diskDocumentHeaderSaveStatus';
	const EditorAdapterInjectionKey = 'diskDocumentHeaderEditorAdapter';
	const EditUrlInjectionKey = 'diskDocumentHeaderEditUrl';
	const EditFormInjectionKey = 'diskDocumentHeaderEditForm';
	const ShowPromoImmediatelyInjectionKey = 'diskDocumentHeaderShowPromoImmediately';
	const NameAsPageHeadingInjectionKey = 'diskDocumentHeaderNameAsPageHeading';
	const PresentationAdapterInjectionKey = 'diskDocumentHeaderPresentationAdapter';
	const EditModeAdapterInjectionKey = 'diskDocumentHeaderEditModeAdapter';
	const FileChatAdapterInjectionKey = 'diskDocumentHeaderFileChatAdapter';

	const PresencePullContract = Object.freeze({
		moduleId: 'disk',
		command: 'documentPresence'
	});
	const PresenceActionContract = Object.freeze({
		enter: 'presenceEnter',
		heartbeat: 'presenceHeartbeat',
		leave: 'presenceLeave'
	});
	const PresenceConfirmationContract = Object.freeze({
		moduleId: 'disk',
		command: 'documentPresenceConfirm'
	});
	const PresenceConfirmationSubscriptionType = 'client';

	class PresenceChannel {
		#componentName;
		#pullClient;
		#channel = null;
		#isStopped = false;
		constructor(componentName, pullClient = null) {
			this.#componentName = componentName;
			this.#pullClient = pullClient;
		}
		async start(config) {
			if (this.#isStopped || this.#channel !== null) {
				return false;
			}
			const extension = await loadHeaderExtension();
			if (extension === null || this.#isStopped || this.#channel !== null) {
				return false;
			}
			this.#channel = new extension.PresenceChannel(this.#componentName, this.#pullClient);
			return this.#channel.start(config);
		}
		stop() {
			if (this.#isStopped) {
				return;
			}
			this.#isStopped = true;
			this.#channel?.stop();
		}
	}

	const HeaderServiceErrorCode = Object.freeze({
		Unexpected: 'UNEXPECTED',
		InvalidResponse: 'INVALID_RESPONSE'
	});
	const UnifiedLinkActionPrefix = 'disk.api.unifiedlinkactions';
	class DocumentHeaderService {
		#actionPrefix = 'disk.api.documentHeader';
		async getComposition(documentSessionHash, unifiedLinkSignature, shortLinkCode) {
			const request = {
				documentSessionHash,
				...signatureField(unifiedLinkSignature),
				...(main_core.Type.isStringFilled(shortLinkCode) ? {
					shortLinkCode
				} : {})
			};
			const response = await this.#runAction('getComposition', request);
			if (!response.success) {
				return response;
			}
			const composition = mapCompositionDtoToModel(response.data);
			return composition === null ? refuseInvalidResponse() : {
				success: true,
				data: composition
			};
		}
		async getPresence(documentSessionHash, unifiedLinkSignature) {
			const request = {
				documentSessionHash,
				...signatureField(unifiedLinkSignature)
			};
			const response = await this.#runAction('getPresence', request);
			if (!response.success) {
				return response;
			}
			const roster = mapPresenceDtoToModel(response.data);
			return roster === null ? refuseInvalidResponse() : {
				success: true,
				data: roster
			};
		}
		async rename(documentSessionHash, newName) {
			const request = {
				documentSessionHash,
				newName
			};
			const response = await this.#runAction('rename', request);
			return mapRenameResponse(response);
		}
		async renameByUnifiedLink(uniqueCode, newName) {
			const request = {
				uniqueCode,
				newName,
				autoCorrect: true,
				generateUniqueName: true
			};
			const response = await this.#runAction('rename', request, UnifiedLinkActionPrefix);
			if (!response.success) {
				return response;
			}
			const renamed = mapUnifiedLinkRenameDto(response.data);
			return renamed === null ? refuseInvalidResponse() : {
				success: true,
				data: renamed
			};
		}
		async #runAction(action, data, actionPrefix = this.#actionPrefix) {
			try {
				const response = await main_core.ajax.runAction(`${actionPrefix}.${action}`, {
					data
				});
				return {
					success: true,
					data: response.data
				};
			} catch (rejection) {
				return {
					success: false,
					error: extractError(rejection)
				};
			}
		}
	}
	function signatureField(unifiedLinkSignature) {
		return main_core.Type.isStringFilled(unifiedLinkSignature) ? {
			_uls: unifiedLinkSignature
		} : {};
	}
	function mapRenameResponse(response) {
		if (!response.success) {
			return response;
		}
		const renamed = mapRenameDto(response.data);
		return renamed === null ? refuseInvalidResponse() : {
			success: true,
			data: renamed
		};
	}
	function refuseInvalidResponse() {
		return {
			success: false,
			error: {
				code: HeaderServiceErrorCode.InvalidResponse,
				message: ''
			}
		};
	}
	function extractError(rejection) {
		const errors = main_core.Type.isPlainObject(rejection) ? rejection.errors : null;
		if (!main_core.Type.isArrayFilled(errors)) {
			return {
				code: HeaderServiceErrorCode.Unexpected,
				message: ''
			};
		}
		const [error] = errors;
		return {
			code: main_core.Type.isNil(error.code) || error.code === '' ? HeaderServiceErrorCode.Unexpected : String(error.code),
			message: main_core.Type.isString(error.message) ? error.message : ''
		};
	}
	const documentHeaderService = new DocumentHeaderService();

	const ConfirmationLifetime = 2000;
	let refusalPanel = null;
	async function copyLink(url) {
		if (!main_core.Type.isStringFilled(url)) {
			return false;
		}
		const copied = await writeToClipboard(url);
		if (copied) {
			hideRefusalPanel();
			const confirmation = main_core.Loc.getMessage('DISK_DOCUMENT_HEADER_LINK_COPIED') ?? '';
			ui_a11y.LiveAnnouncer.announce(confirmation);
			ui_notification.Center.notify({
				content: confirmation,
				autoHideDelay: ConfirmationLifetime,
				useAirDesign: true
			});
			return true;
		}
		showRefusalPanel(url);
		return false;
	}
	async function writeToClipboard(url) {
		if (window.isSecureContext && main_core.Type.isFunction(navigator.clipboard?.writeText)) {
			try {
				await navigator.clipboard.writeText(url);
				return true;
			} catch {
			}
		}
		const legacyClipboard = main_core.Reflection.getClass('BX.clipboard');
		return main_core.Type.isFunction(legacyClipboard?.copy) && legacyClipboard.copy(url) === true;
	}
	function showRefusalPanel(url) {
		hideRefusalPanel();
		const message = main_core.Loc.getMessage('DISK_DOCUMENT_HEADER_COPY_LINK_ERROR') ?? '';
		ui_a11y.LiveAnnouncer.announce(message, 'assertive');
		const panel = new ui_notificationPanel.NotificationPanel({
			id: null,
			styleClass: '',
			content: message,
			backgroundColor: 'var(--ui-color-accent-main-alert)',
			textColor: 'var(--ui-color-base-white-fixed)',
			crossColor: 'var(--ui-color-base-white-fixed)',
			leftIcon: new ui_iconSet_api_core.Icon({
				icon: ui_iconSet_api_core.Main.WARNING_ALARM,
				color: 'var(--ui-color-base-white-fixed)'
			}),
			rightButtons: [new ui_buttons.Button({
				text: main_core.Loc.getMessage('DISK_DOCUMENT_HEADER_RETRY_BUTTON') ?? '',
				size: ui_buttons.ButtonSize.EXTRA_SMALL,
				color: ui_buttons.ButtonColor.LIGHT_BORDER,
				collapsedIcon: '',
				noCaps: true,
				round: true,
				onclick: () => copyLink(url)
			})],
			showCloseIcon: true,
			zIndex: null,
			events: null
		});
		panel.subscribe('onHide', () => {
			if (refusalPanel === panel) {
				refusalPanel = null;
			}
		});
		refusalPanel = panel;
		panel.show();
	}
	function hideRefusalPanel() {
		if (refusalPanel !== null) {
			refusalPanel.hide();
			refusalPanel = null;
		}
	}

	function showBoost(_request) {
		return Promise.resolve();
	}

	const PromoGateLoadLimit = 3000;
	async function loadPromoGate(analytics = null, limitMs = null) {
		try {
			const extension = await (limitMs === null ? loadPackage() : loadPackageWithin(limitMs));
			return extension === null ? null : new extension.OnlyOfficePromoActions(false, analytics);
		} catch {
			return null;
		}
	}
	async function loadPackageWithin(limitMs) {
		let giveUp = null;
		const expiration = new Promise(resolve => {
			giveUp = setTimeout(() => resolve(null), limitMs);
		});
		try {
			return await Promise.race([loadPackage(), expiration]);
		} finally {
			if (giveUp !== null) {
				clearTimeout(giveUp);
			}
		}
	}
	function loadPackage() {
		return main_core.Runtime.loadExtension('disk.onlyoffice-promo-actions');
	}

	async function showPromo(anchor) {
		if (anchor === null) {
			return;
		}
		const gate = await loadPromoGate();
		if (gate === null || !gate.shouldShow()) {
			return;
		}
		gate.show(anchor, true);
	}

	async function loadMenu() {
		try {
			const extension = await main_core.Runtime.loadExtension('ui.system.menu.vue');
			return extension.BMenu;
		} catch {
			return null;
		}
	}
	async function loadPopover() {
		try {
			const [placement, vue] = await Promise.all([main_core.Runtime.loadExtension('ui.system.popover'), main_core.Runtime.loadExtension('ui.system.popover.vue')]);
			return {
				component: vue.BPopover,
				position: placement.PopoverPosition.Bottom,
				alignment: placement.PopoverAlignment.End
			};
		} catch {
			return null;
		}
	}
	async function loadInfoHelper() {
		try {
			const extension = await main_core.Runtime.loadExtension('ui.info-helper');
			return extension.InfoHelper ?? null;
		} catch {
			return null;
		}
	}
	async function loadAvatar() {
		try {
			const extension = await main_core.Runtime.loadExtension('ui.vue3.components.avatar');
			return extension.Avatar ?? null;
		} catch {
			return null;
		}
	}
	async function loadInput() {
		try {
			const extension = await main_core.Runtime.loadExtension('ui.system.input.vue');
			return {
				component: extension.BInput,
				size: extension.InputSize.Lg,
				design: extension.InputDesign.Naked
			};
		} catch {
			return null;
		}
	}

	const BLOCKED_BY_FEATURE = 'blocked-by-feature';
	const RestrictionSlider = Object.freeze({
		board: 'limit_office_share_file',
		document: 'limit_office_files_access_permissions'
	});
	let dialog = null;
	let opening = null;
	async function openAccess(composition) {
		if (composition.access.controlType === BLOCKED_BY_FEATURE) {
			await showRestriction$1(composition.objectType);
			return;
		}
		await openAccessPopup(composition.object.id, composition.object.uniqueCode, shouldOpenChatInNewTab(composition));
	}
	function shouldOpenChatInNewTab(composition) {
		return composition.elements.includes(HeaderElement.SaveStatus);
	}
	async function showRestriction$1(objectType) {
		const infoHelper = await resolveInfoHelper();
		infoHelper?.show(RestrictionSlider[objectType]);
	}
	async function resolveInfoHelper() {
		const present = main_core.Reflection.getClass('top.BX.UI.InfoHelper') ?? main_core.Reflection.getClass('BX.UI.InfoHelper');
		return present ?? loadInfoHelper();
	}
	async function openAccessPopup(objectId, uniqueCode, openChatInNewTab = false) {
		if (!main_core.Type.isNumber(objectId) || objectId <= 0) {
			return;
		}
		if (opening !== null) {
			await opening;
			return;
		}
		opening = openDialog(objectId, uniqueCode, openChatInNewTab);
		try {
			await opening;
		} finally {
			opening = null;
		}
	}
	async function openDialog(objectId, uniqueCode, openChatInNewTab) {
		try {
			const extension = await main_core.Runtime.loadExtension('disk.sharing-access-popup');
			dialog ??= new extension.SharingPopupDialog();
			await dialog.open({
				objectId,
				uniqueCode: main_core.Type.isStringFilled(uniqueCode) ? uniqueCode : null,
				openChatInNewTab
			});
		} catch {
			dialog = null;
		}
	}

	const BeforeStartEditEvent = 'Disk.DocumentHeader:onBeforeStartEdit';
	const ServerChosenEditor = 'onlyoffice';
	const AnalyticsDocumentTypes = {
		docx: 'doc',
		xlsx: 'sheet',
		pptx: 'pres'
	};
	async function startEdit(request) {
		if (request.editorCode !== '' && request.editorCode !== ServerChosenEditor) {
			return openInEditor(request.editorCode, request.composition);
		}
		if (isHtmlDocument(request.composition)) {
			return openEditor(request.editUrl, request.editForm) ? 'opened' : 'unavailable';
		}
		const gate = await loadPromoGate(describeOpening(request.composition), PromoGateLoadLimit);
		if (request.isStillWanted !== undefined && !request.isStillWanted()) {
			return 'unavailable';
		}
		if (gate !== null && gate.shouldShow()) {
			showRestriction(gate, request);
			return 'refused';
		}
		return openEditor(request.editUrl, request.editForm) ? 'opened' : 'unavailable';
	}
	function isHtmlDocument(composition) {
		return composition !== null && ['html', 'htm'].includes(composition.object.extension.toLowerCase());
	}
	function showRestriction(gate, request) {
		gate.show(request.trigger, true);
		ui_analytics.sendData({
			tool: 'docs',
			category: 'docs',
			event: 'oo_limit_edit',
			...describeOpening(request.composition)
		});
	}
	function describeOpening(composition) {
		if (composition === null) {
			return {};
		}
		const {
			extension,
			id
		} = composition.object;
		return {
			c_sub_section: 'old_element',
			c_element: 'view_mode',
			p3: AnalyticsDocumentTypes[extension] ?? extension,
			p4: `fileId_${id}`
		};
	}
	function openEditor(url, form) {
		if (!main_core.Type.isStringFilled(url)) {
			return false;
		}
		main_core_events.EventEmitter.emit(BeforeStartEditEvent);
		if (main_core.Type.isPlainObject(form)) {
			postForm(url, form);
			return true;
		}
		const sidePanel = main_core.Reflection.getClass('BX.SidePanel.Instance') ?? null;
		const slider = sidePanel === null ? null : sidePanel.getSliderByWindow(window);
		if (sidePanel === null || slider === null) {
			main_core.Page.redirect(url);
			return true;
		}
		const customLeftBoundary = slider.getCustomLeftBoundary();
		slider.close();
		sidePanel.open(url, {
			width: '100%',
			customLeftBoundary,
			cacheable: false,
			allowChangeHistory: false,
			data: {
				documentEditor: true
			}
		});
		return true;
	}
	function postForm(url, fields) {
		const form = document.createElement('form');
		form.method = 'post';
		form.action = url;
		Object.entries(fields).forEach(([name, value]) => {
			const input = document.createElement('input');
			input.type = 'hidden';
			input.name = name;
			input.value = value;
			form.append(input);
		});
		document.body.append(form);
		form.submit();
	}
	async function openInEditor(serviceCode, composition) {
		if (composition === null) {
			return 'unavailable';
		}
		try {
			await main_core.Runtime.loadExtension('disk.viewer.actions');
			const actions = main_core.Reflection.getClass('BX.Disk.Viewer.Actions') ?? null;
			if (actions === null) {
				return 'unavailable';
			}
			actions.runActionEdit({
				objectId: composition.object.id,
				name: composition.object.name,
				serviceCode
			});
			return 'opened';
		} catch {
			return 'unavailable';
		}
	}

	class FullscreenPresentation {
		#container;
		#isActive = false;
		#isNativeActive = false;
		#isRequestedByButton = false;
		#listeners = new Set();
		#fullscreenChangeHandler;
		#keyDownHandler;
		constructor(container) {
			this.#container = container;
			this.#fullscreenChangeHandler = () => this.#handleFullscreenChange();
			this.#keyDownHandler = event => this.#handleKeyDown(event);
			main_core.Event.bind(document, 'fullscreenchange', this.#fullscreenChangeHandler);
			main_core.Event.bind(document, 'keydown', this.#keyDownHandler);
		}
		enter() {
			if (this.#isActive || document.fullscreenElement) {
				return;
			}
			this.#isRequestedByButton = true;
			let request = null;
			if (main_core.Type.isFunction(this.#container.requestFullscreen)) {
				try {
					request = this.#container.requestFullscreen();
				} catch {
					request = null;
				}
			}
			this.#setActive(true);
			if (request instanceof Promise) {
				request.catch(() => {});
			}
		}
		exit() {
			if (!this.#isActive && document.fullscreenElement !== this.#container) {
				return;
			}
			this.#isRequestedByButton = false;
			if (document.fullscreenElement === this.#container && main_core.Type.isFunction(document.exitFullscreen)) {
				try {
					const request = document.exitFullscreen();
					if (request instanceof Promise) {
						request.catch(() => {});
					}
				} catch {
				}
				return;
			}
			this.#setActive(false);
		}
		isActive() {
			return this.#isActive;
		}
		subscribeToState(listener) {
			this.#listeners.add(listener);
			return () => {
				this.#listeners.delete(listener);
			};
		}
		destroy() {
			main_core.Event.unbind(document, 'fullscreenchange', this.#fullscreenChangeHandler);
			main_core.Event.unbind(document, 'keydown', this.#keyDownHandler);
			this.#listeners.clear();
		}
		#setActive(isActive) {
			if (this.#isActive === isActive) {
				return;
			}
			this.#isActive = isActive;
			this.#listeners.forEach(listener => listener(isActive));
		}
		#handleFullscreenChange() {
			if (document.fullscreenElement === this.#container) {
				this.#isNativeActive = true;
				this.#setActive(true);
				if (!this.#isRequestedByButton) {
					this.exit();
				}
				return;
			}
			if (this.#isNativeActive) {
				this.#isNativeActive = false;
				this.#isRequestedByButton = false;
				this.#setActive(false);
			}
		}
		#handleKeyDown(event) {
			if (event.key === 'Escape' && this.#isActive) {
				this.exit();
			}
		}
	}

	const HeaderErrorCode = Object.freeze({
		NoDocumentSession: 'NO_DOCUMENT_SESSION'
	});

	async function loadPullClient() {
		try {
			const extension = await main_core.Runtime.loadExtension('pull.client');
			return extension.PullClient ?? null;
		} catch {
			return null;
		}
	}

	exports.BeforeStartEditEvent = BeforeStartEditEvent;
	exports.CaptionsFitWidth = CaptionsFitWidth;
	exports.DocumentHeader = DocumentHeader;
	exports.EditFormInjectionKey = EditFormInjectionKey;
	exports.EditModeAdapterInjectionKey = EditModeAdapterInjectionKey;
	exports.EditUrlInjectionKey = EditUrlInjectionKey;
	exports.EditorAdapterInjectionKey = EditorAdapterInjectionKey;
	exports.FileChatAdapterInjectionKey = FileChatAdapterInjectionKey;
	exports.FullscreenPresentation = FullscreenPresentation;
	exports.HeaderElement = HeaderElement;
	exports.HeaderErrorCode = HeaderErrorCode;
	exports.HeaderServiceErrorCode = HeaderServiceErrorCode;
	exports.HeaderWidthLevel = HeaderWidthLevel;
	exports.IconWordsFitWidth = IconWordsFitWidth;
	exports.NameAsPageHeadingInjectionKey = NameAsPageHeadingInjectionKey;
	exports.PresenceActionContract = PresenceActionContract;
	exports.PresenceChannel = PresenceChannel;
	exports.PresenceConfirmationContract = PresenceConfirmationContract;
	exports.PresenceConfirmationSubscriptionType = PresenceConfirmationSubscriptionType;
	exports.PresencePullContract = PresencePullContract;
	exports.PresentationAdapterInjectionKey = PresentationAdapterInjectionKey;
	exports.RenameRefusal = RenameRefusal;
	exports.SaveStatusInjectionKey = SaveStatusInjectionKey;
	exports.ServerChosenEditor = ServerChosenEditor;
	exports.ShowPromoImmediatelyInjectionKey = ShowPromoImmediatelyInjectionKey;
	exports.copyLink = copyLink;
	exports.documentHeaderService = documentHeaderService;
	exports.loadAvatar = loadAvatar;
	exports.loadInfoHelper = loadInfoHelper;
	exports.loadInput = loadInput;
	exports.loadMenu = loadMenu;
	exports.loadPopover = loadPopover;
	exports.loadPromoGate = loadPromoGate;
	exports.loadPullClient = loadPullClient;
	exports.mapCompositionDtoToModel = mapCompositionDtoToModel;
	exports.mapPresenceDtoToModel = mapPresenceDtoToModel;
	exports.mapRenameDto = mapRenameDto;
	exports.observeContainerWidth = observeContainerWidth;
	exports.openAccess = openAccess;
	exports.openAccessPopup = openAccessPopup;
	exports.resolveAdaptation = resolveAdaptation;
	exports.showBoost = showBoost;
	exports.showPromo = showPromo;
	exports.startEdit = startEdit;
	exports.toEditableName = toEditableName;
	exports.toStoredName = toStoredName;

})(this.BX.Disk = this.BX.Disk || {}, BX, BX.UI.System.Typography, BX.UI.Accessibility, BX.UI, BX.UI.IconSet, window, BX.UI.Notification, BX.UI, BX.Event, BX.UI.Analytics);
//# sourceMappingURL=document-header.bundle.js.map
