/* eslint-disable */
this.BX = this.BX || {};
this.BX.Call = this.BX.Call || {};
(function (exports, main_core, ui_reaction_item, main_popup) {
	'use strict';

	const HIDDEN_REACTIONS = ['signHorns', 'faceWithStuckOutTongue'];
	const REACTION_SEED = ['like', 'laugh', 'partyingFace', 'wonder', 'fire', 'redHeart'];
	const QUICK_ROW_SIZE = 6;
	const GRID_ROW_SIZE = 7;
	const ANNOUNCE_INTERVAL_MS = 1500;
	function getReactionTitle(reactionId) {
		const titles = ui_reaction_item.ReactionTitle;
		return titles[reactionId] ?? reactionId;
	}
	let visibleReactions = null;
	function getVisibleReactions() {
		if (visibleReactions === null) {
			visibleReactions = Object.values(ui_reaction_item.ReactionName).filter(name => !HIDDEN_REACTIONS.includes(name));
		}
		return visibleReactions;
	}
	function isVisibleReaction(reactionId) {
		return main_core.Type.isStringFilled(reactionId) && getVisibleReactions().includes(reactionId);
	}
	function hasConsistentAuthor(reaction) {
		if (!reaction) {
			return false;
		}
		const {
			senderId,
			userId
		} = reaction;
		if (senderId === undefined || senderId === null || senderId === '') {
			return false;
		}
		return userId === undefined || userId === null || String(userId) === String(senderId);
	}
	const MAX_AUTHOR_NAME_LENGTH = 48;
	function cutAuthorName(name) {
		return main_core.Type.isStringFilled(name) ? name.trim().slice(0, MAX_AUTHOR_NAME_LENGTH) : '';
	}
	function resolveQuickList(items, fallback = REACTION_SEED) {
		const row = [];
		const push = candidate => {
			if (row.length < QUICK_ROW_SIZE && isVisibleReaction(candidate) && !row.includes(candidate)) {
				row.push(candidate);
			}
		};
		if (main_core.Type.isArray(items)) {
			items.forEach(push);
		}
		fallback.forEach(push);
		getVisibleReactions().forEach(push);
		return row;
	}
	const ReactionSource = Object.freeze({
		quickSet: 'quick_set',
		extendedList: 'extended_list'
	});
	function promoteReaction(row, reactionId) {
		if (!isVisibleReaction(reactionId)) {
			return row;
		}
		const rest = row.filter(id => id !== reactionId);
		return [reactionId, ...rest].slice(0, Math.max(row.length, 1));
	}

	const TEST_ID$1 = 'call-panel-reactions';
	const QUICK_ICON_SIZE = 32;
	const GRID_ICON_SIZE = 28;
	const POPUP_OFFSET_TOP = -2;
	const GRID_MAX_HEIGHT_PX = 200;
	const GRID_MIN_HEIGHT_PX = 96;
	const GRID_SPACE_RESERVE_PX = 56;
	class ReactionsPicker {
		#options;
		#popup = null;
		#quickRow;
		#gridId;
		#isExpanded = false;
		#gridButtons = [];
		#activeGridIndex = 0;
		#quickListToken = 0;
		#recentReactions;
		#elements = {
			root: null,
			quick: null,
			grid: null,
			expand: null
		};
		constructor(options) {
			this.#options = options;
			this.#recentReactions = options.recentReactions ?? [];
			this.#quickRow = this.#raiseRecentReactions(resolveQuickList(options.seed, REACTION_SEED));
			this.#gridId = `bx-call-reactions-grid-${Math.round(Math.random() * 1_000_000_000)}`;
			this.#requestQuickList();
		}
		getQuickRow() {
			return [...this.#quickRow];
		}
		getRecentReactions() {
			return [...this.#recentReactions];
		}
		toggle() {
			if (this.isShown()) {
				this.close();
				return;
			}
			this.#getPopup().show();
		}
		close() {
			this.#popup?.close();
		}
		isShown() {
			return this.#popup?.isShown() === true;
		}
		destroy() {
			this.#popup?.destroy();
			this.#popup = null;
		}
		#getPopup() {
			if (this.#popup) {
				return this.#popup;
			}
			this.#popup = new main_popup.Popup({
				className: 'bx-call-reactions-picker-popup',
				bindElement: this.#options.bindElement,
				targetContainer: this.#options.targetContainer,
				content: this.#renderContent(),
				cacheable: false,
				closeIcon: false,
				autoHide: true,
				autoHideHandler: event => this.#shouldAutoHide(event),
				closeByEsc: true,
				angle: false,
				contentBackground: 'unset',
				offsetTop: POPUP_OFFSET_TOP,
				bindOptions: {
					position: 'top',
					forceBindPosition: true
				},
				ariaLabel: main_core.Loc.getMessage('CALL_REACTIONS_PICKER_ARIA_LABEL') ?? '',
				focusTrap: {
					initialFocus: 'first-tabbable',
					restoreFocus: () => this.#getRestoreFocusElement()
				},
				events: {
					onShow: () => {
						this.#centerOverBindElement();
						this.#options.onOpen?.();
					},
					onClose: () => {
						this.#requestQuickList();
						this.#options.onClose?.();
					},
					onDestroy: () => {
						this.#popup = null;
					}
				}
			});
			return this.#popup;
		}
		#getRestoreFocusElement() {
			const {
				bindElement,
				getFallbackFocusElement
			} = this.#options;
			if (bindElement.isConnected) {
				return bindElement;
			}
			return getFallbackFocusElement?.() ?? null;
		}
		#shouldAutoHide(event) {
			const target = event.target;
			if (!(target instanceof Node)) {
				return true;
			}
			if (this.#options.bindElement.contains(target)) {
				return false;
			}
			return this.#popup?.getPopupContainer()?.contains(target) !== true;
		}
		#centerOverBindElement() {
			if (!this.#popup) {
				return;
			}
			const container = this.#popup.getPopupContainer();
			container.style.display = 'block';
			const offsetLeft = this.#options.bindElement.offsetWidth / 2 - container.offsetWidth / 2;
			this.#popup.setOffset({
				offsetLeft,
				offsetTop: POPUP_OFFSET_TOP
			});
			this.#popup.adjustPosition();
		}
		#fitGridToSpaceAbove() {
			const grid = this.#elements.grid;
			if (!grid) {
				return;
			}
			const spaceAbove = this.#options.bindElement.getBoundingClientRect().top;
			const forChrome = (this.#elements.quick?.offsetHeight ?? 0) + GRID_SPACE_RESERVE_PX;
			const height = Math.min(GRID_MAX_HEIGHT_PX, spaceAbove - forChrome);
			grid.style.maxHeight = `${Math.max(GRID_MIN_HEIGHT_PX, Math.round(height))}px`;
		}
		#renderContent() {
			this.#gridButtons = [];
			this.#activeGridIndex = 0;
			this.#isExpanded = false;
			const quick = main_core.Tag.render`<div class="bx-call-reactions-picker__quick" role="group"></div>`;
			main_core.Dom.attr(quick, {
				'aria-label': main_core.Loc.getMessage('CALL_REACTIONS_QUICK_ARIA_LABEL'),
				'data-testid': `${TEST_ID$1}-quick`
			});
			const expand = this.#renderExpandButton();
			const grid = main_core.Tag.render`<div class="bx-call-reactions-picker__grid" role="grid" hidden></div>`;
			main_core.Dom.attr(grid, {
				id: this.#gridId,
				'aria-label': main_core.Loc.getMessage('CALL_REACTIONS_GRID_ARIA_LABEL'),
				'data-testid': `${TEST_ID$1}-grid`
			});
			main_core.Event.bind(grid, 'keydown', event => this.#onGridKeyDown(event));
			const quickRow = main_core.Tag.render`<div class="bx-call-reactions-picker__row"></div>`;
			main_core.Dom.append(quick, quickRow);
			main_core.Dom.append(expand, quickRow);
			const root = main_core.Tag.render`<div class="bx-call-reactions-picker"></div>`;
			main_core.Dom.attr(root, 'data-testid', `${TEST_ID$1}-picker`);
			main_core.Dom.append(quickRow, root);
			main_core.Dom.append(grid, root);
			this.#elements = {
				root,
				quick,
				grid,
				expand
			};
			this.#renderQuickRow();
			return root;
		}
		#renderExpandButton() {
			const button = main_core.Tag.render`
			<button type="button" class="bx-call-reactions-picker__expand" aria-expanded="false">
				<span class="bx-call-reactions-picker__expand-icon" aria-hidden="true"></span>
			</button>
		`;
			const label = main_core.Loc.getMessage('CALL_REACTIONS_EXPAND');
			main_core.Dom.attr(button, {
				'aria-controls': this.#gridId,
				'aria-label': label,
				title: label,
				'data-testid': `${TEST_ID$1}-expand`
			});
			main_core.Event.bind(button, 'click', () => this.#toggleGrid());
			return button;
		}
		#renderQuickRow() {
			const quick = this.#elements.quick;
			if (!quick) {
				return;
			}
			main_core.Dom.clean(quick);
			this.#quickRow.forEach(reactionId => {
				main_core.Dom.append(this.#createReactionButton(reactionId, QUICK_ICON_SIZE, ReactionSource.quickSet), quick);
			});
		}
		#renderGrid() {
			const grid = this.#elements.grid;
			if (!grid || this.#gridButtons.length > 0) {
				return;
			}
			const reactions = getVisibleReactions();
			for (let start = 0; start < reactions.length; start += GRID_ROW_SIZE) {
				const row = main_core.Tag.render`<div class="bx-call-reactions-picker__grid-row" role="row"></div>`;
				reactions.slice(start, start + GRID_ROW_SIZE).forEach((reactionId, offset) => {
					const cell = main_core.Tag.render`<span class="bx-call-reactions-picker__cell" role="gridcell"></span>`;
					const button = this.#createReactionButton(reactionId, GRID_ICON_SIZE, ReactionSource.extendedList);
					button.tabIndex = start + offset === 0 ? 0 : -1;
					main_core.Dom.append(button, cell);
					main_core.Dom.append(cell, row);
					this.#gridButtons.push(button);
				});
				main_core.Dom.append(row, grid);
			}
		}
		#createReactionButton(reactionId, size, source) {
			const title = getReactionTitle(reactionId);
			const button = main_core.Tag.render`<button type="button" class="bx-call-reactions-picker__item"></button>`;
			main_core.Dom.attr(button, {
				'aria-label': title,
				title,
				'data-reaction-id': reactionId,
				'data-testid': `${TEST_ID$1}-item`
			});
			const icon = new ui_reaction_item.Reaction({
				name: reactionId,
				size,
				animation: {
					animate: false,
					infinite: false
				}
			}).render();
			main_core.Dom.attr(icon, 'aria-hidden', 'true');
			main_core.Dom.append(icon, button);
			main_core.Event.bind(button, 'click', () => this.#onReactionClick(reactionId, source));
			return button;
		}
		#onReactionClick(reactionId, source) {
			if (this.#options.onSelect(reactionId, source) === false) {
				return;
			}
			this.#quickRow = promoteReaction(this.#quickRow, reactionId);
			this.#recentReactions = [...this.#recentReactions.filter(id => id !== reactionId), reactionId].slice(-QUICK_ROW_SIZE);
		}
		#raiseRecentReactions(row) {
			return this.#recentReactions.reduce((raised, reactionId) => promoteReaction(raised, reactionId), row);
		}
		#requestQuickList() {
			const load = this.#options.loadQuickList;
			if (!main_core.Type.isFunction(load)) {
				return;
			}
			this.#quickListToken++;
			const token = this.#quickListToken;
			load().then(items => {
				if (token !== this.#quickListToken) {
					return;
				}
				this.#quickRow = this.#raiseRecentReactions(resolveQuickList(items, this.#options.seed ?? REACTION_SEED));
			}).catch(() => {
			});
		}
		#toggleGrid() {
			const expand = this.#elements.expand;
			const grid = this.#elements.grid;
			if (!expand || !grid) {
				return;
			}
			this.#isExpanded = !this.#isExpanded;
			if (this.#isExpanded) {
				this.#renderGrid();
			}
			const label = main_core.Loc.getMessage(this.#isExpanded ? 'CALL_REACTIONS_COLLAPSE' : 'CALL_REACTIONS_EXPAND');
			main_core.Dom.attr(expand, {
				'aria-expanded': this.#isExpanded ? 'true' : 'false',
				'aria-label': label,
				title: label
			});
			main_core.Dom.attr(grid, 'hidden', this.#isExpanded ? null : '');
			main_core.Dom.toggleClass(expand, '--expanded');
			if (this.#isExpanded) {
				this.#fitGridToSpaceAbove();
			}
			this.#centerOverBindElement();
			if (this.#isExpanded) {
				this.#gridButtons[this.#activeGridIndex]?.focus();
			}
		}
		#onGridKeyDown(event) {
			const shift = {
				ArrowRight: 1,
				ArrowLeft: -1,
				ArrowDown: GRID_ROW_SIZE,
				ArrowUp: -GRID_ROW_SIZE
			}[event.key];
			let next = null;
			if (main_core.Type.isNumber(shift)) {
				next = this.#activeGridIndex + shift;
			} else if (event.key === 'Home') {
				next = 0;
			} else if (event.key === 'End') {
				next = this.#gridButtons.length - 1;
			}
			if (next === null || next < 0 || next >= this.#gridButtons.length) {
				return;
			}
			event.preventDefault();
			this.#gridButtons[this.#activeGridIndex].tabIndex = -1;
			this.#activeGridIndex = next;
			this.#gridButtons[next].tabIndex = 0;
			this.#gridButtons[next].focus();
		}
	}

	function isReducedMotion() {
		return window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches === true;
	}

	const DEFAULT_FLOAT_DURATION_MS = 4000;
	const DEFAULT_MAX_ON_SCREEN = 20;
	const DEFAULT_MAX_QUEUE = 100;
	const REMOVE_FALLBACK_EXTRA_MS = 1500;
	const FEED_ICON_SIZE = 48;
	const TEST_ID = 'call-reactions-overlay';
	const EMOJI_CLASS = 'bx-call-reactions-overlay__emoji';
	const FLOAT_ANIMATION_NAME = 'bx-call-reactions-overlay-float';
	class ReactionsOverlay {
		#container;
		#root = null;
		#floatDurationMs;
		#maxOnScreen;
		#maxQueue;
		#onScreen = 0;
		#lastAnnouncedAt = Number.NEGATIVE_INFINITY;
		#queue = [];
		#timers = new Set();
		#teardowns = new Set();
		constructor(options) {
			this.#container = options.container;
			this.#floatDurationMs = main_core.Type.isNumber(options.floatDurationMs) && options.floatDurationMs > 0 ? options.floatDurationMs : DEFAULT_FLOAT_DURATION_MS;
			this.#maxOnScreen = main_core.Type.isNumber(options.maxOnScreen) && options.maxOnScreen > 0 ? options.maxOnScreen : DEFAULT_MAX_ON_SCREEN;
			this.#maxQueue = main_core.Type.isNumber(options.maxQueue) && options.maxQueue >= 0 ? options.maxQueue : DEFAULT_MAX_QUEUE;
		}
		show(reaction) {
			if (this.#onScreen >= this.#maxOnScreen) {
				if (this.#queue.length >= this.#maxQueue) {
					return false;
				}
				this.#queue.push(reaction);
				return true;
			}
			this.#onScreen++;
			this.#render(reaction);
			return true;
		}
		destroy() {
			this.#queue = [];
			[...this.#teardowns].forEach(teardown => teardown());
			this.#timers.forEach(timer => clearTimeout(timer));
			this.#timers.clear();
			this.#onScreen = 0;
			main_core.Dom.remove(this.#root);
			this.#root = null;
		}
		#getRoot() {
			if (this.#root?.parentElement) {
				return this.#root;
			}
			const root = main_core.Tag.render`<div class="bx-call-reactions-overlay" role="log" aria-live="polite"></div>`;
			main_core.Dom.attr(root, {
				'aria-label': main_core.Loc.getMessage('CALL_REACTIONS_OVERLAY_ARIA_LABEL'),
				'data-testid': TEST_ID
			});
			main_core.Dom.append(root, this.#container);
			this.#root = root;
			return root;
		}
		#render(reaction) {
			const item = main_core.Tag.render`
			<div class="bx-call-reactions-overlay__item">
				<div class="bx-call-reactions-overlay__group">
					<span class="${EMOJI_CLASS}"></span>
					<span class="bx-call-reactions-overlay__author" aria-hidden="true">${main_core.Text.encode(reaction.authorName)}</span>
				</div>
			</div>
		`;
			this.#applyAnnouncement(item, reaction);
			main_core.Dom.attr(item, {
				'data-testid': `${TEST_ID}-item`,
				'data-reaction-id': reaction.reactionId,
				'data-author-id': String(reaction.authorId)
			});
			main_core.Dom.style(item, '--bx-call-reaction-duration', `${this.#floatDurationMs}ms`);
			main_core.Dom.style(item, '--bx-call-reactions-overlay-offset', Math.random().toFixed(3));
			const icon = new ui_reaction_item.Reaction({
				name: reaction.reactionId,
				size: FEED_ICON_SIZE,
				animation: {
					animate: !isReducedMotion(),
					infinite: false
				}
			});
			const iconNode = icon.render();
			main_core.Dom.attr(iconNode, 'aria-hidden', 'true');
			main_core.Dom.append(iconNode, item.querySelector(`.${EMOJI_CLASS}`));
			this.#arm(item, icon);
			main_core.Dom.append(item, this.#getRoot());
		}
		#applyAnnouncement(item, reaction) {
			const now = Date.now();
			if (now - this.#lastAnnouncedAt < ANNOUNCE_INTERVAL_MS) {
				main_core.Dom.attr(item, 'aria-hidden', 'true');
				return;
			}
			this.#lastAnnouncedAt = now;
			const text = main_core.Tag.render`<span class="bx-call-reactions-overlay__text"></span>`;
			text.textContent = main_core.Loc.getMessage('CALL_REACTIONS_OVERLAY_ITEM', {
				'#AUTHOR#': reaction.authorName,
				'#REACTION#': getReactionTitle(reaction.reactionId)
			}) ?? '';
			main_core.Dom.append(text, item);
		}
		#arm(item, icon) {
			const teardown = () => {
				clearTimeout(timer);
				this.#timers.delete(timer);
				this.#teardowns.delete(teardown);
				main_core.Event.unbind(item, 'animationend', onAnimationEnd);
				icon.destroy();
				main_core.Dom.remove(item);
			};
			let released = false;
			const release = () => {
				if (released) {
					return;
				}
				released = true;
				teardown();
				this.#release();
			};
			const onAnimationEnd = event => {
				if (event.target === item && event.animationName === FLOAT_ANIMATION_NAME) {
					release();
				}
			};
			const timer = setTimeout(release, this.#floatDurationMs + REMOVE_FALLBACK_EXTRA_MS);
			this.#timers.add(timer);
			this.#teardowns.add(teardown);
			main_core.Event.bind(item, 'animationend', onAnimationEnd);
		}
		#release() {
			this.#onScreen = Math.max(this.#onScreen - 1, 0);
			const next = this.#queue.shift();
			if (next) {
				this.show(next);
			}
		}
	}

	const DEFAULT_SEND_THROTTLE_MS = 600;
	const BADGE_FALLBACK_ICON_SIZE = 48;
	const SELF_ECHO_TTL_MS = 10000;
	class ReactionsService {
		#options;
		#settings;
		#overlay;
		#lastSentAt = 0;
		#pendingSelfEchoes = [];
		#badgeTimers = new Set();
		#badgeIconDrops = new Set();
		constructor(options) {
			this.#options = options;
			this.#settings = options.settings ?? {};
			this.#overlay = new ReactionsOverlay({
				container: options.container,
				floatDurationMs: this.#settings.floatDurationMs,
				maxOnScreen: this.#settings.maxOnScreen,
				maxQueue: this.#settings.maxQueue
			});
		}
		send(reactionId, source) {
			if (!isVisibleReaction(reactionId)) {
				return false;
			}
			const throttleMs = main_core.Type.isNumber(this.#settings.sendThrottleMs) ? this.#settings.sendThrottleMs : DEFAULT_SEND_THROTTLE_MS;
			const now = Date.now();
			if (throttleMs > 0 && now - this.#lastSentAt < throttleMs) {
				return false;
			}
			this.#lastSentAt = now;
			this.#pendingSelfEchoes.push({
				reactionId,
				ts: now
			});
			this.#showLocalReaction(reactionId);
			this.#options.sendToCall?.(reactionId);
			this.#options.countUse?.(reactionId, source);
			return true;
		}
		receive(payload) {
			if (!payload || !isVisibleReaction(payload.reactionId)) {
				return false;
			}
			if (!hasConsistentAuthor(payload)) {
				return false;
			}
			if (this.#isCurrentUser(payload.senderId) && this.#takeSelfEcho(payload.reactionId)) {
				return false;
			}
			const target = this.#resolveTarget(payload);
			return this.#show(payload.reactionId, target.id, target.name, target.model);
		}
		destroy() {
			this.#badgeTimers.forEach(timer => clearTimeout(timer));
			this.#badgeTimers.clear();
			[...this.#badgeIconDrops].forEach(drop => drop());
			this.#badgeIconDrops.clear();
			this.#pendingSelfEchoes = [];
			this.#overlay.destroy();
		}
		#showLocalReaction(reactionId) {
			const currentUserId = this.#options.getCurrentUserId();
			const model = this.#options.getUserModel?.(currentUserId) ?? null;
			this.#show(reactionId, currentUserId, cutAuthorName(model?.name), model);
		}
		#show(reactionId, authorId, authorName, model) {
			if (!this.#overlay.show({
				reactionId,
				authorId,
				authorName
			})) {
				return false;
			}
			this.#setBadge(model, reactionId);
			return true;
		}
		#setBadge(model, reactionId) {
			if (!model) {
				return;
			}
			const icons = [];
			const dropIcons = () => {
				icons.splice(0).forEach(icon => icon.destroy());
			};
			const startedAt = Date.now();
			const state = {
				reactionId,
				startedAt,
				expiresAt: startedAt + this.#getBadgeDurationMs(),
				renderIcon: size => {
					const icon = new ui_reaction_item.Reaction({
						name: reactionId,
						size: main_core.Type.isNumber(size) && size > 0 ? size : BADGE_FALLBACK_ICON_SIZE,
						animation: {
							animate: !isReducedMotion(),
							infinite: false
						}
					});
					icons.push(icon);
					return icon.render();
				}
			};
			model.reactionState = state;
			const timer = setTimeout(() => {
				this.#badgeTimers.delete(timer);
				this.#badgeIconDrops.delete(dropIcons);
				dropIcons();
				if (model.reactionState === state) {
					model.reactionState = null;
				}
			}, this.#getBadgeDurationMs());
			this.#badgeTimers.add(timer);
			this.#badgeIconDrops.add(dropIcons);
		}
		#getBadgeDurationMs() {
			return main_core.Type.isNumber(this.#settings.floatDurationMs) && this.#settings.floatDurationMs > 0 ? this.#settings.floatDurationMs : DEFAULT_FLOAT_DURATION_MS;
		}
		#takeSelfEcho(reactionId) {
			const now = Date.now();
			this.#pendingSelfEchoes = this.#pendingSelfEchoes.filter(echo => now - echo.ts <= SELF_ECHO_TTL_MS);
			const index = this.#pendingSelfEchoes.findIndex(echo => echo.reactionId === reactionId);
			if (index === -1) {
				return false;
			}
			this.#pendingSelfEchoes.splice(index, 1);
			return true;
		}
		#isCurrentUser(senderId) {
			return String(senderId) === String(this.#options.getCurrentUserId());
		}
		#resolveTarget(payload) {
			const model = this.#options.getUserModel?.(payload.senderId) || null;
			if (model && main_core.Type.isStringFilled(model.name)) {
				return {
					id: model.id,
					name: cutAuthorName(model.name),
					model
				};
			}
			const fromBody = [payload.firstName, payload.lastName].filter(part => main_core.Type.isStringFilled(part)).join(' ');
			return {
				id: model?.id ?? payload.senderId,
				name: cutAuthorName(fromBody),
				model
			};
		}
	}

	exports.GRID_ROW_SIZE = GRID_ROW_SIZE;
	exports.MAX_AUTHOR_NAME_LENGTH = MAX_AUTHOR_NAME_LENGTH;
	exports.QUICK_ROW_SIZE = QUICK_ROW_SIZE;
	exports.REACTION_SEED = REACTION_SEED;
	exports.ReactionSource = ReactionSource;
	exports.ReactionsPicker = ReactionsPicker;
	exports.ReactionsService = ReactionsService;
	exports.cutAuthorName = cutAuthorName;
	exports.getVisibleReactions = getVisibleReactions;
	exports.hasConsistentAuthor = hasConsistentAuthor;
	exports.isVisibleReaction = isVisibleReaction;
	exports.promoteReaction = promoteReaction;
	exports.resolveQuickList = resolveQuickList;

})(this.BX.Call.Component = this.BX.Call.Component || {}, BX, BX.UI.Reaction.Item, BX.Main);
//# sourceMappingURL=reactions.bundle.js.map
