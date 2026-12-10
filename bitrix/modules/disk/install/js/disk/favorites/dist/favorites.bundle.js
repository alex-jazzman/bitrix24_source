/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, ui_designTokens, ui_buttons, main_popup, ui_a11y, ui_bannerDispatcher, ui_notification) {
	'use strict';

	const ACTIVE_CLASS = '--active';
	function phrase$3(code) {
		return main_core.Loc.getMessage(code) ?? '';
	}
	class FavoriteStar {
		#options;
		#button = null;
		#unsubscribe = null;
		constructor(options) {
			this.#options = options;
		}
		render() {
			if (this.#button) {
				return this.#button;
			}
			const {
				objectId,
				store
			} = this.#options;
			const button = main_core.Tag.render`
			<button
				type="button"
				class="disk-favorite-star js-disk-favorite-star"
				data-testid="disk-favorite-star-${objectId}"
				onclick="${event => this.#handleClick(event)}"
				ondblclick="${event => event.stopPropagation()}"
				onkeydown="${event => this.#handleKeyDown(event)}"
			>
				<svg class="disk-favorite-star__icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
					<path d="M12 3.5l2.6 5.3 5.9.9-4.2 4.1 1 5.8-5.3-2.8-5.3 2.8 1-5.8-4.2-4.1 5.9-.9z"/>
				</svg>
			</button>
		`;
			this.#button = button;
			this.#update();
			this.#unsubscribe = store.subscribe(id => {
				if (id === objectId) {
					this.#update();
				}
			});
			return button;
		}
		destroy() {
			this.#unsubscribe?.();
			this.#unsubscribe = null;
			main_core.Dom.remove(this.#button);
			this.#button = null;
		}
		#handleClick(event) {
			event.stopPropagation();
			event.preventDefault();
			this.#options.onToggle();
		}
		#handleKeyDown(event) {
			if (event.key === 'Enter' || event.key === ' ') {
				event.stopPropagation();
			}
		}
		#update() {
			const button = this.#button;
			if (!button) {
				return;
			}
			const {
				objectId,
				store
			} = this.#options;
			const isFavorite = store.isFavorite(objectId);
			const label = phrase$3(isFavorite ? 'DISK_FAVORITES_STAR_REMOVE_ARIA' : 'DISK_FAVORITES_STAR_ADD_ARIA');
			main_core.Dom.attr(button, {
				'aria-pressed': isFavorite ? 'true' : 'false',
				'aria-label': label,
				title: label
			});
			if (isFavorite) {
				main_core.Dom.addClass(button, ACTIVE_CLASS);
			} else {
				main_core.Dom.removeClass(button, ACTIVE_CLASS);
			}
			if (store.isPending(objectId)) {
				main_core.Dom.attr(button, 'aria-busy', 'true');
			} else {
				button.removeAttribute('aria-busy');
			}
		}
	}

	const ADD_ACTION = 'disk.api.favorite.add';
	const REMOVE_ACTION = 'disk.api.favorite.remove';
	const COMPLETE_ONBOARDING_ACTION = 'disk.api.favorite.completeOnboarding';
	const NETWORK_ERROR_CODE = 'NETWORK_ERROR';
	const DENIED_STATUS = 'denied';
	const FINAL_ERROR_CODES = new Set(['FAVORITES_DISABLED', 'TOO_MANY_OBJECTS', 'INVALID_OBJECT_IDS', 'invalid_authentication', 'invalid_csrf']);
	const ITEM_STATUSES = new Set(['changed', 'unchanged', 'accessDenied', 'notFound', 'failed']);
	class FavoritesRequestError extends Error {
		code;
		retryable;
		constructor(code, retryable) {
			super(code);
			this.name = 'FavoritesRequestError';
			this.code = code;
			this.retryable = retryable;
		}
	}
	function toRequestError(failure) {
		if (failure instanceof FavoritesRequestError) {
			return failure;
		}
		if (!main_core.Type.isPlainObject(failure)) {
			return new FavoritesRequestError('', true);
		}
		const {
			status,
			errors
		} = failure;
		const firstError = main_core.Type.isArrayFilled(errors) ? errors[0] : null;
		const code = main_core.Type.isPlainObject(firstError) && main_core.Type.isStringFilled(firstError.code) ? firstError.code : '';
		if (code === NETWORK_ERROR_CODE) {
			return new FavoritesRequestError(code, true);
		}
		const isFinal = status === DENIED_STATUS || FINAL_ERROR_CODES.has(code);
		return new FavoritesRequestError(code, !isFinal);
	}
	function mapItemDto(dto) {
		const objectId = Number(dto.objectId);
		if (!Number.isInteger(objectId) || objectId <= 0) {
			return null;
		}
		const status = ITEM_STATUSES.has(dto.status) ? dto.status : 'failed';
		const isFavorite = main_core.Type.isBoolean(dto.isFavorite) && status !== 'failed' ? dto.isFavorite : null;
		return {
			objectId,
			status,
			isFavorite
		};
	}
	function failedItem(objectId) {
		return {
			objectId,
			status: 'failed',
			isFavorite: null
		};
	}
	function mapItemsInInputOrder(objectIds, response) {
		const data = main_core.Type.isPlainObject(response) ? response.data : null;
		const items = main_core.Type.isPlainObject(data) ? data.items : null;
		if (!main_core.Type.isArray(items)) {
			throw new FavoritesRequestError('', true);
		}
		const byId = new Map();
		items.forEach(dto => {
			const item = main_core.Type.isPlainObject(dto) ? mapItemDto(dto) : null;
			if (item) {
				byId.set(item.objectId, item);
			}
		});
		return objectIds.map(objectId => {
			const item = byId.get(objectId);
			return item ? {
				...item
			} : failedItem(objectId);
		});
	}
	async function changeFavorites(action, objectIds) {
		const ids = [...objectIds];
		const response = await main_core.ajax.runAction(action, {
			data: {
				objectIds: ids
			}
		}).catch(failure => {
			throw toRequestError(failure);
		});
		return mapItemsInInputOrder(ids, response);
	}
	function addFavorites(objectIds) {
		return changeFavorites(ADD_ACTION, objectIds);
	}
	function removeFavorites(objectIds) {
		return changeFavorites(REMOVE_ACTION, objectIds);
	}
	async function completeOnboarding() {
		await main_core.ajax.runAction(COMPLETE_ONBOARDING_ACTION).catch(failure => {
			throw toRequestError(failure);
		});
	}

	function isGoneStatus(status) {
		return status === 'accessDenied' || status === 'notFound';
	}
	function requestFavorites(service, isFavorite, objectIds) {
		return isFavorite ? service.addFavorites(objectIds) : service.removeFavorites(objectIds);
	}
	async function applyFavorite(item, isFavorite, deps) {
		const {
			objectId,
			isFolder
		} = item;
		const {
			store,
			service,
			notify
		} = deps;
		if (store.isPending(objectId)) {
			return;
		}
		const previous = store.isFavorite(objectId);
		const retry = () => {
			void applyFavorite(item, isFavorite, deps);
		};
		store.set(objectId, isFavorite);
		store.setPending(objectId, true);
		let result = null;
		try {
			const items = await requestFavorites(service, isFavorite, [objectId]);
			result = items.find(candidate => candidate.objectId === objectId) ?? null;
		} catch (error) {
			store.set(objectId, previous);
			store.setPending(objectId, false);
			const retryable = error instanceof FavoritesRequestError ? error.retryable : true;
			notify.error(retryable ? retry : null);
			return;
		}
		if (result === null || result.status === 'failed') {
			store.set(objectId, previous);
			store.setPending(objectId, false);
			notify.error(retry);
			return;
		}
		if (isGoneStatus(result.status)) {
			store.set(objectId, false);
			store.setPending(objectId, false);
			deps.onRowGone(objectId);
			notify.gone();
			return;
		}
		const actual = result.isFavorite ?? isFavorite;
		store.set(objectId, actual);
		store.setPending(objectId, false);
		notify.changed(actual, isFolder, item.name ?? '');
	}
	function toggleFavorite(item, deps) {
		if (deps.store.isPending(item.objectId)) {
			return Promise.resolve();
		}
		return applyFavorite(item, !deps.store.isFavorite(item.objectId), deps);
	}

	const CHUNK_SIZE = 100;
	function toChunks(objectIds) {
		const chunks = [];
		for (let offset = 0; offset < objectIds.length; offset += CHUNK_SIZE) {
			chunks.push(objectIds.slice(offset, offset + CHUNK_SIZE));
		}
		return chunks;
	}
	function uniqueIds(objectIds) {
		return [...new Set(objectIds.filter(id => Number.isInteger(id) && id > 0))];
	}
	async function sendChunk(action, chunk, deps) {
		try {
			const items = await requestFavorites(deps.service, action === 'add', chunk);
			return {
				items,
				retryable: true
			};
		} catch (error) {
			const retryable = error instanceof FavoritesRequestError ? error.retryable : true;
			const items = chunk.map(objectId => {
				return {
					objectId,
					status: 'failed',
					isFavorite: null
				};
			});
			return {
				items,
				retryable
			};
		}
	}
	function applyChunk(action, chunk, outcome, summary, deps) {
		const byId = new Map(outcome.items.map(result => [result.objectId, result]));
		let hasFailed = false;
		for (const objectId of chunk) {
			const result = byId.get(objectId);
			if (!result || result.status === 'failed') {
				summary.failed.push(objectId);
				hasFailed = true;
			} else if (isGoneStatus(result.status)) {
				summary.gone.push(objectId);
				deps.store.set(objectId, false);
			} else {
				summary.succeeded.push(objectId);
				deps.store.set(objectId, result.isFavorite ?? action === 'add');
			}
		}
		return hasFailed && outcome.retryable;
	}
	function notifySummary(action, summary, retryable, deps) {
		const {
			notify
		} = deps;
		const failed = [...summary.failed];
		const retry = retryable && failed.length > 0 ? () => {
			void runBulk(action, failed, deps);
		} : null;
		if (summary.failed.length === 0 && summary.gone.length === 0) {
			notify.bulkSucceeded(action);
		} else if (summary.succeeded.length === 0) {
			notify.bulkFailed(retry);
		} else {
			notify.bulkPartial(summary.succeeded.length, summary.failed.length + summary.gone.length, retry);
		}
	}
	async function runBulk(action, objectIds, deps) {
		const {
			store
		} = deps;
		const summary = {
			succeeded: [],
			failed: [],
			gone: []
		};
		const ids = uniqueIds(objectIds);
		if (ids.length === 0) {
			return summary;
		}
		const ownPending = ids.filter(id => !store.isPending(id));
		ownPending.forEach(id => store.setPending(id, true));
		let retryable = false;
		for (const chunk of toChunks(ids)) {
			const outcome = await sendChunk(action, chunk, deps);
			retryable = applyChunk(action, chunk, outcome, summary, deps) || retryable;
		}
		ownPending.forEach(id => store.setPending(id, false));
		summary.gone.forEach(objectId => deps.onRowGone(objectId));
		notifySummary(action, summary, retryable, deps);
		return summary;
	}

	function phrase$2(code) {
		return main_core.Text.encode(main_core.Loc.getMessage(code) ?? '');
	}
	const BLOCK_STYLE = 'display: flex; flex-direction: column; align-items: center; gap: var(--ui-space-stack-xs);' + ' padding: var(--ui-space-inset-3xl) var(--ui-space-inset-md); text-align: center;';
	const TITLE_STYLE = 'color: var(--ui-color-base-1); font-size: var(--ui-font-size-xl);' + ' font-weight: var(--ui-font-weight-semi-bold); line-height: var(--ui-font-line-height-md);';
	const TEXT_STYLE = 'color: var(--ui-color-base-3); font-size: var(--ui-font-size-md);' + ' line-height: var(--ui-font-line-height-lg);';
	class ResultState {
		static empty() {
			return main_core.Tag.render`
			<div class="disk-favorites-result-state" data-testid="disk-favorites-empty" role="status" style="${BLOCK_STYLE}">
				<div class="disk-favorites-result-state__title" style="${TITLE_STYLE}">
					${phrase$2('DISK_FAVORITES_EMPTY_TITLE')}
				</div>
				<div class="disk-favorites-result-state__text" style="${TEXT_STYLE}">
					${phrase$2('DISK_FAVORITES_EMPTY_TEXT')}
				</div>
			</div>
		`;
		}
		static error(onRetry) {
			return main_core.Tag.render`
			<div class="disk-favorites-result-state" data-testid="disk-favorites-error" role="alert" style="${BLOCK_STYLE}">
				<div class="disk-favorites-result-state__text" style="${TEXT_STYLE}">
					${phrase$2('DISK_FAVORITES_ERROR_TEXT')}
				</div>
				<button
					type="button"
					class="ui-btn ui-btn-light-border ui-btn-sm disk-favorites-result-state__retry"
					data-testid="disk-favorites-error-retry"
					onclick="${() => onRetry()}"
				>${phrase$2('DISK_FAVORITES_ERROR_RETRY')}</button>
			</div>
		`;
		}
	}

	class FilterResult {
		#options;
		#state = null;
		constructor(options) {
			this.#options = options;
		}
		onUnmarked(id) {
			if (!this.#options.filterActive) {
				return;
			}
			this.#options.removeRow(id);
			this.render();
		}
		render() {
			this.#clear();
			const {
				filterActive,
				loadError,
				getRowCount,
				container,
				reload
			} = this.#options;
			if (loadError) {
				this.#state = ResultState.error(() => reload());
			} else if (filterActive && getRowCount() === 0) {
				this.#state = ResultState.empty();
			}
			if (this.#state) {
				main_core.Dom.append(this.#state, container);
			}
		}
		#clear() {
			main_core.Dom.remove(this.#state);
			this.#state = null;
		}
	}

	function phrase$1(code, replacements) {
		return main_core.Loc.getMessage(code, replacements) ?? '';
	}
	function show(center, content, retry = null) {
		const actions = retry ? [{
			title: phrase$1('DISK_FAVORITES_NOTIFY_RETRY'),
			events: {
				click: (event, balloon) => {
					balloon.close();
					retry();
				}
			}
		}] : null;
		center.notify({
			content,
			autoHide: true,
			actions
		});
	}
	function changedPhrase(isFavorite, isFolder) {
		if (isFavorite) {
			return isFolder ? 'DISK_FAVORITES_NOTIFY_ADDED_FOLDER' : 'DISK_FAVORITES_NOTIFY_ADDED_FILE';
		}
		return isFolder ? 'DISK_FAVORITES_NOTIFY_REMOVED_FOLDER' : 'DISK_FAVORITES_NOTIFY_REMOVED_FILE';
	}
	const NAME_LIMIT = 60;
	function changedContent(isFavorite, isFolder, name) {
		const trimmed = name.trim();
		if (trimmed === '') {
			return phrase$1(changedPhrase(isFavorite, isFolder));
		}
		const shortened = trimmed.length > NAME_LIMIT ? `${trimmed.slice(0, NAME_LIMIT - 1)}…` : trimmed;
		return phrase$1(`${changedPhrase(isFavorite, isFolder)}_NAME`, {
			'#NAME#': main_core.Text.encode(shortened)
		});
	}
	function createNotifyResult(center) {
		return {
			changed(isFavorite, isFolder, name = '') {
				show(center, changedContent(isFavorite, isFolder, name));
			},
			error(retry) {
				show(center, phrase$1('DISK_FAVORITES_NOTIFY_ERROR'), retry);
			},
			gone() {
				show(center, phrase$1('DISK_FAVORITES_NOTIFY_GONE'));
			},
			bulkSucceeded(action) {
				show(center, phrase$1(action === 'add' ? 'DISK_FAVORITES_BULK_ADDED' : 'DISK_FAVORITES_BULK_REMOVED'));
			},
			bulkPartial(succeeded, failed, retry) {
				show(center, phrase$1('DISK_FAVORITES_BULK_PARTIAL', {
					'#SUCCESS#': String(succeeded),
					'#FAILED#': String(failed)
				}), retry);
			},
			bulkFailed(retry) {
				show(center, phrase$1('DISK_FAVORITES_BULK_FAILED'), retry);
			}
		};
	}

	const POPUP_ID = 'disk-favorites-onboarding';
	const TITLE_ID = `${POPUP_ID}-title`;
	const POPUP_WIDTH = 320;
	const CLOSE_ICON_SELECTOR = '.popup-window-close-icon';
	const ANGLE_BIND_SHIFT = 40;
	const ANGLE_ARROW_WIDTH = 33;
	function phrase(code) {
		return main_core.Loc.getMessage(code) ?? '';
	}
	class OnboardingHint {
		#options;
		#popup = null;
		constructor(options) {
			this.#options = options;
		}
		show() {
			this.#popup = this.#createPopup();
			this.#popup.show();
			this.#announce();
		}
		close() {
			this.#popup?.close();
		}
		#createPopup() {
			const popup = this.#options.popupManager.create({
				id: POPUP_ID,
				bindElement: this.#options.bindElement,
				content: this.#getContent(),
				width: POPUP_WIDTH,
				angle: {
					offset: this.#getAngleOffset()
				},
				closeIcon: true,
				closeByEsc: true,
				autoHide: false,
				cacheable: false,
				focusTrap: false,
				ariaLabelledBy: TITLE_ID,
				events: {
					onClose: () => this.#options.onClose()
				}
			});
			const closeIcon = popup.getPopupContainer().querySelector(CLOSE_ICON_SELECTOR);
			if (closeIcon) {
				main_core.Dom.attr(closeIcon, 'aria-label', phrase('DISK_FAVORITES_ONBOARDING_CLOSE_ARIA'));
			}
			return popup;
		}
		#getAngleOffset() {
			const width = this.#options.bindElement.offsetWidth;
			return Math.max(0, Math.round(width / 2 + ANGLE_BIND_SHIFT - ANGLE_ARROW_WIDTH / 2));
		}
		#getContent() {
			const action = new ui_buttons.Button({
				text: phrase('DISK_FAVORITES_ONBOARDING_ACTION'),
				useAirDesign: true,
				style: ui_buttons.AirButtonStyle.FILLED,
				size: ui_buttons.ButtonSize.SMALL,
				wide: true,
				dataset: {
					testid: 'disk-favorites-onboarding-action'
				},
				onclick: () => this.close()
			}).render();
			main_core.Dom.addClass(action, 'disk-favorites-onboarding__action');
			return main_core.Tag.render`
			<div
				class="disk-favorites-onboarding"
				data-testid="disk-favorites-onboarding"
				style="display: flex; flex-direction: column; gap: var(--ui-space-stack-xs);
					padding: var(--ui-space-inset-xs) var(--ui-space-inset-sm);"
			>
				<div
					id="${TITLE_ID}"
					class="disk-favorites-onboarding__title"
					style="color: var(--ui-color-base-1); font-size: var(--ui-font-size-xl);
						font-weight: var(--ui-font-weight-semi-bold); line-height: var(--ui-font-line-height-md);"
				>${phrase('DISK_FAVORITES_ONBOARDING_TITLE')}</div>
				<div
					class="disk-favorites-onboarding__text"
					style="color: var(--ui-color-base-3); font-size: var(--ui-font-size-md);
						line-height: var(--ui-font-line-height-lg);"
				>${phrase('DISK_FAVORITES_ONBOARDING_TEXT')}</div>
				${action}
			</div>
		`;
		}
		#announce() {
			this.#options.announcer.announce([phrase('DISK_FAVORITES_ONBOARDING_TITLE'), phrase('DISK_FAVORITES_ONBOARDING_TEXT')].join('. '));
		}
	}

	const FILTER_SEARCH_SELECTOR = '.main-ui-filter-search-filter';
	function capturePreviousFocus() {
		const active = document.activeElement;
		if (!(active instanceof HTMLElement) || active === document.body || active === document.documentElement) {
			return null;
		}
		return active;
	}
	function tryFocus(element) {
		if (!element || !element.isConnected) {
			return false;
		}
		element.focus();
		return document.activeElement === element;
	}
	function restoreFocus(previous) {
		if (!tryFocus(previous)) {
			tryFocus(document.querySelector(FILTER_SEARCH_SELECTOR));
		}
	}
	function showOnboarding(options) {
		options.queue.toQueue(onDone => {
			const anchor = document.querySelector(options.anchorSelector);
			if (!main_core.Type.isDomNode(anchor)) {
				onDone();
				return {};
			}
			const previousFocus = capturePreviousFocus();
			let isClosed = false;
			const hint = new OnboardingHint({
				bindElement: anchor,
				popupManager: options.popupManager,
				announcer: options.announcer,
				onClose: () => {
					if (isClosed) {
						return;
					}
					isClosed = true;
					restoreFocus(previousFocus);
					options.service.completeOnboarding().catch(() => {});
					onDone();
				}
			});
			hint.show();
			return {};
		});
	}

	class FavoriteStateStore {
		#favorites = new Map();
		#pending = new Set();
		#listeners = new Set();
		hydrate(entries) {
			entries.forEach(([id, isFavorite]) => {
				if (!this.#pending.has(id)) {
					this.#write(id, isFavorite);
				}
			});
		}
		isFavorite(id) {
			return this.#favorites.get(id) === true;
		}
		set(id, isFavorite) {
			this.#write(id, isFavorite);
		}
		isPending(id) {
			return this.#pending.has(id);
		}
		setPending(id, pending) {
			if (this.#pending.has(id) === pending) {
				return;
			}
			if (pending) {
				this.#pending.add(id);
			} else {
				this.#pending.delete(id);
			}
			this.#notify(id);
		}
		subscribe(listener) {
			this.#listeners.add(listener);
			return () => {
				this.#listeners.delete(listener);
			};
		}
		#write(id, isFavorite) {
			const known = this.#favorites.has(id);
			if (known && this.#favorites.get(id) === isFavorite) {
				return;
			}
			this.#favorites.set(id, isFavorite);
			if (known || isFavorite) {
				this.#notify(id);
			}
		}
		#notify(id) {
			[...this.#listeners].forEach(listener => listener(id));
		}
	}

	const PLACEHOLDER_SELECTOR = '.js-disk-favorite-star[data-object-id][data-favorite]';
	const STAR_SELECTOR = '.js-disk-favorite-star';
	const FOLDER_ROW_SELECTOR = '[data-is-folder]';
	const ONBOARDING_ANCHOR_SELECTOR = '.main-ui-filter-search';
	const TILE_STAR_CONTEXT_CLASS = '--ui-context-content-light';
	let defaultDependencies = null;
	function provideDefaultDependencies(factory) {
		defaultDependencies = factory;
	}
	function createDefaultDependencies() {
		if (!defaultDependencies) {
			throw new Error('disk.favorites: the platform services are not provided');
		}
		return defaultDependencies();
	}
	function toObjectId(value) {
		const id = Number(value);
		return Number.isInteger(id) && id > 0 ? id : null;
	}
	class FolderListFavorites {
		#options;
		#store = new FavoriteStateStore();
		#deps;
		#stars = new Map();
		#names = new Map();
		#filterActive;
		#loadError;
		#filterResult = null;
		#stateHost = null;
		#isDestroyed = false;
		static create(options, dependencies = createDefaultDependencies()) {
			return new FolderListFavorites(options, dependencies);
		}
		constructor(options, dependencies) {
			this.#options = options;
			this.#filterActive = options.filterActive === true;
			this.#loadError = options.loadError === true;
			this.#deps = {
				store: this.#store,
				service: dependencies.service,
				notify: createNotifyResult(dependencies.notificationCenter),
				onRowGone: id => this.#removeRow(id)
			};
			if (!this.#isEnabled()) {
				return;
			}
			this.#resetFilterResult().render();
			if (options.showOnboarding === true) {
				showOnboarding({
					anchorSelector: ONBOARDING_ANCHOR_SELECTOR,
					service: dependencies.service,
					queue: dependencies.queue,
					popupManager: dependencies.popupManager,
					announcer: dependencies.announcer
				});
			}
		}
		mountGridStars(root) {
			if (!this.#isEnabled() || !root) {
				return;
			}
			const placeholders = [...root.querySelectorAll(PLACEHOLDER_SELECTOR)];
			const entries = [];
			placeholders.forEach(placeholder => {
				const objectId = toObjectId(placeholder.dataset.objectId);
				if (objectId !== null) {
					entries.push([objectId, placeholder.dataset.favorite === '1']);
					this.#rememberName(objectId, placeholder.dataset.name);
				}
			});
			this.#store.hydrate(entries);
			placeholders.forEach(placeholder => {
				const objectId = toObjectId(placeholder.dataset.objectId);
				if (objectId === null) {
					return;
				}
				const row = placeholder.closest(FOLDER_ROW_SELECTOR);
				const isFolder = row?.dataset.isFolder === 'true';
				placeholder.replaceWith(this.#createStar(objectId, isFolder));
			});
			this.#filterResult?.render();
		}
		mountTileStar(objectId, isFolder, isFavorite, target, name) {
			const id = toObjectId(String(objectId));
			if (!this.#isEnabled() || id === null || !target) {
				return;
			}
			this.#rememberName(id, name);
			this.#store.hydrate([[id, isFavorite === true]]);
			if (target.querySelector(`:scope > ${STAR_SELECTOR}`)) {
				return;
			}
			const star = this.#createStar(id, isFolder === true);
			main_core.Dom.addClass(star, TILE_STAR_CONTEXT_CLASS);
			main_core.Dom.append(star, target);
		}
		isFavorite(objectId) {
			const id = toObjectId(String(objectId));
			if (!this.#isEnabled() || id === null) {
				return null;
			}
			return this.#store.isFavorite(id);
		}
		updateName(objectId, name) {
			const id = toObjectId(String(objectId));
			if (!this.#isEnabled() || id === null) {
				return;
			}
			this.#rememberName(id, name);
		}
		async addSelected(objectIds) {
			if (!this.#isEnabled()) {
				return;
			}
			await runBulk('add', objectIds, this.#deps);
		}
		async removeSelected(objectIds) {
			if (!this.#isEnabled()) {
				return;
			}
			const summary = await runBulk('remove', objectIds, this.#deps);
			summary.succeeded.filter(id => !this.#store.isFavorite(id)).forEach(id => this.#filterResult?.onUnmarked(id));
		}
		setFilterActive(filterActive) {
			const isActive = filterActive === true;
			if (!this.#isEnabled() || isActive === this.#filterActive) {
				return;
			}
			this.#filterActive = isActive;
			this.#loadError = false;
			this.#resetFilterResult();
		}
		setLoadError(loadError) {
			const isError = loadError === true;
			if (!this.#isEnabled() || isError === this.#loadError) {
				return;
			}
			this.#loadError = isError;
			this.#resetFilterResult().render();
		}
		destroy() {
			this.#isDestroyed = true;
			this.#stars.forEach(stars => stars.forEach(star => star.destroy()));
			this.#stars.clear();
			this.#names.clear();
			main_core.Dom.remove(this.#stateHost);
			this.#stateHost = null;
			this.#filterResult = null;
		}
		#isEnabled() {
			return this.#options.enabled === true && !this.#isDestroyed;
		}
		#rememberName(objectId, name) {
			const value = (name ?? '').trim();
			if (value !== '') {
				this.#names.set(objectId, value);
			}
		}
		#createStar(objectId, isFolder) {
			const kept = (this.#stars.get(objectId) ?? []).filter(star => {
				if (star.render().isConnected) {
					return true;
				}
				star.destroy();
				return false;
			});
			const star = new FavoriteStar({
				objectId,
				isFolder,
				store: this.#store,
				onToggle: () => {
					void this.#toggle(objectId, isFolder);
				}
			});
			kept.push(star);
			this.#stars.set(objectId, kept);
			return star.render();
		}
		async #toggle(objectId, isFolder) {
			const wasFavorite = this.#store.isFavorite(objectId);
			let isGone = false;
			await toggleFavorite({
				objectId,
				isFolder,
				name: this.#names.get(objectId) ?? ''
			}, {
				...this.#deps,
				onRowGone: id => {
					isGone = true;
					this.#removeRow(id);
				}
			});
			if (wasFavorite && !isGone && !this.#store.isFavorite(objectId) && !this.#store.isPending(objectId)) {
				this.#filterResult?.onUnmarked(objectId);
			}
		}
		#removeRow(id) {
			this.#options.removeRow(id);
			this.#filterResult?.render();
		}
		#resetFilterResult() {
			main_core.Dom.remove(this.#stateHost);
			const stateHost = main_core.Tag.render`<div class="disk-favorites-list-state"></div>`;
			this.#stateHost = stateHost;
			main_core.Dom.append(stateHost, this.#options.container);
			const filterResult = new FilterResult({
				filterActive: this.#filterActive,
				loadError: this.#loadError,
				removeRow: id => this.#options.removeRow(id),
				getRowCount: () => this.#options.getRowCount(),
				container: stateHost,
				reload: () => {
					this.#loadError = false;
					this.#resetFilterResult();
					this.#options.reload();
				}
			});
			this.#filterResult = filterResult;
			return filterResult;
		}
	}

	function createPlatformDependencies() {
		return {
			service: {
				addFavorites,
				removeFavorites,
				completeOnboarding
			},
			notificationCenter: ui_notification.Center,
			queue: ui_bannerDispatcher.BannerDispatcher.normal,
			popupManager: main_popup.PopupManager,
			announcer: ui_a11y.LiveAnnouncer
		};
	}

	provideDefaultDependencies(createPlatformDependencies);

	exports.FolderListFavorites = FolderListFavorites;

})(this.BX.Disk = this.BX.Disk || {}, BX, window, BX.UI, BX.Main, BX.UI.Accessibility, BX.UI, BX.UI.Notification);
//# sourceMappingURL=favorites.bundle.js.map
