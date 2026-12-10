/* eslint-disable */
(function () {
	'use strict';

	let BX = window.BX;
	let resolve = BX;

	const LOADED_ASSETS_KEY = Symbol.for('BX.processHTML.loadedAssets');
	function applyLoadedAssets(lists) {
		const bx = window.BX;
		if (lists.js.length > 0 && typeof bx?.setJSList === 'function') {
			bx.setJSList([...lists.js]);
		}
		if (lists.css.length > 0 && typeof bx?.setCSSList === 'function') {
			bx.setCSSList([...lists.css]);
		}
	}

	let tempDefaultConfig = {};
	const defaultConfig = {
		method: 'GET',
		dataType: 'html',
		timeout: 0,
		async: true,
		processData: true,
		scriptsRunFirst: false,
		emulateOnload: true,
		skipAuthCheck: false,
		start: true,
		cache: true,
		preparePost: true,
		headers: false,
		lsTimeout: 30,
		lsForce: false
	};
	const loadedScripts = {};
	const r = {
		url_utf: /[^\x1C-\xAC]+/g,
		script_self: /\/bitrix\/js\/main\/core\/core(_ajax)*.js$/i,
		script_self_window: /\/bitrix\/js\/main\/core\/core_window.js$/i,
		script_self_admin: /\/bitrix\/js\/main\/core\/core_admin.js$/i,
		script_onload: /window.onload/g
	};
	const getLastContentTypeHeader = function (headers) {
		if (!BX.Type.isArray(headers)) {
			return null;
		}
		const lastHeader = headers
		.filter(header => {
			return header.name === 'Content-Type';
		}).pop();
		return lastHeader ? lastHeader.value : null;
	};
	const ajax = function (config) {
		let status;
		if (!config || !config.url || !BX.type.isString(config.url)) {
			return false;
		}
		for (const i in tempDefaultConfig) {
			if (typeof config[i] === 'undefined') {
				config[i] = tempDefaultConfig[i];
			}
		}
		tempDefaultConfig = {};
		for (const i in defaultConfig) {
			if (typeof config[i] === 'undefined') {
				config[i] = defaultConfig[i];
			}
		}
		config.method = config.method.toUpperCase();
		if (!BX.localStorage) {
			config.lsId = null;
		}
		if (BX.browser.IsIE()) {
			let result = r.url_utf.exec(config.url);
			if (result) {
				do {
					config.url = config.url.replace(result, BX.util.urlencode(result));
					result = r.url_utf.exec(config.url);
				} while (result);
			}
		}
		if (config.dataType == 'json') {
			config.emulateOnload = false;
		}
		if (!config.cache && config.method == 'GET') {
			config.url = BX.ajax._uncache(config.url);
		}
		if (config.method == 'POST') {
			if (config.preparePost) {
				config.data = BX.ajax.prepareData(config.data);
			} else if (getLastContentTypeHeader(config.headers) === 'application/json') {
				const isJson = BX.Type.isPlainObject(config.data) || BX.Type.isString(config.data) || BX.Type.isNumber(config.data) || BX.Type.isBoolean(config.data) || BX.Type.isArray(config.data);
				if (isJson) {
					config.data = JSON.stringify(config.data);
				}
			}
		}
		let bXHR = true;
		if (config.lsId && !config.lsForce) {
			const v = BX.localStorage.get('ajax-' + config.lsId);
			if (v !== null) {
				bXHR = false;
				const lsHandler = function (lsData) {
					if (lsData.key == 'ajax-' + config.lsId && lsData.value != 'BXAJAXWAIT') {
						const data = lsData.value;
						const bRemove = !!lsData.oldValue && data == null;
						if (!bRemove) {
							BX.ajax.__run(config, data);
						} else if (config.onfailure) {
							config.onfailure('timeout');
						}
						BX.removeCustomEvent('onLocalStorageChange', lsHandler);
					}
				};
				if (v == 'BXAJAXWAIT') {
					BX.addCustomEvent('onLocalStorageChange', lsHandler);
				} else {
					setTimeout(() => {
						lsHandler({
							key: 'ajax-' + config.lsId,
							value: v
						});
					}, 10);
				}
			}
		}
		if (bXHR) {
			config.xhr = BX.ajax.xhr();
			if (!config.xhr) {
				return undefined;
			}
			if (config.lsId) {
				BX.localStorage.set('ajax-' + config.lsId, 'BXAJAXWAIT', config.lsTimeout);
			}
			if (BX.Type.isFunction(config.onprogress)) {
				BX.bind(config.xhr, 'progress', config.onprogress);
			}
			if (BX.Type.isFunction(config.onprogressupload) && config.xhr.upload) {
				BX.bind(config.xhr.upload, 'progress', config.onprogressupload);
			}
			config.xhr.open(config.method, config.url, config.async);
			if (!config.skipBxHeader && !BX.ajax.isCrossDomain(config.url)) {
				config.xhr.setRequestHeader('Bx-ajax', 'true');
			}
			if (config.method == 'POST' && config.preparePost) {
				config.xhr.setRequestHeader('Content-Type', 'application/x-www-form-urlencoded');
			}
			if (typeof config.headers === 'object') {
				for (let i = 0; i < config.headers.length; i++) {
					config.xhr.setRequestHeader(config.headers[i].name, config.headers[i].value);
				}
			}
			let bRequestCompleted = false;
			const onreadystatechange = config.xhr.onreadystatechange = function (additional) {
				if (bRequestCompleted) {
					return;
				}
				if (additional === 'timeout') {
					if (config.onfailure) {
						config.onfailure('timeout', '', config);
					}
					BX.onCustomEvent(config.xhr, 'onAjaxFailure', ['timeout', '', config]);
					config.xhr.onreadystatechange = BX.DoNothing;
					config.xhr.abort();
					if (config.async) {
						config.xhr = null;
					}
				} else if (config.xhr.readyState == 4 || additional == 'run') {
					status = BX.ajax.xhrSuccess(config.xhr) ? 'success' : 'error';
					bRequestCompleted = true;
					config.xhr.onreadystatechange = BX.DoNothing;
					if (status == 'success') {
						const authHeader = !!config.skipAuthCheck || BX.ajax.isCrossDomain(config.url) ? false : config.xhr.getResponseHeader('X-Bitrix-Ajax-Status');
						if (!!authHeader && authHeader == 'Authorize') {
							if (config.onfailure) {
								config.onfailure('auth', config.xhr.status, config);
							}
							BX.onCustomEvent(config.xhr, 'onAjaxFailure', ['auth', config.xhr.status, config]);
						} else {
							const data = config.xhr.responseText;
							if (config.lsId) {
								BX.localStorage.set('ajax-' + config.lsId, data, config.lsTimeout);
							}
							BX.ajax.__run(config, data);
						}
					} else {
						if (config.onfailure) {
							config.onfailure('status', config.xhr.status, config);
						}
						BX.onCustomEvent(config.xhr, 'onAjaxFailure', ['status', config.xhr.status, config]);
					}
					if (config.async) {
						config.xhr = null;
					}
				}
			};
			if (config.async && config.timeout > 0) {
				setTimeout(() => {
					if (config.xhr && !bRequestCompleted) {
						onreadystatechange('timeout');
					}
				}, config.timeout * 1000);
			}
			if (config.start) {
				config.xhr.send(config.data);
				if (!config.async) {
					onreadystatechange('run');
				}
			}
			return config.xhr;
		}
		return undefined;
	};
	ajax.xhr = function () {
		if (window.XMLHttpRequest) {
			try {
				return new XMLHttpRequest();
			} catch (e) {}
		} else if (window.ActiveXObject) {
			const ActiveXObject = window.ActiveXObject;
			try {
				return new ActiveXObject('Msxml2.XMLHTTP.6.0');
			} catch (e) {}
			try {
				return new ActiveXObject('Msxml2.XMLHTTP.3.0');
			} catch (e) {}
			try {
				return new ActiveXObject('Msxml2.XMLHTTP');
			} catch (e) {}
			try {
				return new ActiveXObject('Microsoft.XMLHTTP');
			} catch (e) {}
			throw new Error('This browser does not support XMLHttpRequest.');
		}
		return null;
	};
	ajax.isCrossDomain = function (url, location) {
		location = location || window.location;
		if (url.indexOf('//') === 0) {
			url = location.protocol + url;
		}
		if (url.indexOf('http') !== 0) {
			return false;
		}
		const link = window.document.createElement('a');
		link.href = url;
		return link.protocol !== location.protocol || link.hostname !== location.hostname || BX.ajax.getHostPort(link.protocol, link.host) !== BX.ajax.getHostPort(location.protocol, location.host);
	};
	ajax.getHostPort = function (protocol, host) {
		const match = /:(\d+)$/.exec(host);
		if (match) {
			return match[1];
		}
		if (protocol === 'http:') {
			return '80';
		} else if (protocol === 'https:') {
			return '443';
		}
		return '';
	};
	ajax.__prepareOnload = function (scripts, ajax_session) {
		if (scripts.length > 0) {
			BX.ajax['onload_' + ajax_session] = null;
			for (let i = 0, len = scripts.length; i < len; i++) {
				if (scripts[i].isInternal) {
					scripts[i].JS = scripts[i].JS.replace(r.script_onload, 'BX.ajax.onload_' + ajax_session);
				}
			}
		}
		BX.CaptureEventsGet();
		BX.CaptureEvents(window, 'load');
	};
	ajax.__runOnload = function (ajax_session) {
		if (BX.ajax['onload_' + ajax_session] != null) {
			BX.ajax['onload_' + ajax_session].apply(window);
			BX.ajax['onload_' + ajax_session] = null;
		}
		const h = BX.CaptureEventsGet();
		if (h) {
			for (let i = 0; i < h.length; i++) {
				h[i].apply(window);
			}
		}
	};
	ajax.__run = function (config, data) {
		if (!config.processData) {
			if (config.onsuccess) {
				config.onsuccess(data);
			}
			BX.onCustomEvent(config.xhr, 'onAjaxSuccess', [data, config]);
		} else {
			data = BX.ajax.processRequestData(data, config);
		}
	};
	ajax._onParseJSONFailure = function (data) {
		this.jsonFailure = true;
		this.jsonResponse = data;
		this.jsonProactive = String(data).startsWith('[WAF]');
	};
	ajax.processRequestData = function (data, config) {
		let result;
		let scripts = [];
		let styles = [];
		let registrations = {};
		switch (config.dataType.toUpperCase()) {
			case 'JSON':
				{
					const context = config.xhr || {};
					BX.addCustomEvent(context, 'onParseJSONFailure', BX.proxy(BX.ajax._onParseJSONFailure, config));
					result = BX.parseJSON(data, context);
					BX.removeCustomEvent(context, 'onParseJSONFailure', BX.proxy(BX.ajax._onParseJSONFailure, config));
					if (!!result && BX.type.isArray(result.bxjs)) {
						for (let i = 0; i < result.bxjs.length; i++) {
							if (BX.type.isNotEmptyString(result.bxjs[i])) {
								scripts.push({
									isInternal: false,
									JS: result.bxjs[i],
									bRunFirst: config.scriptsRunFirst
								});
							} else {
								scripts.push(result.bxjs[i]);
							}
						}
					}
					if (!!result && BX.type.isArray(result.bxcss)) {
						styles = result.bxcss;
					}
					break;
				}
			case 'SCRIPT':
				scripts.push({
					isInternal: true,
					JS: data,
					bRunFirst: config.scriptsRunFirst
				});
				result = data;
				break;
			default:
				{
					const ob = BX.processHTML(data, config.scriptsRunFirst);
					result = ob.HTML;
					scripts = ob.SCRIPT;
					styles = ob.STYLE;
					registrations = ob.REGISTRATIONS;
					break;
				}
		}
		if (styles.length > 0) {
			BX.loadCSS(styles);
		}
		let ajax_session = null;
		if (config.emulateOnload) {
			ajax_session = parseInt(String(Math.random() * 1000000));
			BX.ajax.__prepareOnload(scripts, ajax_session);
		}
		const cb = BX.defer(() => {
			if (config.emulateOnload) {
				BX.ajax.__runOnload(ajax_session);
			}
			BX.onCustomEvent(config.xhr, 'onAjaxSuccessFinish', [config]);
		});
		try {
			if (config.jsonFailure) {
				throw {
					type: 'json_failure',
					data: config.jsonResponse,
					bProactive: config.jsonProactive
				};
			}
			config.scripts = scripts;
			BX.ajax.processScripts(config.scripts, true);
			if (config.onsuccess) {
				config.onsuccess(result);
			}
			BX.onCustomEvent(config.xhr, 'onAjaxSuccess', [result, config]);
			BX.ajax.processScripts(config.scripts, false, cb, () => {
				Object.entries(registrations).forEach(([name, namespace]) => {
					BX.Runtime.registerExtension({
						name,
						namespace
					});
				});
			});
		} catch (e) {
			if (config.onfailure) {
				config.onfailure('processing', e);
			}
			BX.onCustomEvent(config.xhr, 'onAjaxFailure', ['processing', e, config]);
		}
	};
	ajax.processScripts = function (scripts, bRunFirst, cb, beforeInline) {
		let scriptsExt = [];
		let scriptsInt = '';
		cb = cb || BX.DoNothing;
		const loadedAssets = scripts[LOADED_ASSETS_KEY];
		const marksLoadedAssets = Boolean(loadedAssets) && (typeof bRunFirst === 'undefined' || Boolean(bRunFirst) === loadedAssets.runFirst);
		for (let i = 0, length = scripts.length; i < length; i++) {
			if (typeof bRunFirst !== 'undefined' && bRunFirst != !!scripts[i].bRunFirst) {
				continue;
			}
			if (scripts[i].isInternal) {
				scriptsInt += ';' + scripts[i].JS;
			} else {
				scriptsExt.push(scripts[i].JS);
			}
		}
		scriptsExt = BX.util.array_unique(scriptsExt);
		const inlineScripts = function () {
			if (marksLoadedAssets && !loadedAssets.applied) {
				loadedAssets.applied = true;
				applyLoadedAssets(loadedAssets.lists);
			}
			beforeInline?.();
			if (scriptsInt.length > 0) {
				BX.evalGlobal(scriptsInt);
			}
		};
		if (scriptsExt.length > 0) {
			BX.load(scriptsExt, () => {
				inlineScripts();
				cb();
			});
		} else {
			inlineScripts();
			cb();
		}
	};
	ajax.prepareData = function (arData, prefix) {
		let data = '';
		if (BX.type.isString(arData)) {
			data = arData;
		} else if (arData != null) {
			for (const i in arData) {
				if (arData.hasOwnProperty(i)) {
					if (data.length > 0) {
						data += '&';
					}
					let name = BX.util.urlencode(i);
					if (prefix) {
						name = prefix + '[' + name + ']';
					}
					if (typeof arData[i] === 'object') {
						data += BX.ajax.prepareData(arData[i], name);
					} else {
						data += name + '=' + BX.util.urlencode(arData[i]);
					}
				}
			}
		}
		return data;
	};
	ajax.xhrSuccess = function (xhr) {
		return xhr.status >= 200 && xhr.status < 300 || xhr.status === 304 || xhr.status === 1223 || xhr.status === 0;
	};
	ajax.Setup = function (config, bTemp) {
		bTemp = !!bTemp;
		for (const i in config) {
			if (bTemp) {
				tempDefaultConfig[i] = config[i];
			} else {
				defaultConfig[i] = config[i];
			}
		}
	};
	ajax.replaceLocalStorageValue = function (lsId, data, ttl) {
		if (BX.localStorage) {
			BX.localStorage.set('ajax-' + lsId, data, ttl);
		}
	};
	ajax._uncache = function (url) {
		return url + ((url.indexOf('?') !== -1 ? '&' : '?') + '_=' + Date.now());
	};
	ajax.get = function (url, data, callback) {
		if (BX.type.isFunction(data)) {
			callback = data;
			data = '';
		}
		data = BX.ajax.prepareData(data);
		if (data) {
			url += (url.indexOf('?') !== -1 ? '&' : '?') + data;
			data = '';
		}
		return BX.ajax({
			method: 'GET',
			dataType: 'html',
			url,
			data: '',
			onsuccess: callback
		});
	};
	ajax.getCaptcha = function (callback) {
		return BX.ajax.loadJSON('/bitrix/tools/ajax_captcha.php', callback);
	};
	ajax.insertToNode = function (url, node) {
		node = resolve(node);
		if (node) {
			const eventArgs = {
				cancel: false
			};
			BX.onCustomEvent('onAjaxInsertToNode', [{
				url,
				node,
				eventArgs
			}]);
			if (eventArgs.cancel === true) {
				return undefined;
			}
			let show = null;
			if (!tempDefaultConfig.denyShowWait) {
				show = BX.showWait(node);
				delete tempDefaultConfig.denyShowWait;
			}
			return BX.ajax.get(url, data => {
				node.innerHTML = data;
				BX.closeWait(node, show);
			});
		}
		return undefined;
	};
	ajax.post = function (url, data, callback) {
		data = BX.ajax.prepareData(data);
		return BX.ajax({
			method: 'POST',
			dataType: 'html',
			url,
			data,
			onsuccess: callback
		});
	};
	ajax.promise = function (config) {
		const result = new BX.Promise();
		config.onsuccess = function (data) {
			result.fulfill(data);
		};
		config.onfailure = function (reason, httpStatus, failedConfig) {
			const ajaxConfig = failedConfig || config;
			result.reject({
				reason,
				data: httpStatus,
				ajaxConfig,
				xhr: ajaxConfig.xhr
			});
		};
		const xhr = BX.ajax(config);
		if (xhr) {
			if (typeof config.onrequeststart === 'function') {
				config.onrequeststart(xhr);
			}
		} else {
			result.reject({
				reason: 'init',
				data: false
			});
		}
		return result;
	};
	ajax.loadScriptAjax = function (script_src, callback, bPreload) {
		if (BX.type.isArray(script_src)) {
			for (let i = 0, len = script_src.length; i < len; i++) {
				BX.ajax.loadScriptAjax(script_src[i], callback, bPreload);
			}
		} else {
			const script_src_test = script_src.replace(/\.js\?.*/, '.js');
			if (r.script_self.test(script_src_test)) {
				return undefined;
			}
			if (r.script_self_window.test(script_src_test) && BX.CWindow) {
				return undefined;
			}
			if (r.script_self_admin.test(script_src_test) && BX.admin) {
				return undefined;
			}
			if (typeof loadedScripts[script_src_test] === 'undefined') {
				if (bPreload) {
					loadedScripts[script_src_test] = '';
					return BX.loadScript(script_src);
				} else {
					return BX.ajax({
						url: script_src,
						method: 'GET',
						dataType: 'script',
						processData: true,
						emulateOnload: false,
						scriptsRunFirst: true,
						async: false,
						start: true,
						onsuccess(result) {
							loadedScripts[script_src_test] = result;
							if (callback) {
								callback(result);
							}
						}
					});
				}
			} else if (callback) {
				callback(loadedScripts[script_src_test]);
			}
		}
		return undefined;
	};
	ajax.loadJSON = function (url, data, callback, callback_failure) {
		if (BX.type.isFunction(data)) {
			callback_failure = callback;
			callback = data;
			data = '';
		}
		data = BX.ajax.prepareData(data);
		if (data) {
			url += (url.indexOf('?') !== -1 ? '&' : '?') + data;
			data = '';
		}
		return BX.ajax({
			method: 'GET',
			dataType: 'json',
			url,
			onsuccess: callback,
			onfailure: callback_failure
		});
	};

	const isValidAnalyticsData = function (analytics) {
		if (!BX.Type.isPlainObject(analytics)) {
			console.error('BX.ajax: {analytics} must be an object.');
			return false;
		}
		const requiredFields = ['event', 'tool', 'category'];
		for (const field of requiredFields) {
			if (!BX.Type.isStringFilled(analytics[field])) {
				console.error(`BX.ajax: The "${field}" property in the "analytics" object must be a non-empty string.`);
				return false;
			}
		}
		const additionalFields = ['p1', 'p2', 'p3', 'p4', 'p5'];
		for (const field of additionalFields) {
			const value = analytics[field];
			if (!BX.Type.isStringFilled(value)) {
				continue;
			}
			if (value.split('_').length > 2) {
				console.error(`BX.ajax: The "${field}" property (${value}) in the "analytics" object must be a string containing a single underscore.`);
				return false;
			}
		}
		return true;
	};
	const processAnalyticsDataToGetParameters = function (config) {
		const getParameters = {};
		if (BX.Type.isStringFilled(config.analyticsLabel) || BX.Type.isPlainObject(config.analyticsLabel)) {
			getParameters.analyticsLabel = config.analyticsLabel;
		}
		if (BX.Type.isPlainObject(config.analytics)) {
			if (config.analyticsLabel) {
				delete getParameters.analyticsLabel;
				console.error('BX.ajax: Only {analytics} or {analyticsLabel} should be used. If both are present, {analyticsLabel} will be ignored.');
			}
			if (isValidAnalyticsData(config.analytics)) {
				getParameters.st = config.analytics;
			} else {
				console.error('BX.ajax: {analytics} is invalid and is skipped.');
			}
		}
		return getParameters;
	};
	const prepareAjaxGetParameters = function (config) {
		let getParameters = config.getParameters || {};
		getParameters = {
			...getParameters,
			...processAnalyticsDataToGetParameters(config)
		};
		if (typeof config.mode !== 'undefined') {
			getParameters.mode = config.mode;
		}
		if (config.navigation) {
			if (config.navigation.page) {
				getParameters.nav = 'page-' + config.navigation.page;
			}
			if (config.navigation.size) {
				if (getParameters.nav) {
					getParameters.nav += '-';
				} else {
					getParameters.nav = '';
				}
				getParameters.nav += 'size-' + config.navigation.size;
			}
		}
		return getParameters;
	};
	const prepareAjaxConfig = function (config) {
		config = BX.type.isPlainObject(config) ? config : {};
		config.headers = config.headers || [];
		config.headers.push({
			name: 'X-Bitrix-Csrf-Token',
			value: BX.bitrix_sessid()
		});
		if (BX.message.SITE_ID) {
			config.headers.push({
				name: 'X-Bitrix-Site-Id',
				value: BX.message.SITE_ID
			});
		}
		if (typeof config.json !== 'undefined') {
			if (!BX.type.isPlainObject(config.json)) {
				throw new Error('Wrong `config.json`, plain object expected.');
			}
			config.headers.push({
				name: 'Content-Type',
				value: 'application/json'
			});
			config.data = config.json;
			config.preparePost = false;
		} else if (config.data instanceof FormData) {
			config.preparePost = false;
			if (typeof config.signedParameters !== 'undefined') {
				config.data.append('signedParameters', config.signedParameters);
			}
		} else if (BX.type.isPlainObject(config.data) || BX.Type.isNil(config.data)) {
			config.data = BX.type.isPlainObject(config.data) ? config.data : {};
			if (typeof config.signedParameters !== 'undefined') {
				config.data.signedParameters = config.signedParameters;
			}
		}
		if (!config.method) {
			config.method = 'POST';
		}
		return config;
	};
	const buildAjaxPromiseToRestoreCsrf = function (config, withoutRestoringCsrf) {
		withoutRestoringCsrf = withoutRestoringCsrf || false;
		const originalConfig = BX.clone(config);
		let request = null;
		const onrequeststart = config.onrequeststart;
		config.onrequeststart = function (xhr) {
			request = xhr;
			if (BX.type.isFunction(onrequeststart)) {
				onrequeststart(xhr);
			}
		};
		const onrequeststartOrig = originalConfig.onrequeststart;
		originalConfig.onrequeststart = function (xhr) {
			request = xhr;
			if (BX.type.isFunction(onrequeststartOrig)) {
				onrequeststartOrig(xhr);
			}
		};
		const promise = BX.ajax.promise(config);
		return promise.then(response => {
			if (!withoutRestoringCsrf && BX.type.isPlainObject(response) && BX.type.isArray(response.errors)) {
				let csrfProblem = false;
				response.errors.forEach(error => {
					if (error.code === 'invalid_csrf' && error.customData.csrf) {
						BX.message({
							bitrix_sessid: error.customData.csrf
						});
						originalConfig.headers = originalConfig.headers || [];
						originalConfig.headers = originalConfig.headers.filter(header => {
							return header && header.name !== 'X-Bitrix-Csrf-Token';
						});
						originalConfig.headers.push({
							name: 'X-Bitrix-Csrf-Token',
							value: BX.bitrix_sessid()
						});
						csrfProblem = true;
					}
				});
				if (csrfProblem) {
					return buildAjaxPromiseToRestoreCsrf(originalConfig, true);
				}
			}
			if (!BX.type.isPlainObject(response) || response.status !== 'success') {
				const errorPromise = new BX.Promise();
				errorPromise.reject(response);
				return errorPromise;
			}
			return response;
		}).catch(data => {
			const ajaxReject = new BX.Promise();
			let originalJsonResponse;
			if (BX.type.isPlainObject(data) && data.xhr && data.xhr.responseText) {
				try {
					originalJsonResponse = JSON.parse(data.xhr.responseText);
					data = originalJsonResponse;
				} catch (err) {}
			}
			if (BX.type.isPlainObject(data) && data.status && data.hasOwnProperty('data')) {
				ajaxReject.reject(data);
			} else {
				ajaxReject.reject({
					status: 'error',
					data: {
						ajaxRejectData: data
					},
					errors: [{
						code: 'NETWORK_ERROR',
						message: 'Network error'
					}]
				});
			}
			return ajaxReject;
		}).then(response => {
			const assetsLoaded = new BX.Promise();
			const headers = request.getAllResponseHeaders().trim().split(/[\r\n]+/);
			const headerMap = {};
			headers.forEach(line => {
				const parts = line.split(': ');
				const header = parts.shift().toLowerCase();
				headerMap[header] = parts.join(': ');
			});
			if (!headerMap['x-process-assets']) {
				assetsLoaded.fulfill(response);
				return assetsLoaded;
			}
			const assets = BX.prop.getObject(BX.prop.getObject(response, 'data', {}), 'assets', {});
			const inlineScripts = [];
			if (BX.Type.isArrayFilled(assets.string)) {
				assets.string.reduce((acc, item) => {
					if (String(item).length > 0 && !acc.includes(item)) {
						acc.push(item);
					}
					return acc;
				}, []).forEach(item => {
					if (String(item).startsWith('<script type="extension/settings"') || String(item).startsWith('<script type="extension/messages"')) {
						BX.html(document.head, item, {
							useAdjacentHTML: true
						});
					} else {
						inlineScripts.push(item);
					}
				});
			}
			const assetsPromise = new Promise(resolve => {
				const css = BX.prop.getArray(assets, 'css', []);
				BX.load(css, () => {
					BX.loadScript(BX.prop.getArray(assets, 'js', []), resolve);
				});
			});
			assetsPromise.then(() => {
				const stringAsset = inlineScripts.join('\n');
				BX.html(document.head, stringAsset, {
					useAdjacentHTML: true
				}).then(() => {
					assetsLoaded.fulfill(response);
				});
			});
			return assetsLoaded;
		});
	};
	ajax.runAction = function (action, config) {
		config = prepareAjaxConfig(config);
		const getParameters = prepareAjaxGetParameters(config);
		getParameters.action = action;
		const url = '/bitrix/services/main/ajax.php?' + BX.ajax.prepareData(getParameters);
		return buildAjaxPromiseToRestoreCsrf({
			method: config.method,
			dataType: 'json',
			url,
			data: config.data,
			timeout: config.timeout,
			preparePost: config.preparePost,
			headers: config.headers,
			onrequeststart: config.onrequeststart,
			onprogress: config.onprogress,
			onprogressupload: config.onprogressupload
		});
	};
	ajax.runComponentAction = function (component, action, config) {
		config = prepareAjaxConfig(config);
		config.mode = config.mode || 'ajax';
		const getParameters = prepareAjaxGetParameters(config);
		getParameters.c = component;
		getParameters.action = action;
		const url = '/bitrix/services/main/ajax.php?' + BX.ajax.prepareData(getParameters);
		return buildAjaxPromiseToRestoreCsrf({
			method: config.method,
			dataType: 'json',
			url,
			data: config.data,
			timeout: config.timeout,
			preparePost: config.preparePost,
			headers: config.headers,
			onrequeststart: config.onrequeststart ? config.onrequeststart : null,
			onprogress: config.onprogress,
			onprogressupload: config.onprogressupload
		});
	};

	ajax.load = function (arObs, callback) {
		if (!BX.type.isArray(arObs)) {
			arObs = [arObs];
		}
		let cnt = 0;
		if (!BX.type.isFunction(callback)) {
			callback = BX.DoNothing;
		}
		let len = 0;
		const handler = function (data) {
			if (BX.type.isFunction(this.callback)) {
				this.callback(data);
			}
			if (++cnt >= len) {
				callback();
			}
		};
		let i = 0;
		for (i = 0, len = arObs.length; i < len; i++) {
			switch (arObs[i].type.toUpperCase()) {
				case 'SCRIPT':
					BX.loadScript([arObs[i].url], BX.proxy(handler, arObs[i]));
					break;
				case 'CSS':
					BX.loadCSS([arObs[i].url]);
					if (++cnt >= len) {
						callback();
					}
					break;
				case 'JSON':
					BX.ajax.loadJSON(arObs[i].url, BX.proxy(handler, arObs[i]));
					break;
				default:
					BX.ajax.get(arObs[i].url, '', BX.proxy(handler, arObs[i]));
					break;
			}
		}
	};
	ajax.submit = function (obForm, callback) {
		if (!obForm.target) {
			if (obForm.BXFormTarget == null) {
				const frame_name = 'formTarget_' + Math.random();
				obForm.BXFormTarget = document.body.appendChild(BX.create('IFRAME', {
					props: {
						name: frame_name,
						id: frame_name,
						src: 'javascript:void(0)'
					},
					style: {
						display: 'none'
					}
				}));
			}
			obForm.target = obForm.BXFormTarget.name;
		}
		obForm.BXFormCallback = callback;
		BX.bind(obForm.BXFormTarget, 'load', BX.proxy(BX.ajax._submit_callback, obForm));
		BX.submit(obForm);
		return false;
	};
	ajax.submitComponentForm = function (obForm, container, bWait) {
		if (!obForm.target) {
			if (obForm.BXFormTarget == null) {
				const frame_name = 'formTarget_' + Math.random();
				obForm.BXFormTarget = document.body.appendChild(BX.create('IFRAME', {
					props: {
						name: frame_name,
						id: frame_name,
						src: 'javascript:void(0)'
					},
					style: {
						display: 'none'
					}
				}));
			}
			obForm.target = obForm.BXFormTarget.name;
		}
		let w;
		if (bWait) {
			w = BX.showWait(container);
		}
		obForm.BXFormCallback = function (d) {
			if (bWait) {
				BX.closeWait(w);
			}
			const callOnload = function () {
				const win = window;
				if (win.bxcompajaxframeonload) {
					setTimeout(() => {
						win.bxcompajaxframeonload();
						win.bxcompajaxframeonload = null;
					}, 10);
				}
			};
			resolve(container).innerHTML = d;
			BX.onCustomEvent('onAjaxSuccess', [null, null, callOnload]);
		};
		BX.bind(obForm.BXFormTarget, 'load', BX.proxy(BX.ajax._submit_callback, obForm));
		return true;
	};
	ajax._submit_callback = function () {
		try {
			if (this.BXFormTarget.contentWindow.location.href.indexOf('http') != 0) {
				return;
			}
		} catch (e) {
			return;
		}
		if (this.BXFormCallback) {
			this.BXFormCallback(this.BXFormTarget.contentWindow.document.body.innerHTML);
		}
		BX.unbindAll(this.BXFormTarget);
	};
	ajax.prepareForm = function (obForm, data) {
		data = data ? data : {};
		let i;
		let ii;
		let el;
		const _data = [];
		const n = obForm.elements.length;
		let files = 0;
		let length = 0;
		if (obForm) {
			for (i = 0; i < n; i++) {
				el = obForm.elements[i];
				if (el.disabled) {
					continue;
				}
				if (!el.type) {
					continue;
				}
				switch (el.type.toLowerCase()) {
					case 'text':
					case 'textarea':
					case 'password':
					case 'number':
					case 'hidden':
					case 'select-one':
						_data.push({
							name: el.name,
							value: el.value
						});
						length += el.name.length + el.value.length;
						break;
					case 'file':
						if (el.files) {
							for (ii = 0; ii < el.files.length; ii++) {
								files++;
								_data.push({
									name: el.name,
									value: el.files[ii],
									file: true
								});
								length += el.files[ii].size;
							}
						}
						break;
					case 'radio':
					case 'checkbox':
						if (el.checked) {
							_data.push({
								name: el.name,
								value: el.value
							});
							length += el.name.length + el.value.length;
						}
						break;
					case 'select-multiple':
						for (let j = 0; j < el.options.length; j++) {
							if (el.options[j].selected) {
								_data.push({
									name: el.name,
									value: el.options[j].value
								});
								length += el.name.length + el.options[j].length;
							}
						}
						break;
				}
			}
			i = 0;
			length = 0;
			let current = data;
			let name;
			let rest;
			let pp;
			let tmpKey;
			while (i < _data.length) {
				const p = _data[i].name.indexOf('[');
				if (tmpKey) {
					current[_data[i].name] = {};
					current[_data[i].name][tmpKey.replace(/\[|\]/gi, '')] = _data[i].value;
					current = data;
					tmpKey = null;
					i++;
				} else if (p == -1) {
					current[_data[i].name] = _data[i].value;
					current = data;
					i++;
				} else {
					name = _data[i].name.substring(0, p);
					rest = _data[i].name.substring(p + 1);
					pp = rest.indexOf(']');
					if (pp == -1) {
						if (!current[name]) {
							current[name] = [];
						}
						current = data;
						i++;
					} else if (pp == 0) {
						if (!current[name]) {
							current[name] = [];
						}
						current = current[name];
						_data[i].name = '' + current.length;
						if (rest.substring(pp + 1).indexOf('[') === 0) {
							tmpKey = rest.substring(0, pp) + rest.substring(pp + 1);
						}
					} else {
						if (!current[name]) {
							current[name] = {};
						}
						current = current[name];
						_data[i].name = rest.substring(0, pp) + rest.substring(pp + 1);
					}
				}
			}
		}
		return {
			data,
			filesCount: files,
			roughSize: length
		};
	};
	ajax.submitAjax = function (obForm, config) {
		config = config !== null && typeof config === 'object' ? config : {};
		config.url = config.url || obForm.getAttribute('action');
		const additionalData = config.data || {};
		config.data = BX.ajax.prepareForm(obForm).data;
		for (const ii in additionalData) {
			if (additionalData.hasOwnProperty(ii)) {
				config.data[ii] = additionalData[ii];
			}
		}
		if (!window.FormData) {
			BX.ajax(config);
		} else {
			const isFile = function (item) {
				const res = Object.prototype.toString.call(item);
				return res == '[object File]' || res == '[object Blob]';
			};
			const appendToForm = function (fd, key, val) {
				if (!!val && typeof val === 'object' && !isFile(val)) {
					for (const ii in val) {
						if (val.hasOwnProperty(ii)) {
							appendToForm(fd, key == '' ? ii : key + '[' + ii + ']', val[ii]);
						}
					}
				} else {
					fd.append(key, val ? val : '');
				}
			};
			const prepareData = function (arData) {
				let data = {};
				if (arData != null) {
					if (typeof arData === 'object') {
						for (const i in arData) {
							if (arData.hasOwnProperty(i)) {
								const name = BX.util.urlencode(i);
								if (typeof arData[i] === 'object' && arData[i].file !== true) {
									data[name] = prepareData(arData[i]);
								} else if (arData[i].file === true) {
									data[name] = arData[i].value;
								} else {
									data[name] = BX.util.urlencode(arData[i]);
								}
							}
						}
					} else {
						data = BX.util.urlencode(arData);
					}
				}
				return data;
			};
			const fd = new window.FormData();
			if (config.method !== 'POST') {
				config.data = BX.ajax.prepareData(config.data);
				if (config.data) {
					config.url += (config.url.indexOf('?') !== -1 ? '&' : '?') + config.data;
					config.data = '';
				}
			} else {
				if (config.preparePost === true) {
					config.data = prepareData(config.data);
				}
				appendToForm(fd, '', config.data);
				config.data = fd;
			}
			config.preparePost = false;
			config.start = false;
			const xhr = BX.ajax(config);
			if (config.onprogress) {
				xhr.upload.addEventListener('progress', e => {
					let percent = null;
					if (e.lengthComputable && (e.total || e.totalSize)) {
						percent = e.loaded * 100 / (e.total || e.totalSize);
					}
					config.onprogress(e, percent);
				});
			}
			xhr.send(fd);
		}
	};
	const AjaxFormData = function () {
		this.elements = [];
		this.files = [];
		this.features = {};
		this.isSupported();
		this.log('BX FormData init');
	};
	AjaxFormData.isSupported = function () {
		let f = new BX.ajax.FormData();
		const result = f.features.supported;
		f = null;
		return result;
	};
	AjaxFormData.prototype.log = function (o) {};
	AjaxFormData.prototype.isSupported = function () {
		const f = {};
		f.fileReader = window.FileReader && window.FileReader.prototype.readAsBinaryString;
		f.readFormData = f.sendFormData = !!window.FormData;
		f.supported = !!(f.readFormData && f.sendFormData);
		this.features = f;
		this.log('features:');
		this.log(f);
		return f.supported;
	};
	AjaxFormData.prototype.append = function (name, value) {
		if (typeof value === 'object') {
			this.files.push({
				name,
				value
			});
		} else {
			this.elements.push({
				name,
				value
			});
		}
	};
	AjaxFormData.prototype.send = function (url, callbackOk, callbackProgress, callbackError) {
		this.log('FD send');
		this.xhr = BX.ajax({
			method: 'POST',
			dataType: 'html',
			url,
			onsuccess: callbackOk,
			onfailure: callbackError,
			start: false,
			preparePost: false
		});
		if (callbackProgress) {
			this.xhr.upload.addEventListener('progress', e => {
				if (e.lengthComputable) {
					callbackProgress(e.loaded / (e.total || e.totalSize));
				}
			}, false);
		}
		if (this.features.readFormData && this.features.sendFormData) {
			const fd = new FormData();
			this.log('use browser formdata');
			for (const i in this.elements) {
				if (this.elements.hasOwnProperty(i)) {
					fd.append(this.elements[i].name, this.elements[i].value);
				}
			}
			for (const i in this.files) {
				if (this.files.hasOwnProperty(i)) {
					fd.append(this.files[i].name, this.files[i].value);
				}
			}
			this.xhr.send(fd);
		}
		return this.xhr;
	};
	ajax.FormData = AjaxFormData;

	ajax.UpdatePageData = function (arData) {
		if (arData.TITLE) {
			BX.ajax.UpdatePageTitle(arData.TITLE);
		}
		if (arData.WINDOW_TITLE || arData.TITLE) {
			BX.ajax.UpdateWindowTitle(arData.WINDOW_TITLE || arData.TITLE);
		}
		if (arData.NAV_CHAIN) {
			BX.ajax.UpdatePageNavChain(arData.NAV_CHAIN);
		}
		if (arData.CSS && arData.CSS.length > 0) {
			BX.loadCSS(arData.CSS);
		}
		if (arData.SCRIPTS && arData.SCRIPTS.length > 0) {
			const f = function (result, config, cb) {
				if (!!config && BX.type.isArray(config.scripts)) {
					for (let i = 0, l = arData.SCRIPTS.length; i < l; i++) {
						config.scripts.push({
							isInternal: false,
							JS: arData.SCRIPTS[i]
						});
					}
				} else {
					BX.loadScript(arData.SCRIPTS, cb);
				}
				BX.removeCustomEvent('onAjaxSuccess', f);
			};
			BX.addCustomEvent('onAjaxSuccess', f);
		} else {
			const f1 = function (result, config, cb) {
				if (BX.type.isFunction(cb)) {
					cb();
				}
				BX.removeCustomEvent('onAjaxSuccess', f1);
			};
			BX.addCustomEvent('onAjaxSuccess', f1);
		}
	};
	ajax.UpdatePageTitle = function (title) {
		const obTitle = resolve('pagetitle');
		if (obTitle) {
			BX.remove(obTitle.firstChild);
			if (obTitle.firstChild) {
				obTitle.insertBefore(document.createTextNode(title), obTitle.firstChild);
			} else {
				obTitle.appendChild(document.createTextNode(title));
			}
		}
	};
	ajax.UpdateWindowTitle = function (title) {
		document.title = title;
	};
	ajax.UpdatePageNavChain = function (nav_chain) {
		const obNavChain = resolve('navigation');
		if (obNavChain) {
			obNavChain.innerHTML = nav_chain;
		}
	};
	const jsAjaxHistoryContainer = {
		arHistory: {},
		put(hash, state) {
			this.arHistory[hash] = state;
		},
		get(hash) {
			return this.arHistory[hash];
		}
	};
	ajax.history = {
		expected_hash: '',
		obParams: null,
		obFrame: null,
		obImage: null,
		obTimer: null,
		bInited: false,
		bHashCollision: false,
		bPushState: typeof history.pushState === 'function',
		startState: null,
		init(obParams) {
			if (BX.ajax.history.bInited) {
				return;
			}
			this.obParams = obParams;
			const obCurrentState = this.obParams.getState();
			if (BX.ajax.history.bPushState) {
				BX.ajax.history.expected_hash = window.location.pathname;
				if (window.location.search) {
					BX.ajax.history.expected_hash += window.location.search;
				}
				BX.ajax.history.put(obCurrentState, BX.ajax.history.expected_hash, '', true);
				setTimeout(() => {
					BX.bind(window, 'popstate', BX.ajax.history.__hashListener);
				}, 500);
			} else {
				BX.ajax.history.expected_hash = window.location.hash;
				if (!BX.ajax.history.expected_hash || BX.ajax.history.expected_hash == '#') {
					BX.ajax.history.expected_hash = '__bx_no_hash__';
				}
				jsAjaxHistoryContainer.put(BX.ajax.history.expected_hash, obCurrentState);
				BX.ajax.history.obTimer = setTimeout(BX.ajax.history.__hashListener, 500);
				if (BX.browser.IsIE()) {
					BX.ajax.history.obFrame = document.createElement('IFRAME');
					BX.hide_object(BX.ajax.history.obFrame);
					document.body.appendChild(BX.ajax.history.obFrame);
					BX.ajax.history.obFrame.contentWindow.document.open();
					BX.ajax.history.obFrame.contentWindow.document.write(BX.ajax.history.expected_hash);
					BX.ajax.history.obFrame.contentWindow.document.close();
				} else if (BX.browser.IsOpera()) {
					BX.ajax.history.obImage = document.createElement('IMG');
					BX.hide_object(BX.ajax.history.obImage);
					document.body.appendChild(BX.ajax.history.obImage);
					BX.ajax.history.obImage.setAttribute('src', 'javascript:location.href = \'javascript:BX.ajax.history.__hashListener();\';');
				}
			}
			BX.ajax.history.bInited = true;
		},
		__hashListener(e) {
			e = e || window.event || {
				state: false
			};
			if (BX.ajax.history.bPushState) {
				BX.ajax.history.obParams.setState(e.state || BX.ajax.history.startState);
			} else {
				if (BX.ajax.history.obTimer) {
					window.clearTimeout(BX.ajax.history.obTimer);
					BX.ajax.history.obTimer = null;
				}
				let current_hash;
				if (BX.ajax.history.obFrame != null) {
					current_hash = BX.ajax.history.obFrame.contentWindow.document.body.innerText;
				} else {
					current_hash = window.location.hash;
				}
				if (!current_hash || current_hash == '#') {
					current_hash = '__bx_no_hash__';
				}
				if (current_hash.indexOf('#') == 0) {
					current_hash = current_hash.substring(1);
				}
				if (current_hash != BX.ajax.history.expected_hash) {
					const state = jsAjaxHistoryContainer.get(current_hash);
					if (state) {
						BX.ajax.history.obParams.setState(state);
						BX.ajax.history.expected_hash = current_hash;
						if (BX.ajax.history.obFrame != null) {
							const __hash = current_hash == '__bx_no_hash__' ? '' : current_hash;
							if (window.location.hash != __hash && window.location.hash != '#' + __hash) {
								window.location.hash = __hash;
							}
						}
					}
				}
				BX.ajax.history.obTimer = setTimeout(BX.ajax.history.__hashListener, 500);
			}
		},
		put(state, new_hash, new_hash1, bStartState) {
			if (this.bPushState) {
				if (bStartState) {
					BX.ajax.history.startState = state;
				} else {
					history.pushState(state, '', new_hash);
				}
			} else {
				if (typeof new_hash1 !== 'undefined') {
					new_hash = new_hash1;
				} else {
					new_hash = 'view' + new_hash;
				}
				jsAjaxHistoryContainer.put(new_hash, state);
				BX.ajax.history.expected_hash = new_hash;
				window.location.hash = BX.util.urlencode(new_hash);
				if (BX.ajax.history.obFrame != null) {
					BX.ajax.history.obFrame.contentWindow.document.open();
					BX.ajax.history.obFrame.contentWindow.document.write(new_hash);
					BX.ajax.history.obFrame.contentWindow.document.close();
				}
			}
		},
		checkRedirectStart(param_name, param_value) {
			let current_hash = window.location.hash;
			if (current_hash.substring(0, 1) == '#') {
				current_hash = current_hash.substring(1);
			}
			const test = current_hash.substring(0, 5);
			if (test == 'view/' || test == 'view%') {
				BX.ajax.history.bHashCollision = true;
				document.write('<' + 'div id="__ajax_hash_collision_' + param_value + '" style="display: none;">');
			}
		},
		checkRedirectFinish(param_name, param_value) {
			document.write('</div>');
			let current_hash = window.location.hash;
			if (current_hash.substring(0, 1) == '#') {
				current_hash = current_hash.substring(1);
			}
			BX.ready(() => {
				const test = current_hash.substring(0, 5);
				if (test == 'view/' || test == 'view%') {
					const obColNode = resolve('__ajax_hash_collision_' + param_value);
					const obNode = obColNode.firstChild;
					BX.cleanNode(obNode);
					obColNode.style.display = 'block';
					if (test != 'view%') {
						current_hash = BX.util.urlencode(current_hash);
					}
					current_hash += (current_hash.indexOf('%3F') == -1 ? '%3F' : '%26') + param_name + '=' + param_value;
					const url = '/bitrix/tools/ajax_redirector.php?hash=' + current_hash;
					BX.ajax.insertToNode(url, obNode);
				}
			});
		}
	};
	const AjaxComponent = function (node) {
		this.node = node;
	};
	AjaxComponent.prototype.getState = function () {
		const state = {
			node: this.node,
			title: window.document.title,
			data: resolve(this.node).innerHTML
		};
		const obNavChain = resolve('navigation');
		if (obNavChain != null) {
			state.nav_chain = obNavChain.innerHTML;
		}
		BX.onCustomEvent(resolve(state.node), 'onComponentAjaxHistoryGetState', [state]);
		return state;
	};
	AjaxComponent.prototype.setState = function (state) {
		resolve(state.node).innerHTML = state.data;
		BX.ajax.UpdatePageTitle(state.title);
		if (state.nav_chain) {
			BX.ajax.UpdatePageNavChain(state.nav_chain);
		}
		BX.onCustomEvent(resolve(state.node), 'onComponentAjaxHistorySetState', [state]);
	};
	ajax.component = AjaxComponent;

	const userOptions = {
		options: null,
		bSend: false,
		delay: 5000,
		path: '/bitrix/admin/user_options.php?',
		setAjaxPath(url) {
			console.warn('BX.userOptions.setAjaxPath is deprecated. There is no way to change ajax path.');
		},
		save(category, name, valueName, value, common) {
			if (BX.userOptions.options === null) {
				BX.userOptions.options = {};
			}
			common = Boolean(common);
			BX.userOptions.options[`${category}.${name}.${valueName}`] = [category, name, valueName, value, common];
			const stringPackedValue = BX.userOptions.__get();
			if (stringPackedValue) {
				document.cookie = `${BX.message('COOKIE_PREFIX')}_LAST_SETTINGS=${encodeURIComponent(stringPackedValue)}&sessid=${BX.bitrix_sessid()}; expires=Thu, 31 Dec ${new Date().getFullYear() + 1} 23:59:59 GMT; path=/;`;
			}
			if (!BX.userOptions.bSend) {
				BX.userOptions.bSend = true;
				setTimeout(() => {
					BX.userOptions.send(null);
				}, BX.userOptions.delay);
			}
		},
		send(callback) {
			const values = BX.userOptions.__get_values({
				backwardCompatibility: true
			});
			BX.userOptions.options = null;
			BX.userOptions.bSend = false;
			if (values) {
				document.cookie = `${BX.message('COOKIE_PREFIX')}_LAST_SETTINGS=; path=/;`;
				BX.ajax.runAction('main.userOption.saveOptions', {
					json: {
						newValues: values
					}
				}).then(response => {
					if (BX.type.isFunction(callback)) {
						callback(response);
					}
				});
			}
		},
		del(category, name, common, callback) {
			BX.ajax.runAction('main.userOption.deleteOption', {
				json: {
					category,
					name,
					common
				}
			}).then(response => {
				if (BX.type.isFunction(callback)) {
					callback(response);
				}
			});
		},
		__get_values({
			backwardCompatibility
		}) {
			if (!BX.userOptions || !BX.Type.isPlainObject(BX.userOptions.options)) {
				return null;
			}
			const CATEGORY = 0;
			const NAME = 1;
			const VALUE_NAME = 2;
			const VALUE = 3;
			const IS_DEFAULT = 4;
			const packedValues = {
				p: []
			};
			let currentIndex = -1;
			let previousOptionIdentifier = '';
			Object.entries(BX.userOptions.options).forEach(([key, userOption]) => {
				const category = userOption[CATEGORY];
				const name = userOption[NAME];
				const currentOptionIdentifier = `${category}.${name}`;
				if (previousOptionIdentifier !== currentOptionIdentifier) {
					currentIndex++;
					packedValues.p.push({
						c: category,
						n: name,
						v: {}
					});
					if (userOption[IS_DEFAULT] === true) {
						packedValues.p[currentIndex].d = 'Y';
					}
					previousOptionIdentifier = currentOptionIdentifier;
				}
				if (userOption[VALUE_NAME] === null) {
					packedValues.p[currentIndex].v = userOption[VALUE];
				} else {
					let data = userOption[VALUE];
					if (backwardCompatibility && Array.isArray(userOption[VALUE])) {
						data = userOption[VALUE].join(',');
					}
					packedValues.p[currentIndex].v[userOption[VALUE_NAME]] = data;
				}
			});
			return packedValues.p.length > 0 ? packedValues.p : null;
		},
		__get() {
			if (!BX.userOptions.options) {
				return '';
			}
			let sParam = '';
			let n = -1;
			let prevParam = '';
			let aOpt;
			for (const i in BX.userOptions.options) {
				if (BX.userOptions.options.hasOwnProperty(i)) {
					aOpt = BX.userOptions.options[i];
					if (prevParam != aOpt[0] + '.' + aOpt[1]) {
						n++;
						sParam += '&p[' + n + '][c]=' + BX.util.urlencode(aOpt[0]);
						sParam += '&p[' + n + '][n]=' + BX.util.urlencode(aOpt[1]);
						if (aOpt[4] == true) {
							sParam += '&p[' + n + '][d]=Y';
						}
						prevParam = aOpt[0] + '.' + aOpt[1];
					}
					const valueName = aOpt[2];
					const value = aOpt[3];
					if (valueName === null) {
						sParam += '&p[' + n + '][v]=' + BX.util.urlencode(value);
					} else {
						sParam += '&p[' + n + '][v][' + BX.util.urlencode(valueName) + ']=' + BX.util.urlencode(value);
					}
				}
			}
			return sParam.substr(1);
		}
	};

	if (!BX.ajax) {
		BX.ajax = ajax;
		BX.userOptions = userOptions;
		BX.addCustomEvent('onAjaxFailure', BX.debug);
	}

})();
