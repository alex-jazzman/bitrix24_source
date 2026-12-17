/* eslint-disable */
this.BX = this.BX || {};
this.BX.Intranet = this.BX.Intranet || {};
(function (exports, ui_fonts_montserrat, main_core, main_loader, ui_a11y, ui_buttons, ui_iconSet_api_core, ui_iconSet_outline, main_date, main_popup, ui_notification, clipboard, landing_pageobject, landing_screenshoter, ui_analytics) {
	'use strict';

	async function markShown() {
		const response = await main_core.ajax.runAction('intranet.v2.AnnualSummary.markShow', {
			data: {}
		});
		if (!main_core.Type.isBoolean(response.data)) {
			throw new TypeError('Invalid annual summary shown mark');
		}
		return response.data;
	}

	const markedViewers = new WeakSet();
	function markAnnualSummaryOnShow(viewer) {
		if (markedViewers.has(viewer)) {
			return;
		}
		markedViewers.add(viewer);
		let shown = false;
		viewer.subscribe('onShow', () => {
			if (shown) {
				return;
			}
			shown = true;
			void markShown().catch(console.error);
		});
		viewer.subscribe('onClose', () => {
			shown = false;
		});
	}

	const ASSET_PATH = '/bitrix/js/intranet/notify-banner/annual-summary/assets/';
	const METRIC_ART = {
		'vibecodeconnector.cowork_active_minutes': 'tool-cowork',
		'im.received_reactions': 'tool-reactions',
		'ai.chat_requests_total': 'tool-bitrixgpt',
		'tasks.created_audio_tasks': 'tool-voice-tasks',
		'tasks.completed_tasks': 'tool-tasks-closed',
		'socialnetwork.created_ai_projects': 'tool-projects',
		'im.sent_messages': 'tool-messages',
		'crm.closed_deals': 'tool-crm',
		'disk.created_boards': 'tool-boards',
		'bizproc.started_workflows': 'tool-automation',
		'stafftrack.checkins': 'tool-checkin',
		'note.created_collections': 'tool-knowledge-base',
		'call.calls_count': 'tool-sync'
	};
	const avatarKeys = ['avatar-stub', 'avatar-messages', 'avatar-cowork', 'avatar-reactions', 'avatar-bitrixgpt', 'avatar-voice-tasks', 'avatar-tasks-closed', 'avatar-projects', 'avatar-crm', 'avatar-boards', 'avatar-automation', 'avatar-checkin', 'avatar-knowledge-base', 'avatar-sync', 'avatar-booking'];
	const mediaKeys = new Set([...Object.values(METRIC_ART), 'cover', 'gift', ...avatarKeys]);
	const iconKeys = new Set(['avicon-messages', 'avicon-stub', 'cover-logo', 'cover-tile', 'footer-2026-icon', 'footer-logo', 'icon-automation', 'icon-bitrixgpt', 'icon-boards', 'icon-checkin', 'icon-cowork', 'icon-crm', 'icon-gift', 'icon-knowledge-base', 'icon-messages', 'icon-projects', 'icon-reactions', 'icon-sync', 'icon-tasks-closed', 'icon-voice-tasks']);
	const AVAILABLE_ASSETS = new Set([...[...mediaKeys].map(key => `${ASSET_PATH}video/${key}.mp4`), ...Object.values(METRIC_ART).map(key => `${ASSET_PATH}${key}.webp`), ...['cover', 'gift', ...avatarKeys, 'banner-3d-crown', 'banner-bg-crown'].map(key => `${ASSET_PATH}${key}.webp`), ...[...iconKeys].map(key => `${ASSET_PATH}figma-icons/${key}.svg`)]);
	function safeIconUrl(key) {
		return iconKeys.has(key) ? `${ASSET_PATH}figma-icons/${key}.svg` : null;
	}
	function safeMediaUrl(value, video = false) {
		const prefix = video ? `${ASSET_PATH}video/` : ASSET_PATH;
		const extension = video ? '.mp4' : '.webp';
		if (!value.startsWith(prefix) || !value.endsWith(extension)) {
			return null;
		}
		const key = value.slice(prefix.length, -extension.length);
		return mediaKeys.has(key) ? value : null;
	}
	function cardMedia(card) {
		return {
			image: card.illustration,
			fallbackImage: card.illustration,
			video: card.illustration.startsWith(ASSET_PATH) ? card.illustration.replace(ASSET_PATH, `${ASSET_PATH}video/`).replace(/\.webp$/, '.mp4') : undefined
		};
	}
	function createMedia(media, options = {}) {
		const slot = document.createElement('div');
		slot.className = 'intranet-annual-summary-v1__media';
		slot.dataset.testid = 'intranet-annual-summary-image-slot';
		slot.dataset.mediaState = 'missing';
		slot.setAttribute('aria-hidden', 'true');
		const available = url => url !== null && (options.availableAssets ?? AVAILABLE_ASSETS).has(url);
		const primary = safeMediaUrl(media.image);
		const fallback = safeMediaUrl(media.fallbackImage);
		const imageUrl = available(primary) ? primary : fallback;
		if (!available(imageUrl)) {
			return slot;
		}
		const image = document.createElement('img');
		image.dataset.testid = 'intranet-annual-summary-image';
		image.alt = '';
		image.draggable = false;
		const showMissing = () => {
			image.remove();
			slot.dataset.mediaState = 'missing';
		};
		main_core.Event.bind(image, 'error', () => {
			if (available(fallback) && image.getAttribute('src') !== fallback) {
				image.src = fallback;
			} else {
				showMissing();
			}
		});
		image.src = imageUrl;
		slot.dataset.mediaState = 'image';
		slot.append(image);
		const reducedMotion = options.reducedMotion ?? window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		const videoUrl = media.video ? safeMediaUrl(media.video, true) : null;
		if (!reducedMotion && available(videoUrl)) {
			const video = document.createElement('video');
			video.muted = true;
			video.autoplay = true;
			video.loop = true;
			video.playsInline = true;
			video.poster = imageUrl;
			video.setAttribute('aria-hidden', 'true');
			const restoreImage = () => {
				video.remove();
				slot.dataset.mediaState = image.parentElement === slot ? 'image' : 'missing';
			};
			main_core.Event.bind(video, 'error', restoreImage, {
				once: true
			});
			main_core.Event.bind(video, 'playing', () => {
				slot.dataset.mediaState = 'video';
			}, {
				once: true
			});
			video.src = videoUrl;
			slot.append(video);
			video.play().catch(restoreImage);
		}
		return slot;
	}

	function parseNumericSubtitle(text) {
		const runs = [...text.matchAll(/[0-9]+/g)];
		if (runs.length === 0 || /\p{Decimal_Number}/u.test(text.replaceAll(/[0-9]/g, ''))) {
			return null;
		}
		const first = runs[0];
		const last = runs[runs.length - 1];
		const start = first.index;
		const end = last.index + last[0].length;
		const token = text.slice(start, end);
		const grouped = token.match(/^([0-9]{1,3})([ \u00A0\u202F])[0-9]{3}(?:\2[0-9]{3})*$/);
		if (runs.length > 1 && !grouped) {
			return null;
		}
		const prefix = text.slice(0, start);
		const suffix = text.slice(end);
		if (/[\p{L}\p{N}_+\-−.,/]$/u.test(prefix) || /^[\p{L}\p{N}_.,/%]/u.test(suffix)) {
			return null;
		}
		const digits = token.replaceAll(/[ \u00A0\u202F]/g, '');
		const target = Number(digits);
		if (digits.startsWith('0') && digits !== '0' || !Number.isSafeInteger(target)) {
			return null;
		}
		return {
			prefix,
			suffix,
			token,
			separator: grouped?.[2] ?? '',
			target
		};
	}
	function renderMetricSubtitle(element, text) {
		const numeric = parseNumericSubtitle(text);
		if (!numeric) {
			element.textContent = text;
			return;
		}
		const number = document.createElement('span');
		number.className = 'intranet-annual-summary-v1__label-number';
		number.textContent = numeric.token;
		const parts = [];
		for (const textPart of [numeric.prefix, numeric.suffix]) {
			if (textPart !== '') {
				const unit = document.createElement('span');
				unit.className = 'intranet-annual-summary-v1__label-text';
				unit.textContent = textPart;
				parts.push(unit);
			}
		}
		parts.splice(numeric.prefix === '' ? 0 : 1, 0, number);
		element.replaceChildren(...parts);
	}

	const PREFIX$1 = 'intranet-annual-summary-v1';
	function element(tag, className, text, testId) {
		const node = document.createElement(tag);
		node.className = `${PREFIX$1}__${className}`;
		if (text !== undefined) {
			node.textContent = text;
		}
		if (testId) {
			node.dataset.testid = `intranet-annual-summary-${testId}`;
		}
		return node;
	}
	function message(key) {
		return main_core.Loc.getMessage(`INTRANET_ANNUAL_SUMMARY_${key}`) ?? '';
	}
	function welcomeDescription(metricsCount) {
		return metricsCount === 0 ? message('2026_WELCOME_DESCRIPTION_EMPTY') : main_core.Loc.getMessagePlural('INTRANET_ANNUAL_SUMMARY_2026_WELCOME_DESCRIPTION', metricsCount, {
			'#COUNT#': String(metricsCount)
		}) ?? '';
	}
	function welcomeNote() {
		const dateFormat = main_date.DateTimeFormat.getFormat('FORMAT_DATE');
		return main_core.Loc.getMessage('INTRANET_ANNUAL_SUMMARY_2026_WELCOME_NOTE', {
			'#DATE_FROM#': main_date.DateTimeFormat.format(dateFormat, new Date(2026, 0, 1)),
			'#DATE_TO#': main_date.DateTimeFormat.format(dateFormat, new Date(2026, 10, 30))
		}) ?? '';
	}
	function welcomeCopy(data, options) {
		return options.devUseRawWelcome ? {
			title: data.title,
			description: data.description
		} : {
			title: message('2026_WELCOME_TITLE'),
			description: welcomeDescription(options.welcomeMetricsCount ?? 0)
		};
	}
	function button(text, testId, action) {
		const node = element('button', 'button', text, testId);
		node.type = 'button';
		if (action) {
			main_core.Event.bind(node, 'click', action);
		}
		return node;
	}
	function actions(options) {
		const row = element('div', 'actions', undefined, 'share-row');
		const share = button(message('2026_SHARE'), 'share', options.onShare);
		share.disabled = options.shareDisabled === true;
		const download = button('', 'download', options.onDownload);
		main_core.Dom.addClass(download, `${PREFIX$1}__download`);
		download.setAttribute('aria-label', message('2026_ARIA_DOWNLOAD'));
		const downloadIcon = element('span', 'download-icon');
		downloadIcon.setAttribute('aria-hidden', 'true');
		download.append(downloadIcon);
		row.append(share, download);
		return row;
	}
	function icon(key, className, options, alt = '') {
		const url = safeIconUrl(key);
		if (url === null || !(options.availableAssets ?? AVAILABLE_ASSETS).has(url)) {
			return element('span', className, alt);
		}
		const image = element('img', className);
		image.src = url;
		image.alt = alt;
		image.draggable = false;
		main_core.Event.bind(image, 'error', () => {
			image.replaceWith(element('span', className, alt));
		}, {
			once: true
		});
		return image;
	}
	function brand(variant, options) {
		const name = message('2026_ARIA_BRAND');
		if (name === 'Битрикс24') {
			return icon(`${variant}-logo`, 'brand', options, name);
		}
		const logo = element('span', 'brand', name);
		logo.setAttribute('aria-label', name);
		return logo;
	}
	function createFrame(descriptor, media, options) {
		const frame = element('div', 'frame', undefined, 'screen');
		main_core.Dom.addClass(frame, PREFIX$1);
		frame.dataset.screenKind = descriptor.kind === 'avatar' && descriptor.data.kind === 'placeholder' ? 'placeholder' : descriptor.kind;
		frame.dataset.fontState = 'missing-tt-travels';
		const background = createMedia(media, {
			...options,
			reducedMotion: true
		});
		background.className = `${PREFIX$1}__background`;
		background.dataset.testid = 'intranet-annual-summary-background';
		background.querySelector('img')?.removeAttribute('data-testid');
		frame.append(background, element('div', 'shade'));
		return frame;
	}
	function createCardView(descriptor, options = {}) {
		const media = cardMedia(descriptor.data);
		const frame = createFrame(descriptor, media, options);
		const card = element('article', 'card', undefined, 'card');
		main_core.Dom.addClass(card, `${PREFIX$1}__card--${descriptor.kind}`);
		const image = createMedia(media, options);
		const body = element('div', 'body');
		const text = element('div', 'text');
		switch (descriptor.kind) {
			case 'welcome':
				{
					const {
						title,
						description
					} = welcomeCopy(descriptor.data, options);
					const head = element('div', 'welcome-head');
					head.append(brand('cover', options), icon('cover-tile', 'cover-tile', options));
					head.append(element('h1', 'title', title, 'title'));
					body.append(element('p', 'description', description, 'description'));
					if (!options.devUseRawWelcome) {
						body.append(element('p', 'welcome-note', welcomeNote(), 'welcome-note'));
					}
					body.append(image, button(message('2026_START'), 'start', options.onStart));
					card.append(head, body);
					break;
				}
			case 'metric':
				{
					frame.dataset.cardId = descriptor.data.cardId;
					frame.dataset.metricType = descriptor.data.typeId;
					const label = element('div', 'label', undefined, 'metric-label');
					const value = element('span', 'label-value', undefined, 'metric-subtitle');
					renderMetricSubtitle(value, descriptor.data.subtitle ?? '');
					label.append(value);
					const header = element('div', 'header');
					header.append(label, element('h2', 'title', descriptor.data.title, 'title'));
					text.append(header);
					const description = descriptor.data.description;
					if (description !== '') {
						text.append(element('p', 'description', description, 'description'));
					}
					body.append(text, actions(options));
					card.append(image, body);
					break;
				}
			case 'avatar':
				{
					frame.dataset.cardId = descriptor.data.cardId;
					frame.dataset.avatarKind = descriptor.data.kind;
					const header = element('div', 'header');
					const name = element('h2', 'title', descriptor.data.title, 'avatar-name');
					main_core.Dom.addClass(name, `${PREFIX$1}__avatar-name`);
					const label = element('div', 'label', undefined, 'title');
					const avatarIcon = descriptor.data.kind === 'placeholder' ? 'avicon-stub' : 'avicon-messages';
					label.append(icon(avatarIcon, 'label-icon', options), document.createTextNode(descriptor.data.subtitle || message('2026_AVATAR_LABEL')));
					header.append(label, name);
					text.append(header);
					text.append(element('p', 'description', descriptor.data.description, 'description'));
					body.append(text, actions(options));
					card.append(image, body);
					break;
				}
			case 'gift':
				{
					const label = element('div', 'gift-label');
					label.append(icon('icon-gift', 'gift-icon', options), document.createTextNode(message('2026_GIFT_LABEL')));
					text.append(label);
					text.append(element('h2', 'title', descriptor.data.title, 'title'));
					const offer = element('div', 'offer', undefined, 'gift-offer');
					offer.append(element('h2', 'title', message('2026_GIFT_TITLE'), 'gift-offer-title'));
					const offerBody = element('div', 'body');
					offerBody.append(element('p', 'description', message('2026_GIFT_DESCRIPTION')));
					const claim = button(message('2026_GIFT_BUTTON'), 'gift-action', options.onClaimGift);
					offerBody.append(claim);
					offer.append(offerBody);
					card.append(text, offer, image);
					break;
				}
			default:
				throw new TypeError('Unknown annual summary card');
		}
		frame.append(card);
		if (descriptor.kind !== 'welcome') {
			const footer = element('footer', 'footer', undefined, 'footer');
			const season = element('span', 'season');
			season.append(icon('footer-2026-icon', 'season-icon', options), document.createTextNode('2026'));
			footer.append(brand('footer', options), season);
			frame.append(footer);
		}
		return frame;
	}

	const PROPERTIES = ['height', 'travel', 'lean'];
	class CardParallax {
		#slot;
		#image;
		#observer = null;
		constructor(frame, reducedMotion) {
			this.#slot = frame.querySelector('[data-testid="intranet-annual-summary-image-slot"]');
			this.#image = this.#slot?.querySelector('img') ?? null;
			if ((reducedMotion ?? window.matchMedia('(prefers-reduced-motion: reduce)').matches) || !this.#slot || !this.#image) {
				return;
			}
			main_core.Event.bind(this.#image, 'load', this.#measure);
			main_core.Event.bind(this.#slot, 'pointermove', this.#move);
			main_core.Event.bind(this.#slot, 'pointerleave', this.#reset);
			this.#observer = new ResizeObserver(this.#measure);
			this.#observer.observe(this.#slot);
			this.#measure();
		}
		destroy() {
			this.#observer?.disconnect();
			if (this.#image) {
				main_core.Event.unbind(this.#image, 'load', this.#measure);
			}
			if (this.#slot) {
				main_core.Event.unbind(this.#slot, 'pointermove', this.#move);
				main_core.Event.unbind(this.#slot, 'pointerleave', this.#reset);
				delete this.#slot.dataset.parallax;
				for (const property of PROPERTIES) {
					main_core.Dom.style(this.#slot, `--annual-summary-art-${property}`, null);
				}
			}
			this.#slot = null;
			this.#image = null;
		}
		#measure = () => {
			if (!this.#slot || !this.#image?.naturalWidth || !this.#slot.clientWidth) {
				return;
			}
			const height = Math.max(this.#slot.clientHeight * 1.04, this.#slot.clientWidth * 1.04 * this.#image.naturalHeight / this.#image.naturalWidth);
			const travel = Math.min(44, Math.max(0, (height - this.#slot.clientHeight) / 2 - 6));
			main_core.Dom.style(this.#slot, '--annual-summary-art-height', `${height}px`);
			main_core.Dom.style(this.#slot, '--annual-summary-art-travel', `${travel}px`);
			this.#slot.dataset.parallax = 'true';
		};
		#move = event => {
			if (event.pointerType !== 'mouse' || !this.#slot) {
				return;
			}
			const bounds = this.#slot.getBoundingClientRect();
			if (bounds.height > 0) {
				const position = Math.max(-1, Math.min(1, (event.clientY - bounds.top) / bounds.height * 2 - 1));
				main_core.Dom.style(this.#slot, '--annual-summary-art-lean', `${position * -3}px`);
			}
		};
		#reset = () => {
			if (this.#slot) {
				main_core.Dom.style(this.#slot, '--annual-summary-art-lean', '0px');
			}
		};
	}

	class MetricCountUp {
		#element;
		#number;
		#text;
		#reducedMotion;
		#media = null;
		#animation = null;
		constructor(frame, subtitle, reducedMotion) {
			this.#element = frame.querySelector('[data-testid="intranet-annual-summary-metric-subtitle"]');
			this.#number = this.#element?.querySelector('.intranet-annual-summary-v1__label-number') ?? null;
			this.#text = subtitle ?? '';
			this.#reducedMotion = reducedMotion;
		}
		start() {
			this.finish();
			const numeric = parseNumericSubtitle(this.#text);
			if (!this.#number || !numeric || numeric.target === 0 || document.hidden) {
				return;
			}
			if (this.#reducedMotion === undefined) {
				this.#media = window.matchMedia('(prefers-reduced-motion: reduce)');
				this.#media.addEventListener('change', this.#handleMotion);
			}
			if (this.#reducedMotion ?? this.#media?.matches) {
				return;
			}
			this.#write(0, numeric);
			this.#animation = new main_core.Easing({
				duration: 900,
				start: {
					value: 0
				},
				finish: {
					value: numeric.target
				},
				step: ({
					value
				}) => this.#write(value, numeric),
				complete: () => this.finish()
			});
			this.#animation.setTransition('ease-out-quad');
			this.#animation.animate();
		}
		finish() {
			this.#animation?.stop();
			this.#animation = null;
			this.#media?.removeEventListener('change', this.#handleMotion);
			this.#media = null;
			if (this.#element) {
				const numeric = parseNumericSubtitle(this.#text);
				if (this.#number && numeric) {
					this.#number.textContent = numeric.token;
				} else {
					this.#element.textContent = this.#text;
				}
			}
		}
		destroy() {
			this.finish();
			this.#element = null;
			this.#number = null;
		}
		#write(value, numeric) {
			const digits = String(value);
			const formatted = numeric.separator ? digits.replaceAll(/\B(?=([0-9]{3})+(?![0-9]))/g, numeric.separator) : digits;
			if (this.#number) {
				this.#number.textContent = formatted;
			}
		}
		#handleMotion = event => {
			if (event.matches) {
				this.finish();
			}
		};
	}

	function createExportCard(snapshot) {
		const root = document.createElement('div');
		root.dataset.testid = 'intranet-annual-summary-export';
		Object.assign(root.style, {
			position: 'fixed',
			left: '0',
			top: '0',
			width: '1080px',
			height: '1920px',
			overflow: 'hidden',
			pointerEvents: 'none',
			zIndex: '-1',
			background: '#12112f'
		});
		root.setAttribute('aria-hidden', 'true');
		const frame = createCardView(snapshot.card, {
			reducedMotion: true
		});
		Object.assign(frame.style, {
			position: 'absolute',
			left: '0',
			top: '0',
			borderRadius: '0',
			background: 'transparent',
			transform: 'none',
			transformOrigin: '0 0'
		});
		const actions = frame.querySelector('.intranet-annual-summary-v1__actions');
		if (actions) {
			main_core.Dom.remove(actions);
		}
		frame.querySelectorAll('button').forEach(node => node.remove());
		const background = frame.querySelector('.intranet-annual-summary-v1__background');
		const shade = frame.querySelector('.intranet-annual-summary-v1__shade');
		if (background) {
			Object.assign(background.style, {
				left: '0',
				top: '0',
				width: '100%',
				height: '100%'
			});
			root.append(background);
		}
		if (shade) {
			root.append(shade);
		}
		main_core.Dom.addClass(root, 'intranet-annual-summary-v1');
		root.append(frame);
		main_core.Dom.append(root, document.body);
		try {
			const nodes = [...frame.querySelectorAll('.intranet-annual-summary-v1__card, footer')];
			const rectangles = nodes.map(node => node.getBoundingClientRect());
			const left = Math.min(...rectangles.map(rectangle => rectangle.left));
			const right = Math.max(...rectangles.map(rectangle => rectangle.right));
			const top = Math.min(...rectangles.map(rectangle => rectangle.top));
			const bottom = Math.max(...rectangles.map(rectangle => rectangle.bottom));
			const pixelMargin = 1;
			const safeLeft = 60 + pixelMargin;
			const safeRight = 1020 - pixelMargin;
			const safeTop = 165 + pixelMargin;
			const safeBottom = 1830 - pixelMargin;
			const scale = Math.min((safeRight - safeLeft) / (right - left), (safeBottom - safeTop) / (bottom - top));
			Object.assign(frame.style, {
				transform: `scale(${scale})`,
				left: `${(safeLeft + safeRight - (left + right) * scale) / 2}px`,
				top: `${(safeTop + safeBottom - (top + bottom) * scale) / 2}px`
			});
		} finally {
			main_core.Dom.remove(root);
		}
		return root;
	}

	async function waitForImages(root) {
		await Promise.all([...root.querySelectorAll('img')].map(async image => {
			try {
				await image.decode();
			} catch {
				if (image.isConnected && !image.complete) {
					await image.decode();
				}
			}
		}));
	}
	async function normalizePng(source, fileName) {
		const bitmap = await createImageBitmap(source);
		try {
			const canvas = document.createElement('canvas');
			canvas.width = 1080;
			canvas.height = 1920;
			const context = canvas.getContext('2d');
			if (!context) {
				throw new Error('Annual summary canvas is unavailable');
			}
			context.drawImage(bitmap, 0, 0, 1080, 1920);
			const blob = await new Promise((resolve, reject) => {
				canvas.toBlob(result => {
					if (result?.type === 'image/png') {
						resolve(result);
					} else {
						reject(new Error('Annual summary PNG encoding failed'));
					}
				}, 'image/png');
			});
			return new File([blob], fileName, {
				type: 'image/png'
			});
		} finally {
			bitmap.close();
		}
	}
	function captureRoot(root) {
		const originalEditorWindow = landing_pageobject.PageObject.getEditorWindow;
		try {
			landing_pageobject.PageObject.getEditorWindow = () => window;
			return landing_screenshoter.Screenshoter.makeElementScreenshot(root);
		} finally {
			landing_pageobject.PageObject.getEditorWindow = originalEditorWindow;
		}
	}
	let pending = Promise.resolve();
	function exportCard(snapshot) {
		const cardType = snapshot.card.kind === 'metric' ? snapshot.card.data.typeId : snapshot.card.kind;
		const root = createExportCard(snapshot);
		const operation = pending.catch(() => {}).then(async () => {
			const host = document.createElement('div');
			Object.assign(host.style, {
				position: 'fixed',
				left: '-1080px',
				top: '0',
				width: '1080px',
				height: '1920px',
				transform: 'translateZ(0)'
			});
			host.append(root);
			document.body.append(host);
			try {
				await document.fonts.ready;
				await waitForImages(root);
				if (main_core.Browser.isSafari()) {
					await captureRoot(root);
				}
				return await normalizePng(await captureRoot(root), `bitrix24-${cardType}.png`);
			} finally {
				host.remove();
			}
		});
		pending = operation;
		return operation;
	}

	class ShareService {
		#files = new Map();
		#links = new Map();
		#export;
		constructor(exporter = exportCard) {
			this.#export = exporter;
		}
		isShareApiAvailable() {
			return window.isSecureContext && main_core.Type.isFunction(navigator.share) && main_core.Type.isFunction(navigator.canShare);
		}
		getFile(snapshot) {
			return this.#cached(this.#files, snapshot, () => this.#export(snapshot));
		}
		getLink(snapshot) {
			return this.#cached(this.#links, snapshot, async () => {
				if (snapshot.card.kind !== 'metric' && snapshot.card.kind !== 'avatar') {
					throw new TypeError('Annual summary card cannot be shared');
				}
				const {
					signedUserId,
					signedType
				} = snapshot.card.data;
				if (!main_core.Type.isStringFilled(signedUserId) || !main_core.Type.isStringFilled(signedType)) {
					throw new TypeError('Annual summary share tokens are missing');
				}
				const response = await main_core.ajax.runAction('intranet.v2.AnnualSummary.getLink', {
					data: {
						signedUserId,
						signedType
					}
				});
				return response.data.link;
			});
		}
		async copy(snapshot) {
			const link = await this.getLink(snapshot);
			if (window.isSecureContext && navigator.clipboard) {
				try {
					await navigator.clipboard.writeText(link);
					return;
				} catch {}
			}
			if (!BX.clipboard?.copy(link)) {
				throw new Error('Annual summary clipboard unavailable');
			}
		}
		async share(snapshot) {
			const file = await this.getFile(snapshot);
			const data = {
				files: [file]
			};
			if (!this.isShareApiAvailable() || !navigator.canShare(data)) {
				throw new Error('Annual summary image sharing unavailable');
			}
			await navigator.share(data);
		}
		async download(snapshot) {
			const file = await this.getFile(snapshot);
			const url = URL.createObjectURL(file);
			try {
				const link = document.createElement('a');
				link.href = url;
				link.download = file.name;
				link.click();
			} finally {
				URL.revokeObjectURL(url);
			}
		}
		#cached(cache, snapshot, create) {
			const key = JSON.stringify(snapshot.card);
			if (!cache.has(key)) {
				const promise = Promise.resolve().then(create).catch(error => {
					cache.delete(key);
					throw error;
				});
				cache.set(key, promise);
			}
			return cache.get(key);
		}
	}

	class ShareActions {
		#service;
		#menu = null;
		constructor(service = new ShareService()) {
			this.#service = service;
		}
		async share(snapshot, target) {
			this.close();
			if (!this.#service.isShareApiAvailable()) {
				await this.copy(snapshot);
				return;
			}
			this.#menu = new main_popup.Menu({
				bindElement: target,
				autoHide: true,
				closeByEsc: true,
				items: [{
					text: main_core.Loc.getMessage('INTRANET_ANNUAL_SUMMARY_CARD_COPY_LINK') ?? '',
					onclick: () => {
						this.close();
						void this.copy(snapshot);
					}
				}, {
					text: main_core.Loc.getMessage('INTRANET_ANNUAL_SUMMARY_CARD_SHARE_SCREENSHOT_TITLE') ?? '',
					onclick: () => {
						this.close();
						void this.#service.share(snapshot).catch(console.error);
					}
				}]
			});
			this.#menu.show();
		}
		async copy(snapshot) {
			try {
				await this.#service.copy(snapshot);
				ui_notification.Center.notify({
					content: main_core.Loc.getMessage('INTRANET_ANNUAL_SUMMARY_CARD_NOTIFY_COPY') ?? '',
					autoHideDelay: 2500
				});
			} catch (error) {
				console.error(error);
			}
		}
		download(snapshot) {
			void this.#service.download(snapshot).catch(console.error);
		}
		close() {
			this.#menu?.destroy();
			this.#menu = null;
		}
	}

	function captureShareSnapshot(card) {
		const snapshot = JSON.parse(JSON.stringify({
			card
		}));
		freeze(snapshot);
		return snapshot;
	}
	function freeze(value) {
		Object.values(value).forEach(child => {
			if (main_core.Type.isPlainObject(child) || main_core.Type.isArray(child)) {
				freeze(child);
			}
		});
		Object.freeze(value);
	}

	const INTERVAL_MS = 7000;
	class MetricTimer {
		#state;
		#unsubscribe;
		#timeout = null;
		#startedAt = null;
		#remaining = 0;
		#pauseReasons = new Set();
		#generation = 0;
		#destroyed = false;
		constructor(state) {
			this.#state = state;
			this.#unsubscribe = state.subscribe(change => this.#handleChange(change));
			this.#reset();
		}
		get remainingMs() {
			if (this.#startedAt === null) {
				return this.#remaining;
			}
			return Math.max(0, Math.min(INTERVAL_MS, this.#remaining - (performance.now() - this.#startedAt)));
		}
		get progress() {
			return this.#state.currentScreen?.kind === 'metric' ? 1 - this.remainingMs / INTERVAL_MS : 0;
		}
		get isPaused() {
			return this.#pauseReasons.size > 0;
		}
		pause(reason) {
			if (this.#destroyed || this.#pauseReasons.has(reason)) {
				return;
			}
			this.#remaining = this.remainingMs;
			this.#cancel();
			this.#pauseReasons.add(reason);
		}
		resume(reason) {
			if (this.#destroyed || !this.#pauseReasons.delete(reason) || this.isPaused) {
				return;
			}
			this.#schedule();
		}
		destroy() {
			if (this.#destroyed) {
				return;
			}
			this.#destroyed = true;
			this.#cancel();
			this.#remaining = 0;
			this.#pauseReasons.clear();
			this.#unsubscribe();
		}
		#handleChange(change) {
			if (change.kind === 'open' || change.kind === 'close') {
				this.#pauseReasons.clear();
			} else if (change.kind === 'move' && change.reason === 'manual') {
				this.#pauseReasons.delete('space');
			}
			this.#reset();
		}
		#reset() {
			this.#cancel();
			this.#remaining = this.#state.currentScreen?.kind === 'metric' ? INTERVAL_MS : 0;
			this.#schedule();
		}
		#cancel() {
			this.#generation++;
			if (this.#timeout !== null) {
				clearTimeout(this.#timeout);
				this.#timeout = null;
			}
			this.#startedAt = null;
		}
		#schedule() {
			if (this.#destroyed || this.isPaused || this.#state.currentScreen?.kind !== 'metric') {
				return;
			}
			const generation = this.#generation;
			this.#startedAt = performance.now();
			this.#timeout = setTimeout(() => {
				if (this.#destroyed || generation !== this.#generation) {
					return;
				}
				this.#timeout = null;
				this.#startedAt = null;
				this.#remaining = 0;
				this.#state.move('next', 'auto');
			}, this.#remaining);
		}
	}

	class DialogFocus {
		#container;
		#onEscape;
		#trap = null;
		#initiator = null;
		constructor(container, onEscape) {
			this.#container = container;
			this.#onEscape = onEscape;
		}
		activate(initiator = ui_a11y.FocusNavigator.getActiveElement()) {
			this.deactivate(false);
			this.#initiator = initiator;
			this.#trap = new ui_a11y.FocusTrap(this.#container, {
				initialFocus: true,
				forceInitialFocus: true,
				restoreFocus: false,
				isolateOutside: true
			});
			main_core.Event.bind(this.#container, 'keydown', this.#handleKeydown);
			this.#trap.activate();
		}
		deactivate(restore = true) {
			if (!this.#trap) {
				return;
			}
			main_core.Event.unbind(this.#container, 'keydown', this.#handleKeydown);
			this.#trap.destroy();
			this.#trap = null;
			if (!restore) {
				return;
			}
			if (this.#initiator && ui_a11y.InteractivityChecker.isFocusable(this.#initiator)) {
				ui_a11y.FocusNavigator.focusTarget(this.#initiator, {
					preventScroll: true
				});
			} else {
				const fallback = document.body;
				const tabIndex = fallback.getAttribute('tabindex');
				ui_a11y.FocusNavigator.focusContainer(fallback, {
					preventScroll: true
				});
				if (tabIndex === null) {
					fallback.removeAttribute('tabindex');
				}
			}
		}
		#handleKeydown = event => {
			if (event.key === 'Escape') {
				event.preventDefault();
				event.stopPropagation();
				this.#onEscape();
			} else if (event.key === 'Tab') {
				event.preventDefault();
				if (event.shiftKey) {
					this.#trap?.focusPrevious({
						wrap: true
					});
				} else {
					this.#trap?.focusNext({
						wrap: true
					});
				}
			}
		};
	}

	class ViewerState {
		#screens = [];
		#index = -1;
		#listeners = new Set();
		get screens() {
			return this.#screens;
		}
		get index() {
			return this.#index;
		}
		get currentScreen() {
			return this.#screens[this.#index] ?? null;
		}
		get isOpen() {
			return this.#index >= 0;
		}
		open(dto) {
			this.#screens = [{
				kind: 'welcome',
				data: dto.welcome
			}, ...dto.cards.map(card => ({
				kind: 'metric',
				data: card
			})), ...(dto.avatars ?? [dto.avatar]).map(avatar => ({
				kind: 'avatar',
				data: avatar
			})), {
				kind: 'gift',
				data: dto.gift
			}];
			this.#index = 0;
			this.#emit('open');
		}
		move(direction, reason) {
			if (!this.isOpen) {
				return false;
			}
			const target = this.#index + (direction === 'next' ? 1 : -1);
			if (target < 0 || target >= this.#screens.length) {
				return false;
			}
			this.#index = target;
			this.#emit('move', reason);
			return true;
		}
		close() {
			if (!this.isOpen) {
				return;
			}
			this.#screens = [];
			this.#index = -1;
			this.#emit('close');
		}
		subscribe(listener) {
			this.#listeners.add(listener);
			return () => this.#listeners.delete(listener);
		}
		#emit(kind, reason) {
			const change = {
				kind,
				reason,
				index: this.#index,
				screen: this.currentScreen
			};
			for (const listener of this.#listeners) {
				listener(change);
			}
		}
	}

	const METRIC_TYPES = new Set(['vibecodeconnector.cowork_active_minutes', 'im.received_reactions', 'ai.chat_requests_total', 'tasks.created_audio_tasks', 'tasks.completed_tasks', 'socialnetwork.created_ai_projects', 'im.sent_messages', 'crm.closed_deals', 'disk.created_boards', 'bizproc.started_workflows', 'stafftrack.checkins', 'note.created_collections', 'call.calls_count']);
	function validateCards(cards) {
		requireValid(main_core.Type.isArray(cards));
		for (const card of cards) {
			validateCard(card);
		}
	}
	function mapCard(card) {
		validateCard(card);
		switch (card.type) {
			case 'welcome':
			case 'gift':
				{
					const {
						type,
						...data
					} = card;
					return {
						kind: type,
						data
					};
				}
			case 'avatar':
				{
					const {
						type,
						...data
					} = card;
					return {
						kind: type,
						data: {
							...data,
							cardId: type,
							kind: data.illustration.endsWith('/avatar-stub.webp') ? 'placeholder' : 'final'
						}
					};
				}
			default:
				{
					const {
						type,
						...data
					} = card;
					return {
						kind: 'metric',
						data: {
							...data,
							cardId: type,
							typeId: type
						}
					};
				}
		}
	}
	function mapCards(cards, allTypes = false) {
		requireValid(main_core.Type.isArray(cards));
		const screens = cards.map(mapCard);
		const welcome = screens.find(screen => screen.kind === 'welcome');
		const avatar = screens.find(screen => screen.kind === 'avatar');
		const gift = screens.find(screen => screen.kind === 'gift');
		if (!welcome || !avatar || !gift) {
			throw new TypeError('Incomplete annual summary cards');
		}
		const ordinaryCards = allTypes ? cards.filter(card => card.type !== 'avatar') : cards;
		requireValid(new Set(ordinaryCards.map(card => card.type)).size === ordinaryCards.length);
		const avatars = screens.filter(screen => screen.kind === 'avatar').map(screen => screen.data);
		if (allTypes) {
			requireValid(new Set(avatars.map(item => item.illustration)).size === avatars.length);
			if (avatars.length > 1) {
				for (const item of avatars) {
					item.cardId = `avatar:${item.illustration}`;
				}
			}
		}
		const metrics = screens.filter(screen => screen.kind === 'metric').map(screen => screen.data);
		return {
			welcome: welcome.data,
			cards: allTypes ? metrics : metrics.slice(0, 5),
			avatar: avatar.data,
			...(allTypes ? {
				avatars
			} : {}),
			gift: gift.data
		};
	}
	function validateCard(value) {
		requireValid(main_core.Type.isPlainObject(value));
		const card = value;
		requireValid(['welcome', 'avatar', 'gift'].includes(card.type) || METRIC_TYPES.has(card.type));
		requireValid(['title', 'description', 'illustration'].every(field => main_core.Type.isString(card[field])));
		for (const field of ['subtitle', 'bestMonthDescription']) {
			requireValid(card[field] === null || main_core.Type.isString(card[field]));
		}
		validateUrl(card.illustration);
		if (card.type === 'gift' && card.giftUrl !== undefined && card.giftUrl !== null) {
			validateGiftUrl(card.giftUrl);
		}
	}
	function validateGiftUrl(value) {
		requireValid(main_core.Type.isString(value));
		try {
			const url = new URL(value);
			requireValid(['https://offers.bitrix24.ru', 'https://offers.bitrix24.by'].includes(url.origin) && url.pathname === '/offers' && url.username === '' && url.password === '');
		} catch {
			throw new TypeError('Invalid annual summary gift URL');
		}
	}
	function validateUrl(value) {
		requireValid(main_core.Type.isString(value));
		const url = value;
		if (url === '') {
			return;
		}
		requireValid(!/[\s<>"'\\]/u.test(url));
		if (url.startsWith('/')) {
			requireValid(/^\/(?!\/)[a-zA-Z0-9/_.-]+$/.test(url) && !url.split('/').includes('..'));
			return;
		}
		try {
			const parsed = new URL(url);
			requireValid(parsed.protocol === 'https:' && parsed.username === '' && parsed.password === '');
		} catch {
			throw new TypeError('Invalid annual summary card');
		}
	}
	function requireValid(condition) {
		if (!condition) {
			throw new TypeError('Invalid annual summary card');
		}
	}

	const METRIC_NAMES = {
		'vibecodeconnector.cowork_active_minutes': 'cowork',
		'im.received_reactions': 'reactions',
		'ai.chat_requests_total': 'bitrixgpt',
		'tasks.created_audio_tasks': 'voice-tasks',
		'tasks.completed_tasks': 'tasks',
		'socialnetwork.created_ai_projects': 'projects',
		'im.sent_messages': 'messages',
		'crm.closed_deals': 'crm',
		'disk.created_boards': 'boards',
		'bizproc.started_workflows': 'automation',
		'stafftrack.checkins': 'checkin',
		'note.created_collections': 'knowledge',
		'call.calls_count': 'sync'
	};
	const INTERACTIVE_SELECTOR = 'button, a, input, textarea, select, [contenteditable], [role="button"]';
	const PREFIX = 'intranet-annual-summary-viewer';
	const VIEWER_HEIGHT = 793;
	const AVATAR_METRIC_TYPES = new Map(Object.entries(METRIC_ART).map(([type, asset]) => [`${ASSET_PATH}${asset.replace('tool-', 'avatar-')}.webp`, type]));
	class WebViewer {
		#dto;
		#shareActions = new ShareActions();
		#shareBusy = false;
		#shareLoader = null;
		#options;
		#state = new ViewerState();
		#timer = null;
		#parallax = null;
		#countUp = null;
		#unsubscribe = null;
		#content = document.createElement('div');
		#frame = document.createElement('div');
		#group = document.createElement('div');
		#previous;
		#next;
		#close;
		#focus;
		#segments = [];
		#animation = null;
		#active = false;
		#spacePaused = false;
		#pointer = null;
		constructor(cards, options = {}) {
			this.#dto = mapCards(cards, options.allTypes);
			this.#options = options;
			this.#content.className = `${PREFIX} --ui-context-edge-dark`;
			this.#group.className = `${PREFIX}__group`;
			this.#group.dataset.testid = 'intranet-annual-summary-viewer-group';
			this.#frame.className = `${PREFIX}__frame`;
			this.#content.dataset.testid = 'intranet-annual-summary-dialog';
			this.#content.setAttribute('role', 'dialog');
			this.#content.setAttribute('aria-modal', 'true');
			this.#content.setAttribute('aria-label', main_core.Loc.getMessage('INTRANET_ANNUAL_SUMMARY_2026_ARIA_DIALOG') ?? '');
			this.#content.tabIndex = -1;
			this.#previous = this.#button('PREVIOUS', 'previous', ui_iconSet_api_core.Outline.CHEVRON_LEFT_M, () => this.previous());
			this.#next = this.#button('NEXT', 'next', ui_iconSet_api_core.Outline.CHEVRON_RIGHT_M, () => this.next());
			this.#close = this.#button('CLOSE', 'close', ui_iconSet_api_core.Outline.CROSS_M, () => this.#requestClose());
			this.#group.append(this.#frame, this.#previous, this.#next, this.#close);
			this.#content.append(this.#group);
			this.#focus = new DialogFocus(this.#content, () => this.#requestClose());
			this.#resize();
		}
		getContent() {
			return this.#content;
		}
		open(initiator) {
			this.close(false);
			this.#active = true;
			this.#timer = new MetricTimer(this.#state);
			this.#unsubscribe = this.#state.subscribe(change => {
				if (change.kind === 'move' && change.reason === 'manual') {
					this.#spacePaused = false;
				}
				this.#render();
				if (change.kind === 'move' && change.reason === 'auto') {
					const previousIndex = change.index - 1;
					this.#sendAnalytic('next', this.#state.screens[previousIndex], previousIndex);
				}
			});
			this.#state.open(this.#dto);
			this.#sendAnalytic('show', this.#state.currentScreen, this.#state.index);
			main_core.Event.bind(document, 'keydown', this.#handleKeydown);
			main_core.Event.bind(document, 'pointerup', this.#handlePointerUp);
			main_core.Event.bind(document, 'pointercancel', this.#handlePointerCancel);
			main_core.Event.bind(document, 'visibilitychange', this.#handleVisibility);
			main_core.Event.bind(this.#content, 'pointerdown', this.#handlePointerDown);
			main_core.Event.bind(window, 'resize', this.#resize);
			main_core.Event.bind(window, 'blur', this.#handlePointerCancel);
			this.#resize();
			this.#handleVisibility();
			this.#focus.activate(initiator);
		}
		close(restoreFocus = true) {
			this.#active = false;
			this.#shareActions.close();
			this.#shareLoader?.destroy();
			this.#shareLoader = null;
			this.#cancelAnimation();
			main_core.Event.unbind(document, 'keydown', this.#handleKeydown);
			main_core.Event.unbind(document, 'pointerup', this.#handlePointerUp);
			main_core.Event.unbind(document, 'pointercancel', this.#handlePointerCancel);
			main_core.Event.unbind(document, 'visibilitychange', this.#handleVisibility);
			main_core.Event.unbind(this.#content, 'pointerdown', this.#handlePointerDown);
			main_core.Event.unbind(window, 'resize', this.#resize);
			main_core.Event.unbind(window, 'blur', this.#handlePointerCancel);
			this.#focus.deactivate(restoreFocus);
			this.#unsubscribe?.();
			this.#unsubscribe = null;
			this.#timer?.destroy();
			this.#timer = null;
			this.#state.close();
			this.#stopMedia();
			main_core.Dom.clean(this.#frame);
			this.#segments = [];
			this.#pointer = null;
			this.#spacePaused = false;
		}
		next() {
			const screen = this.#state.currentScreen;
			const index = this.#state.index;
			if (this.#state.move('next', 'manual')) {
				this.#sendAnalytic('next', screen, index);
			}
		}
		previous() {
			const screen = this.#state.currentScreen;
			const index = this.#state.index;
			if (this.#state.move('previous', 'manual')) {
				this.#sendAnalytic('prev', screen, index);
			}
		}
		#requestClose() {
			if (this.#active) {
				this.#sendAnalytic('close', this.#state.currentScreen, this.#state.index);
				this.#options.onCloseRequested?.();
			}
		}
		#sendAnalytic(action, screen, index) {
			if (!screen) {
				return;
			}
			this.#options.analytic?.[action]?.(String(index), this.#getAnalyticType(screen));
		}
		#getAnalyticType(screen) {
			if (screen.kind === 'metric') {
				return screen.data.typeId;
			}
			if (screen.kind === 'avatar' && screen.data.kind === 'placeholder') {
				return 'winner_mistik';
			}
			if (screen.kind === 'avatar' && screen.data.kind === 'final') {
				const path = new URL(screen.data.illustration, document.baseURI).pathname;
				const winnerType = AVATAR_METRIC_TYPES.get(path);
				if (winnerType) {
					return `winner_${winnerType}`;
				}
			}
			return screen.kind;
		}
		#button(key, name, icon, action) {
			return new ui_buttons.Button({
				icon,
				useAirDesign: true,
				style: name === 'close' ? ui_buttons.AirButtonStyle.TINTED : ui_buttons.AirButtonStyle.OUTLINE,
				size: name === 'close' ? ui_buttons.Button.Size.MEDIUM : ui_buttons.Button.Size.LARGE,
				className: `${PREFIX}__control ${PREFIX}__${name}`,
				props: {
					'aria-label': main_core.Loc.getMessage(`INTRANET_ANNUAL_SUMMARY_2026_ARIA_${key}`) ?? ''
				},
				dataset: {
					testid: `intranet-annual-summary-${name}`
				},
				onclick: action
			}).render();
		}
		#render() {
			const screen = this.#state.currentScreen;
			if (!screen) {
				return;
			}
			const index = this.#state.index;
			this.#shareActions.close();
			const frame = createCardView(screen, {
				...this.#options,
				welcomeMetricsCount: this.#dto.cards.length,
				onStart: () => this.next(),
				onClaimGift: () => {
					this.#sendAnalytic('presentClick', screen, index);
					if (screen.kind === 'gift' && screen.data.giftUrl) {
						window.open(screen.data.giftUrl, '_blank', 'noopener,noreferrer');
					}
				},
				onShare: () => {
					void this.#share(screen, index);
				},
				onDownload: () => {
					const snapshot = captureShareSnapshot(screen);
					this.#sendAnalytic('save', snapshot.card, index);
					this.#shareActions.download(snapshot);
					this.#options.onDownload?.(screen);
				}
			});
			frame.dataset.screenIndex = String(this.#state.index);
			frame.dataset.stepId = screen.kind === 'metric' || screen.kind === 'avatar' ? screen.data.cardId : screen.kind;
			frame.dataset.cardId = frame.dataset.stepId;
			if (screen.kind === 'metric') {
				frame.dataset.metricType = METRIC_NAMES[screen.data.typeId];
			}
			const atStart = this.#state.index === 0;
			const atEnd = this.#state.index === this.#state.screens.length - 1;
			const focused = document.activeElement;
			if (this.#frame.contains(focused) || atStart && focused === this.#previous || atEnd && focused === this.#next) {
				ui_a11y.FocusNavigator.focusContainer(this.#content, {
					preventScroll: true
				});
			}
			this.#stopMedia();
			this.#previous.disabled = atStart;
			this.#next.disabled = atEnd;
			main_core.Dom.style(this.#previous, 'visibility', atStart ? 'hidden' : 'visible');
			main_core.Dom.style(this.#next, 'visibility', atEnd ? 'hidden' : 'visible');
			const progress = document.createElement('div');
			progress.className = `${PREFIX}__progress`;
			this.#segments = this.#state.screens.map((_, index) => {
				const segment = document.createElement('div');
				segment.className = `${PREFIX}__segment`;
				segment.dataset.testid = 'intranet-annual-summary-progress-segment';
				segment.dataset.screenIndex = String(index);
				segment.setAttribute('role', 'progressbar');
				segment.setAttribute('aria-label', main_core.Loc.getMessage('INTRANET_ANNUAL_SUMMARY_2026_ARIA_PROGRESS') ?? '');
				segment.setAttribute('aria-valuemin', '0');
				segment.setAttribute('aria-valuemax', '100');
				progress.append(segment);
				return segment;
			});
			frame.append(progress);
			main_core.Dom.clean(this.#frame);
			main_core.Dom.append(frame, this.#frame);
			this.#updateShareButton();
			if (screen.kind === 'avatar' && this.#getAnalyticType(screen).startsWith('winner_')) {
				this.#sendAnalytic('userAvatar', screen, index);
			} else if (screen.kind === 'gift') {
				this.#sendAnalytic('finalCard', screen, index);
			}
			this.#parallax = new CardParallax(frame, this.#options.reducedMotion);
			if (screen.kind === 'metric') {
				this.#countUp = new MetricCountUp(frame, screen.data.subtitle, this.#options.reducedMotion);
				this.#countUp.start();
			}
			this.#animateProgress();
		}
		async #share(screen, index) {
			if (this.#shareBusy || this.#options.shareDisabled) {
				return;
			}
			this.#shareBusy = true;
			this.#timer?.pause('share');
			try {
				this.#updateShareButton();
				const snapshot = captureShareSnapshot(screen);
				this.#sendAnalytic('share', snapshot.card, index);
				const target = this.#frame.querySelector('[data-testid="intranet-annual-summary-share"]');
				await this.#shareActions.share(snapshot, target ?? this.#frame);
				this.#options.onShare?.(screen);
			} catch (error) {
				console.error(error);
			} finally {
				this.#shareBusy = false;
				this.#timer?.resume('share');
				this.#updateShareButton();
			}
		}
		#updateShareButton() {
			this.#shareLoader?.destroy();
			this.#shareLoader = null;
			const button = this.#frame.querySelector('[data-testid="intranet-annual-summary-share"]');
			if (!button) {
				return;
			}
			button.disabled = this.#shareBusy || this.#options.shareDisabled === true;
			button.setAttribute('aria-busy', String(this.#shareBusy));
			if (this.#shareBusy) {
				this.#shareLoader = new main_loader.Loader({
					target: button,
					size: 24,
					color: 'var(--annual-summary-ink)'
				});
				this.#shareLoader.createLayout().setAttribute('aria-hidden', 'true');
				void this.#shareLoader.show().catch(console.error);
			}
		}
		#stopMedia() {
			this.#countUp?.destroy();
			this.#countUp = null;
			this.#parallax?.destroy();
			this.#parallax = null;
			for (const video of this.#frame.querySelectorAll('video')) {
				video.pause();
				video.removeAttribute('src');
			}
		}
		#updateProgress() {
			const currentProgress = this.#state.currentScreen?.kind === 'metric' ? (this.#timer?.progress ?? 0) * 100 : 100;
			this.#segments.forEach((segment, index) => {
				const value = index < this.#state.index ? 100 : index === this.#state.index ? currentProgress : 0;
				segment.setAttribute('aria-valuenow', String(Number(value.toFixed(2))));
				main_core.Dom.style(segment, '--annual-summary-progress', String(value / 100));
			});
		}
		#cancelAnimation() {
			if (!main_core.Type.isNull(this.#animation)) {
				cancelAnimationFrame(this.#animation);
				this.#animation = null;
			}
		}
		#animateProgress = () => {
			this.#cancelAnimation();
			this.#updateProgress();
			if (this.#active && this.#state.currentScreen?.kind === 'metric' && !this.#timer?.isPaused) {
				this.#animation = requestAnimationFrame(this.#animateProgress);
			}
		};
		#resize = () => {
			const scale = Math.min(1, Math.max(0.1, (window.innerHeight - 96) / VIEWER_HEIGHT));
			main_core.Dom.style(this.#content, {
				width: `${566 * scale}px`,
				height: `${VIEWER_HEIGHT * scale}px`
			});
			main_core.Dom.style(this.#group, 'transform', `scale(${scale})`);
		};
		#isInteractive(target) {
			return main_core.Type.isElementNode(target) && Boolean(target.closest(INTERACTIVE_SELECTOR));
		}
		#handleKeydown = event => {
			if (event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented) {
				return;
			}
			if (ui_a11y.InteractivityChecker.isEditable(event.target)) {
				return;
			}
			if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
				event.preventDefault();
				if (event.key === 'ArrowRight') {
					this.next();
				} else {
					this.previous();
				}
			} else if (event.code === 'Space' || event.key === ' ') {
				this.#handleSpace(event);
			}
		};
		#handleSpace(event) {
			if (this.#isInteractive(event.target)) {
				return;
			}
			event.preventDefault();
			if (!event.repeat && this.#state.currentScreen?.kind === 'metric') {
				this.#spacePaused = !this.#spacePaused;
				if (this.#spacePaused) {
					this.#timer?.pause('space');
				} else {
					this.#timer?.resume('space');
				}
				this.#animateProgress();
			}
		}
		#handlePointerDown = event => {
			if (event.button !== 0 || this.#isInteractive(event.target) || this.#pointer) {
				return;
			}
			ui_a11y.FocusNavigator.focusContainer(this.#content, {
				preventScroll: true
			});
			this.#pointer = {
				id: event.pointerId,
				x: event.clientX,
				y: event.clientY
			};
			this.#timer?.pause('hold');
			this.#animateProgress();
		};
		#handlePointerUp = event => {
			if (!this.#pointer || event.pointerId !== this.#pointer.id) {
				return;
			}
			const dx = event.clientX - this.#pointer.x;
			const dy = event.clientY - this.#pointer.y;
			this.#handlePointerCancel();
			if (Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy)) {
				if (dx < 0) {
					this.next();
				} else {
					this.previous();
				}
			}
		};
		#handlePointerCancel = () => {
			this.#pointer = null;
			this.#timer?.resume('hold');
			this.#animateProgress();
		};
		#handleVisibility = () => {
			if (document.hidden) {
				this.#countUp?.finish();
				this.#timer?.pause('hidden');
			} else {
				this.#timer?.resume('hidden');
			}
			this.#animateProgress();
		};
	}

	class DevScenarioService {
		#url;
		constructor(url) {
			this.#url = url;
		}
		async load(scenario) {
			const response = await fetch(this.#url, {
				method: 'POST',
				credentials: 'same-origin',
				body: new URLSearchParams({
					scenario,
					sessid: main_core.Loc.getMessage('bitrix_sessid') ?? ''
				})
			});
			if (!response.ok) {
				throw new Error('Annual summary preview request failed');
			}
			const result = await response.json();
			if (result.status !== 'success') {
				throw new Error('Annual summary preview is unavailable');
			}
			return result.data;
		}
	}

	class DevScenarios {
		#options;
		#loadScenario;
		#viewer = null;
		#pending = false;
		#destroyed = false;
		constructor(options) {
			this.#options = options;
			const service = new DevScenarioService(options.scenarioUrl);
			this.#loadScenario = options.loadScenario ?? (scenario => service.load(scenario));
			this.#options.userButton.textContent = main_core.Loc.getMessage('INTRANET_ANNUAL_SUMMARY_2026_DEV_USER') ?? '';
			this.#options.developerButton.textContent = main_core.Loc.getMessage('INTRANET_ANNUAL_SUMMARY_2026_DEV_ALL') ?? '';
			this.#options.emptyButton.textContent = main_core.Loc.getMessage('INTRANET_ANNUAL_SUMMARY_2026_DEV_EMPTY') ?? '';
			main_core.Event.bind(options.userButton, 'click', this.#handleUserClick);
			main_core.Event.bind(options.developerButton, 'click', this.#handleDeveloperClick);
			main_core.Event.bind(options.emptyButton, 'click', this.#handleEmptyClick);
		}
		async startUser() {
			await this.#start(this.#options.userButton, null);
		}
		async startAll() {
			await this.#start(this.#options.developerButton, 'all');
		}
		async startEmpty() {
			await this.#start(this.#options.emptyButton, 'empty');
		}
		destroy() {
			this.#destroyed = true;
			main_core.Event.unbind(this.#options.userButton, 'click', this.#handleUserClick);
			main_core.Event.unbind(this.#options.developerButton, 'click', this.#handleDeveloperClick);
			main_core.Event.unbind(this.#options.emptyButton, 'click', this.#handleEmptyClick);
			this.#viewer?.close();
			this.#viewer = null;
			this.#setPending(false);
		}
		async #start(initiator, scenario) {
			if (this.#pending || this.#destroyed) {
				return;
			}
			this.#setPending(true);
			try {
				this.#viewer?.close();
				this.#viewer = null;
				const cards = scenario === null ? this.#options.cards : await this.#loadScenario(scenario);
				validateCards(cards);
				if (this.#destroyed || cards.length === 0) {
					return;
				}
				this.#viewer = this.#options.createViewer(cards, {
					section: 'dev',
					initiator,
					allTypes: scenario === 'all',
					shareDisabled: scenario !== null,
					devUseRawWelcome: scenario === 'all'
				});
				this.#viewer.show();
			} catch (error) {
				console.error(error);
			} finally {
				this.#setPending(false);
			}
		}
		#setPending(pending) {
			this.#pending = pending;
			for (const button of [this.#options.userButton, this.#options.developerButton, this.#options.emptyButton]) {
				button.disabled = pending;
				if (pending) {
					button.setAttribute('aria-busy', 'true');
				} else {
					button.removeAttribute('aria-busy');
				}
			}
		}
		#handleUserClick = () => {
			void this.startUser();
		};
		#handleEmptyClick = () => {
			void this.startEmpty();
		};
		#handleDeveloperClick = () => {
			void this.startAll();
		};
	}

	class PublicCard {
		static #parallax = new WeakMap();
		static show(container, dto) {
			const descriptor = mapCard(dto);
			if (descriptor.kind !== 'metric' && descriptor.kind !== 'avatar') {
				throw new TypeError('Invalid public annual summary card');
			}
			if (main_core.Dom.hasClass(document.body, 'annual-summary-public-page')) {
				const background = Math.floor(Math.random() * 5) + 1;
				main_core.Dom.style(document.body, '--intranet-annual-summary-public-background', `url("${ASSET_PATH}share-bg/share-bg-${background}.webp")`);
			}
			const frame = createCardView(descriptor);
			main_core.Dom.addClass(frame, 'intranet-annual-summary-public-card');
			frame.querySelector('[data-testid="intranet-annual-summary-share-row"]')?.remove();
			frame.removeAttribute('data-card-id');
			frame.dataset.testid = 'intranet-annual-summary-public-card';
			this.#parallax.get(container)?.destroy();
			container.querySelectorAll('video').forEach(video => {
				video.pause();
				video.removeAttribute('src');
			});
			main_core.Dom.clean(container);
			main_core.Dom.append(frame, container);
			this.#parallax.set(container, new CardParallax(frame));
			return frame;
		}
	}

	class Analytic {
		#section;
		constructor(options) {
			this.#section = options.section ?? '';
		}
		send(options) {
			ui_analytics.sendData({
				...options,
				category: 'year_summary',
				tool: 'intranet',
				c_section: this.#section
			});
		}
		next(stepId, type) {
			this.send({
				event: 'next_click',
				p1: this.#formatStepId(stepId),
				type
			});
		}
		prev(stepId, type) {
			this.send({
				event: 'prev_click',
				p1: this.#formatStepId(stepId),
				type
			});
		}
		share(stepId, type) {
			this.send({
				event: 'share_click',
				p1: this.#formatStepId(stepId),
				type
			});
		}
		save(stepId, type) {
			this.send({
				event: 'save_click',
				p1: this.#formatStepId(stepId),
				type
			});
		}
		close(stepId, type) {
			this.send({
				event: 'close_click',
				p1: this.#formatStepId(stepId),
				type
			});
		}
		show(stepId, type) {
			this.send({
				event: 'popup_show',
				p1: this.#formatStepId(stepId),
				type
			});
		}
		userAvatar(stepId, type) {
			this.send({
				event: 'user_avatar',
				p1: this.#formatStepId(stepId),
				type
			});
		}
		finalCard(stepId, type) {
			this.send({
				event: 'final_card',
				p1: this.#formatStepId(stepId),
				type
			});
		}
		presentClick(stepId, type) {
			this.send({
				event: 'present_click',
				p1: this.#formatStepId(stepId),
				type
			});
		}
		#formatStepId(stepId) {
			return `step_${stepId}`;
		}
	}

	class AnnualSummary {
		#analytic = null;
		#webViewer = null;
		#webPopup = null;
		#initiator = null;
		#requestedInitiator = null;
		constructor(cards, options = {}) {
			this.#requestedInitiator = options.initiator ?? null;
			if (!Array.isArray(cards) || cards.length === 0) {
				return;
			}
			this.#analytic = new Analytic({
				section: options.section ?? 'auto'
			});
			this.#webViewer = new WebViewer(cards, {
				...options,
				analytic: this.#analytic,
				onCloseRequested: () => this.close()
			});
			this.#webPopup = new main_popup.Popup({
				content: this.#webViewer.getContent(),
				padding: 0,
				contentPadding: 0,
				className: 'intranet-annual-summary-web-popup',
				fixed: true,
				role: 'presentation',
				focusTrap: false,
				closeByEsc: false,
				overlay: options.showOverlay === false ? false : {
					opacity: 100,
					backgroundColor: 'rgba(0, 0, 0, 0.6)'
				},
				events: {
					onShow: () => this.#webViewer?.open(this.#initiator),
					onClose: () => this.#webViewer?.close()
				}
			});
		}
		close() {
			this.#webPopup?.close();
		}
		show() {
			if (this.#webPopup && !this.#webPopup.isShown()) {
				this.#initiator = this.#requestedInitiator ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
				this.#webPopup.show();
			}
		}
		subscribe(eventName, callback) {
			this.#webPopup?.subscribe(eventName, callback);
		}
		next() {
			this.#webViewer?.next();
		}
		previous() {
			this.#webViewer?.previous();
		}
	}

	exports.AnnualSummary = AnnualSummary;
	exports.DevScenarios = DevScenarios;
	exports.PublicCard = PublicCard;
	exports.WebViewer = WebViewer;
	exports.markAnnualSummaryOnShow = markAnnualSummaryOnShow;

})(this.BX.Intranet.NotifyBanner = this.BX.Intranet.NotifyBanner || {}, BX, BX, BX, BX.UI.Accessibility, BX.UI, BX.UI.IconSet, window, BX.Main, BX.Main, BX.UI.Notification, BX, BX.Landing, BX.Landing, BX.UI.Analytics);
//# sourceMappingURL=annual-summary.bundle.js.map
