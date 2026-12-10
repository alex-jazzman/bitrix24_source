/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core) {
	'use strict';

	const ACCESS_DENIED_CODE = 'NOTE_ACCESS_DENIED';
	const LICENSE_BLOCKED_CODE = 'NOTE_LICENSE_BLOCKED';
	const EXTERNAL_ACCESS_TREE_TOO_LARGE_CODE = 'NOTE_EXTERNAL_ACCESS_TREE_TOO_LARGE';
	const NETWORK_ERROR_CODE = 'NETWORK_ERROR';
	const INVALID_RESPONSE_CODE = 'NOTE_INVALID_RESPONSE';
	const PUBLIC_SCOPE_MISSING_CODE = 'NOTE_PUBLIC_SCOPE_MISSING';
	const COMBAT_ACTION_IN_PUBLIC_CODE = 'NOTE_COMBAT_ACTION_IN_PUBLIC';
	const PUBLIC_ACTION_IN_URL_CODE = 'NOTE_PUBLIC_ACTION_IN_URL';
	const ACCESS_DENIED_CODES = new Set([ACCESS_DENIED_CODE, LICENSE_BLOCKED_CODE]);
	const REQUEST_FAILURE_CODES = new Set([NETWORK_ERROR_CODE, INVALID_RESPONSE_CODE]);
	function errorList(response) {
		return Array.isArray(response.errors) ? response.errors : [];
	}
	function extractCodes(response) {
		return errorList(response).map(item => main_core.Type.isPlainObject(item) ? String(item.code ?? '') : '')
		.filter(code => code !== '' && code !== '0');
	}
	function extractCustomData(response, code) {
		if (response === null || code === '') {
			return null;
		}
		const entry = errorList(response).find(item => main_core.Type.isPlainObject(item) && String(item.code ?? '') === code);
		const customData = main_core.Type.isPlainObject(entry) ? entry.customData : null;
		return main_core.Type.isPlainObject(customData) ? customData : null;
	}
	function extractMessage(response) {
		const described = errorList(response).find(item => main_core.Type.isPlainObject(item) && main_core.Type.isStringFilled(item.message));
		if (main_core.Type.isPlainObject(described) && main_core.Type.isStringFilled(described.message)) {
			return described.message;
		}
		return main_core.Type.isStringFilled(response.message) ? response.message : '';
	}
	class NoteRequestError extends Error {
		codes;
		code;
		response;
		customData;
		isAccessDenied;
		isRequestFailure;
		constructor(message, codes = [], response = null) {
			super(message);
			this.name = 'NoteRequestError';
			this.codes = codes;
			this.code = codes.length > 0 ? codes[0] : '';
			this.response = response;
			this.customData = extractCustomData(response, this.code);
			this.isAccessDenied = codes.some(code => ACCESS_DENIED_CODES.has(code));
			this.isRequestFailure = !this.isAccessDenied && codes.some(code => REQUEST_FAILURE_CODES.has(code));
		}
		static fromRejection(rejection) {
			if (rejection instanceof NoteRequestError) {
				return rejection;
			}
			if (main_core.Type.isPlainObject(rejection)) {
				return new NoteRequestError(extractMessage(rejection), extractCodes(rejection), rejection);
			}
			const message = rejection instanceof Error && main_core.Type.isStringFilled(rejection.message) ? rejection.message : '';
			return new NoteRequestError(message, [INVALID_RESPONSE_CODE], null);
		}
	}

	const REFUSAL_RETRY = 'retry';
	const REFUSAL_REJECT = 'reject';
	let currentHandler = null;
	function setRefusalHandler(handler) {
		currentHandler = main_core.Type.isFunction(handler) ? handler : null;
	}
	function getRefusalHandler() {
		return currentHandler;
	}

	const PUBLIC_ACTION_TREE = 'note.external.DocumentController.getTree';
	let currentRequest = null;
	function readPublicTree(client) {
		if (currentRequest === null) {
			currentRequest = (async () => {
				try {
					const data = await client.run(PUBLIC_ACTION_TREE, {});
					return main_core.Type.isPlainObject(data) && Array.isArray(data.items) ? data.items : [];
				} catch (error) {
					const codes = error?.codes;
					if (Array.isArray(codes) && codes.includes(EXTERNAL_ACCESS_TREE_TOO_LARGE_CODE)) {
						return [];
					}
					forgetPublicTree();
					throw error;
				}
			})();
		}
		return currentRequest;
	}
	function forgetPublicTree() {
		currentRequest = null;
	}

	const PUBLIC_ACTION_PREFIX = 'note.external.';
	const MODULE_ACTION_PREFIX = 'note.';
	const PUBLIC_SCOPE_FIELD = 'token';
	let currentToken = '';
	let currentRouterBase = '';
	const PUBLIC_TOKEN_PATTERN = /\/pub\/note\/([^/]+)\/?$/;
	function setPublicScope(routerBase) {
		currentRouterBase = normalizeRouterBase(routerBase);
		currentToken = PUBLIC_TOKEN_PATTERN.exec(currentRouterBase)?.[1] ?? '';
		if (currentToken === '') {
			currentRouterBase = '';
		}
		forgetPublicTree();
	}
	function normalizeRouterBase(rawBase) {
		if (!main_core.Type.isStringFilled(rawBase)) {
			return '';
		}
		const trimmed = rawBase.trim();
		if (trimmed === '') {
			return '';
		}
		const withLeadingSlash = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
		return withLeadingSlash.endsWith('/') ? withLeadingSlash : `${withLeadingSlash}/`;
	}
	function getPublicScopeToken() {
		return currentToken;
	}
	function getPublicRouterBase() {
		return currentRouterBase;
	}
	function isPublicAction(action) {
		return main_core.Type.isStringFilled(action) && action.startsWith(PUBLIC_ACTION_PREFIX);
	}
	function isPublicCircuit() {
		return currentToken !== '';
	}
	function isCombatModuleAction(action) {
		return main_core.Type.isStringFilled(action) && action.startsWith(MODULE_ACTION_PREFIX) && !action.startsWith(PUBLIC_ACTION_PREFIX);
	}

	const AJAX_ENDPOINT = '/bitrix/services/main/ajax.php';
	function createAbortError() {
		return new DOMException('Request aborted', 'AbortError');
	}
	function isBody(data) {
		return !main_core.Type.isUndefined(globalThis.FormData) && data instanceof FormData;
	}
	function normalizeFields(data) {
		const fields = {};
		Object.entries(data).forEach(([name, value]) => {
			if (main_core.Type.isNil(value)) {
				return;
			}
			fields[name] = normalizeValue(value);
		});
		return fields;
	}
	function normalizeValue(value) {
		if (main_core.Type.isBoolean(value)) {
			return value ? '1' : '0';
		}
		if (main_core.Type.isArray(value)) {
			return value.filter(item => !main_core.Type.isNil(item)).map(item => normalizeValue(item));
		}
		if (main_core.Type.isPlainObject(value)) {
			return normalizeFields(value);
		}
		return value;
	}
	class AjaxControllerClient {
		run(action, data = {}, options = {}) {
			let fields = null;
			try {
				fields = this.#withPublicScope(action, data);
			} catch (error) {
				return Promise.reject(NoteRequestError.fromRejection(error));
			}
			if (getRefusalHandler() === null) {
				return this.#send(action, fields, options);
			}
			return this.#sendWithRefusalHandling(action, fields, options);
		}
		#withPublicScope(action, data) {
			if (!isPublicAction(action)) {
				this.#assertNotCombatInPublic(action);
				return data;
			}
			if (isBody(data)) {
				return this.#withPublicScopeInBody(action, data);
			}
			const fields = main_core.Type.isPlainObject(data) ? data : {};
			if (main_core.Type.isStringFilled(fields[PUBLIC_SCOPE_FIELD])) {
				return fields;
			}
			const token = getPublicScopeToken();
			if (!main_core.Type.isStringFilled(token)) {
				throw new NoteRequestError(`The public action ${action} is called with no scope of a link.`, [PUBLIC_SCOPE_MISSING_CODE]);
			}
			return {
				...fields,
				[PUBLIC_SCOPE_FIELD]: token
			};
		}
		#assertNotCombatInPublic(action) {
			if (!isPublicCircuit() || !isCombatModuleAction(action)) {
				return;
			}
			throw new NoteRequestError(`The combat action ${action} is called from the public circuit.`, [COMBAT_ACTION_IN_PUBLIC_CODE]);
		}
		#assertPublicActionHasNoUrl(action) {
			if (!isPublicAction(action)) {
				return;
			}
			throw new NoteRequestError(`The public action ${action} is asked for an address instead of a request.`, [PUBLIC_ACTION_IN_URL_CODE]);
		}
		#withPublicScopeInBody(action, body) {
			if (main_core.Type.isStringFilled(body.get(PUBLIC_SCOPE_FIELD))) {
				return body;
			}
			const token = getPublicScopeToken();
			if (!main_core.Type.isStringFilled(token)) {
				throw new NoteRequestError(`The public action ${action} is called with no scope of a link.`, [PUBLIC_SCOPE_MISSING_CODE]);
			}
			body.set(PUBLIC_SCOPE_FIELD, token);
			return body;
		}
		async #sendWithRefusalHandling(action, data, options) {
			try {
				return await this.#send(action, data, options);
			} catch (rejection) {
				const error = NoteRequestError.fromRejection(rejection);
				const handler = getRefusalHandler();
				if (handler === null) {
					throw error;
				}
				let verdict = null;
				try {
					verdict = await handler(error, action);
				} catch {
					throw error;
				}
				if (verdict !== REFUSAL_RETRY) {
					throw error;
				}
				return this.#send(action, data, options);
			}
		}
		#send(action, data, options) {
			const config = {
				data: isBody(data) ? data : normalizeFields(data)
			};
			if (main_core.Type.isPlainObject(options.navigation)) {
				config.navigation = options.navigation;
			}
			const onUploadProgress = options.onUploadProgress;
			if (main_core.Type.isFunction(onUploadProgress)) {
				config.onprogressupload = event => {
					onUploadProgress(event.loaded, event.lengthComputable ? event.total : null);
				};
			}
			const signal = options.signal ?? null;
			if (signal?.aborted) {
				return Promise.reject(NoteRequestError.fromRejection(createAbortError()));
			}
			let request = null;
			const abortRequest = () => {
				request?.abort();
			};
			if (signal) {
				config.onrequeststart = xhr => {
					request = xhr;
					if (signal.aborted) {
						xhr.abort();
					}
				};
				main_core.Event.bind(signal, 'abort', abortRequest, {
					once: true
				});
			}
			return Promise.resolve(main_core.ajax.runAction(action, config)).then(response => response.data).catch(rejection => {
				throw NoteRequestError.fromRejection(signal?.aborted ? createAbortError() : rejection);
			}).finally(() => {
				if (signal) {
					main_core.Event.unbind(signal, 'abort', abortRequest);
				}
				request = null;
			});
		}
		buildActionUrl(action, rawParams = {}) {
			this.#assertPublicActionHasNoUrl(action);
			const uri = new main_core.Uri(AJAX_ENDPOINT);
			uri.setQueryParam('action', action);
			const params = this.#withPublicScope(action, rawParams);
			if (main_core.Type.isPlainObject(params)) {
				Object.entries(normalizeFields(params)).forEach(([name, value]) => {
					uri.setQueryParam(name, encodeURIComponent(String(value)));
				});
			}
			return uri.toString();
		}
	}

	let currentClient = new AjaxControllerClient();
	function getNoteClient() {
		return currentClient;
	}
	function setNoteClient(client) {
		currentClient = client;
	}

	exports.ACCESS_DENIED_CODE = ACCESS_DENIED_CODE;
	exports.AjaxControllerClient = AjaxControllerClient;
	exports.COMBAT_ACTION_IN_PUBLIC_CODE = COMBAT_ACTION_IN_PUBLIC_CODE;
	exports.EXTERNAL_ACCESS_TREE_TOO_LARGE_CODE = EXTERNAL_ACCESS_TREE_TOO_LARGE_CODE;
	exports.INVALID_RESPONSE_CODE = INVALID_RESPONSE_CODE;
	exports.LICENSE_BLOCKED_CODE = LICENSE_BLOCKED_CODE;
	exports.NETWORK_ERROR_CODE = NETWORK_ERROR_CODE;
	exports.NoteRequestError = NoteRequestError;
	exports.PUBLIC_ACTION_IN_URL_CODE = PUBLIC_ACTION_IN_URL_CODE;
	exports.PUBLIC_ACTION_PREFIX = PUBLIC_ACTION_PREFIX;
	exports.PUBLIC_SCOPE_FIELD = PUBLIC_SCOPE_FIELD;
	exports.PUBLIC_SCOPE_MISSING_CODE = PUBLIC_SCOPE_MISSING_CODE;
	exports.REFUSAL_REJECT = REFUSAL_REJECT;
	exports.REFUSAL_RETRY = REFUSAL_RETRY;
	exports.forgetPublicTree = forgetPublicTree;
	exports.getNoteClient = getNoteClient;
	exports.getPublicRouterBase = getPublicRouterBase;
	exports.getPublicScopeToken = getPublicScopeToken;
	exports.getRefusalHandler = getRefusalHandler;
	exports.isCombatModuleAction = isCombatModuleAction;
	exports.isPublicAction = isPublicAction;
	exports.isPublicCircuit = isPublicCircuit;
	exports.readPublicTree = readPublicTree;
	exports.setNoteClient = setNoteClient;
	exports.setPublicScope = setPublicScope;
	exports.setRefusalHandler = setRefusalHandler;

})(this.BX.Note = this.BX.Note || {}, BX);
//# sourceMappingURL=client.bundle.js.map
