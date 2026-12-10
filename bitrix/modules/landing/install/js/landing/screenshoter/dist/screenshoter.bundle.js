/* eslint-disable */
this.BX = this.BX || {};
(function (exports, landing_pageobject, main_core) {
		'use strict';

		var __awaiter$4 = undefined && undefined.__awaiter || function (thisArg, _arguments, P, generator) {
			function adopt(value) {
				return value instanceof P ? value : new P(function (resolve) {
					resolve(value);
				});
			}
			return new (P || (P = Promise))(function (resolve, reject) {
				function fulfilled(value) {
					try {
						step(generator.next(value));
					} catch (e) {
						reject(e);
					}
				}
				function rejected(value) {
					try {
						step(generator["throw"](value));
					} catch (e) {
						reject(e);
					}
				}
				function step(result) {
					result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected);
				}
				step((generator = generator.apply(thisArg, _arguments || [])).next());
			});
		};
		const WOFF = 'application/font-woff';
		const JPEG = 'image/jpeg';
		const mimes = {
			woff: WOFF,
			woff2: WOFF,
			ttf: 'application/font-truetype',
			eot: 'application/vnd.ms-fontobject',
			png: 'image/png',
			jpg: JPEG,
			jpeg: JPEG,
			gif: 'image/gif',
			tiff: 'image/tiff',
			svg: 'image/svg+xml'
		};
		const uuid = function uuid() {
			// generate uuid for className of pseudo elements.
			// We should not use GUIDs, otherwise pseudo elements sometimes cannot be captured.
			let counter = 0;
			// ref: http://stackoverflow.com/a/6248722/2519373
			const random = () => `0000${(Math.random() * Math.pow(36, 4) << 0).toString(36)}`.slice(-4);
			return () => {
				counter += 1;
				return `u${random()}${counter}`;
			};
		}();
		function getExtension(url) {
			const match = /\.([^./]*?)$/g.exec(url);
			return match ? match[1] : '';
		}
		function getMimeType(url) {
			const ext = getExtension(url).toLowerCase();
			return mimes[ext] || '';
		}
		function delay(ms) {
			return args => new Promise(resolve => {
				setTimeout(() => {
					resolve(args);
				}, ms);
			});
		}
		function isDataUrl(url) {
			return url.search(/^(data:)/) !== -1;
		}
		function toDataURL(content, mimeType) {
			return `data:${mimeType};base64,${content}`;
		}
		function getDataURLContent(dataURL) {
			return dataURL.split(/,/)[1];
		}
		function toBlob$1(canvas) {
			return new Promise(resolve => {
				const binaryString = window.atob(canvas.toDataURL().split(',')[1]);
				const len = binaryString.length;
				const binaryArray = new Uint8Array(len);
				for (let i = 0; i < len; i += 1) {
					binaryArray[i] = binaryString.charCodeAt(i);
				}
				resolve(new Blob([binaryArray], {
					type: 'image/png'
				}));
			});
		}
		function canvasToBlob(canvas) {
			if (canvas.toBlob) {
				return new Promise(resolve => canvas.toBlob(resolve));
			}
			return toBlob$1(canvas);
		}
		function toArray(arrayLike) {
			const result = [];
			for (let i = 0, l = arrayLike.length; i < l; i += 1) {
				result.push(arrayLike[i]);
			}
			return result;
		}
		function px(node, styleProperty) {
			const val = window.getComputedStyle(node).getPropertyValue(styleProperty);
			return parseFloat(val.replace('px', ''));
		}
		function getNodeWidth(node) {
			const leftBorder = px(node, 'border-left-width');
			const rightBorder = px(node, 'border-right-width');
			return node.clientWidth + leftBorder + rightBorder;
		}
		function getNodeHeight(node) {
			const topBorder = px(node, 'border-top-width');
			const bottomBorder = px(node, 'border-bottom-width');
			return node.clientHeight + topBorder + bottomBorder;
		}
		function getPixelRatio() {
			let ratio;
			let FINAL_PROCESS;
			try {
				FINAL_PROCESS = process;
			} catch (e) {}
			const val = FINAL_PROCESS && FINAL_PROCESS.env ? FINAL_PROCESS.env.devicePixelRatio : null;
			if (val) {
				ratio = parseInt(val, 10);
				if (isNaN(ratio)) {
					ratio = 1;
				}
			}
			return ratio || window.devicePixelRatio || 1;
		}
		function createImage(url) {
			return new Promise((resolve, reject) => {
				const image = new Image();
				image.onload = () => resolve(image);
				image.onerror = reject;
				image.crossOrigin = 'anonymous';
				image.src = url;
			});
		}
		function svgToDataURL(svg) {
			return __awaiter$4(this, void 0, void 0, function* () {
				return Promise.resolve().then(() => new XMLSerializer().serializeToString(svg)).then(encodeURIComponent).then(html => `data:image/svg+xml;charset=utf-8,${html}`);
			});
		}

		/* tslint:disable:max-line-length */
		// KNOWN ISSUE
		// -----------
		// Can not handle redirect-url, such as when access 'http://something.com/avatar.png'
		// will redirect to 'http://something.com/65fc2ffcc8aea7ba65a1d1feda173540'
		const TIMEOUT = 30000;
		const cache = {};
		function isFont(filename) {
			return /ttf|otf|eot|woff2?/i.test(filename);
		}
		function getBlobFromURL(url, options) {
			
											var href = url;
											const portalOrigin = window.location.origin;
											const portalImagePath = BX.Type.isStringFilled(url) && url.startsWith(portalOrigin + '/')
												? url.slice(portalOrigin.length).split(/[?#]/, 1)[0]
												: '';
											const isPortalResizeImage = /^\/b\d+\/resize_cache\/\d+\/[a-f0-9]{32}\/v1\/common\//i
												.test(portalImagePath)
												&& /\.(?:svg|png|jpe?g|gif|webp)$/i.test(portalImagePath);

											if (
												isPortalResizeImage
												|| (
													BX.Type.isStringFilled(url)
													&& url.startsWith('http')
													&& !url.startsWith(portalOrigin)
													&& (
														url.endsWith('.svg')
														|| url.endsWith('.png')
														|| url.endsWith('.jpg')
														|| url.endsWith('.gif')
													)
												)
											)
											{
												url = BX.Uri.addParam('/bitrix/tools/landing/proxy.php', {
													sessid: BX.bitrix_sessid(),
													url: isPortalResizeImage ? encodeURIComponent(url) : url,
												});
											}
										
			if (isFont(href)) {
				href = href.replace(/.*\//, '');
			}
			if (cache[href]) {
				return cache[href];
			}
			// cache bypass so we dont have CORS issues with cached images
			// ref: https://developer.mozilla.org/en/docs/Web/API/XMLHttpRequest/Using_XMLHttpRequest#Bypassing_the_cache
			if (options.cacheBust) {
				// tslint:disable-next-line
				url += (/\?/.test(url) ? '&' : '?') + new Date().getTime();
			}
			const failed = reason => {
				let placeholder = '';
				if (options.imagePlaceholder) {
					const parts = options.imagePlaceholder.split(/,/);
					if (parts && parts[1]) {
						placeholder = parts[1];
					}
				}
				let msg = `Failed to fetch resource: ${url}`;
				if (reason) {
					msg = typeof reason === 'string' ? reason : reason.message;
				}
				if (msg) {
					console.error(msg);
				}
				return placeholder;
			};
			const deferred = window.fetch ? window.fetch(url, {mode: 'no-cors'}).then(res => res.blob().then(blob => ({
				blob,
				contentType: res.headers.get('Content-Type') || ''
			}))).then(({
				blob,
				contentType
			}) => new Promise((resolve, reject) => {
				const reader = new FileReader();
				reader.onloadend = () => resolve({
					contentType,
					blob: reader.result
				});
				reader.onerror = reject;
				reader.readAsDataURL(blob);
			})).then(({
				blob,
				contentType
			}) => ({
				contentType,
				blob: getDataURLContent(blob)
			})) : new Promise((resolve, reject) => {
				const req = new XMLHttpRequest();
				const timeout = () => {
					reject(new Error(`Timeout of ${TIMEOUT}ms occured while fetching resource: ${url}`));
				};
				const done = () => {
					if (req.readyState !== 4) {
						return;
					}
					if (req.status !== 200) {
						reject(new Error(`Failed to fetch resource: ${url}, status: ${req.status}`));
						return;
					}
					const encoder = new FileReader();
					encoder.onloadend = () => {
						resolve({
							blob: getDataURLContent(encoder.result),
							contentType: req.getResponseHeader('Content-Type') || ''
						});
					};
					encoder.readAsDataURL(req.response);
				};
				req.onreadystatechange = done;
				req.ontimeout = timeout;
				req.responseType = 'blob';
				req.timeout = TIMEOUT;
				req.open('GET', url, true);
				req.send();
			});
			const promise = deferred.catch(failed);
			// cache result
			cache[href] = promise;
			return promise;
		}

		var Pseudo;
		(function (Pseudo) {
			function clonePseudoElement(nativeNode, clonedNode, pseudo) {
				const style = window.getComputedStyle(nativeNode, pseudo);
				const content = style.getPropertyValue('content');
				if (content === '' || content === 'none') {
					return;
				}
				const className = uuid();
				// fix: Cannot assign to read only property 'className' of object '#<…
				try {
					clonedNode.className = `${clonedNode.className} ${className}`;
				} catch (err) {
					return;
				}
				const styleElement = document.createElement('style');
				styleElement.appendChild(getPseudoElementStyle(className, pseudo, style));
				clonedNode.appendChild(styleElement);
			}
			Pseudo.clonePseudoElement = clonePseudoElement;
			function getPseudoElementStyle(className, pseudo, style) {
				const selector = `.${className}:${pseudo}`;
				const cssText = style.cssText ? formatCssText(style) : formatCssProperties(style);
				return document.createTextNode(`${selector}{${cssText}}`);
			}
			function formatCssText(style) {
				const content = style.getPropertyValue('content');
				return `${style.cssText} content: '${content.replace(/'|"/g, '')}';`;
			}
			function formatCssProperties(style) {
				return toArray(style).map(name => {
					const value = style.getPropertyValue(name);
					const priority = style.getPropertyPriority(name);
					return `${name}: ${value}${priority ? ' !important' : ''};`;
				}).join(' ');
			}
		})(Pseudo || (Pseudo = {}));
		function clonePseudoElements(nativeNode, clonedNode) {
			const pseudos = [':before', ':after'];
			pseudos.forEach(pseudo => Pseudo.clonePseudoElement(nativeNode, clonedNode, pseudo));
		}

		var __awaiter$3 = undefined && undefined.__awaiter || function (thisArg, _arguments, P, generator) {
			function adopt(value) {
				return value instanceof P ? value : new P(function (resolve) {
					resolve(value);
				});
			}
			return new (P || (P = Promise))(function (resolve, reject) {
				function fulfilled(value) {
					try {
						step(generator.next(value));
					} catch (e) {
						reject(e);
					}
				}
				function rejected(value) {
					try {
						step(generator["throw"](value));
					} catch (e) {
						reject(e);
					}
				}
				function step(result) {
					result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected);
				}
				step((generator = generator.apply(thisArg, _arguments || [])).next());
			});
		};
		function cloneSingleNode(node, options) {
			return __awaiter$3(this, void 0, void 0, function* () {
				if (node instanceof HTMLCanvasElement) {
					const dataURL = node.toDataURL();
					if (dataURL === 'data:,') {
						return Promise.resolve(node.cloneNode(false));
					}
					return createImage(dataURL);
				}
				if (node instanceof HTMLVideoElement && node.poster) {
					return Promise.resolve(node.poster).then(url => getBlobFromURL(url, options)).then(data => toDataURL(data.blob, getMimeType(node.poster) || data.contentType)).then(dataURL => createImage(dataURL));
				}
				return Promise.resolve(node.cloneNode(false));
			});
		}
		function cloneChildren(nativeNode, clonedNode, options) {
			var _a;
			return __awaiter$3(this, void 0, void 0, function* () {
				const children = toArray(((_a = nativeNode.shadowRoot) !== null && _a !== void 0 ? _a : nativeNode).childNodes);
				if (children.length === 0) {
					return Promise.resolve(clonedNode);
				}
				return children.reduce((done, child) => done.then(() => cloneNode(child, options)).then(clonedChild => {
					if (clonedChild) {
						clonedNode.appendChild(clonedChild);
					}
				}), Promise.resolve()).then(() => clonedNode);
			});
		}
		function decorate(nativeNode, clonedNode) {
			return __awaiter$3(this, void 0, void 0, function* () {
				if (!(clonedNode instanceof Element)) {
					return clonedNode;
				}
				return Promise.resolve().then(() => cloneCssStyle(nativeNode, clonedNode)).then(() => clonePseudoElements(nativeNode, clonedNode)).then(() => cloneInputValue(nativeNode, clonedNode)).then(() => clonedNode);
			});
		}
		function cloneCssStyle(nativeNode, clonedNode) {
			const source = window.getComputedStyle(nativeNode);
			const target = clonedNode.style;
			if (!target) {
				return;
			}
			if (source.cssText) {
				target.cssText = source.cssText;
			} else {
				toArray(source).forEach(name => {
					target.setProperty(name, source.getPropertyValue(name), source.getPropertyPriority(name));
				});
			}
		}
		function cloneInputValue(nativeNode, clonedNode) {
			if (nativeNode instanceof HTMLTextAreaElement) {
				clonedNode.innerHTML = nativeNode.value;
			}
			if (nativeNode instanceof HTMLInputElement) {
				clonedNode.setAttribute('value', nativeNode.value);
			}
		}
		function cloneNode(nativeNode, options, isRoot) {
			return __awaiter$3(this, void 0, void 0, function* () {
				if (!isRoot && options.filter && !options.filter(nativeNode)) {
					return Promise.resolve(null);
				}
				return Promise.resolve(nativeNode).then(clonedNode => cloneSingleNode(clonedNode, options)).then(clonedNode => cloneChildren(nativeNode, clonedNode, options)).then(clonedNode => decorate(nativeNode, clonedNode));
			});
		}

		const URL_REGEX = /url\((['"]?)([^'"]+?)\1\)/g;
		const URL_WITH_FORMAT_REGEX = /url\([^)]+\)\s*format\((["'])([^"']+)\1\)/g;
		const FONT_SRC_REGEX = /src:\s*(?:url\([^)]+\)\s*format\([^)]+\)[,;]\s*)+/g;
		function shouldEmbed(string) {
			return string.search(URL_REGEX) !== -1;
		}
		function embedResources(cssString, baseUrl, options) {
			if (!shouldEmbed(cssString)) {
				return Promise.resolve(cssString);
			}
			const filteredCssString = filterPreferredFontFormat(cssString, options);
			return Promise.resolve(filteredCssString).then(parseURLs).then(urls => urls.reduce((done, url) => done.then(ret => embed(ret, url, baseUrl, options)), Promise.resolve(filteredCssString)));
		}
		function filterPreferredFontFormat(str, {
			preferredFontFormat
		}) {
			return !preferredFontFormat ? str : str.replace(FONT_SRC_REGEX, match => {
				while (true) {
					const [src,, format] = URL_WITH_FORMAT_REGEX.exec(match) || [];
					if (!format) {
						return '';
					}
					if (format === preferredFontFormat) {
						return `src: ${src};`;
					}
				}
			});
		}
		function parseURLs(str) {
			const result = [];
			str.replace(URL_REGEX, (raw, quotation, url) => {
				result.push(url);
				return raw;
			});
			return result.filter(url => !isDataUrl(url));
		}
		function embed(cssString, resourceURL, baseURL, options, get) {
			const resolvedURL = baseURL ? resolveUrl(resourceURL, baseURL) : resourceURL;
			return Promise.resolve(resolvedURL).then(url => getBlobFromURL(url, options)).then(data => {
				if (typeof data === 'string') {
					return toDataURL(data, getMimeType(resourceURL));
				}
				return toDataURL(data.blob, getMimeType(resourceURL) || data.contentType);
			}).then(dataURL => cssString.replace(urlToRegex(resourceURL), `$1${dataURL}$3`)).then(content => content, () => resolvedURL);
		}
		function resolveUrl(url, baseUrl) {
			// url is absolute already
			if (url.match(/^[a-z]+:\/\//i)) {
				return url;
			}
			// url is absolute already, without protocol
			if (url.match(/^\/\//)) {
				return window.location.protocol + url;
			}
			// dataURI, mailto:, tel:, etc.
			if (url.match(/^[a-z]+:/i)) {
				return url;
			}
			const doc = document.implementation.createHTMLDocument();
			const base = doc.createElement('base');
			const a = doc.createElement('a');
			doc.head.appendChild(base);
			doc.body.appendChild(a);
			if (baseUrl) {
				base.href = baseUrl;
			}
			a.href = url;
			return a.href;
		}
		function urlToRegex(url) {
			return new RegExp(`(url\\(['"]?)(${escape(url)})(['"]?\\))`, 'g');
		}
		function escape(url) {
			return url.replace(/([.*+?^${}()|\[\]\/\\])/g, '\\$1');
		}

		var __awaiter$2 = undefined && undefined.__awaiter || function (thisArg, _arguments, P, generator) {
			function adopt(value) {
				return value instanceof P ? value : new P(function (resolve) {
					resolve(value);
				});
			}
			return new (P || (P = Promise))(function (resolve, reject) {
				function fulfilled(value) {
					try {
						step(generator.next(value));
					} catch (e) {
						reject(e);
					}
				}
				function rejected(value) {
					try {
						step(generator["throw"](value));
					} catch (e) {
						reject(e);
					}
				}
				function step(result) {
					result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected);
				}
				step((generator = generator.apply(thisArg, _arguments || [])).next());
			});
		};
		function embedImages(clonedNode, options) {
			return __awaiter$2(this, void 0, void 0, function* () {
				if (!(clonedNode instanceof Element)) {
					return Promise.resolve(clonedNode);
				}
				return Promise.resolve(clonedNode).then(node => embedBackground(node, options)).then(node => embedImageNode(node, options)).then(node => embedChildren(node, options));
			});
		}
		function embedBackground(clonedNode, options) {
			var _a;
			return __awaiter$2(this, void 0, void 0, function* () {
				const background = (_a = clonedNode.style) === null || _a === void 0 ? void 0 : _a.getPropertyValue('background');
				if (!background) {
					return Promise.resolve(clonedNode);
				}
				return Promise.resolve(background).then(cssString => embedResources(cssString, null, options)).then(cssString => {
					clonedNode.style.setProperty('background', cssString, clonedNode.style.getPropertyPriority('background'));
					return clonedNode;
				});
			});
		}
		function embedImageNode(clonedNode, options) {
			if (!(clonedNode instanceof HTMLImageElement) || isDataUrl(clonedNode.src)) {
				return Promise.resolve(clonedNode);
			}
			const src = clonedNode.src;
			return Promise.resolve(src).then(url => getBlobFromURL(url, options)).then(data => toDataURL(data.blob, getMimeType(src) || data.contentType)).then(dataURL => new Promise((resolve, reject) => {
				clonedNode.onload = resolve;
				clonedNode.onerror = reject;
				clonedNode.srcset = '';
				clonedNode.src = dataURL;
			})).then(() => clonedNode, () => clonedNode);
		}
		function embedChildren(clonedNode, options) {
			return __awaiter$2(this, void 0, void 0, function* () {
				const children = toArray(clonedNode.childNodes);
				const deferreds = children.map(child => embedImages(child, options));
				return Promise.all(deferreds).then(() => clonedNode);
			});
		}

		var __awaiter$1 = undefined && undefined.__awaiter || function (thisArg, _arguments, P, generator) {
			function adopt(value) {
				return value instanceof P ? value : new P(function (resolve) {
					resolve(value);
				});
			}
			return new (P || (P = Promise))(function (resolve, reject) {
				function fulfilled(value) {
					try {
						step(generator.next(value));
					} catch (e) {
						reject(e);
					}
				}
				function rejected(value) {
					try {
						step(generator["throw"](value));
					} catch (e) {
						reject(e);
					}
				}
				function step(result) {
					result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected);
				}
				step((generator = generator.apply(thisArg, _arguments || [])).next());
			});
		};
		const cssFetchPromiseStore = {};
		function parseWebFontRules(clonedNode) {
			return __awaiter$1(this, void 0, void 0, function* () {
				return new Promise((resolve, reject) => {
					if (!clonedNode.ownerDocument) {
						reject(new Error('Provided element is not within a Document'));
					}
					resolve(toArray(clonedNode.ownerDocument.styleSheets));
				}).then(styleSheets => getCssRules(styleSheets)).then(getWebFontRules);
			});
		}
		function embedWebFonts(clonedNode, options) {
			return __awaiter$1(this, void 0, void 0, function* () {
				return (options.fontEmbedCss != null ? Promise.resolve(options.fontEmbedCss) : getWebFontCss(clonedNode, options)).then(cssString => {
					const styleNode = document.createElement('style');
					const sytleContent = document.createTextNode(cssString);
					styleNode.appendChild(sytleContent);
					if (clonedNode.firstChild) {
						clonedNode.insertBefore(styleNode, clonedNode.firstChild);
					} else {
						clonedNode.appendChild(styleNode);
					}
					return clonedNode;
				});
			});
		}
		function getWebFontCss(node, options) {
			return __awaiter$1(this, void 0, void 0, function* () {
				return parseWebFontRules(node).then(rules => Promise.all(rules.map(rule => {
					const baseUrl = rule.parentStyleSheet ? rule.parentStyleSheet.href : null;
					return embedResources(rule.cssText, baseUrl, options);
				}))).then(cssStrings => cssStrings.join('\n'));
			});
		}
		function getCssRules(styleSheets) {
			return __awaiter$1(this, void 0, void 0, function* () {
				const ret = [];
				const promises = [];
				// First loop inlines imports
				styleSheets.forEach(sheet => {
					if ('cssRules' in sheet) {
						try {
							toArray(sheet.cssRules).forEach((item, index) => {
								if (item.type === CSSRule.IMPORT_RULE) {
									let importIndex = index + 1;
									promises.push(fetchCSS(item.href, sheet).then(embedFonts).then(cssText => {
										const parsed = parseCSS(cssText);
										parsed.forEach(rule => {
											try {
												sheet.insertRule(rule, rule.startsWith('@import') ? importIndex = importIndex + 1 : sheet.cssRules.length);
											} catch (error) {
												console.log('Error inserting rule from remote css', {
													rule,
													error
												});
											}
										});
									}).catch(e => {
										console.log('Error loading remote css', e.toString());
									}));
								}
							});
						} catch (e) {
							const inline = styleSheets.find(a => a.href === null) || document.styleSheets[0];
							if (sheet.href != null) {
								promises.push(fetchCSS(sheet.href).then(embedFonts).then(cssText => {
									const parsed = parseCSS(cssText);
									parsed.forEach(rule => {
										inline.insertRule(rule, sheet.cssRules.length);
									});
								}).catch(e => {
									console.log('Error loading remote stylesheet', e.toString());
								}));
							}
							console.log('Error inlining remote css file', e.toString());
						}
					}
				});
				return Promise.all(promises).then(() => {
					// Second loop parses rules
					styleSheets.forEach(sheet => {
						if ('cssRules' in sheet) {
							try {
								toArray(sheet.cssRules).forEach(item => {
									ret.push(item);
								});
							} catch (e) {
								console.log(`Error while reading CSS rules from ${sheet.href}`, e.toString());
							}
						}
					});
					return ret;
				});
			});
		}
		function getWebFontRules(cssRules) {
			return cssRules.filter(rule => rule.type === CSSRule.FONT_FACE_RULE).filter(rule => shouldEmbed(rule.style.getPropertyValue('src')));
		}
		function parseCSS(source) {
			if (source === undefined) {
				return [];
			}
			let cssText = source;
			const css = [];
			const cssKeyframeRegex = '((@.*?keyframes [\\s\\S]*?){([\\s\\S]*?}\\s*?)})';
			const combinedCSSRegex = '((\\s*?(?:\\/\\*[\\s\\S]*?\\*\\/)?\\s*?@media[\\s\\S]' + '*?){([\\s\\S]*?)}\\s*?})|(([\\s\\S]*?){([\\s\\S]*?)})'; // to match css & media queries together
			const cssCommentsRegex = /(\/\*[\s\S]*?\*\/)/gi;
			const importRegex = /@import[\s\S]*?url\([^)]*\)[\s\S]*?;/gi;
			// strip out comments
			cssText = cssText.replace(cssCommentsRegex, '');
			const keyframesRegex = new RegExp(cssKeyframeRegex, 'gi');
			let arr;
			while (true) {
				arr = keyframesRegex.exec(cssText);
				if (arr === null) {
					break;
				}
				css.push(arr[0]);
			}
			cssText = cssText.replace(keyframesRegex, '');
			// unified regex
			const unified = new RegExp(combinedCSSRegex, 'gi');
			while (true) {
				arr = importRegex.exec(cssText);
				if (arr === null) {
					arr = unified.exec(cssText);
					if (arr === null) {
						break;
					} else {
						importRegex.lastIndex = unified.lastIndex;
					}
				} else {
					unified.lastIndex = importRegex.lastIndex;
				}
				css.push(arr[0]);
			}
			return css;
		}
		function fetchCSS(url, sheet) {
			if (cssFetchPromiseStore[url]) {
				return cssFetchPromiseStore[url];
			}
			const promise = fetch(url, {mode: 'no-cors'}).then(res => {
				return {
					url,
					cssText: res.text()
				};
			}, e => {
				console.log('ERROR FETCHING CSS: ', e.toString());
			});
			cssFetchPromiseStore[url] = promise;
			return promise;
		}
		function embedFonts(data) {
			return __awaiter$1(this, void 0, void 0, function* () {
				return data.cssText.then(resolved => {
					let cssText = resolved;
					const regexUrlFind = /url\(["']?([^"')]+)["']?\)/g;
					const fontLocations = cssText.match(/url\([^)]+\)/g) || [];
					const fontLoadedPromises = fontLocations.map(location => {
						let url = location.replace(regexUrlFind, '$1');
						if (!url.startsWith('https://')) {
							const source = data.url;
							url = new URL(url, source).href;
						}
						return new Promise((resolve, reject) => {
							fetch(url, {mode: 'no-cors'}).then(res => res.blob()).then(blob => {
								const reader = new FileReader();
								reader.addEventListener('load', res => {
									// Side Effect
									cssText = cssText.replace(location, `url(${reader.result})`);
									resolve([location, reader.result]);
								});
								reader.readAsDataURL(blob);
							}).catch(reject);
						});
					});
					return Promise.all(fontLoadedPromises).then(() => cssText);
				});
			});
		}

		function createSvgDataURL(clonedNode, width, height) {
			const xmlns = 'http://www.w3.org/2000/svg';
			const svg = document.createElementNS(xmlns, 'svg');
			const foreignObject = document.createElementNS(xmlns, 'foreignObject');
			svg.setAttributeNS('', 'width', `${width}`);
			svg.setAttributeNS('', 'height', `${height}`);
			svg.setAttributeNS('', 'viewBox', `0 0 ${width} ${height}`);
			foreignObject.setAttributeNS('', 'width', '100%');
			foreignObject.setAttributeNS('', 'height', '100%');
			foreignObject.setAttributeNS('', 'x', '0');
			foreignObject.setAttributeNS('', 'y', '0');
			foreignObject.setAttributeNS('', 'externalResourcesRequired', 'true');
			svg.appendChild(foreignObject);
			foreignObject.appendChild(clonedNode);
			return svgToDataURL(svg);
		}

		function applyStyleWithOptions(clonedNode, options) {
			const {
				style
			} = clonedNode;
			if (options.backgroundColor) {
				style.backgroundColor = options.backgroundColor;
			}
			if (options.width) {
				style.width = `${options.width}px`;
			}
			if (options.height) {
				style.height = `${options.height}px`;
			}
			const manual = options.style;
			if (manual != null) {
				Object.keys(manual).forEach(key => {
					// @ts-expect-error
					style[key] = manual[key];
				});
			}
			return clonedNode;
		}

		var __awaiter = undefined && undefined.__awaiter || function (thisArg, _arguments, P, generator) {
			function adopt(value) {
				return value instanceof P ? value : new P(function (resolve) {
					resolve(value);
				});
			}
			return new (P || (P = Promise))(function (resolve, reject) {
				function fulfilled(value) {
					try {
						step(generator.next(value));
					} catch (e) {
						reject(e);
					}
				}
				function rejected(value) {
					try {
						step(generator["throw"](value));
					} catch (e) {
						reject(e);
					}
				}
				function step(result) {
					result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected);
				}
				step((generator = generator.apply(thisArg, _arguments || [])).next());
			});
		};
		function getImageSize(domNode, options = {}) {
			const width = options.width || getNodeWidth(domNode);
			const height = options.height || getNodeHeight(domNode);
			return {
				width,
				height
			};
		}
		function toSvg(domNode, options = {}) {
			return __awaiter(this, void 0, void 0, function* () {
				const {
					width,
					height
				} = getImageSize(domNode, options);
				return cloneNode(domNode, options, true).then(clonedNode => embedWebFonts(clonedNode, options)).then(clonedNode => embedImages(clonedNode, options)).then(clonedNode => applyStyleWithOptions(clonedNode, options)).then(clonedNode => createSvgDataURL(clonedNode, width, height));
			});
		}
		function toCanvas(domNode, options = {}) {
			return __awaiter(this, void 0, void 0, function* () {
				return toSvg(domNode, options).then(createImage).then(delay(100)).then(image => {
					const canvas = document.createElement('canvas');
					const context = canvas.getContext('2d');
					const ratio = options.pixelRatio || getPixelRatio();
					const {
						width,
						height
					} = getImageSize(domNode, options);
					const canvasWidth = options.canvasWidth || width;
					const canvasHeight = options.canvasHeight || height;
					canvas.width = canvasWidth * ratio;
					canvas.height = canvasHeight * ratio;
					canvas.style.width = `${canvasWidth}`;
					canvas.style.height = `${canvasHeight}`;
					if (options.backgroundColor) {
						context.fillStyle = options.backgroundColor;
						context.fillRect(0, 0, canvas.width, canvas.height);
					}
					context.drawImage(image, 0, 0, canvas.width, canvas.height);
					return canvas;
				});
			});
		}
		function toJpeg(domNode, options = {}) {
			return __awaiter(this, void 0, void 0, function* () {
				return toCanvas(domNode, options).then(canvas => canvas.toDataURL('image/jpeg', options.quality || 1));
			});
		}
		function toBlob(domNode, options = {}) {
			return __awaiter(this, void 0, void 0, function* () {
				return toCanvas(domNode, options).then(canvasToBlob);
			});
		}

		/**
		 * @memberOf BX.Landing
		 */
		class Screenshoter {
			static makeBlockScreenshot(blockId) {
				const editorWindow = landing_pageobject.PageObject.getEditorWindow();
				if (editorWindow !== window) {
					return editorWindow.BX.Landing.Screenshoter.makeBlockScreenshot(blockId);
				}
				const blockNode = document.querySelector(`#block${blockId}`);
				main_core.Dom.addClass(blockNode, 'landing-hide-ui-controls');
				const imagesMap = new Map();
				const animationHelper = main_core.Reflection.getClass('BX.Landing.OnscrollAnimationHelper');
				const animatedElements = animationHelper.getBlockAnimatedElements(blockNode);
				const animationCompleted = (() => {
					if (main_core.Type.isArrayFilled(animatedElements)) {
						return Promise.all(animatedElements.map(element => {
							return animationHelper.animateElement(element);
						}));
					}
					return Promise.resolve();
				})();
				return animationCompleted.then(() => {
					return toJpeg(blockNode, {
						backgroundColor: '#ffffff',
						cacheBust: true
					}).then(encodedImage => {
						main_core.Dom.removeClass(blockNode, 'landing-hide-ui-controls');
						return fetch(encodedImage, {
							mode: 'no-cors'
						}).then(result => {
							return result.blob();
						}).then(blob => {
							imagesMap.forEach((imageValue, imageNode) => {
								imageNode.setValue(imageValue.sourceValue, true, true);
							});
							return new File([blob], `block-${blockId}-preview.jpg`, {
								type: 'image/jpg'
							});
						});
					});
				});
			}
			static makeElementScreenshot(element) {
				const editorWindow = landing_pageobject.PageObject.getEditorWindow();
				if (editorWindow !== window) {
					return editorWindow.BX.Landing.Screenshoter.makeElementScreenshot(element);
				}
				return toBlob(element).then(blob => {
					return new File([blob], `screenshot-${main_core.Text.getRandom(16)}.png`, {
						type: 'image/png'
					});
				});
			}
		}

		exports.Screenshoter = Screenshoter;

})(this.BX.Landing = this.BX.Landing || {}, BX.Landing, BX);
//# sourceMappingURL=screenshoter.bundle.js.map
