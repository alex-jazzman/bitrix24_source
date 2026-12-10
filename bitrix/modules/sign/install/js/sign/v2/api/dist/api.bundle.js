/* eslint-disable */
this.BX = this.BX || {};
this.BX.Sign = this.BX.Sign || {};
(function (exports, main_core, sign_type, ui_notification, ui_sidepanelContent) {
	'use strict';

	const ENCODED_FILE_NAME_PATTERN = /filename\*=utf-8''([^;]+)/i;
	const QUOTED_FILE_NAME_PATTERN = /filename="([^"]*)"/i;
	function decodeFileName(encodedFileName) {
		if (!main_core.Type.isStringFilled(encodedFileName)) {
			return null;
		}
		try {
			return decodeURIComponent(encodedFileName.trim());
		} catch {
			return null;
		}
	}
	function getFileNameFromContentDisposition(contentDisposition) {
		if (!main_core.Type.isStringFilled(contentDisposition)) {
			return null;
		}
		const encodedFileName = decodeFileName(contentDisposition.match(ENCODED_FILE_NAME_PATTERN)?.[1]);
		if (main_core.Type.isStringFilled(encodedFileName)) {
			return encodedFileName;
		}
		const quotedFileName = contentDisposition.match(QUOTED_FILE_NAME_PATTERN)?.[1];
		return main_core.Type.isStringFilled(quotedFileName) ? quotedFileName : null;
	}

	function isFilledMessage(message) {
		return main_core.Type.isString(message) && message.trim() !== '';
	}
	function getErrorMessage(sortedErrors, ...fallbacks) {
		const messages = [...sortedErrors.map(error => error.message), ...fallbacks];
		return messages.find(message => isFilledMessage(message)) ?? '';
	}

	function getErrorSortCode(error, connectionErrorCode) {
		const {
			code
		} = error;
		if (code === connectionErrorCode) {
			return 0;
		}
		if (main_core.Type.isString(code) && code !== '') {
			return 1;
		}
		return 2;
	}
	function getSortedErrors(errors, connectionErrorCode) {
		return [...errors].sort((firstError, secondError) => getErrorSortCode(firstError, connectionErrorCode) - getErrorSortCode(secondError, connectionErrorCode));
	}

	const SIGN_CLIENT_CONNECTION_ERROR_CODE = 'SIGN_CLIENT_CONNECTION_ERROR';
	const AJAX_CONTROLLER_URL = '/bitrix/services/main/ajax.php';
	const DOWNLOAD_FRAME_TTL = 5 * 60 * 1000;
	let downloadFrameSequence = 0;
	// How many entities of the set the answer leaves out. It travels with the file so that the
	// caller needs no second call to warn about them.
	const SKIPPED_COUNT_HEADER = 'X-Sign-Skipped-Count';
	function notify(content) {
		ui_notification.UI.Notification.Center.notify({
			content: main_core.Text.encode(content),
			autoHideDelay: 4000
		});
	}
	function showClientConnectionError() {
		const stub = new ui_sidepanelContent.StubNotAvailable({
			title: main_core.Loc.getMessage('SIGN_JS_V2_API_ERROR_CLIENT_CONNECTION_TITLE'),
			desc: main_core.Loc.getMessage('SIGN_JS_V2_API_ERROR_CLIENT_CONNECTION_DESC'),
			type: ui_sidepanelContent.StubType.noConnection,
			link: {
				text: main_core.Loc.getMessage('SIGN_JS_V2_API_ERROR_CLIENT_CONNECTION_LINK_TEXT'),
				value: '18740976',
				type: ui_sidepanelContent.StubLinkType.helpdesk
			}
		});
		stub.openSlider();
	}
	async function request(method, endpoint, data, notifyError = true, suppressErrorNotification = null) {
		const config = {
			method
		};
		{
			Object.assign(config, {
				data
			}, {
				preparePost: false,
				headers: [{
					name: 'Content-Type',
					value: 'application/json'
				}]
			});
		}
		try {
			const response = await main_core.ajax.runAction(endpoint, config);
			if (response.errors?.length > 0) {
				throw new Error(response.errors[0].message);
			}
			return response.data;
		} catch (ex) {
			if (!notifyError) {
				return ex;
			}
			if (suppressErrorNotification?.(ex) === true) {
				throw ex;
			}
			const {
				message = `Error in ${endpoint}`,
				errors = []
			} = ex;
			const sortedErrors = getSortedErrors(errors, SIGN_CLIENT_CONNECTION_ERROR_CODE);
			const errorCode = sortedErrors[0]?.code ?? '';
			if (errorCode === SIGN_CLIENT_CONNECTION_ERROR_CODE) {
				showClientConnectionError();
				throw ex;
			}
			if (errorCode === 'LICENSE_LIMITATIONS') {
				top.BX.UI.InfoHelper.show('limit_office_e_signature_box');
				throw ex;
			}
			if (errorCode === 'SIGN_DOCUMENT_INCORRECT_STATUS') {
				const stub = new ui_sidepanelContent.StubNotAvailable({
					title: main_core.Loc.getMessage('SIGN_DOCUMENT_INCORRECT_STATUS_STUB_TITLE'),
					desc: main_core.Loc.getMessage('SIGN_DOCUMENT_INCORRECT_STATUS_STUB_DESC'),
					type: ui_sidepanelContent.StubType.notAvailable
				});
				stub.openSlider();

				// close previous slider (with editor)
				const slider = BX.SidePanel.Instance.getTopSlider();
				const onSliderCloseHandler = e => {
					if (slider !== e.getSlider()) {
						return;
					}
					window.top.BX.removeCustomEvent(slider.getWindow(), 'SidePanel.Slider:onClose', onSliderCloseHandler);
					const sliders = window.top.BX.SidePanel.Instance.getOpenSliders();
					for (let i = sliders.length - 2; i >= 0; i--) {
						if (sliders[i].getUrl().startsWith('/sign/doc/')) {
							sliders[i].close();
							return;
						}
					}
				};
				window.top.BX.addCustomEvent(slider.getWindow(), 'SidePanel.Slider:onClose', onSliderCloseHandler);
				throw ex;
			}
			if (errorCode === 'B2E_RESTRICTED_ON_TARIFF' || errorCode === 'B2E_SIGNERS_LIMIT_REACHED_ON_TARIFF') {
				top.BX.UI.InfoHelper.show('limit_office_e_signature');
				throw ex;
			}
			notify(getErrorMessage(sortedErrors, main_core.Loc.getMessage('SIGN_JS_V2_API_ERROR_COMMON'), message));
			throw ex;
		}
	}
	function post(endpoint, data = null, notifyError = true, suppressErrorNotification = null) {
		return request('POST', endpoint, data, notifyError, suppressErrorNotification);
	}
	function createDownloadForm(endpoint, frameName) {
		return main_core.Dom.create('form', {
			attrs: {
				method: 'post',
				action: `${AJAX_CONTROLLER_URL}?action=${encodeURIComponent(endpoint)}`,
				target: frameName
			},
			style: {
				display: 'none'
			}
		});
	}
	function postDownload(endpoint, data) {
		downloadFrameSequence += 1;
		const frameName = `sign-download-${Date.now()}-${downloadFrameSequence}`;
		const frame = main_core.Dom.create('iframe', {
			attrs: {
				name: frameName,
				title: '',
				'aria-hidden': 'true'
			},
			style: {
				display: 'none'
			}
		});
		const form = createDownloadForm(endpoint, frameName);
		const appendField = (name, value) => {
			const field = main_core.Dom.create('input', {
				attrs: {
					type: 'hidden',
					name,
					value: String(value)
				}
			});
			main_core.Dom.append(field, form);
			return field;
		};
		const csrfField = appendField('sessid', main_core.Loc.getMessage('bitrix_sessid'));
		Object.entries(data).forEach(([name, value]) => {
			if (main_core.Type.isArray(value)) {
				value.forEach(item => appendField(`${name}[]`, item));
				return;
			}
			appendField(name, value);
		});
		let cleanupTimeout = null;
		const cleanup = () => {
			if (cleanupTimeout !== null) {
				clearTimeout(cleanupTimeout);
			}
			main_core.Event.unbind(frame, 'load', onFrameLoad);
			main_core.Dom.remove(form);
			main_core.Dom.remove(frame);
		};
		let csrfWasRetried = false;
		const onFrameLoad = () => {
			let responseText = '';
			try {
				responseText = frame.contentDocument?.body?.textContent?.trim() ?? '';
			} catch {
				responseText = 'unreadable response';
			}

			// The initial about:blank document and a successful attachment have no response body.
			if (responseText === '') {
				return;
			}
			let errors = [];
			try {
				const response = JSON.parse(responseText);
				errors = main_core.Type.isArray(response?.errors) ? response.errors : [];
			} catch {
				// A non-JSON response is still a failed download and needs a common error notification.
			}
			const rotatedCsrfToken = getRotatedCsrfToken(errors);
			if (!csrfWasRetried && rotatedCsrfToken !== null) {
				csrfWasRetried = true;
				main_core.Loc.setMessage('bitrix_sessid', rotatedCsrfToken);
				csrfField.value = rotatedCsrfToken;
				csrfField.setAttribute('value', rotatedCsrfToken);
				if (frame.contentDocument?.body) {
					frame.contentDocument.body.textContent = '';
				}
				form.submit();
				return;
			}
			const sortedErrors = getSortedErrors(errors, SIGN_CLIENT_CONNECTION_ERROR_CODE);
			notify(getErrorMessage(sortedErrors, main_core.Loc.getMessage('SIGN_JS_V2_API_ERROR_COMMON'), `Error in ${endpoint}`));
			cleanup();
		};
		main_core.Event.bind(frame, 'load', onFrameLoad);
		main_core.Dom.append(frame, document.body);
		main_core.Dom.append(form, document.body);
		form.submit();
		cleanupTimeout = setTimeout(cleanup, DOWNLOAD_FRAME_TTL);
	}

	// The file of a successful answer always comes as an attachment: Content-Disposition is set by
	// \CFile::viewByUser for every Engine\Response\File. Anything else - an error json, a page of an
	// intermediate node, the output of a fatal error - is not the file that was asked for.
	function isAttachment(response) {
		return (response.headers.get('Content-Disposition') ?? '').trim().toLowerCase().startsWith('attachment');
	}
	function getSkippedCount(response) {
		const count = Number.parseInt(response.headers.get(SKIPPED_COUNT_HEADER) ?? '', 10);
		return Number.isInteger(count) && count > 0 ? count : 0;
	}
	async function getResponseErrors(response) {
		try {
			const {
				errors
			} = await response.json();
			return main_core.Type.isArray(errors) ? errors : [];
		} catch {
			return [];
		}
	}
	async function fetchFile(endpoint, data) {
		try {
			const headers = {
				'Content-Type': 'application/json',
				'X-Bitrix-Csrf-Token': main_core.Loc.getMessage('bitrix_sessid')
			};

			// main/services/ajax.php reads the site out of this header before the prolog, so without it
			// a multisite portal answers in the context of its default site and the file arrives named
			// in another language. Sent only when the page really knows the site, exactly as
			// BX.ajax.runAction does: an absent message would travel as the string `undefined`.
			const siteId = main_core.Loc.getMessage('SITE_ID');
			if (main_core.Type.isStringFilled(siteId)) {
				headers['X-Bitrix-Site-Id'] = siteId;
			}
			return await fetch(`${AJAX_CONTROLLER_URL}?action=${endpoint}`, {
				method: 'POST',
				credentials: 'same-origin',
				headers,
				body: JSON.stringify(data)
			});
		} catch {
			const content = main_core.Loc.getMessage('SIGN_JS_V2_API_ERROR_COMMON');
			notify(content);
			throw new Error(content);
		}
	}

	// The token of a rotated session travels back with the refusal, exactly as BX.ajax.runAction gets
	// it: the caller stores the new one and repeats the request once.
	function getRotatedCsrfToken(errors) {
		const csrf = errors.find(error => error?.code === 'invalid_csrf')?.customData?.csrf;
		return main_core.Type.isStringFilled(csrf) ? csrf : null;
	}
	async function readFileBlob(response) {
		try {
			return await response.blob();
		} catch {
			const content = main_core.Loc.getMessage('SIGN_JS_V2_API_ERROR_COMMON');
			notify(content);
			throw new Error(content);
		}
	}
	async function postFile(endpoint, data) {
		let response = await fetchFile(endpoint, data);
		let errors = [];
		if (!response.ok || !isAttachment(response)) {
			errors = await getResponseErrors(response);
			const rotatedCsrf = getRotatedCsrfToken(errors);
			if (rotatedCsrf !== null) {
				main_core.Loc.setMessage('bitrix_sessid', rotatedCsrf);
				response = await fetchFile(endpoint, data);
				errors = response.ok && isAttachment(response) ? [] : await getResponseErrors(response);
			}
		}
		if (!response.ok || !isAttachment(response)) {
			const sortedErrors = getSortedErrors(errors, SIGN_CLIENT_CONNECTION_ERROR_CODE);
			const content = getErrorMessage(sortedErrors, main_core.Loc.getMessage('SIGN_JS_V2_API_ERROR_COMMON'), `Error in ${endpoint}`);
			notify(content);
			throw new Error(content);
		}

		// The body is read after the headers already promised a file, so a connection lost here throws
		// past the fetch above: without its own notification the failure would reach the user as a
		// download that never starts.
		const blob = await readFileBlob(response);
		return {
			blob,
			fileName: getFileNameFromContentDisposition(response.headers.get('Content-Disposition')),
			skippedCount: getSkippedCount(response)
		};
	}

	class TemplateApi {
		getList() {
			return post('sign.api_v1.b2e.document.template.list');
		}
		completeTemplate(templateUid, folderId) {
			return post('sign.api_v1.b2e.document.template.complete', {
				uid: templateUid,
				folderId
			});
		}
		send(templateUid, fields, isOnboarding = false, externalId = null, externalDate = null) {
			return post('sign.api_v1.b2e.document.template.send', {
				uid: templateUid,
				fields,
				isOnboarding,
				externalId,
				externalDate
			});
		}
		getFields(templateUid) {
			return post('sign.api_v1.b2e.document.template.getFields', {
				uid: templateUid
			});
		}
		exportBlank(templateId) {
			return post('sign.api_v1.b2e.document.template.export', {
				templateId
			}, true);
		}
		prepareBlankDownload(entities) {
			return post('sign.api_v1.b2e.document.template.blank.prepareDownload', {
				entities
			});
		}
		downloadBlank(entities) {
			return postFile('sign.api_v1.b2e.document.template.blank.download', {
				entities
			});
		}
		importBlank(serializedTemplate) {
			return post('sign.api_v1.b2e.document.template.import', {
				serializedTemplate
			}, true);
		}
		changeVisibility(templateId, visibility) {
			return post('sign.api_v1.b2e.document.template.changeVisibility', {
				templateId,
				visibility
			});
		}
		copy(templateId, folderId) {
			return post('sign.api_v1.b2e.document.template.copy', {
				templateId,
				folderId
			});
		}
		moveToFolder(entities, folderId) {
			return post('sign.api_v1.b2e.document.template.moveToFolder', {
				entities,
				folderId
			});
		}
		delete(templateId) {
			return post('sign.api_v1.b2e.document.template.delete', {
				templateId
			});
		}

		// The toast is suppressed on purpose: the popup shows the outcome of the check itself, and a
		// notification on top of it would say the same thing twice. Suppression goes through the filter
		// rather than notifyError: false, because the latter resolves the promise with the error object
		// and the caller takes it for an answer.
		getUsages(templateId) {
			return post('sign.api_v1.b2e.document.template.getUsages', {
				templateId
			}, true, () => true);
		}
		deleteEntities(entities) {
			return post('sign.api_v1.b2e.document.template.deleteEntities', {
				entities
			});
		}
		registerDocuments(templateIds, excludeRejected = true) {
			return post('sign.api_v1.b2e.document.template.registerDocuments', {
				templateIds,
				excludeRejected
			});
		}
		setupSigners(documentIds, signers, excludeRejected) {
			return post('sign.api_v1.b2e.document.template.setupSigners', {
				documentIds,
				signers,
				excludeRejected
			});
		}
		installOnboardingTemplate() {
			return post('sign.api_v1.b2e.document.template.installOnboardingTemplate', {});
		}
	}

	class TemplateFolderApi {
		create(title) {
			return post('sign.api_v1.b2e.document.templateFolder.create', {
				title
			});
		}
		rename(folderId, newTitle) {
			return post('sign.api_v1.b2e.document.templateFolder.rename', {
				folderId,
				newTitle
			});
		}
		delete(folderId) {
			return post('sign.api_v1.b2e.document.templateFolder.delete', {
				folderId
			});
		}
		changeVisibility(folderId, visibility) {
			return post('sign.api_v1.b2e.document.templateFolder.changeVisibility', {
				folderId,
				visibility
			});
		}
		getListByDepthLevel(depthLevel) {
			return post('sign.api_v1.b2e.document.templateFolder.listByDepthLevel', {
				depthLevel
			});
		}
	}

	class SignersListApi {
		deleteSignersList(listId, notifyError = true) {
			return post('sign.api_v1.b2e.signers.deleteList', {
				listId
			}, notifyError);
		}
		copySignersList(listId, notifyError = true) {
			return post('sign.api_v1.b2e.signers.copyList', {
				listId
			}, notifyError);
		}
		deleteSignersFromList(listId, userIds, notifyError = true) {
			return post('sign.api_v1.b2e.signers.deleteSignersFromList', {
				listId,
				userIds
			}, notifyError);
		}
		createList(title, notifyError = true) {
			return post('sign.api_v1.b2e.signers.createList', {
				title
			}, notifyError);
		}
		renameList(listId, title, notifyError = true) {
			return post('sign.api_v1.b2e.signers.renameList', {
				listId,
				title
			}, notifyError);
		}
		addSignersToList(listId, members, excludeRejected = true, notifyError = true) {
			return post('sign.api_v1.b2e.signers.addSignersToList', {
				listId,
				members,
				excludeRejected
			}, notifyError);
		}
		pinList(listId, notifyError = true) {
			return post('sign.api_v1.b2e.signers.pinList', {
				listId
			}, notifyError);
		}
		unpinList(listId, notifyError = true) {
			return post('sign.api_v1.b2e.signers.unpinList', {
				listId
			}, notifyError);
		}
		getFeedRecipients(listId, notifyError = true) {
			return post('sign.api_v1.b2e.signers.getFeedRecipients', {
				listId
			}, notifyError);
		}
		createChat(listId, notifyError = true) {
			return post('sign.api_v1.integration.im.groupChat.createSignersListChat', {
				listId
			}, notifyError);
		}
	}

	/**
	 * Personal state of the placeholder panel as the server keeps it: the codes of the recently copied
	 * fields, the most recent one first.
	 */

	class PlaceholderApi {
		list(clearCache = false, uid = null) {
			const data = {
				clearCache
			};
			if (main_core.Type.isStringFilled(uid)) {
				data.uid = uid;
			}
			return post('sign.api_v1.b2e.document.placeholder.list', data);
		}
		listByHcmLinkCompanyId(hcmLinkCompanyId, uid = null) {
			const data = {
				hcmLinkCompanyId
			};
			if (main_core.Type.isStringFilled(uid)) {
				data.uid = uid;
			}
			return post('sign.api_v1.b2e.document.placeholder.listByHcmLinkId', data);
		}
		saveLastSelectionBySelectorType(selectorType, value) {
			return post('sign.api_v1.b2e.document.placeholder.saveLastSelectionBySelectorType', {
				selectorType,
				value
			});
		}
		getLastSelectionBySelectorType(selectorType) {
			return post('sign.api_v1.b2e.document.placeholder.getLastSelectionBySelectorType', {
				selectorType
			});
		}

		/**
		 * Personal state is a convenience, so a refusal must stay silent: `notifyError = false` keeps the
		 * common toast away and makes `request()` resolve with the error object instead of rejecting.
		 */
		getPersonalSettings() {
			return post('sign.api_v1.b2e.document.placeholder.getPersonalSettings', {}, false);
		}

		/**
		 * A refusal stays silent here as well, for the same reason as in `getPersonalSettings()`.
		 *
		 * @param hcmLinkCompanyId the tab of the external human resources system sends the chosen company:
		 *   the server validates the field code against the collection the user really sees
		 */
		saveFieldUsage(code, hcmLinkCompanyId = null) {
			return post('sign.api_v1.b2e.document.placeholder.saveFieldUsage', {
				code,
				hcmLinkCompanyId
			}, false);
		}

		/**
		 * The server checks the permission again, and its refusal must reach the user: unlike the personal
		 * state, this request keeps the common error toast.
		 *
		 * @param category the field category the panel got with the item: `PROFILE` or `DYNAMIC_MEMBER`
		 */
		deleteField(fieldId, category) {
			return post('sign.api_v1.b2e.document.placeholder.deleteField', {
				fieldId,
				category
			});
		}
	}

	const BulkActionType = Object.freeze({
		approve: 'approve',
		reject: 'reject',
		download: 'download'
	});
	class MyDocumentsApi {
		getBulkActionProcessOptions({
			actionType,
			memberIds
		}) {
			return {
				controller: 'sign.api_v1.b2e.document.member',
				action: 'processBulk',
				params: {
					data: {
						actionType,
						memberIds: [...memberIds]
					}
				}
			};
		}
		downloadArchive(memberIds, format) {
			return postFile('sign.api_v1.b2e.document.member.downloadArchive', {
				memberIds: [...memberIds],
				format
			});
		}
	}

	class SafeFolderApi {
		create(title) {
			return post('sign.api_v1.b2e.document.safeFolder.create', {
				title
			});
		}
		rename(folderId, newTitle) {
			return post('sign.api_v1.b2e.document.safeFolder.rename', {
				folderId,
				newTitle
			});
		}

		// `targetFolderId` is `null` to move the folder content to the root ("no folder");
		// the backend requires it when the folder is not empty.
		delete(folderId, targetFolderId = null) {
			return post('sign.api_v1.b2e.document.safeFolder.delete', {
				folderId,
				targetFolderId
			});
		}
		getListByDepthLevel(depthLevel, limit = 50, offset = 0) {
			return post('sign.api_v1.b2e.document.safeFolder.listByDepthLevel', {
				depthLevel,
				limit,
				offset
			});
		}

		// `targetFolderId` is `null` for the root ("no folder").
		moveDocuments(documentIds, targetFolderId) {
			return post('sign.api_v1.b2e.document.safeFolder.moveDocuments', {
				documentIds,
				targetFolderId
			});
		}
		listPeople(folderId, category, limit, afterUserId) {
			return post('sign.api_v1.b2e.document.safeFolder.listPeople', {
				folderId,
				category,
				limit,
				afterUserId
			});
		}
	}

	/**
	 * Transport of the processes of the KEDO section. The catalog of the section answers what may be started,
	 * so the list, the fields of the form and the start itself all speak about the same process.
	 */
	class ProcessApi {
		/**
		 * Processes the employee may start. `limit` narrows the set for the submenu; the grid of the section
		 * asks for the same set without one.
		 */
		getAvailableList(limit = null, searchQuery = null) {
			return post('sign.api_v1.b2e.process.listAvailable', {
				limit,
				searchQuery
			});
		}

		/**
		 * Start fields of the process. An empty `fields` means the step of the parameters is skipped.
		 */
		getStartFields(processId) {
			return post('sign.api_v1.b2e.process.startFields', {
				processId
			});
		}

		/**
		 * The answer comes back before the processes do: the selection turns into a launch group served by a
		 * queue. A field the backend refused carries the name of the field in `customData.parameter`.
		 */
		start(processId, members, parameters = {}, excludeRefused = true) {
			return post('sign.api_v1.b2e.process.start', {
				processId,
				members,
				parameters,
				excludeRefused
			});
		}

		/**
		 * The top level of the list of what is already running - the launch groups. `limit` and `offset` are
		 * named by the caller: the backend types them as plain integers and its own page size is not a value
		 * the client may keep a copy of.
		 */
		getGroups(filter, limit, offset) {
			return post('sign.api_v1.b2e.process.list', {
				filter,
				limit,
				offset
			});
		}

		/**
		 * The composition of one launch group; asked for separately so a launch on thirty employees does not
		 * drag thirty rows into the first answer.
		 */
		getGroupProcesses(launchId, limit, offset) {
			return post('sign.api_v1.b2e.process.list', {
				launchId,
				limit,
				offset
			});
		}

		/**
		 * Rows that did not start in the term of their group go back into the queue. Without `itemId` the whole
		 * group is retried, with it - the named row alone.
		 */
		retry(launchId, itemId = null) {
			return post('sign.api_v1.b2e.process.retry', {
				launchId,
				itemId
			});
		}

		/**
		 * The process a document was created by - the same link as the cell of the documents, read backwards. A
		 * document created by no process is the ordinary case and answers with an empty `process`.
		 */
		getByDocument(documentId) {
			return post('sign.api_v1.b2e.process.getByDocument', {
				documentId
			});
		}
	}

	/**
	 * Transport of handing documents out to a group of employees. Both calls speak in entities of the
	 * selector and never in people: the composition of a group is read on the server, so the screen the
	 * group was chosen on never learns who stands behind it.
	 *
	 * A set of templates is sent as plain identifiers - a kit chosen in the field is unfolded by the caller
	 * through the data of its element, not by this transport.
	 */
	class HandOutApi {
		get(operationId, cursor = '', limit = 0) {
			return post('sign.api_v1.b2e.handOut.get', {
				operationId,
				cursor,
				limit
			});
		}

		/**
		 * Starts the hand-out. The answer comes back before the copies do: the operation and its positions
		 * are written, the queue builds the documents afterwards, so the caller gets the identifier of the
		 * operation and the volume it was accepted with.
		 */
		run(recipients, templateIds, deliveryMethods) {
			return post('sign.api_v1.b2e.handOut.run', {
				recipients,
				templateIds,
				deliveryMethods
			});
		}

		/**
		 * The volume the hand-out would have and what the person starting it should know beforehand. Nothing
		 * is written, so an unfilled field arrives as a warning of a successful answer and not as a refusal:
		 * the form asks about its own state on every change.
		 */
		previewVolume(recipients, templateIds, deliveryMethods) {
			return post('sign.api_v1.b2e.handOut.previewVolume', {
				recipients,
				templateIds,
				deliveryMethods
			});
		}
		downloadArchive(operationId, itemIds) {
			postDownload('sign.api_v1.b2e.handOut.downloadArchive', {
				operationId,
				itemIds: [...itemIds]
			});
		}
	}

	const ENDPOINT = 'sign.api_v1.B2e.Document.WizardRecipients';

	class WizardRecipientsApi
	{
		preview(input)
		{
			return post(`${ENDPOINT}.preview`, input);
		}

		prepareHandOutOnly(input)
		{
			return post(`${ENDPOINT}.prepareHandOutOnly`, input);
		}

		run(input)
		{
			return post(`${ENDPOINT}.run`, input);
		}

		status(requestId)
		{
			return post(`${ENDPOINT}.status`, { requestId });
		}

		findByDocuments(documentIds)
		{
			return post(`${ENDPOINT}.findByDocuments`, { documentIds });
		}
	}

	// the decision dialog answers these errors itself, a notification on top of it would repeat the dialog
	const DocumentProcessingErrorCode = Object.freeze({
		reasonRequired: 'SIGN_B2E_PROCESSING_REASON_REQUIRED',
		decisionAlreadyMade: 'SIGN_B2E_PROCESSING_DECISION_ALREADY_MADE',
		decisionNotYet: 'SIGN_B2E_PROCESSING_DECISION_NOT_YET'
	});
	const isAnsweredByDecisionDialog = error => {
		const codes = Object.values(DocumentProcessingErrorCode);
		return error?.errors?.some(({
			code
		}) => codes.includes(code)) === true;
	};
	class Api {
		template = new TemplateApi();
		templateFolder = new TemplateFolderApi();
		signersList = new SignersListApi();
		placeholder = new PlaceholderApi();
		myDocuments = new MyDocumentsApi();
		safeFolder = new SafeFolderApi();
		process = new ProcessApi();
		handOut = new HandOutApi();
		wizardRecipients = new WizardRecipientsApi();
		#post(endpoint, data = null, notifyError = true, suppressErrorNotification = null) {
			return post(endpoint, data, notifyError, suppressErrorNotification);
		}
		register(blankId, scenarioType = null, asTemplate = false, chatId = 0, templateFolderId = 0, initiatedByType = null) {
			return this.#post('sign.api_v1.document.register', {
				blankId,
				scenarioType,
				asTemplate,
				chatId,
				templateFolderId,
				initiatedByType
			});
		}
		upload(uid) {
			return this.#post('sign.api_v1.document.upload', {
				uid
			});
		}
		getEditUrl(uid) {
			return this.#post('sign.api_v1.document.getEditUrl', {
				uid
			});
		}
		async validatePlaceholders(uid) {
			const result = await this.#post('sign.api_v1.document.validatePlaceholders', {
				uid
			}, false);
			if (!main_core.Type.isBoolean(result?.hasUnsupported)) {
				throw result;
			}
			return result;
		}
		async getDocumentPlaceholderValidationStatus(uid) {
			const result = await this.#post('sign.api_v1.document.getPlaceholderValidationStatus', {
				uid
			}, false);
			return this.#normalizePlaceholderValidationStatus(result);
		}
		#normalizePlaceholderValidationStatus(result) {
			if (!main_core.Type.isBoolean(result?.ready)) {
				throw result;
			}
			return result;
		}
		applyEditedFile(uid, diskFileId) {
			return this.#post('sign.api_v1.document.applyEditedFile', {
				uid,
				diskFileId
			});
		}
		discardEditedFile(uid, diskFileId) {
			return this.#post('sign.api_v1.document.discardEditedFile', {
				uid,
				diskFileId
			});
		}
		getPages(uid) {
			return this.#post('sign.api_v1.document.pages.list', {
				uid
			}, false);
		}
		loadBlanks(page, scenario = null, countPerPage = null) {
			return this.#post('sign.api_v1.document.blank.list', {
				page,
				scenario,
				countPerPage
			});
		}
		createBlank(files, scenario = null, forTemplate = false, hasPlaceholders = false, autoDetectType = false, expectedHasPlaceholders = null) {
			const data = {
				files,
				scenario,
				forTemplate,
				hasPlaceholders,
				autoDetectType
			};
			let suppressErrorNotification = null;
			if (!main_core.Type.isNil(expectedHasPlaceholders)) {
				data.expectedHasPlaceholders = expectedHasPlaceholders;
				suppressErrorNotification = error => {
					const errors = error?.errors;
					const confirmationError = errors?.[0];
					return main_core.Type.isArray(errors) && errors.length === 1 && confirmationError?.code === 'BLANK_TYPE_CONFIRMATION_REQUIRED' && main_core.Type.isPlainObject(confirmationError.customData) && main_core.Type.isBoolean(confirmationError.customData.hasPlaceholders);
				};
			}
			return this.#post('sign.api_v1.document.blank.create', data, true, suppressErrorNotification);
		}
		saveBlank(documentUid, blocks) {
			return this.#post('sign.api_v1.document.blank.block.save', {
				documentUid,
				blocks
			}, false);
		}
		loadBlocksData(documentUid, blocks) {
			return this.#post('sign.api_v1.document.blank.block.loadData', {
				documentUid,
				blocks
			});
		}
		changeBlank(uid, blankId, copyBlocksFromPreviousBlank = false, autoDetectType = false) {
			return this.#post('sign.api_v1.document.changeBlank', {
				uid,
				blankId,
				copyBlocksFromPreviousBlank,
				autoDetectType
			});
		}
		changeDocumentLanguages(uid, lang) {
			return this.#post('sign.api_v1.document.changeDocumentLanguages', {
				uid,
				lang
			});
		}
		changeRegionDocumentType(uid, type) {
			return this.#post('sign.api_v1.document.modifyRegionDocumentType', {
				uid,
				type
			});
		}
		changeSenderDocumentType(uid, initiatedByType) {
			return this.#post('sign.api_v1.document.modifyInitiatedByType', {
				uid,
				initiatedByType
			});
		}
		changeExternalId(uid, id, sourceType, hcmLinkSettingId) {
			return this.#post('sign.api_v1.document.modifyExternalId', {
				uid,
				id,
				sourceType,
				hcmLinkSettingId
			});
		}
		changeExternalDate(uid, externalDate, sourceType, hcmLinkSettingId) {
			return this.#post('sign.api_v1.document.modifyExternalDate', {
				uid,
				externalDate,
				sourceType,
				hcmLinkSettingId
			});
		}
		changeIntegrationId(uid, integrationId = null) {
			return this.#post('sign.api_v1.document.modifyIntegrationId', {
				uid,
				integrationId
			});
		}
		loadDocument(uid) {
			return this.#post('sign.api_v1.document.load', {
				uid
			});
		}
		loadDocumentsByTemplateIds(templateIds) {
			return this.#post('sign.api_v1.document.loadByTemplateIds', {
				templateIds
			});
		}
		getDocumentPreviewUrl(uid) {
			return this.#post('sign.api_v1.document.getDocumentPreviewUrl', {
				uid
			});
		}
		loadDocumentById(id) {
			return this.#post('sign.api_v1.document.loadById', {
				id
			});
		}
		configureDocument(uid) {
			return this.#post('sign.api_v1.document.configure', {
				uid
			});
		}
		configureDocumentGroup(groupId) {
			return this.#post('sign.api_v1.b2e.document.group.configure', {
				groupId
			});
		}
		loadBlocksByDocument(documentUid) {
			return this.#post('sign.api_v1.document.blank.block.loadByDocument', {
				documentUid
			});
		}
		startSigning(uid) {
			return this.#post('sign.api_v1.document.signing.start', {
				uid
			});
		}
		addMember(documentUid, entityType, entityId, party, presetId) {
			return this.#post('sign.api_v1.document.member.add', {
				documentUid,
				entityType,
				entityId,
				party,
				presetId
			});
		}
		removeMember(uid) {
			return this.#post('sign.api_v1.document.member.remove', {
				uid
			});
		}
		loadMembers(documentUid) {
			return this.#post('sign.api_v1.document.member.load', {
				documentUid
			});
		}
		modifyCommunicationChannel(uid, channelType, channelValue) {
			return this.#post('sign.api_v1.document.member.modifyCommunicationChannel', {
				uid,
				channelType,
				channelValue
			});
		}
		loadCommunications(uid) {
			return this.#post('sign.api_v1.document.member.loadCommunications', {
				uid
			});
		}
		modifyTitle(uid, title) {
			return this.#post('sign.api_v1.document.modifyTitle', {
				uid,
				title
			});
		}
		modifyInitiator(uid, initiator) {
			return this.#post('sign.api_v1.document.modifyInitiator', {
				uid,
				initiator
			});
		}
		modifyInviteMessage(uid, message) {
			const data = {
				uid,
				message
			};
			return this.#post('sign.api_v1.document.modifyInviteMessage', data);
		}
		modifyInviteMessageForDocuments(documentIds, message) {
			const data = {
				documentIds,
				message
			};
			return this.#post('sign.api_v1.b2e.document.group.modifyInviteMessage', data);
		}
		modifyLanguageId(uid, langId) {
			return this.#post('sign.api_v1.document.modifyLangId', {
				uid,
				langId
			});
		}
		modifyDateSignUntil(uid, timestamp) {
			return this.#post('sign.api_v1.document.modifyDateSignUntil', {
				uid,
				dateSignUntilTs: timestamp
			});
		}
		modifyReminderTypeForMemberRole(documentUid, memberRole, reminderType) {
			return this.#post('sign.api_v1.b2e.member.reminder.set', {
				documentUid,
				memberRole,
				type: reminderType
			});
		}
		sendReminder(documentUid, memberUids) {
			return this.#post('sign.api_v1.b2e.member.reminder.send', {
				documentUid,
				memberUids
			});
		}
		loadLanguages() {
			return this.#post('sign.api_v1.document.loadLanguage');
		}
		refreshEntityNumber(documentUid) {
			return this.#post('sign.api_v1.document.refreshEntityNumber', {
				documentUid
			});
		}
		changeDomain() {
			return this.#post('sign.api_v1.portal.changeDomain');
		}
		loadRestrictions() {
			return this.#post('sign.api_v1.portal.hasRestrictions');
		}
		saveStamp(memberUid, fileId, notifyError = true) {
			return this.#post('sign.api_v1.document.member.saveStamp', {
				memberUid,
				fileId
			}, notifyError);
		}
		setupB2eParties(documentUid, representativeId, members, excludeRejected = true) {
			return this.#post('sign.api_v1.document.member.setupB2eParties', {
				documentUid,
				representativeId,
				members,
				excludeRejected
			});
		}

		/**
		 * Whether the chosen signing method may be used by the chosen representative. Asked on the step of
		 * the wizard where both are chosen, so that a refusal is shown while the person is on the screen;
		 * the action that stores the parties makes the same check on its own.
		 */
		checkRepresentativeSigningMethod(documentUid, representativeId, signingMethod, representativeEntityType) {
			return this.#post('sign.api_v1.document.member.checkRepresentativeSigningMethod', {
				documentUid,
				representativeId,
				signingMethod,
				representativeEntityType
			});
		}
		syncB2eMembersWithDepartments(documentUid, currentParty, excludeRejected = true) {
			return this.#post('sign.api_v1.document.member.syncB2eMembersWithDepartments', {
				documentUid,
				currentParty,
				excludeRejected
			});
		}
		getUniqUserCountForMembers(members, excludeRejected = true) {
			return this.#post('sign.api_v1.document.member.getUniqSignersCount', {
				members,
				excludeRejected
			});
		}
		getUniqUserCountForDocument(documentUid, excludeRejected = true) {
			return this.#post('sign.api_v1.document.member.getUniqSignersCountForDocument', {
				documentUid,
				excludeRejected
			});
		}
		getDepartmentsForDocument(documentUid, page, pageSize) {
			return this.#post('sign.api_v1.document.member.getDepartmentsForDocument', {
				documentUid,
				page,
				pageSize
			});
		}
		getMembersForDocument(documentUid, page, pageSize, role = sign_type.MemberRole.signer) {
			return this.#post('sign.api_v1.document.member.getMembersForDocument', {
				documentUid,
				role,
				page,
				pageSize
			});
		}
		updateChannelTypeToB2eMembers(membersUids, channelType) {
			return this.#post('sign.api_v1.b2e.member.communication.updateMembersChannelType', {
				members: membersUids,
				channelType
			});
		}
		loadB2eCompanyList(forDocumentInitiatedByType = null) {
			return this.#post('sign.api_v1.integration.crm.b2ecompany.list', {
				forDocumentInitiatedByType
			});
		}
		modifyB2eCompany(documentUid, companyUid, companyEntityId) {
			return this.#post('sign.api_v1.document.modifyCompany', {
				documentUid,
				companyUid,
				companyEntityId
			});
		}
		modifyB2eDocumentScheme(uid, scheme) {
			return this.#post('sign.api_v1.document.modifyScheme', {
				uid,
				scheme
			});
		}
		loadB2eAvaialbleSchemes(documentUid) {
			return this.#post('sign.api_v1.b2e.scheme.load', {
				documentUid
			});
		}
		deleteB2eCompany(id) {
			return this.#post('sign.api_v1.integration.crm.b2ecompany.delete', {
				id
			});
		}
		getLinkForSigning(memberId, notifyError = true) {
			return this.#post('sign.api_v1.b2e.member.link.getLinkForSigning', {
				memberId
			}, notifyError);
		}
		memberLoadReadyForMessageStatus(memberIds) {
			return this.#post('sign.api_v1.document.send.getMembersForResend', {
				memberIds
			});
		}
		memberResendMessage(memberIds) {
			return this.#post('sign.api_v1.document.send.resendMessage', {
				memberIds
			});
		}
		getBlankById(id) {
			return this.#post('sign.api_v1.document.blank.getById', {
				id
			});
		}
		getBlankDownloadUrlByDocument(documentId) {
			return `/bitrix/services/main/ajax.php?action=sign.api_v1.document.blank.downloadByDocument&documentId=${documentId}`;
		}
		registerB2eCompany(providerCode, taxId, companyId, externalProviderId) {
			return this.#post('sign.api_v1.integration.crm.b2ecompany.register', {
				providerCode,
				taxId,
				companyId,
				externalProviderId
			});
		}
		setDecisionToSesB2eAgreement() {
			return this.#post('sign.api_v1.b2e.member.communication.setAgreementDecision', {});
		}
		createDocumentChat(chatType, documentId) {
			return this.#post('sign.api_v1.integration.im.groupChat.createDocumentChat', {
				chatType,
				documentId
			});
		}
		createDocumentChatByEntity(chatType, entityId) {
			return this.#post('sign.api_v1.integration.im.groupChat.createDocumentChatByEntity', {
				chatType,
				entityId
			});
		}
		getDocumentFillAndStartProgress(uid) {
			return this.#post('sign.api_v1.document.getFillAndStartProgress', {
				uid
			});
		}
		getDocumentGroupFillAndStartProgress(groupId) {
			return this.#post('sign.api_v1.b2e.document.group.getFillAndStartProgress', {
				groupId
			});
		}
		async getDocumentGroupPlaceholderValidationStatus(groupId) {
			const result = await this.#post('sign.api_v1.b2e.document.group.getPlaceholderValidationStatus', {
				groupId
			}, false);
			return this.#normalizePlaceholderValidationStatus(result);
		}
		async validateDocumentGroupPlaceholders(groupId) {
			const result = await this.#post('sign.api_v1.b2e.document.group.validatePlaceholders', {
				groupId
			}, false);
			if (!main_core.Type.isBoolean(result?.hasUnsupported)) {
				throw result;
			}
			return result;
		}
		getMember(uid) {
			return this.#post('sign.api_v1.document.member.get', {
				uid
			});
		}
		createDocumentsGroup() {
			return this.#post('sign.api_v1.b2e.document.group.create');
		}

		/**
		 * Partial success is a regular answer: check `items[].success`, not the whole call.
		 * Automatic detection groups images into one document and determines each blank's mode on the server.
		 */
		addDocumentsToGroup(files, groupId = 0, hasPlaceholders = false, initiatedByType = null, autoDetectType = false) {
			return this.#post('sign.api_v1.b2e.document.group.addDocuments', {
				files,
				groupId,
				hasPlaceholders,
				initiatedByType,
				autoDetectType
			});
		}
		removeDocument(uid) {
			return this.#post('sign.api_v1.document.remove', {
				uid
			});
		}
		annulMember(uid, annul) {
			return this.#post('sign.api_v1.document.member.annul', {
				uid,
				annul
			});
		}
		annulMembersBatch(uids, annul) {
			return this.#post('sign.api_v1.document.member.annulBatch', {
				uids,
				annul
			});
		}
		approveDocumentProcessing(documentUid) {
			return this.#post('sign.api_v1.b2e.document.processing.approve', {
				uid: documentUid
			}, true, isAnsweredByDecisionDialog);
		}
		cancelDocumentProcessing(documentUid, reason) {
			return this.#post('sign.api_v1.b2e.document.processing.cancel', {
				uid: documentUid,
				reason
			}, true, isAnsweredByDecisionDialog);
		}
		modifyProcessingSettings(documentUid, settings) {
			const {
				processingMethod,
				responsibleEntityType = null,
				responsibleEntityId = null,
				taskEnabled = false,
				taskDeadlineDays = null
			} = settings;
			return this.#post('sign.api_v1.b2e.document.processing.modifySettings', {
				uid: documentUid,
				processingMethod,
				responsibleEntityType,
				responsibleEntityId,
				taskEnabled,
				taskDeadlineDays: taskDeadlineDays || null
			});
		}
		attachGroupToDocument(documentUid, groupId) {
			return this.#post('sign.api_v1.b2e.document.group.attach', {
				documentUid,
				groupId
			});
		}
		getDocumentListInGroup(groupId, notifyError = true) {
			return this.#post('sign.api_v1.b2e.document.group.documentList', {
				groupId
			}, notifyError);
		}
		changeTemplateVisibility(templateId, visibility) {
			return this.#post('sign.api_v1.b2e.document.template.changeVisibility', {
				templateId,
				visibility
			});
		}
		deleteTemplate(templateId) {
			return this.#post('sign.api_v1.b2e.document.template.delete', {
				templateId
			});
		}
		copyTemplate(templateId) {
			return this.#post('sign.api_v1.b2e.document.template.copy', {
				templateId
			});
		}
		checkCompanyHrIntegration(id) {
			return this.#post('sign.api_v1.integration.humanresources.hcmLink.checkCompany', {
				id
			});
		}
		checkNotMappedMembersHrIntegration(documentUid) {
			return this.#post('sign.api_v1.integration.humanresources.hcmLink.loadNotMappedMembers', {
				documentUid
			});
		}
		getMultipleVacancyMemberHrIntegration(documentUid) {
			return this.#post('sign.api_v1.integration.humanresources.hcmLink.loadMultipleVacancyEmployee', {
				documentUid
			});
		}
		saveEmployeesForSignProcess(data) {
			return this.#post('sign.api_v1.integration.humanresources.hcmLink.saveSelectedEmployees', data);
		}
		changeEditorStepVisibility(isSkipEditStep) {
			return this.#post('sign.api_v1.b2e.wizardOptions.changeEditorStepVisibility', {
				isSkipEditStep
			});
		}
		changeHcmLinkDocumentType(uid, hcmLinkSettingId) {
			return this.#post('sign.api_v1.document.modifyHcmLinkDocumentType', {
				uid,
				hcmLinkSettingId
			});
		}
		getManyDocumentFillAndStartProgress(ids) {
			return this.#post('sign.api_v1.document.getManyFillAndStartProgress', {
				ids
			});
		}
		checkNotMappedMembersHrIntegrationByDocuments(documentUids) {
			return this.#post('sign.api_v1.integration.humanresources.hcmLink.loadBulkNotMappedMembers', {
				documentUids
			});
		}
		loadBulkMultipleVacancyMemberHrIntegrations(documentUids) {
			return this.#post('sign.api_v1.integration.humanresources.hcmLink.loadBulkMultipleVacancyEmployee', {
				documentUids
			});
		}
		hasSignedDocuments() {
			return this.#post('sign.api_v1.b2e.onboarding.hasSignedDocuments', {});
		}
		hideOnboardingSigningBanner() {
			return this.#post('sign.api_v1.b2e.onboarding.hideOnboardingSigningBanner', {});
		}
	}

	exports.Api = Api;
	exports.BulkActionType = BulkActionType;
	exports.DocumentProcessingErrorCode = DocumentProcessingErrorCode;

})(this.BX.Sign.V2 = this.BX.Sign.V2 || {}, BX, BX.Sign, BX.UI.Notification, BX.UI.Sidepanel.Content);
//# sourceMappingURL=api.bundle.js.map
