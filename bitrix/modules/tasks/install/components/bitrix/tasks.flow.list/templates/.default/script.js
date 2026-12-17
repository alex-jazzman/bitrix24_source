/* eslint-disable */
this.BX = this.BX || {};
this.BX.Tasks = this.BX.Tasks || {};
(function (exports, main_core, main_core_events, tasks_flow_editForm, ui_dialogs_messagebox, ui_infoHelper, pull_queuemanager, tasks_flow_teamPopup, tasks_flow_taskQueue, tasks_clue, ui_manual, ui_notification, ui_a11y, main_popup, tasks_flow_copilotAdvice) {
	'use strict';

	const FilterEvent = {
		readInitiated: 'BX.Tasks.Flow.Filter:onReadInitiated'
	};
	class Filter {
		// The events below are global, so a binding built over the same filter earlier would report the read of
		// one action of the user once more: it is dropped when its place is taken.
		static #bindings = new Map();
		#props;
		#subscriptions = [];
		#filter;
		#MIN_QUERY_LENGTH = 3;
		#fields;
		constructor(props) {
			this.#props = props;
			this.#init();
		}
		#init() {
			this.#filter = BX.Main.filterManager.getById(this.#props.filterId);
			this.#updateFields();
			this.#takePlaceOfPreviousBinding();
			this.#subscribeToEvents();
		}
		#updateFields() {
			this.#fields = this.#filter.getFilterFieldsValues();
		}

		// One binding per filter answers the events of the page: the binding built before this one over the same
		// filter drops its subscriptions, so one action of the user starts one read of the shell.
		#takePlaceOfPreviousBinding() {
			Filter.#bindings.get(this.#props.filterId)?.#unSubscribeToEvents();
			Filter.#bindings.set(this.#props.filterId, this);
		}

		// A handler is unsubscribed by the very function that was subscribed, so the bound handlers are kept.
		#unSubscribeToEvents() {
			this.#subscriptions.forEach(([eventName, handler]) => main_core_events.EventEmitter.unsubscribe(eventName, handler));
			this.#subscriptions = [];
		}
		#subscribe(eventName, handler) {
			this.#subscriptions.push([eventName, handler]);
			main_core_events.EventEmitter.subscribe(eventName, handler);
		}
		#subscribeToEvents() {
			this.#subscribe('BX.Filter.Search:input', this.#inputFilterHandler.bind(this));
			this.#subscribe('BX.Main.Filter:beforeApply', this.#beforeApplyFilterHandler.bind(this));
			this.#subscribe('BX.Main.Filter:apply', this.#applyFilterHandler.bind(this));
			this.#subscribe('Tasks.Toolbar:onItem', this.#counterClickHandler.bind(this));
		}
		#inputFilterHandler() {
			this.#setActive(this.isFilterActive());
		}

		// The foreign filter moves focus to its search field once it applies, so the initiator is taken here,
		// before the grid request and before that focus move.
		#beforeApplyFilterHandler(baseEvent) {
			const [filterId] = baseEvent.getCompatData() ?? [];
			if (filterId === this.#props.filterId) {
				this.#rememberReadInitiator();
			}
		}
		#applyFilterHandler() {
			this.#updateFields();
		}
		#counterClickHandler(baseEvent) {
			this.#rememberReadInitiator();
			const data = baseEvent.getData();
			if (data.counter && data.counter.filter) {
				this.#toggleByField({
					[data.counter.filterField]: data.counter.filterValue
				});
			}
		}
		#rememberReadInitiator() {
			const active = document.activeElement;
			const initiator = main_core.Type.isElementNode(active) && active !== document.body && active !== document.documentElement ? active : null;
			const initiatorId = initiator?.id ?? '';
			const data = {
				gridId: this.#filter.getParam('GRID_ID'),
				findInitiator: () => {
					if (initiator?.isConnected || !main_core.Type.isStringFilled(initiatorId)) {
						return initiator;
					}
					return document.getElementById(initiatorId);
				}
			};
			main_core_events.EventEmitter.emit(FilterEvent.readInitiated, new main_core_events.BaseEvent({
				data
			}));
		}
		hasFilteredFields() {
			const filteredFields = this.#filter.getFilterFieldsValues();
			const fields = Object.values(filteredFields);
			for (const field of fields) {
				if (this.isArrayFieldFiller(field) || this.isStringFieldFilled(field)) {
					return true;
				}
			}
			return false;
		}
		isFilterActive() {
			const isPresetApplied = !['default_filter', 'tmp_filter'].includes(this.#filter.getPreset().getCurrentPresetId());
			const isSearchFilled = !this.isSearchEmpty();
			const hasFilledFields = this.hasFilteredFields();
			return isPresetApplied || isSearchFilled || hasFilledFields;
		}
		isArrayFieldFiller(field) {
			return main_core.Type.isArrayFilled(field);
		}
		isStringFieldFilled(field) {
			return field !== 'NONE' && main_core.Type.isStringFilled(field);
		}
		isSearchEmpty() {
			const query = this.#filter.getSearch().getSearchString();
			return !query || query.length < this.#MIN_QUERY_LENGTH;
		}
		#toggleByField(field) {
			const name = Object.keys(field)[0];
			const value = field[name];
			if (!this.#isFilteredByFieldValue(name, value)) {
				this.#filter.getApi().extendFilter({
					[name]: value
				});
				return;
			}
			this.#filter.getFilterFields().forEach(field => {
				if (field.getAttribute('data-name') === name) {
					this.#filter.getFields().deleteField(field);
				}
			});
			this.#filter.getSearch().apply();
		}
		#isFilteredByFieldValue(field, value) {
			return this.#isFilteredByField(field) && this.#fields[field] === value;
		}
		#isFilteredByField(field) {
			if (!Object.keys(this.#fields).includes(field)) {
				return false;
			}
			if (main_core.Type.isArray(this.#fields[field])) {
				return this.#fields[field].length > 0;
			}
			return this.#fields[field] !== '';
		}
		#setActive(isActive) {
			const wrap = this.#filter.popupBindElement;
			if (isActive) {
				main_core.Dom.removeClass(wrap, 'main-ui-filter-default-applied');
				main_core.Dom.addClass(wrap, 'main-ui-filter-search--showed');
			} else {
				main_core.Dom.addClass(wrap, 'main-ui-filter-default-applied');
				main_core.Dom.removeClass(wrap, 'main-ui-filter-search--showed');
			}
		}
	}

	const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
	// How long past its declared duration the end event of a motion is waited for.
	const MOTION_END_GRACE = 500;
	const MEMBER_SELECTOR = '.tasks-flow__list-members-icon_element';
	const MEMBERS_LIST_SELECTOR = '.tasks-flow__list-members';
	// The members a status draws without motion, as column/users_avatar.php draws them.
	const VISIBLE_MEMBERS = 3;
	const VISIBLE_MEMBERS_BESIDE_COUNTER = 2;
	const MAX_COUNTER = 99;
	const COUNTER_CLASSES = {
		AT_WORK: '--at-work',
		COMPLETED: '--completed'
	};
	const MotionEnd = {
		end: 'end',
		cancel: 'cancel',
		detached: 'detached',
		limit: 'limit',
		skipped: 'skipped'
	};
	function toMilliseconds(times) {
		return times.split(',').map(time => {
			const value = time.trim();
			const amount = Number.parseFloat(value) || 0;
			return value.endsWith('ms') ? amount : amount * 1000;
		});
	}
	function getDeclaredDuration(node, eventName) {
		const kind = eventName.startsWith('animation') ? 'animation' : 'transition';
		const nameProperty = kind === 'animation' ? 'animationName' : 'transitionProperty';
		return [null, '::before', '::after'].reduce((longest, pseudoElement) => {
			const style = getComputedStyle(node, pseudoElement);
			if (!main_core.Type.isStringFilled(style[nameProperty]) || style[nameProperty] === 'none') {
				return longest;
			}
			const durations = toMilliseconds(style[`${kind}Duration`] || '0s');
			const delays = toMilliseconds(style[`${kind}Delay`] || '0s');
			return durations.reduce((result, duration, index) => {
				return Math.max(result, duration + Math.max(0, delays[index % delays.length]));
			}, longest);
		}, 0);
	}
	function isMotionReduced() {
		return window.matchMedia?.(REDUCED_MOTION_QUERY).matches === true;
	}
	function isMoving(node, eventName) {
		return !isMotionReduced() && node.isConnected && node.getClientRects().length > 0 && getDeclaredDuration(node, eventName) > 0;
	}

	// Settles once, with the first of: the end bound by bindEnd, the node leaving the document or the limit.
	// Whatever comes first releases the end listeners, the observer and the timer.
	function settle(node, limit, bindEnd) {
		return new Promise(resolve => {
			let isSettled = false;
			let unbindEnd = null;
			let observer = null;
			let timer = null;
			const finish = reason => {
				if (isSettled) {
					return;
				}
				isSettled = true;
				unbindEnd?.();
				observer?.disconnect();
				clearTimeout(timer);
				resolve(reason);
			};
			observer = new MutationObserver(() => {
				if (!node.isConnected) {
					finish(MotionEnd.detached);
				}
			});
			observer.observe(node.ownerDocument.documentElement, {
				childList: true,
				subtree: true
			});
			timer = setTimeout(() => finish(MotionEnd.limit), limit);
			unbindEnd = bindEnd(finish);
			if (isSettled) {
				unbindEnd();
			} else if (!node.isConnected) {
				finish(MotionEnd.detached);
			}
		});
	}
	class QueueAnimationHelper {
		#rowId;
		constructor(rowId) {
			this.#rowId = rowId;
		}

		// Without a motion to wait for - reduced motion, nothing declared, a node out of the document or not drawn -
		// the wait is over at once.
		static waitForMotionEnd(node, eventName) {
			if (!isMoving(node, eventName)) {
				return Promise.resolve(MotionEnd.skipped);
			}
			const cancelEventName = eventName === 'animationend' ? 'animationcancel' : 'transitioncancel';
			const limit = getDeclaredDuration(node, eventName) + MOTION_END_GRACE;
			return settle(node, limit, finish => {
				const onEnd = event => {
					if (event.target === node) {
						finish(MotionEnd.end);
					}
				};
				const onCancel = event => {
					if (event.target === node) {
						finish(MotionEnd.cancel);
					}
				};
				main_core.Event.bind(node, eventName, onEnd);
				main_core.Event.bind(node, cancelEventName, onCancel);
				return () => {
					main_core.Event.unbind(node, eventName, onEnd);
					main_core.Event.unbind(node, cancelEventName, onCancel);
				};
			});
		}

		// A motion made of several steps ends when its promise does; a rejected motion counts as cancelled.
		static settleMotion(node, motion, limit) {
			return settle(node, limit, finish => {
				motion.then(() => finish(MotionEnd.end)).catch(() => finish(MotionEnd.cancel));
				return () => {};
			});
		}
		canMoveMembers(node) {
			const member = node.querySelector(MEMBER_SELECTOR);
			return main_core.Type.isElementNode(member) && isMoving(member, 'transitionend');
		}

		// The final members go into a new list: a motion still under way keeps the old list and its live children,
		// so its late steps touch the old nodes only.
		applyFinalState(statusId, node, users, state) {
			const list = node.querySelector(MEMBERS_LIST_SELECTOR);
			if (main_core.Type.isElementNode(list)) {
				const finalList = list.cloneNode(false);
				this.#renderFinalMembers(statusId, users, state.total).forEach(member => {
					main_core.Dom.append(member, finalList);
				});
				main_core.Dom.replace(list, finalList);
			}
			this.changeNodeAttributes(statusId, node, state, state.total === 0);
		}
		changeAvatarsToEmpty(nodes) {
			const promises = nodes.map(node => {
				main_core.Dom.addClass(node, '--icon');
				return QueueAnimationHelper.waitForMotionEnd(node, 'transitionend').then(() => {
					main_core.Dom.style(node, null);
					main_core.Dom.append(this.#renderPersonNode(), node);
					return new Promise(resolve => {
						requestAnimationFrame(() => {
							resolve();
						});
					});
				});
			});
			return Promise.all(promises);
		}
		async showAvatars(nodes) {
			const promises = nodes.map(node => {
				main_core.Dom.removeClass(node, '--hidden');
				return QueueAnimationHelper.waitForMotionEnd(node, 'transitionend');
			});
			return Promise.all(promises);
		}
		async hideAvatars(nodes) {
			const promises = nodes.map(node => {
				main_core.Dom.addClass(node, '--hidden');
				return QueueAnimationHelper.waitForMotionEnd(node, 'transitionend').then(() => node);
			});
			return Promise.all(promises);
		}
		renderHiddenEmptyAvatar() {
			return main_core.Tag.render`
			<div class="tasks-flow__list-members-icon_element --icon --hidden --center">
				${this.#renderPersonNode()}
			</div>
		`;
		}
		renderHiddenAvatar(user, extraClass = '') {
			if ('src' in user.photo) {
				return main_core.Tag.render`
				<div
					class="tasks-flow__list-members-icon_element --hidden ${extraClass}"
					style="background-image: url('${encodeURI(user.photo.src)}')"
				></div>
			`;
			}
			const uiClasses = 'ui-icon ui-icon-common-user ui-icon-xs';
			return main_core.Tag.render`
			<div
				class="tasks-flow__list-members-icon_element ${uiClasses} --hidden ${extraClass}"
			>
				<i></i>
			</div>
		`;
		}
		async changeAvatarsToUser(nodes, users) {
			return new Promise((resolve, reject) => {
				nodes.forEach((node, index) => {
					const user = users[index];
					main_core.Dom.removeClass(node, ['--icon', '--count', '--at-work']);
					main_core.Dom.clean(node);
					if ('src' in user.photo) {
						main_core.Dom.style(node, 'background-image', `url('${encodeURI(user.photo.src)}')`);
					} else {
						main_core.Dom.addClass(node, ['ui-icon', 'ui-icon-common-user', 'ui-icon-xs']);
						main_core.Dom.append(main_core.Tag.render`<i></i>`, node);
					}
				});
				requestAnimationFrame(() => {
					resolve();
				});
			});
		}
		changeAvatarToCounter(node, count, memberClass = '') {
			return new Promise((resolve, reject) => {
				main_core.Dom.removeClass(node, ['ui-icon', 'ui-icon-common-user', 'ui-icon-xs']);
				main_core.Dom.addClass(node, ['--count', memberClass]);
				main_core.Dom.clean(node);
				main_core.Dom.style(node, null);
				main_core.Dom.append(main_core.Tag.render`
				<span class="tasks-flow__warning-icon_element-plus">+</span>
			`, node);
				main_core.Dom.append(main_core.Tag.render`
				<span class="tasks-flow__warning-icon_element-number">${parseInt(count, 10)}</span>
			`, node);
				requestAnimationFrame(() => {
					resolve();
				});
			});
		}
		changeNodeAttributes(statusId, node, state, isEmpty) {
			const wrapper = node.querySelector('.tasks-flow__list-members_wrapper');
			const label = node.querySelector('.tasks-flow__list-members_info');
			const list = node.querySelector('.tasks-flow__list-members');
			main_core.Dom.attr(list, 'data-total', state.total);
			main_core.Dom.attr(list, 'data-subsequence', state.subsequence.join(','));
			if (isEmpty) {
				main_core.Dom.removeClass(wrapper, '--link');
				main_core.Dom.attr(wrapper, 'onclick', null);
				this.#changeLabel(label, main_core.Loc.getMessage('TASKS_FLOW_LIST_NO_TASKS'), true);
			} else {
				main_core.Dom.addClass(wrapper, '--link');
				wrapper.setAttribute('onclick', `BX.Tasks.Flow.Grid.showTaskQueue('${this.#rowId}', '${statusId}', this)`);
				this.#changeLabel(label, state.label);
			}
		}
		blinkAvatar(node) {
			main_core.Dom.addClass(node, ['--blink']);
			return QueueAnimationHelper.waitForMotionEnd(node, 'animationend').then(() => {
				main_core.Dom.removeClass(node, ['--blink']);
			});
		}
		removeClassesWithoutAnimation(node, classes) {
			main_core.Dom.style(node, 'transition', 'none');
			main_core.Dom.removeClass(node, classes);
			// eslint-disable-next-line no-unused-expressions
			node.offsetHeight;
			main_core.Dom.style(node, 'transition', '');
		}
		defineSubsequenceIndices(currentSubsequence, newSubsequence) {
			const iteratedSequence = currentSubsequence.length >= newSubsequence.length ? currentSubsequence : newSubsequence;
			const comparedSequence = currentSubsequence.length >= newSubsequence.length ? newSubsequence : currentSubsequence;
			return iteratedSequence.reduce((result, value, index) => {
				if (comparedSequence.includes(value)) {
					result.presentIndices.push(index);
				} else {
					result.absentIndices.push(index);
				}
				return result;
			}, {
				presentIndices: [],
				absentIndices: []
			});
		}
		#changeLabel(node, text, isEmpty = false) {
			// eslint-disable-next-line no-param-reassign
			node.textContent = main_core.Text.encode(text);
			if (isEmpty) {
				main_core.Dom.removeClass(node, '--link');
			} else {
				main_core.Dom.addClass(node, '--link');
			}
		}
		#renderFinalMembers(statusId, users, total) {
			if (total <= 0) {
				return Array.from({
					length: VISIBLE_MEMBERS
				}, () => this.#renderEmptyMember());
			}
			if (total <= VISIBLE_MEMBERS) {
				return users.slice(0, total).map(user => this.#renderMember(user));
			}
			const counter = Math.min(total - VISIBLE_MEMBERS_BESIDE_COUNTER, MAX_COUNTER);
			return [...users.slice(0, VISIBLE_MEMBERS_BESIDE_COUNTER).map(user => this.#renderMember(user)), this.#renderCounter(statusId, counter)];
		}
		#renderMember(user) {
			const photo = user?.photo?.src;
			if (!main_core.Type.isStringFilled(photo)) {
				return main_core.Tag.render`
				<div class="tasks-flow__list-members-icon_element ui-icon ui-icon-common-user ui-icon-xs">
					<i></i>
				</div>
			`;
			}
			const member = main_core.Tag.render`<div class="tasks-flow__list-members-icon_element"></div>`;
			main_core.Dom.style(member, 'background-image', `url('${encodeURI(photo)}')`);
			return member;
		}
		#renderEmptyMember() {
			return main_core.Tag.render`
			<div class="tasks-flow__list-members-icon_element --icon">
				${this.#renderPersonNode()}
			</div>
		`;
		}
		#renderCounter(statusId, counter) {
			const statusClass = Object.hasOwn(COUNTER_CLASSES, statusId) ? COUNTER_CLASSES[statusId] : '';
			return main_core.Tag.render`
			<div class="tasks-flow__list-members-icon_element --count ${statusClass}">
				<span class="tasks-flow__warning-icon_element-plus">+</span>
				<span class="tasks-flow__warning-icon_element-number">${counter}</span>
			</div>
		`;
		}
		#renderPersonNode() {
			return main_core.Tag.render`
			<div
				class="ui-icon-set --person"
				style="--ui-icon-set__icon-color: var(--ui-color-base-50);"
			></div>
		`;
		}
	}

	class QueueState {
		animate(node, users, state, statusId) {
			const list = node.querySelector('.tasks-flow__list-members');
			const children = list.children;
			const number = list.childElementCount;
			const variantHandlers = {
				1: this.animateFromStateWithOneElement.bind(this, list, children, users, state),
				2: this.animateFromStateWithTwoElement.bind(this, list, children, users, state),
				3: this.animateFromStateWithThreeElement.bind(this, list, children, users, state),
				4: this.animateFromStateWithCounter.bind(this, list, children, users, state),
				default: this.skipAnimation.bind(this)
			};
			const animateFrom = variantHandlers[number] || variantHandlers.default;
			return animateFrom();
		}
		async animateFromStateWithOneElement(list, children, users, state) {
			return Promise.resolve();
		}
		async animateFromStateWithTwoElement(list, children, users, state) {
			return Promise.resolve();
		}
		async animateFromStateWithThreeElement(list, children, users, state) {
			return Promise.resolve();
		}
		async animateFromStateWithCounter(list, children, users, state) {
			return Promise.resolve();
		}
		skipAnimation() {
			return Promise.resolve();
		}
	}

	class EmptyState extends QueueState {
		#animationHelper;
		constructor(animationHelper) {
			super(animationHelper);
			this.#animationHelper = animationHelper;
		}
		async animateFromStateWithOneElement(list, children, users, state) {
			console.log('EmptyState');
			const currentAvatar = list.lastElementChild;
			main_core.Dom.prepend(this.#animationHelper.renderHiddenEmptyAvatar(), list);
			main_core.Dom.append(this.#animationHelper.renderHiddenEmptyAvatar(), list);
			return new Promise(resolve => {
				requestAnimationFrame(() => {
					this.#moveAvatarsToCenter([...children]);

					// eslint-disable-next-line promise/catch-or-return
					this.#animationHelper.changeAvatarsToEmpty([currentAvatar]).then(() => {
						this.#moveAvatarsToDefaultPosition([...children]);
						resolve();
					});
				});
			});
		}
		async animateFromStateWithTwoElement(list, children, users, state) {
			const firstAvatar = children[0];
			const lastAvatar = children[2];
			const newEmptyAvatar = this.#animationHelper.renderHiddenEmptyAvatar();
			main_core.Dom.prepend(newEmptyAvatar, list);
			return requestAnimationFrame(() => {
				this.#moveAvatarsToCenter([...children]);
				return this.#animationHelper.changeAvatarsToEmpty([firstAvatar, lastAvatar]).then(() => {
					this.#moveAvatarsToDefaultPosition([...children]);
				});
			});
		}
		async animateFromStateWithThreeElement(list, children, users, state) {
			this.#moveAvatarsToCenter([...children]);
			return this.#animationHelper.changeAvatarsToEmpty([...children]).then(() => {
				this.#moveAvatarsToDefaultPosition([...children]);
			});
		}
		#moveAvatarsToCenter(avatars) {
			avatars.forEach(avatar => {
				main_core.Dom.addClass(avatar, '--center');
			});
		}
		#moveAvatarsToDefaultPosition(avatars) {
			avatars.forEach(avatar => {
				main_core.Dom.removeClass(avatar, ['--center', '--hidden']);
			});
		}
	}

	class SingleState extends QueueState {
		#animationHelper;
		constructor(animationHelper) {
			super(animationHelper);
			this.#animationHelper = animationHelper;
		}
		async animateFromStateWithOneElement(list, children, users, state) {
			const firstAvatar = children[0];
			return this.#animationHelper.changeAvatarsToUser([firstAvatar], users).then(() => {
				this.#animationHelper.blinkAvatar(firstAvatar);
			});
		}
		async animateFromStateWithTwoElement(list, children, users, state) {
			const firstAvatar = children[0];
			const lastAvatar = children[1];
			const newFirstAvatar = this.#animationHelper.renderHiddenAvatar(users[0], '--invisible');
			main_core.Dom.prepend(newFirstAvatar, list);
			return new Promise((resolve, reject) => {
				main_core.Event.bindOnce(lastAvatar, 'transitionend', () => {
					main_core.Dom.remove(firstAvatar);
					main_core.Dom.remove(lastAvatar);
					main_core.Event.bindOnce(newFirstAvatar, 'transitionend', () => {
						this.#animationHelper.blinkAvatar(newFirstAvatar);
						resolve();
					});
					main_core.Dom.removeClass(newFirstAvatar, ['--hidden', '--invisible']);
				});
				main_core.Dom.addClass(firstAvatar, '--tiny-right');
				main_core.Dom.addClass(firstAvatar, '--hidden');
				main_core.Dom.addClass(lastAvatar, '--tiny-left');
				main_core.Dom.addClass(lastAvatar, '--hidden');
			});
		}
		async animateFromStateWithThreeElement(list, children, users, state) {
			const firstAvatar = children[0];
			const middleAvatar = children[1];
			const lastAvatar = children[2];
			main_core.Dom.addClass(firstAvatar, ['--center']);
			main_core.Dom.addClass(lastAvatar, ['--center']);
			return this.#animationHelper.changeAvatarsToUser([middleAvatar], users).then(() => {
				main_core.Event.bindOnce(lastAvatar, 'transitionend', () => {
					this.#animationHelper.blinkAvatar(middleAvatar);
					main_core.Dom.remove(firstAvatar);
					main_core.Dom.remove(lastAvatar);
				});
				main_core.Dom.addClass(lastAvatar, '--hidden');
			});
		}
	}

	class DoubleState extends QueueState {
		#animationHelper;
		constructor(animationHelper) {
			super(animationHelper);
			this.#animationHelper = animationHelper;
		}
		animateFromStateWithOneElement(list, children, users, state) {
			return new Promise(resolve => {
				const firstAvatar = children[0];
				const newFirstAvatar = this.#animationHelper.renderHiddenAvatar(users[0], '--start-invisible');
				main_core.Dom.prepend(newFirstAvatar, list);
				requestAnimationFrame(() => {
					main_core.Event.bindOnce(firstAvatar, 'transitionend', () => {
						// eslint-disable-next-line promise/catch-or-return
						this.#animationHelper.blinkAvatar(newFirstAvatar).then(() => {
							this.#animationHelper.removeClassesWithoutAnimation(newFirstAvatar, ['--start-invisible', '--tiny-left']);
							this.#animationHelper.removeClassesWithoutAnimation(firstAvatar, ['--tiny-right']);
							resolve();
						});
					});
					main_core.Dom.removeClass(newFirstAvatar, ['--hidden']);
					main_core.Dom.addClass(newFirstAvatar, ['--tiny-left']);
					main_core.Dom.addClass(firstAvatar, ['--tiny-right']);
				});
			});
		}
		async animateFromStateWithTwoElement(list, children, users, state) {
			return this.#animationHelper.changeAvatarsToUser([...children], users);
		}
		async animateFromStateWithThreeElement(list, children, users, state) {
			const currentSubsequence = list.dataset.subsequence.split(',').map(Number);
			const newSubsequence = state.subsequence;
			const {
				presentIndices,
				absentIndices
			} = this.#animationHelper.defineSubsequenceIndices(currentSubsequence, newSubsequence);
			const removeAbsentAvatars = (absentAvatars, resolve) => {
				// eslint-disable-next-line promise/catch-or-return
				return this.#animationHelper.hideAvatars(absentAvatars).then(() => {
					absentAvatars.forEach(absentAvatar => {
						main_core.Dom.remove(absentAvatar);
					});
					resolve();
				});
			};
			const variantMovements = {
				'1,2': absentAvatars => {
					return new Promise(resolve => {
						const middleAvatar = children[1];
						const lastAvatar = children[2];
						main_core.Event.bindOnce(lastAvatar, 'transitionend', () => {
							this.#animationHelper.removeClassesWithoutAnimation(middleAvatar, ['--tiny-left']);
							this.#animationHelper.removeClassesWithoutAnimation(lastAvatar, ['--tiny-left']);
						});
						main_core.Dom.addClass(middleAvatar, '--tiny-left');
						main_core.Dom.addClass(lastAvatar, '--tiny-left');
						removeAbsentAvatars(absentAvatars, resolve);
					});
				},
				'0,1': absentAvatars => {
					return new Promise(resolve => {
						const firstAvatar = children[0];
						const middleAvatar = children[1];
						main_core.Event.bindOnce(firstAvatar, 'transitionend', () => {
							this.#animationHelper.removeClassesWithoutAnimation(middleAvatar, ['--tiny-right']);
							this.#animationHelper.removeClassesWithoutAnimation(firstAvatar, ['--tiny-right']);
						});
						main_core.Dom.addClass(middleAvatar, '--tiny-right');
						main_core.Dom.addClass(firstAvatar, '--tiny-right');
						removeAbsentAvatars(absentAvatars, resolve);
					});
				},
				'0,2': absentAvatars => {
					return new Promise(resolve => {
						const firstAvatar = children[0];
						const lastAvatar = children[2];
						main_core.Event.bindOnce(lastAvatar, 'transitionend', () => {
							this.#animationHelper.removeClassesWithoutAnimation(firstAvatar, ['--tiny-right']);
							this.#animationHelper.removeClassesWithoutAnimation(lastAvatar, ['--tiny-left']);
						});
						main_core.Dom.addClass(firstAvatar, '--tiny-right');
						main_core.Dom.addClass(lastAvatar, '--tiny-left');
						removeAbsentAvatars(absentAvatars, resolve);
					});
				},
				default: () => {
					return Promise.resolve();
				}
			};
			const presentSubsequence = presentIndices.join(',');
			const variantMovement = variantMovements[presentSubsequence] || variantMovements.default;
			const absentAvatars = [];
			absentIndices.forEach(absentIndex => {
				absentAvatars.push(children[absentIndex]);
			});
			return variantMovement(absentAvatars);
		}
	}

	class TripleState extends QueueState {
		#animationHelper;
		constructor(animationHelper) {
			super(animationHelper);
			this.#animationHelper = animationHelper;
		}
		async animateFromStateWithTwoElement(list, children, users, state) {
			return new Promise(resolve => {
				const firstAvatar = children[0];
				const lastAvatar = children[1];
				const newFirstAvatar = this.#animationHelper.renderHiddenAvatar(users[0], '--start-invisible');
				main_core.Dom.prepend(newFirstAvatar, list);
				requestAnimationFrame(() => {
					main_core.Event.bindOnce(firstAvatar, 'transitionend', () => {
						// eslint-disable-next-line promise/catch-or-return
						this.#animationHelper.blinkAvatar(newFirstAvatar).then(() => {
							this.#animationHelper.removeClassesWithoutAnimation(newFirstAvatar, ['--start-invisible', '--tiny-left']);
							this.#animationHelper.removeClassesWithoutAnimation(firstAvatar, ['--tiny-right']);
							this.#animationHelper.removeClassesWithoutAnimation(lastAvatar, ['--tiny-right']);
							resolve();
						});
					});
					main_core.Dom.removeClass(newFirstAvatar, ['--hidden']);
					main_core.Dom.addClass(newFirstAvatar, ['--tiny-left']);
					main_core.Dom.addClass(firstAvatar, ['--tiny-right']);
					main_core.Dom.addClass(lastAvatar, ['--tiny-right']);
				});
			});
		}
		async animateFromStateWithThreeElement(list, children, users, state) {
			return this.#animationHelper.changeAvatarsToUser([...children], users);
		}
		async animateFromStateWithCounter(list, children, users, state) {
			await this.#animationHelper.hideAvatars([...children]);
			await this.#animationHelper.changeAvatarsToUser([...children], users).then(() => {
				return this.#animationHelper.showAvatars([...children]);
			});
			return Promise.resolve();
		}
	}

	class CounterState extends QueueState {
		#animationHelper;
		#counter;
		#statusId;
		constructor(animationHelper) {
			super(animationHelper);
			this.#animationHelper = animationHelper;
		}
		animate(node, users, state, statusId) {
			const maxVisibleNumberAvatars = 99;
			const visibleAmount = 2;
			const invisibleAmount = state.total - visibleAmount;
			this.#counter = Math.min(invisibleAmount, maxVisibleNumberAvatars);
			this.#statusId = statusId;
			return super.animate(node, users, state, statusId);
		}
		async animateFromStateWithThreeElement(list, children, users, state) {
			const firstAvatar = children[0];
			const middleAvatar = children[1];
			const lastAvatar = children[2];
			const newFirstAvatar = this.#animationHelper.renderHiddenAvatar(users[0], '--invisible');
			const newMiddleAvatar = this.#animationHelper.renderHiddenAvatar(users[1], '--invisible');
			main_core.Dom.prepend(newMiddleAvatar, list);
			main_core.Dom.prepend(newFirstAvatar, list);
			main_core.Event.bindOnce(firstAvatar, 'transitionend', () => {
				main_core.Dom.remove(firstAvatar);
				main_core.Dom.removeClass(newFirstAvatar, ['--invisible']);
			});
			main_core.Event.bindOnce(middleAvatar, 'transitionend', () => {
				main_core.Dom.remove(middleAvatar);
				main_core.Dom.removeClass(newMiddleAvatar, ['--invisible']);
			});
			main_core.Dom.removeClass(newFirstAvatar, ['--hidden']);
			main_core.Dom.removeClass(newMiddleAvatar, ['--hidden']);
			main_core.Dom.addClass(firstAvatar, ['--right']);
			main_core.Dom.addClass(middleAvatar, ['--right']);
			const memberClass = this.#statusId === 'AT_WORK' ? '--at-work' : '';
			return this.#animationHelper.changeAvatarToCounter(lastAvatar, this.#counter, memberClass).then(() => {
				this.#animationHelper.blinkAvatar(lastAvatar);
			});
		}
	}

	// The longest motion of a status - two avatar transitions, the frames between them and a blink - takes under
	// two seconds; past this limit the status is drawn in its final state.
	const STATUS_MOTION_LIMIT = 4000;
	const PAUSE_AFTER_MOTION = 500;
	class QueueAnimationManager {
		#animationHelper;
		constructor(rowId) {
			this.#animationHelper = new QueueAnimationHelper(rowId);
		}
		async animate(animationInfo) {
			const animationStates = {
				0: new EmptyState(this.#animationHelper),
				1: new SingleState(this.#animationHelper),
				2: new DoubleState(this.#animationHelper),
				3: new TripleState(this.#animationHelper),
				default: new CounterState(this.#animationHelper)
			};
			let hasMoved = false;
			for (const [statusId, state] of animationInfo.newStateOfStatuses) {
				const animationState = animationStates[state.total] || animationStates.default;
				const node = animationInfo.linkToNodes.get(statusId);
				const users = animationInfo.linkToQueueData.get(statusId) ?? [];
				if (main_core.Type.isElementNode(node)) {
					// eslint-disable-next-line no-await-in-loop
					const motionEnd = await this.#animateStatus(animationState, statusId, node, users, state);
					hasMoved = hasMoved || motionEnd === MotionEnd.end;
				}
			}
			if (hasMoved) {
				await new Promise(resolve => {
					setTimeout(resolve, PAUSE_AFTER_MOTION);
				});
			}
		}

		// The motion is chosen when each status starts: reduced motion or nothing to move draws the final state at once.
		async #animateStatus(animationState, statusId, node, users, state) {
			if (!this.#animationHelper.canMoveMembers(node)) {
				this.#animationHelper.applyFinalState(statusId, node, users, state);
				return MotionEnd.skipped;
			}
			const motion = new Promise(resolve => {
				resolve(animationState.animate(node, users, state, statusId));
			});
			const motionEnd = await QueueAnimationHelper.settleMotion(node, motion, STATUS_MOTION_LIMIT);
			if (motionEnd === MotionEnd.end) {
				this.#animationHelper.changeNodeAttributes(statusId, node, state, state.total === 0);
			} else if (motionEnd !== MotionEnd.detached) {
				this.#animationHelper.applyFinalState(statusId, node, users, state);
			}
			return motionEnd;
		}
	}

	class QueueAnimation {
		#grid;
		#data;
		#rowId;
		#animationManager;
		constructor(grid, data) {
			this.#grid = grid;
			this.#data = data;
			this.#rowId = parseInt(data.FLOW_ID, 10);
			this.#animationManager = new QueueAnimationManager(this.#rowId);
		}
		start() {
			return new Promise((resolve, reject) => {
				const animationInfo = this.#prepareData();
				this.#animationManager.animate(animationInfo).then(() => {
					resolve();
				}).catch(() => {
					reject();
				});
			});
		}
		#prepareData() {
			const linkToNodes = new Map();
			const linkToQueueData = new Map();
			const currentStateOfStatuses = new Map();
			const newStateOfStatuses = new Map();
			this.#getNodes().forEach((node, statusId) => {
				linkToNodes.set(statusId, node);
				currentStateOfStatuses.set(statusId, this.#getCurrentState(node));
			});
			this.#getNewStatuses().forEach((status, statusId) => {
				linkToQueueData.set(statusId, status.queue);
				newStateOfStatuses.set(statusId, this.#getNewState(status));
			});
			this.#compareAndFilterStates(currentStateOfStatuses, newStateOfStatuses);
			this.#removeDeletedKeys(newStateOfStatuses, linkToNodes, linkToQueueData);
			return {
				linkToNodes,
				linkToQueueData,
				currentStateOfStatuses,
				newStateOfStatuses
			};
		}
		#getNodes() {
			const list = new Map();

			// A status whose column is hidden has no cell to draw in.
			const addToList = statusId => {
				const cell = this.#getCell(statusId);
				if (main_core.Type.isElementNode(cell?.querySelector('.tasks-flow__list-members'))) {
					list.set(statusId, cell);
				}
			};
			if ('newStatus' in this.#data) {
				addToList(this.#data.newStatus.id);
			}
			if ('oldStatus' in this.#data) {
				addToList(this.#data.oldStatus.id);
			}
			return list;
		}
		#getNewStatuses() {
			const list = new Map();
			const addToList = status => {
				list.set(status.id, status);
			};
			if ('newStatus' in this.#data) {
				addToList(this.#data.newStatus);
			}
			if ('oldStatus' in this.#data) {
				addToList(this.#data.oldStatus);
			}
			return list;
		}
		#getCurrentState(node) {
			const listNode = node.querySelector('.tasks-flow__list-members');
			const labelNode = node.querySelector('.tasks-flow__list-members_info');
			const subsequence = this.#isValidSequence(listNode.dataset.subsequence) ? listNode.dataset.subsequence.split(',').map(Number) : [];
			return {
				total: parseInt(listNode.dataset.total, 10),
				subsequence,
				label: labelNode.textContent.trim()
			};
		}
		#getNewState(status) {
			return {
				total: parseInt(status.total, 10),
				subsequence: status.queueSubsequence,
				label: status.date
			};
		}
		#getRow() {
			return this.#grid.getRows().getById(this.#rowId);
		}
		#getCell(columnId) {
			return this.#getRow()?.getCellById(columnId) ?? null;
		}
		#isValidSequence(sequence) {
			const regex = /^\d+(,\d+)*$/;
			return regex.test(sequence);
		}
		#statesAreEqual(first, second) {
			if (first.total !== second.total) {
				return false;
			}
			if (first.subsequence.length !== second.subsequence.length) {
				return false;
			}
			for (let i = 0; i < first.subsequence.length; i++) {
				if (first.subsequence[i] !== second.subsequence[i]) {
					return false;
				}
			}
			return true;
		}
		#compareAndFilterStates(first, second) {
			for (const [key, value] of first) {
				if (second.has(key) && this.#statesAreEqual(value, second.get(key))) {
					first.delete(key);
					second.delete(key);
				}
			}
		}
		#removeDeletedKeys(newStateOfStatuses, linkToNodes, linkToQueueData) {
			for (const key of linkToNodes.keys()) {
				if (!newStateOfStatuses.has(key)) {
					linkToNodes.delete(key);
				}
			}
			for (const key of linkToQueueData.keys()) {
				if (!newStateOfStatuses.has(key)) {
					linkToQueueData.delete(key);
				}
			}
		}
	}

	function createAttemptRecord(context, resolveReturnFocus) {
		return {
			context,
			resolveReturnFocus,
			handlers: new Map(),
			state: 'provisional',
			started: false,
			revoked: false,
			binding: false,
			slider: null,
			manager: null,
			setState(state) {
				this.state = state;
			},
			markStarted() {
				this.started = true;
			},
			revoke() {
				this.revoked = true;
			},
			setBinding(binding) {
				this.binding = binding;
			},
			setManager(manager) {
				this.manager = manager;
			},
			bindSlider(slider) {
				this.slider = slider;
			}
		};
	}
	const EVENT_PREFIX = 'SidePanel.Slider:';
	const OPEN_EVENT = `${EVENT_PREFIX}onOpen`;
	const CONCRETE_EVENTS = ['onOpenStart', 'onLoad', 'onCloseStart', 'onCloseComplete', 'onDestroy'];
	const TITLE_CODE = 'TASKS_FLOW_LIST_LIMIT_ARIA_TITLE';
	const OPEN_ERROR_CODE = 'TASKS_FLOW_LIST_LIMIT_OPEN_ERROR';
	const BUSY_ERROR_CODE = 'TASKS_FLOW_LIST_LIMIT_BUSY_ERROR';
	const STATUS_MESSAGE_CLASS = 'tasks-flow__list-limit-status-message';

	/**
	 * Opens the feature limit of flows through the shared promoter and owns one attempt at a time:
	 * the name of the dialog before its layout, a single terminal after the native cleanup and one guarded return.
	 */
	class FlowLimitBridge {
		#options;
		#attempt = null;
		#statusNode = null;
		#disposed = false;
		constructor(options) {
			this.#options = options;
		}
		show(context = {}) {
			if (this.#attempt !== null && this.#attempt.state !== 'finalized') {
				return 'coalesced';
			}
			const attempt = this.#createAttempt(main_core.Type.isPlainObject(context) ? context : {});
			this.#attempt = attempt;
			if (this.#disposed) {
				attempt.revoke();
				return this.#failBeforeOpen(attempt, 'incompatible', null);
			}
			let promoter = null;
			let provider = null;
			let manager = null;
			let id = '';
			let known = new Set();
			try {
				promoter = this.#options.getPromoter({
					code: this.#options.code
				});
				provider = main_core.Type.isFunction(promoter?.getProvider) ? promoter.getProvider() : null;
				manager = this.#options.getSliderManager();
				if (!this.#isCompatible(promoter, provider, manager)) {
					return this.#failBeforeOpen(attempt, 'incompatible', OPEN_ERROR_CODE);
				}
				id = manager.refineUrl(provider.getId());
				if (!main_core.Type.isStringFilled(id)) {
					return this.#failBeforeOpen(attempt, 'incompatible', OPEN_ERROR_CODE);
				}
				if (this.#hasSharedRecord(provider, manager, id)) {
					return this.#failBeforeOpen(attempt, 'busy', BUSY_ERROR_CODE);
				}
				known = this.#collectRecords(provider, manager, id);
			} catch {
				return this.#failBeforeOpen(attempt, 'incompatible', OPEN_ERROR_CODE);
			}
			attempt.setManager(manager);

			// Only the synchronous stack of this attempt may name and bind the slider it opens.
			const handleOpen = event => {
				const slider = main_core.Type.isFunction(event?.getSlider) ? event.getSlider() : null;
				if (!attempt.binding || attempt.slider !== null || slider === null || known.has(slider) || slider.getUrl() !== id) {
					return;
				}
				attempt.bindSlider(slider);
				const title = main_core.Loc.getMessage(TITLE_CODE);
				if (main_core.Type.isStringFilled(title)) {
					slider.setTitle(title);
				}
				this.#bindConcrete(attempt, slider);
			};
			let thrown = false;
			attempt.setBinding(true);
			main_core_events.EventEmitter.subscribe(OPEN_EVENT, handleOpen, {
				compatMode: true
			});
			try {
				promoter.show();
			} catch {
				thrown = true;
			} finally {
				attempt.setBinding(false);
				main_core_events.EventEmitter.unsubscribe(OPEN_EVENT, handleOpen);
			}
			return this.#settleAfterShow(attempt, provider, manager, id, thrown);
		}
		dispose() {
			if (this.#disposed) {
				return;
			}
			this.#disposed = true;
			this.#clearStatus();
			const attempt = this.#attempt;
			if (attempt !== null && attempt.state !== 'finalized') {
				// Handlers of a started record stay until its real end, which then reports origin-destroyed.
				attempt.revoke();
			}
		}
		#createAttempt(context) {
			let resolveReturnFocus = context.resolveReturnFocus;
			if (!main_core.Type.isFunction(resolveReturnFocus)) {
				const active = document.activeElement;
				const captured = active instanceof HTMLElement && active !== document.body ? active : null;
				resolveReturnFocus = () => captured;
			}
			return createAttemptRecord(context, resolveReturnFocus);
		}
		#isCompatible(promoter, provider, manager) {
			return main_core.Type.isObject(promoter) && main_core.Type.isFunction(promoter.show) && main_core.Type.isObject(provider) && main_core.Type.isFunction(provider.getId) && main_core.Type.isFunction(provider.getSlider) && main_core.Type.isFunction(provider.isOpen) && main_core.Type.isObject(manager) && main_core.Type.isFunction(manager.getSlider) && main_core.Type.isFunction(manager.getLastOpenSlider) && main_core.Type.isFunction(manager.refineUrl);
		}

		// A same-id lastOpenSlider is reused by the manager with its old options, so it blocks a show as well.
		#hasSharedRecord(provider, manager, id) {
			if (provider.getSlider() || manager.getSlider(id)) {
				return true;
			}
			const lastOpenSlider = manager.getLastOpenSlider();
			return Boolean(lastOpenSlider) && manager.refineUrl(lastOpenSlider.getUrl()) === id;
		}
		#collectRecords(provider, manager, id) {
			const openSliders = main_core.Type.isFunction(manager.getOpenSliders) ? manager.getOpenSliders() : [];
			const records = [provider.getSlider(), manager.getSlider(id), manager.getLastOpenSlider(), ...(main_core.Type.isArray(openSliders) ? openSliders : [])];
			return new Set(records.filter(record => Boolean(record)));
		}
		#settleAfterShow(attempt, provider, manager, id, thrown) {
			if (attempt.state === 'terminal-pending' || attempt.state === 'finalized') {
				return 'started';
			}
			const slider = attempt.slider;
			if (slider === null) {
				return this.#settleWithoutCandidate(attempt, provider, manager, id);
			}
			if (!attempt.started) {
				return this.#settleBeforeStart(attempt, slider);
			}
			let consistent = false;
			try {
				consistent = provider.getSlider() === slider && (attempt.state === 'closing' || slider.isOpen());
			} catch {
				consistent = false;
			}
			if (thrown || !consistent) {
				if (attempt.state === 'started') {
					attempt.setState('unknown');
				}
				return 'unknown';
			}
			return 'started';
		}
		#settleWithoutCandidate(attempt, provider, manager, id) {
			let appeared = true;
			try {
				appeared = this.#hasSharedRecord(provider, manager, id);
			} catch {
				appeared = true;
			}
			if (appeared) {
				// A record of the id appeared without the open event of this attempt: it is not proven own.
				attempt.setState('finalized');
				return 'incompatible';
			}
			return this.#failBeforeOpen(attempt, 'failed-before-open', OPEN_ERROR_CODE);
		}
		#settleBeforeStart(attempt, slider) {
			let isOpen = true;
			try {
				isOpen = slider.isOpen();
			} catch {
				isOpen = true;
			}
			if (!isOpen) {
				return this.#failBeforeOpen(attempt, 'failed-before-open', OPEN_ERROR_CODE);
			}
			attempt.markStarted();
			attempt.setState('unknown');
			return 'unknown';
		}
		#failBeforeOpen(attempt, outcome, messageCode) {
			this.#unbindConcrete(attempt);
			attempt.setState('terminal-pending');
			if (!attempt.revoked && messageCode !== null) {
				this.#showStatus(messageCode);
			}
			queueMicrotask(() => {
				if (attempt.state === 'finalized') {
					return;
				}
				attempt.setState('finalized');
				if (outcome !== 'busy' && !attempt.revoked && this.#isOriginAlive(attempt) && this.#isFocusLost(null)) {
					this.#restoreFocusTo(attempt);
				}
				this.#notify(attempt, attempt.revoked ? 'origin-destroyed' : 'failed-before-open');
			});
			return outcome;
		}
		#bindConcrete(attempt, slider) {
			CONCRETE_EVENTS.forEach(name => {
				const fullName = `${EVENT_PREFIX}${name}`;
				const handler = event => {
					const eventSlider = main_core.Type.isFunction(event?.getSlider) ? event.getSlider() : null;
					if (eventSlider !== slider || attempt.slider !== slider || attempt.state === 'finalized') {
						return;
					}
					this.#handleSliderEvent(attempt, slider, name);
				};
				attempt.handlers.set(fullName, handler);
				main_core_events.EventEmitter.subscribe(slider, fullName, handler, {
					compatMode: true
				});
			});
		}
		#unbindConcrete(attempt) {
			const slider = attempt.slider;
			if (slider !== null) {
				attempt.handlers.forEach((handler, fullName) => {
					main_core_events.EventEmitter.unsubscribe(slider, fullName, handler);
				});
			}
			attempt.handlers.clear();
		}
		#handleSliderEvent(attempt, slider, name) {
			if (name === 'onOpenStart') {
				attempt.markStarted();
				if (attempt.state === 'provisional') {
					attempt.setState('started');
				}
				if (!attempt.revoked) {
					this.#clearStatus();
				}
				return;
			}

			// Slider.close() bails out on a slider that is not open, so its events prove the start even when a listener
			// subscribed before the bridge closed the slider inside onOpenStart.
			if (name === 'onCloseStart') {
				attempt.markStarted();
				if (['provisional', 'started', 'unknown'].includes(attempt.state)) {
					attempt.setState('closing');
				}
				return;
			}
			if (name === 'onCloseComplete') {
				attempt.markStarted();
			} else if (name !== 'onDestroy') {
				return;
			}
			if (!attempt.started || attempt.state === 'terminal-pending') {
				return;
			}

			// The native trap restores the focus right after onCloseComplete and on destroy: the bridge returns it once.
			this.#suppressNativeRestore(slider);
			attempt.setState('terminal-pending');
			queueMicrotask(() => this.#finalize(attempt));
		}
		#suppressNativeRestore(slider) {
			try {
				if (!slider.isDestroyed()) {
					slider.getFocusTrap()?.setRestoreFocus(false);
				}
			} catch {
				// An incompatible trap keeps its own restore; the bridge still returns the focus at most once.
			}
		}
		#finalize(attempt) {
			if (attempt.state === 'finalized') {
				return;
			}
			attempt.setState('finalized');
			this.#unbindConcrete(attempt);
			const reason = attempt.revoked || !this.#isOriginAlive(attempt) ? 'origin-destroyed' : 'closed';
			if (reason === 'closed' && !this.#hasOtherTopSurface(attempt) && this.#isFocusLost(attempt.slider)) {
				this.#restoreFocusTo(attempt);
			}
			this.#notify(attempt, reason);
		}
		#isOriginAlive(attempt) {
			const isOriginAlive = attempt.context.isOriginAlive;
			if (!main_core.Type.isFunction(isOriginAlive)) {
				return true;
			}
			try {
				return isOriginAlive() === true;
			} catch {
				return false;
			}
		}
		#hasOtherTopSurface(attempt) {
			try {
				const topSlider = main_core.Type.isFunction(attempt.manager?.getTopSlider) ? attempt.manager.getTopSlider() : null;
				return Boolean(topSlider) && topSlider !== attempt.slider;
			} catch {
				return true;
			}
		}

		// A focus the user moved to another live control is left alone.
		#isFocusLost(slider) {
			const active = document.activeElement;
			if (!active || active === document.body || active === document.documentElement || !active.isConnected) {
				return true;
			}
			const overlay = slider && main_core.Type.isFunction(slider.getOverlay) ? slider.getOverlay() : null;
			return main_core.Type.isElementNode(overlay) && overlay.contains(active);
		}
		#restoreFocusTo(attempt) {
			let target = null;
			try {
				target = attempt.resolveReturnFocus();
			} catch {
				target = null;
			}
			if (this.#isReturnTarget(target)) {
				this.#options.restoreFocus(target);
			}
		}
		#isReturnTarget(target) {
			return main_core.Type.isElementNode(target) && target.isConnected && !target.matches(':disabled') && target.closest('[inert]') === null && target.getClientRects().length > 0 && this.#options.isFocusable(target) === true;
		}
		#notify(attempt, reason) {
			if (main_core.Type.isFunction(attempt.context.onTerminal)) {
				attempt.context.onTerminal({
					reason
				});
			}
		}
		#showStatus(code) {
			this.#clearStatus();
			const host = this.#options.getStatusHost();
			const text = main_core.Loc.getMessage(code);
			if (!main_core.Type.isElementNode(host) || !main_core.Type.isStringFilled(text)) {
				return;
			}
			const node = document.createElement('div');
			node.className = STATUS_MESSAGE_CLASS;
			node.setAttribute('role', 'alert');
			node.textContent = text;
			main_core.Dom.append(node, host);
			this.#statusNode = node;
		}
		#clearStatus() {
			if (this.#statusNode !== null) {
				main_core.Dom.remove(this.#statusNode);
				this.#statusNode = null;
			}
		}
	}

	// LiveAnnouncer cuts a longer message wherever the limit falls, the outcome included.
	const ANNOUNCEMENT_MAX_LENGTH = 160;
	const FLOW_PLACEHOLDER = '#FLOW#';
	const ELLIPSIS = '…';

	// The message keeps its outcome whole: only the name of the flow gives way, ending with an ellipsis.
	function fitFlowName(flowName, phrase) {
		const name = flowName.replaceAll(/\s+/g, ' ').trim();
		const occurrences = phrase.split(FLOW_PLACEHOLDER).length - 1;
		const outcomeLength = phrase.length - occurrences * FLOW_PLACEHOLDER.length;
		if (outcomeLength + occurrences * name.length <= ANNOUNCEMENT_MAX_LENGTH) {
			return name;
		}
		const budget = Math.floor((ANNOUNCEMENT_MAX_LENGTH - outcomeLength) / occurrences) - ELLIPSIS.length;
		if (occurrences === 0 || budget < 1) {
			throw new Error('BX.Tasks.Flow.Grid: the announcement phrase leaves no room for the name of the flow');
		}
		let fitted = '';
		for (const character of name) {
			if (fitted.length + character.length > budget) {
				break;
			}
			fitted += character;
		}
		return `${fitted.trimEnd()}${ELLIPSIS}`;
	}

	// One entry per outcome of a shell read or of a row; an outcome without an entry cannot be announced.
	const AnnouncementPhrases = {
		loading: {
			code: 'TASKS_FLOW_LIST_ANNOUNCE_LOADING'
		},
		filterApplied: {
			code: 'TASKS_FLOW_LIST_ANNOUNCE_FILTER_APPLIED',
			replacements: ({
				count
			}) => ({
				'#COUNT#': String(count)
			})
		},
		// The empty outcomes are named after the branches of Bitrix\Tasks\Flow\Grid\Stub.
		filterEmpty: {
			code: 'TASKS_FLOW_LIST_ANNOUNCE_FILTER_EMPTY'
		},
		empty: {
			code: 'TASKS_FLOW_LIST_ANNOUNCE_EMPTY'
		},
		emptyExtranet: {
			code: 'TASKS_FLOW_LIST_ANNOUNCE_EMPTY_EXTRANET'
		},
		pageEmpty: {
			code: 'TASKS_FLOW_LIST_ANNOUNCE_PAGE_EMPTY'
		},
		// The row the user is on was drawn again with something new.
		rowUpdated: {
			code: 'TASKS_FLOW_LIST_ANNOUNCE_ROW_UPDATED_ARIA',
			replacements: ({
				flowName
			}, phrase) => ({
				[FLOW_PLACEHOLDER]: fitFlowName(flowName ?? '', phrase)
			})
		}
	};
	const EMPTY_OUTCOME_TYPES = new Set(['filterEmpty', 'empty', 'emptyExtranet', 'pageEmpty']);

	// The operation ends with one outcome: 'success' when its answer was drawn, 'stale' when the answer was dropped
	// untouched, 'failure' when the request failed.

	// 'answered' with the raw body, 'failed' or 'cancelled' by a handler of Grid::beforeRequest.

	// A request of the frame for the same grid, from Grid::beforeRequest to its confirmed end.

	// The logical address of a row control (DTO-ROW-FOCUS): a redrawn row is searched by it, never by the node.

	// The row control an answer of ours took the focus from, held until the answer has its outcome.

	// An answer of ours that was drawn and is not announced yet: the view it was drawn in, and the row the focus it
	// took came from.

	// The order of the requests of the grid; a binding rebuilt over the same grid carries on with it.

	// The parts of an answer the frame reads through BX.Grid.Data, read here from the answer of a request of ours.

	// Row.update with this business action removes the flow on the server: it is a change, not a read.
	const REMOVE_ACTION = 'remove';

	// The controls of ours a focus address names, each in its cell of the frame row. A user meets them in the order of
	// the cells, which the settings of the grid decide, so a fallback takes the first of them in the row.
	const OWN_ROW_CONTROLS = [{
		action: 'create-task',
		columnId: 'CREATE_TASK',
		selector: flowId => `#tasks-flow-list-create-task-${flowId}`
	}, {
		action: 'owner',
		columnId: 'OWNER_ID',
		selector: () => 'a.tasks-flow__list-owner'
	}];

	// The menu button of the frame row has an address of its own, but a fallback is always a control of ours.
	const ROW_MENU_ACTION = 'row-menu';

	// The visible name of the flow in its row: the name an announcement of the row speaks.
	const FLOW_NAME_SELECTOR = '.tasks-flow__list-name_flow-name';
	const ROW_ACTIONS_PHRASE = 'TASKS_FLOW_LIST_ROW_ACTIONS_ARIA';

	// A first render keeps the scripts of the cells in place, while an answer of ours runs them apart from the markup:
	// their text is not something the row shows.
	const UNSHOWN_TEXT_PARENTS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT']);

	// The average time tasks wait in a queue grows with the clock: every read draws it anew with nothing new happening.
	// The queue itself is told by its count.
	const ELAPSED_TIME_SELECTOR = '.tasks-flow__list-members_info';

	// main.ui.grid shows the container of a grid it read with a load animation whose first frame hides the whole grid
	// (main-grid-load-animation), and a control whose transition takes in visibility comes back by it a moment later: no
	// row and no control is in reach until they end. Nothing waits for them longer than this.
	const GRID_SHOWN_WAIT_LIMIT = 500;

	// The component wrapper of an ajax answer updates the title and the head scripts of the page in an early script.
	// Data.request of the frame mutes that update for the answers of the grid, so a request of ours leaves it out.
	const PAGE_DATA_SCRIPT = /\bBX\.ajax\.UpdatePageData\(arAjaxPageData\)/;
	class Grid {
		// The events below are global and carry the grid they belong to, so a binding built over the same grid
		// earlier would answer each of them next to the live one: it is dropped when its place is taken.
		static #bindings = new Map();
		#params;
		#subscriptions = [];
		#grid;
		#shellRegion = null;
		#shellRead = null;
		#pendingFilterRequests = 0;
		#loadErrorNode = null;
		#flowLimitBridge;
		#rowUpdates = {
			waiting: [],
			current: null,
			viewEpoch: 0,
			foreignRequests: [],
			settledConfigs: new WeakSet(),
			ownConfigs: new WeakSet(),
			isStartingOwnRequest: false,
			isFadeHeld: false,
			isUnfadeOwed: false,
			focusIntent: null,
			isApplyingOwnAnswer: false,
			ownAnswersDrawn: 0,
			drawnAnswer: null,
			rowSnapshots: null
		};
		#instantPullHandlers;
		#delayedPullFlowHandlers;
		#delayedPullTasksHandlers;
		#clueMyTasks = null;
		#clueCopilotAdvice = null;
		#rowIdForMyTasksAhaMoment = null;
		#notificationList = new Set();
		#addedFlowId = null;
		#loadItemsDelay = 500;
		constructor(params) {
			this.#params = params;
			this.#grid = BX.Main.gridManager.getById(this.#params.gridId).instance;
			this.#shellRegion = this.#grid.getContainer().closest('.tasks-flow__list-region');
			this.#loadErrorNode = this.#shellRegion?.querySelector(':scope > .tasks-flow__list-error') ?? null;
			this.#flowLimitBridge = new FlowLimitBridge({
				code: this.#params.flowLimitCode,
				getPromoter: config => ui_infoHelper.FeaturePromotersRegistry.getPromoter(config),
				getSliderManager: () => BX.SidePanel.Instance,
				restoreFocus: element => ui_a11y.FocusNavigator.restoreFocus(element, {
					focusVisible: true
				}),
				isFocusable: element => ui_a11y.InteractivityChecker.isFocusable(element) && !ui_a11y.InteractivityChecker.isDisabled(element),
				getStatusHost: () => this.#shellRegion?.querySelector(':scope > .tasks-flow__list-limit-status') ?? null
			});
			this.#instantPullHandlers = {
				comment_read_all: this.#commentReadAll,
				flow_add: this.#onFlowAdd,
				flow_delete: this.#onFlowDelete,
				flow_pinned_for_user: this.#onFlowPinned
			};
			this.#delayedPullFlowHandlers = {
				flow_update: this.#onFlowUpdate
			};
			this.#delayedPullTasksHandlers = {
				comment_add: this.#onFlowUpdate,
				task_add: this.#onFlowUpdate,
				task_update: this.#onFlowUpdate,
				task_view: this.#onFlowUpdate,
				task_remove: this.#onFlowUpdate
			};
			this.#takePlaceOfPreviousBinding();
			this.#subscribeToPull();
			this.#subscribeToGridEvents();
			this.#subscribeToShellReads();
			this.#subscribeToForeignRequests();
			this.#clearAnalyticsParams();
			this.#activateHint();
			this.#colorPinnedRows();
			this.#nameRowActions();
			this.#showFlowCreationWizard();
			this.#showAhaCopilotAdvice();

			// The first render is taken as heard; a binding rebuilt over the same grid keeps what was heard before.
			if (this.#rowUpdates.rowSnapshots === null) {
				this.#rememberRowSnapshots();
			}
		}
		static composeAnnouncement(outcome) {
			if (!Object.hasOwn(AnnouncementPhrases, outcome.type)) {
				throw new Error(`BX.Tasks.Flow.Grid: no announcement phrase for the outcome "${outcome.type}"`);
			}
			const {
				code,
				replacements
			} = AnnouncementPhrases[outcome.type];
			const phrase = main_core.Loc.getMessage(code);
			if (!main_core.Type.isStringFilled(phrase) || phrase.trim() === '') {
				throw new Error(`BX.Tasks.Flow.Grid: the announcement phrase ${code} is missing`);
			}
			return main_core.Loc.getMessage(code, replacements?.(outcome, phrase) ?? null);
		}
		activateFlow(flowId) {
			// eslint-disable-next-line promise/catch-or-return
			main_core.ajax.runAction('tasks.flow.Flow.activate', {
				data: {
					flowId
				}
			}).then(() => {});
		}
		pinFlow(flowId, skipNotify = false) {
			// eslint-disable-next-line promise/catch-or-return
			main_core.ajax.runAction('tasks.flow.Flow.pin', {
				data: {
					flowId
				}
			}).then(response => {
				if (!skipNotify) {
					const code = response.data ? 'TASKS_FLOW_LIST_FLOW_PINNED' : 'TASKS_FLOW_LIST_FLOW_UNPINNED';
					ui_notification.UI.Notification.Center.notify({
						content: BX.Loc.getMessage(code),
						actions: [{
							title: BX.Loc.getMessage('TASKS_FLOW_LIST_FLOW_PIN_CANCEL'),
							events: {
								click: (event, baloon) => {
									this.pinFlow(flowId, true);
									baloon.close();
								}
							}
						}]
					});
				}
			});
		}
		removeFlow(flowId) {
			const message = new ui_dialogs_messagebox.MessageBox({
				message: main_core.Loc.getMessage('TASKS_FLOW_LIST_CONFIRM_REMOVE_MESSAGE'),
				buttons: ui_dialogs_messagebox.MessageBoxButtons.OK_CANCEL,
				okCaption: main_core.Loc.getMessage('TASKS_FLOW_LIST_CONFIRM_REMOVE_BUTTON'),
				popupOptions: {
					id: `tasks-flow-remove-confirm-${flowId}`
				},
				onOk: () => {
					message.close();
					this.#updateRow(flowId, 'remove');
				},
				onCancel: () => {
					message.close();
				}
			});
			message.show();
		}
		showTeam(flowId, bindElement) {
			tasks_flow_teamPopup.TeamPopup.showInstance({
				flowId,
				bindElement
			});
		}
		showTaskQueue(flowId, type, bindElement) {
			tasks_flow_taskQueue.TaskQueue.showInstance({
				flowId,
				type,
				bindElement
			});
		}
		showFlowLimit(openingContext) {
			if (openingContext?.source === 'toolbar') {
				this.#flowLimitBridge.show({
					...openingContext,
					resolveReturnFocus: () => {
						const button = document.getElementById('tasks-flow-add-button');
						if (button && ui_a11y.InteractivityChecker.isFocusable(button) && !ui_a11y.InteractivityChecker.isDisabled(button)) {
							return button;
						}
						return this.#shellRegion?.isConnected ? this.#shellRegion : null;
					},
					isOriginAlive: () => Grid.#bindings.get(this.#params.gridId) === this && this.#shellRegion?.isConnected === true
				});
				return;
			}
			this.#flowLimitBridge.show(openingContext);
		}
		showNotificationHint(notificationId, textHint) {
			if (!this.#notificationList.has(notificationId)) {
				BX.UI.Notification.Center.notify({
					id: notificationId,
					content: textHint,
					width: 'auto'
				});
				this.#notificationList.add(notificationId);
				main_core_events.EventEmitter.subscribeOnce('UI.Notification.Balloon:onClose', baseEvent => {
					const closingBalloon = baseEvent.getTarget();
					if (closingBalloon.getId() === notificationId) {
						this.#notificationList.delete(notificationId);
					}
				});
			}
		}
		showGuide(demoSuffix) {
			ui_manual.Manual.show({
				manualCode: 'flows',
				urlParams: {
					utm_source: 'portal',
					utm_medium: 'referral'
				},
				analytics: {
					tool: 'tasks',
					category: 'flows',
					event: 'flow_guide_view',
					c_section: 'tasks',
					c_sub_section: 'flows_grid',
					c_element: 'guide_button',
					p1: `isDemo_${demoSuffix}`
				}
			});
		}

		// The address of the row control a node is: the flow by the row of the frame, the action by the cell the control
		// lives in, the neighbours among the rows a user sees. A node that is no such control of this grid has none.
		captureRowFocus(element) {
			const rows = this.#getVisibleRows();
			const index = main_core.Type.isElementNode(element) ? rows.findIndex(row => row.getNode().contains(element)) : -1;
			if (index === -1) {
				return null;
			}
			const row = rows[index];
			const flowId = this.#readFlowId(row);
			const action = [...OWN_ROW_CONTROLS.map(control => control.action), ROW_MENU_ACTION].find(candidate => this.#findRowControl(row, flowId, candidate)?.contains(element) === true);
			if (action === undefined) {
				return null;
			}
			return {
				gridId: this.#params.gridId,
				flowId,
				action,
				statusId: null,
				nextFlowId: index + 1 < rows.length ? this.#readFlowId(rows[index + 1]) : null,
				previousFlowId: index > 0 ? this.#readFlowId(rows[index - 1]) : null
			};
		}

		// The control of the address in the rows drawn now; failing it, the first control of ours in the row of the
		// address, then in its next row, its previous row and the first row that has one; failing all, the region of the
		// shell. A control out of reach is passed over. Nothing is focused here: the caller owns the moment of the focus.
		resolveRowFocus(address) {
			const region = this.#shellRegion ?? this.#grid.getContainer();
			if (!main_core.Type.isPlainObject(address) || address.gridId !== this.#params.gridId) {
				return region;
			}
			const rows = this.#getVisibleRows();
			const findRow = flowId => rows.find(row => this.#readFlowId(row) === flowId) ?? null;
			const row = findRow(address.flowId);
			const exact = row ? this.#findRowControl(row, address.flowId, address.action) : null;
			if (this.#isInReach(exact)) {
				return exact;
			}
			const candidates = [row, findRow(address.nextFlowId), findRow(address.previousFlowId), ...rows];
			for (const candidate of candidates) {
				const control = candidate ? this.#findFirstOwnControl(candidate) : null;
				if (control) {
					return control;
				}
			}
			return region;
		}

		// The body rows of the frame a user sees: hidden rows and the template row of the frame have no address.
		#getVisibleRows() {
			return this.#grid.getRows().getBodyChild().filter(row => this.#readFlowId(row) !== null && ui_a11y.InteractivityChecker.isVisible(row.getNode()));
		}
		#readFlowId(row) {
			const flowId = Number(row.getId());
			return Number.isInteger(flowId) && flowId > 0 ? flowId : null;
		}
		#findRowControl(row, flowId, action) {
			if (action === ROW_MENU_ACTION) {
				return row.getActionsButton() ?? null;
			}
			const control = OWN_ROW_CONTROLS.find(own => own.action === action);
			const cell = control ? row.getCellById(control.columnId) : null;
			return main_core.Type.isElementNode(cell) ? cell.querySelector(control.selector(flowId)) : null;
		}
		#findFirstOwnControl(row) {
			const flowId = this.#readFlowId(row);
			const controls = new Set(OWN_ROW_CONTROLS.map(({
				action
			}) => this.#findRowControl(row, flowId, action)).filter(control => this.#isInReach(control)));
			return controls.size === 0 ? null : [...row.getNode().querySelectorAll('*')].find(node => controls.has(node));
		}

		// A control a user reaches: in the document, shown, outside an inert subtree and not disabled.
		#isInReach(control) {
			return main_core.Type.isElementNode(control) && ui_a11y.InteractivityChecker.isFocusable(control) && !ui_a11y.InteractivityChecker.isDisabled(control);
		}

		// A control the row offers: drawn in it, outside an inert subtree and not disabled. Unlike its reach, it does not
		// hang on a motion of the frame or a transition of the control that hides it for a moment.
		#isOffered(control) {
			return main_core.Type.isElementNode(control) && control.isConnected && control.getClientRects().length > 0 && control.closest('[inert]') === null && !ui_a11y.InteractivityChecker.isDisabled(control);
		}
		#reload() {
			return this.#enqueueRowOperation({
				kind: 'reload',
				flowId: null,
				action: null,
				callback: null
			});
		}
		#updateRow(flowId, action) {
			return this.#enqueueRowOperation({
				kind: 'update',
				flowId,
				action,
				callback: this.#afterRowUpdated.bind(this)
			});
		}
		#removeRow(rowId) {
			return this.#enqueueRowOperation({
				kind: 'remove',
				flowId: rowId,
				action: null,
				callback: null
			});
		}

		// The answer of any request of ours redraws the whole body, its order and the footer, so the requests of the
		// grid go one at a time. A read still waiting for its turn brings what a new read of the same row asks for;
		// a read already on its way may not, and a removal never joins a read.
		#enqueueRowOperation(request) {
			const updates = this.#rowUpdates;
			const isRead = request.kind === 'reload' || request.kind === 'update' && request.action !== REMOVE_ACTION;
			const waitingRead = isRead ? updates.waiting.find(operation => operation.isRead && operation.kind === request.kind && operation.flowId === request.flowId && operation.action === request.action) : null;
			if (waitingRead) {
				return waitingRead.promise;
			}
			let settle = null;
			const promise = new Promise(resolve => {
				settle = resolve;
			});
			updates.waiting.push({
				...request,
				isRead,
				promise,
				settle
			});
			this.#startNextRowOperation();
			return promise;
		}

		// A request of ours goes only while no other request of ours and no foreign request of the grid is on its way.
		#startNextRowOperation() {
			const updates = this.#rowUpdates;
			if (updates.current !== null || updates.foreignRequests.length > 0 || updates.waiting.length === 0) {
				return;
			}
			const operation = updates.waiting.shift();
			updates.current = operation;

			// eslint-disable-next-line promise/catch-or-return
			this.#runRowOperation(operation).then(outcome => this.#settleWhenShown(outcome)).catch(error => {
				this.#consoleError('row update', error);
				return 'failure';
			}).then(outcome => {
				updates.current = null;
				const binding = this.#getLiveBinding();
				const focusedFlowId = updates.focusIntent?.address.flowId ?? null;
				binding.#settleRowFocus(outcome);
				binding.#settleRowAnnouncement(outcome, focusedFlowId);
				operation.settle(outcome);
				binding.#startNextRowOperation();
			});
		}

		// The focus an answer gives back and its announcement read the rows it drew: a drawn answer ends once the frame
		// shows them. The operation stays the current one meanwhile, so the next request of ours waits for that end.
		#settleWhenShown(outcome) {
			const shown = outcome === 'success' ? this.#whenGridShown() : null;
			return shown === null ? outcome : shown.then(() => outcome);
		}

		// The end of the animations that have one in the grid container and in the nodes it holds, the load animation of
		// the frame among them, or of the limit, whichever comes first; null while none runs. The end of the load
		// animation starts the transitions of the controls it shows again, so the grid is looked at anew after each end.
		#whenGridShown() {
			const animations = this.#readEndingAnimations();
			if (animations.length === 0) {
				return null;
			}
			let limit = null;
			let isLimitReached = false;
			const waitForEnd = running => Promise.allSettled(running.map(({
				finished
			}) => finished)).then(() => {
				const started = isLimitReached ? [] : this.#readEndingAnimations();
				return started.length === 0 ? undefined : waitForEnd(started);
			});
			return Promise.race([waitForEnd(animations), new Promise(resolve => {
				limit = setTimeout(() => {
					isLimitReached = true;
					resolve();
				}, GRID_SHOWN_WAIT_LIMIT);
			})]).then(() => clearTimeout(limit));
		}
		#readEndingAnimations() {
			const container = this.#grid.getContainer();
			if (!main_core.Type.isElementNode(container) || !main_core.Type.isFunction(container.getAnimations)) {
				return [];
			}
			return container.getAnimations({
				subtree: true
			}).filter(animation => animation.playState === 'running' && Number.isFinite(animation.effect?.getComputedTiming().endTime));
		}

		// The binding the page holds now: a rebuilt one carries on with the operations of the binding it replaced.
		#getLiveBinding() {
			const live = Grid.#bindings.get(this.#params.gridId);
			return live?.#rowUpdates === this.#rowUpdates ? live : this;
		}
		#runRowOperation(operation) {
			return new Promise(resolve => {
				const row = operation.kind === 'reload' ? null : this.#getRowById(operation.flowId);

				// Grid.updateRow and Grid.removeRow send nothing for a row the grid no longer draws. A confirmed removal
				// of the flow changes the data, not only the view, so it goes even when its row left the view meanwhile.
				if (operation.kind !== 'reload' && !row && !this.#isFlowRemoval(operation)) {
					resolve('stale');
					return;
				}
				const viewEpoch = this.#rowUpdates.viewEpoch;
				const request = this.#composeOwnRequest(operation, row);
				this.#holdOwnLoading(operation, row);
				this.#sendOwnRequest(request, answer => {
					this.#takeOwnAnswer({
						operation,
						row,
						request,
						viewEpoch,
						answer,
						resolve
					});
				});
			});
		}
		#isFlowRemoval(operation) {
			return operation.kind === 'update' && operation.action === REMOVE_ACTION;
		}

		// The fields Row.update, Row.remove and Grid.reload send, read at the moment the request goes. A removal whose
		// row left the view sends the flow alone: the component reads only the id and the action of it.
		#composeOwnRequest(operation, row) {
			if (operation.kind === 'reload') {
				return {
					method: 'GET',
					url: this.#params.currentUrl,
					data: {},
					rowData: null
				};
			}
			const isUpdate = operation.kind === 'update';
			const rowData = isUpdate ? {
				action: operation.action,
				currentPage: this.#grid.getCurrentPage()
			} : '';
			const action = this.#grid.getUserOptions().getAction(isUpdate ? 'GRID_UPDATE_ROW' : 'GRID_DELETE_ROW');
			return {
				method: 'POST',
				url: isUpdate ? this.#params.currentUrl : '',
				data: row ? {
					id: row.getId(),
					parentId: row.getParentId(),
					action,
					depth: row.getDepth(),
					data: rowData
				} : {
					id: String(operation.flowId),
					action,
					data: rowData
				},
				rowData
			};
		}
		#holdOwnLoading(operation, row) {
			if (operation.kind === 'reload') {
				this.#rowUpdates.isFadeHeld = true;
				this.#grid.tableFade();
			} else {
				row?.stateLoad();
			}
		}

		// A fade of ours is removed only while no foreign request is on its way: such a request owns the fade it
		// may have set, and the fade of ours left for it goes once the last of them ends.
		#releaseOwnLoading(operation, row) {
			this.#grid.enableCheckAllCheckboxes();
			if (operation.kind !== 'reload') {
				row?.stateUnload();
				return;
			}
			this.#rowUpdates.isFadeHeld = false;
			if (this.#rowUpdates.foreignRequests.length > 0) {
				this.#rowUpdates.isUnfadeOwed = true;
				return;
			}
			this.#unfadeOwnRead();
		}
		#unfadeOwnRead() {
			const table = this.#grid.getTable();
			if (main_core.Type.isElementNode(table) && main_core.Dom.hasClass(table, this.#grid.settings.get('classTableFade'))) {
				this.#grid.tableUnfade();
			}
		}

		// Data.request of the frame with the raw answer of the transport: the same Grid::beforeRequest with its cancel
		// and its changes, the same address, fields and headers. Nothing of the answer is parsed or run on the way, so
		// its turn is checked first.
		#sendOwnRequest(request, onAnswer) {
			const grid = this.#grid;
			const updates = this.#rowUpdates;
			const {
				data
			} = request;
			const eventArgs = {
				gridId: grid.getId(),
				url: request.url,
				method: request.method,
				data
			};
			grid.disableCheckAllCheckboxes();
			updates.isStartingOwnRequest = true;
			try {
				main_core.onCustomEvent(window, 'Grid::beforeRequest', [grid.getData(), eventArgs]);
			} finally {
				updates.isStartingOwnRequest = false;
			}
			if (eventArgs.cancelRequest === true) {
				onAnswer({
					status: 'cancelled'
				});
				return;
			}
			const {
				Utils
			} = BX.Grid;
			let url = main_core.Type.isStringFilled(eventArgs.url) ? eventArgs.url : grid.baseUrl;
			url = Utils.addUrlParams(url, {
				sessid: main_core.bitrix_sessid(),
				internal: 'true',
				grid_id: grid.getId()
			});
			url = data.apply_filter === 'Y' ? Utils.addUrlParams(url, {
				apply_filter: 'Y'
			}) : BX.util.remove_url_param(url, 'apply_filter');
			url = data.clear_nav === 'Y' ? Utils.addUrlParams(url, {
				clear_nav: 'Y'
			}) : BX.util.remove_url_param(url, 'clear_nav');
			url = Utils.addUrlParams(url, {
				grid_action: 'showpage'
			});
			const formData = main_core.Http.Data.convertObjectToFormData(eventArgs.data);
			const config = {
				url: Utils.ajaxUrl(url, grid.getAjaxId()),
				data: formData,
				method: eventArgs.method,
				dataType: 'html',
				headers: [{
					name: 'X-Ajax-Grid-UID',
					value: grid.getAjaxId()
				}, {
					name: 'X-Ajax-Grid-Req',
					value: JSON.stringify({
						action: 'showpage'
					})
				}],
				processData: false,
				scriptsRunFirst: false,
				start: false,
				preparePost: false,
				onsuccess: raw => onAnswer({
					status: 'answered',
					raw
				}),
				onfailure: () => onAnswer({
					status: 'failed'
				})
			};
			updates.ownConfigs.add(config);
			main_core.ajax(config).send(formData);
		}

		// Runs inside the callback of the transport: an accepted answer is drawn before the transport reports it, and
		// its late scripts run after that report, the order Data.request gives the answers of the grid.
		#takeOwnAnswer({
			operation,
			row,
			request,
			viewEpoch,
			answer,
			resolve
		}) {
			const isActual = this.#isViewActual(viewEpoch);
			const fail = () => {
				this.#getLiveBinding().#failOwnOperation(operation, row);
				resolve('failure');
			};
			if (answer.status !== 'answered' || !isActual) {
				if (answer.status === 'failed' && isActual) {
					fail();
					return;
				}
				this.#releaseOwnLoading(operation, row);
				resolve('stale');
				return;
			}

			// An error of the component comes as JSON with messages, a lost session or an empty body carries no grid:
			// none of them gets to the markup parser or to the scripts.
			if (!this.#isOwnGridAnswer(answer.raw)) {
				fail();
				return;
			}
			const parsed = main_core.processHTML(answer.raw, false);
			const container = main_core.Dom.create('div', {
				html: parsed.HTML
			}).querySelector(`#${this.#grid.getContainerId()}`);
			if (!main_core.Type.isElementNode(container)) {
				fail();
				return;
			}
			const scripts = parsed.SCRIPT.filter(script => !(script.isInternal && PAGE_DATA_SCRIPT.test(script.JS)));
			if (parsed.STYLE.length > 0) {
				main_core.loadCSS(parsed.STYLE);
			}
			main_core.ajax.processScripts(scripts, true);
			if (!this.#isViewActual(viewEpoch)) {
				this.#releaseOwnLoading(operation, row);
				resolve('stale');
				return;
			}
			this.#holdRowFocus();
			const updates = this.#rowUpdates;
			updates.isApplyingOwnAnswer = true;
			updates.ownAnswersDrawn += 1;
			try {
				this.#applyOwnAnswer(operation, row, request, this.#readGridAnswer(container));
			} catch (error) {
				this.#consoleError('row update', error);
				fail();
				return;
			} finally {
				updates.isApplyingOwnAnswer = false;
			}
			queueMicrotask(() => {
				main_core.ajax.processScripts(scripts, false, () => {
					const gridContainer = this.#grid.getContainer();
					resolve(main_core.Type.isElementNode(gridContainer) && gridContainer.isConnected ? 'success' : 'stale');
				});
			});
		}

		// A newer foreign request of the grid, started or still on its way, makes our answer obsolete.
		#isViewActual(viewEpoch) {
			return this.#rowUpdates.viewEpoch === viewEpoch && this.#rowUpdates.foreignRequests.length === 0;
		}
		#isOwnGridAnswer(raw) {
			return main_core.Type.isStringFilled(raw) && raw.includes(`id="${this.#grid.getContainerId()}"`);
		}

		// The getters of BX.Grid.Data over the container of an answer of ours.
		#readGridAnswer(container) {
			const {
				settings
			} = this.#grid;
			const {
				Utils
			} = BX.Grid;
			const first = className => Utils.getByClass(container, settings.get(className), true);
			const all = className => Utils.getByClass(container, settings.get(className));
			return {
				getResponse: () => container,
				getContainer: () => main_core.Dom.hasClass(container, settings.get('classContainer')) ? container : first('classContainer'),
				getHeadRows: () => all('classHeadRow'),
				getBodyRows: () => all('classBodyRow'),
				getFootRows: () => all('classFootRow'),
				getMoreButton: () => first('classMoreButton'),
				getPagination: () => {
					const pagination = first('classPagination');
					return main_core.Type.isDomNode(pagination) ? main_core.firstChild(pagination) : pagination;
				},
				getCounterTotal: () => Utils.getBySelector(container, `.${settings.get('classCounterTotal')} .${settings.get('classPanelCellContent')}`, true),
				getActionPanel: () => first('classActionPanel')
			};
		}

		// Row.update, Row.remove and Grid.reloadTable of the frame, step by step, with their events and callback.
		#applyOwnAnswer(operation, row, request, answer) {
			const grid = this.#grid;
			grid.enableCheckAllCheckboxes();
			if (operation.kind === 'reload') {
				this.#applyOwnReload(answer);
				return;
			}
			const updater = grid.getUpdater();
			const bodyRows = answer.getBodyRows();
			updater.updateBodyRows(bodyRows);
			row?.stateUnload();
			grid.getRows().reset();
			this.#nameRowActions();
			updater.updateFootRows(answer.getFootRows());
			updater.updatePagination(answer.getPagination());
			updater.updateMoreButton(answer.getMoreButton());
			updater.updateCounterTotal(answer.getCounterTotal());
			grid.bindOnRowEvents();
			grid.adjustEmptyTable(bodyRows);
			grid.bindOnMoreButtonEvents();
			grid.bindOnClickPaginationLinks();
			grid.updateCounterDisplayed();
			grid.updateCounterSelected();
			this.#reinitSortable();
			const {
				id
			} = request.data;
			const data = request.rowData;
			const eventName = operation.kind === 'update' ? 'Grid::rowUpdated' : 'Grid::rowRemoved';
			main_core.onCustomEvent(window, eventName, [{
				id,
				data,
				grid,
				response: answer
			}]);
			main_core.onCustomEvent(window, 'Grid::updated', [grid]);
			if (main_core.Type.isFunction(operation.callback)) {
				operation.callback({
					id,
					data,
					grid,
					response: answer
				});
			}
		}
		#applyOwnReload(answer) {
			const grid = this.#grid;
			const updater = grid.getUpdater();
			main_core.onCustomEvent(window, 'BX.Main.Grid:onBeforeReload', [grid]);
			grid.getRows().reset();
			const bodyRows = answer.getBodyRows();
			updater.updateContainer(answer.getContainer());
			if (main_core.Type.isFunction(updater.updateSettingsWindow)) {
				updater.updateSettingsWindow(answer.getContainer());
			}
			updater.updateHeadRows(answer.getHeadRows());
			updater.updateBodyRows(bodyRows);
			this.#nameRowActions();
			updater.updateFootRows(answer.getFootRows());
			updater.updatePagination(answer.getPagination());
			updater.updateMoreButton(answer.getMoreButton());
			updater.updateCounterTotal(answer.getCounterTotal());
			grid.adjustEmptyTable(bodyRows);
			grid.bindOnRowEvents();
			grid.bindOnMoreButtonEvents();
			grid.bindOnClickPaginationLinks();
			grid.bindOnClickHeader();
			grid.bindOnCheckAll();
			grid.updateCounterDisplayed();
			grid.updateCounterSelected();
			grid.disableActionsPanel();
			grid.disableForAllCounter();
			if (grid.getParam('SHOW_ACTION_PANEL')) {
				updater.updateGroupActions(answer.getActionPanel());
			}
			this.#reinitSortable();
			this.#rowUpdates.isFadeHeld = false;
			grid.tableUnfade();
			main_core.onCustomEvent(window, 'Grid::updated', [grid]);
			if (grid.getParam('ALLOW_PIN_HEADER')) {
				// eslint-disable-next-line no-underscore-dangle
				grid.getPinHeader()._onGridUpdate();
			}
		}
		#reinitSortable() {
			if (this.#grid.getParam('ALLOW_COLUMNS_SORT')) {
				this.#grid.colsSortable.reinit();
			}
			if (this.#grid.getParam('ALLOW_ROWS_SORT')) {
				this.#grid.rowsSortable.reinit();
			}
		}

		// The failure of a request of ours goes to the visible message of a failed read of the shell, released in the
		// same order: the busy state, then the fade of a read of ours, then the message. Nothing is announced.
		#failOwnOperation(operation, row) {
			if (operation.kind === 'reload') {
				this.#setShellBusy(false);
			}
			this.#releaseOwnLoading(operation, row);
			this.#showLoadError();
		}

		// An answer of ours redraws the whole body, so the control the user is on goes whatever row was read: its address
		// is taken right before the body goes. Until the answer has its outcome the focus it takes has one owner, and the
		// platform restoration of a lost focus, which would put it on another control first, is turned down meanwhile.
		#holdRowFocus() {
			const updates = this.#rowUpdates;
			updates.focusIntent?.release();
			updates.focusIntent = null;
			const address = this.captureRowFocus(document.activeElement);
			if (address === null) {
				return;
			}
			const turnDownPlatformRestore = event => {
				if (this.#isFocusLost(document.activeElement)) {
					event.preventDefault();
				}
			};
			main_core.Event.bind(document, ui_a11y.RESTORE_FOCUS_EVENT, turnDownPlatformRestore, true);
			updates.focusIntent = {
				address,
				release: () => main_core.Event.unbind(document, ui_a11y.RESTORE_FOCUS_EVENT, turnDownPlatformRestore, true)
			};
		}

		// The focus goes back only once the answer is drawn, and only while nothing holds it: a control, a field or
		// a window the user went to meanwhile keeps it, and the surface that holds it decides where it goes later.
		#settleRowFocus(outcome) {
			const intent = this.#rowUpdates.focusIntent;
			if (!intent) {
				return;
			}
			this.#rowUpdates.focusIntent = null;
			intent.release();
			if (outcome === 'success') {
				this.#applyShellFocus(this.resolveRowFocus(intent.address));
			}
		}

		// A row speaks only for the row the user is on, once an answer that changed it is drawn and the focus is back in
		// it. Answers that follow one another speak once, by the last of them, of the state they left; a failure speaks
		// through its visible message alone, and an answer a foreign read overtook leaves the rows to that read.
		#settleRowAnnouncement(outcome, focusedFlowId) {
			const updates = this.#rowUpdates;
			if (outcome === 'success') {
				updates.drawnAnswer = {
					viewEpoch: updates.viewEpoch,
					flowId: focusedFlowId
				};
			}
			const drawn = updates.drawnAnswer;
			if (drawn === null || updates.waiting.length > 0) {
				return;
			}
			updates.drawnAnswer = null;
			if (outcome === 'failure' || !this.#isViewActual(drawn.viewEpoch)) {
				return;
			}
			this.#announceFocusedRow(drawn.flowId);
			this.#rememberRowSnapshots();
		}

		// A row that shows what it was last drawn with is not announced, however late an echo of the same state comes; a
		// row that came back to an earlier state is, as any other change.
		#announceFocusedRow(flowId) {
			const row = this.#getVisibleRows().find(candidate => this.#readFlowId(candidate) === flowId);
			if (!row || !row.getNode().contains(document.activeElement)) {
				return;
			}
			const heard = this.#rowUpdates.rowSnapshots?.get(flowId);
			const flowName = this.#readFlowName(row);
			if (heard === undefined || heard === this.#readRowSnapshot(row) || flowName === '') {
				return;
			}
			try {
				// Two changes in a row may read the same: each is a message of its own, not a repeat to drop.
				const message = Grid.composeAnnouncement({
					type: 'rowUpdated',
					flowName
				});
				ui_a11y.LiveAnnouncer.announce(message, 'polite', {
					preserveDuplicates: true
				});
			} catch (error) {
				this.#consoleError('announcement', error);
			}
		}
		#rememberRowSnapshots() {
			this.#rowUpdates.rowSnapshots = new Map(this.#getVisibleRows().map(row => [this.#readFlowId(row), this.#readRowSnapshot(row)]));
		}

		// What a user gets from a row: the name of the flow, which controls of ours it offers, and what its cells say and
		// count. The look of a control, a frame of a motion, the time elapsed and the focus are not part of it.
		#readRowSnapshot(row) {
			const flowId = this.#readFlowId(row);
			return JSON.stringify({
				name: this.#readFlowName(row),
				actions: OWN_ROW_CONTROLS.map(({
					action
				}) => this.#isOffered(this.#findRowControl(row, flowId, action))),
				cells: [...row.getNode().cells].map(cell => [this.#readShownText(cell, ELAPSED_TIME_SELECTOR), ...[...cell.querySelectorAll('[data-total]')].map(node => node.dataset.total)])
			});
		}
		#readFlowName(row) {
			const name = row.getNode().querySelector(FLOW_NAME_SELECTOR);
			return main_core.Type.isElementNode(name) ? this.#readShownText(name) : '';
		}
		#readShownText(node, skippedSelector = null) {
			const texts = [];
			const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
			for (let text = walker.nextNode(); text !== null; text = walker.nextNode()) {
				const parent = text.parentElement;
				if (!UNSHOWN_TEXT_PARENTS.has(parent?.tagName) && (skippedSelector === null || parent?.closest(skippedSelector) === null)) {
					texts.push(text.data);
				}
			}
			return texts.join(' ').replaceAll(/\s+/g, ' ').trim();
		}

		// A foreign read draws rows the shell or the frame speaks of: what it drew is taken as heard, read once the frame
		// shows the rows. An answer of ours drawn before that reads them itself when it ends.
		#onRowsRedrawn(event) {
			const updates = this.#rowUpdates;
			if (!this.#isOwnGridEvent(event) || updates.isApplyingOwnAnswer) {
				return;
			}
			const shown = this.#whenGridShown();
			if (shown === null) {
				this.#rememberRowSnapshots();
				return;
			}
			const ownAnswersDrawn = updates.ownAnswersDrawn;
			// eslint-disable-next-line promise/catch-or-return
			shown.then(() => {
				if (updates.ownAnswersDrawn === ownAnswersDrawn) {
					this.#getLiveBinding().#rememberRowSnapshots();
				}
			});
		}
		#moveRowToFirstPosition(rowId) {
			return new Promise(resolve => {
				const inputRow = this.#getRowById(rowId);
				const firstRow = this.#isPinned(inputRow.getNode()) ? this.#getFirstPinnedRow() : this.#getFirstUnpinnedRow();
				this.#keepFocusInMovedRow(inputRow, () => {
					// eslint-disable-next-line @bitrix24/bitrix24-rules/no-native-dom-methods
					this.#grid.getRows().insertBefore(rowId, firstRow.getId());
				});

				// eslint-disable-next-line promise/catch-or-return
				this.#highlightRow(rowId).then(() => {
					resolve();
				});
			});
		}

		// The frame moves the row node itself, and a node taken out of the document drops the focus it holds. The element
		// the user is on takes it back in its new place at once: the focus does not wait on the body for the read of the
		// row, and the platform restoration of a lost focus finds nothing to give back.
		#keepFocusInMovedRow(row, move) {
			const active = document.activeElement;
			const focused = row.getNode().contains(active) ? active : null;
			move();
			if (focused?.isConnected) {
				this.#applyShellFocus(focused);
			}
		}
		async #highlightRow(rowId) {
			const rowNode = this.#getRowById(rowId)?.getNode();
			if (!main_core.Type.isElementNode(rowNode)) {
				return;
			}
			main_core.Dom.addClass(rowNode, 'tasks-flow__list-flow-highlighted');
			await QueueAnimationHelper.waitForMotionEnd(rowNode, 'animationend');
			main_core.Dom.removeClass(rowNode, 'tasks-flow__list-flow-highlighted');
		}
		#isFirstRow(rowId) {
			const inputRow = this.#getRowById(rowId);
			if (this.#isPinned(inputRow.getNode())) {
				const row = this.#getFirstPinnedRow();
				return parseInt(row?.getId(), 10) === rowId;
			}
			const row = this.#getFirstUnpinnedRow();
			return parseInt(row?.getId(), 10) === rowId;
		}
		#isRowExist(rowId) {
			return this.#getRowById(rowId) !== null;
		}
		#isFirstPage() {
			return this.#grid.getCurrentPage() === 1;
		}
		#getRowById(rowId) {
			return this.#grid.getRows().getById(rowId);
		}
		#getFirstPinnedRow() {
			const rows = this.#grid.getRows().getBodyChild();
			return rows.find(row => {
				return this.#isPinned(row.getNode());
			});
		}
		#getFirstUnpinnedRow() {
			const rows = this.#grid.getRows().getBodyChild();
			return rows.find(row => {
				return !this.#isPinned(row.getNode());
			});
		}
		#getCell(rowId, columnId) {
			return this.#getRowById(rowId).getCellById(columnId);
		}
		#subscribeToPull() {
			new pull_queuemanager.QueueManager({
				moduleId: 'tasks',
				userId: this.#params.currentUserId,
				config: {
					loadItemsDelay: this.#loadItemsDelay
				},
				additionalData: {},
				events: {
					onBeforePull: event => {
						this.#onBeforePull(event);
					},
					onPull: event => {
						this.#onPull(event);
					}
				},
				callbacks: {
					onBeforeQueueExecute: items => {
						return this.#onBeforeQueueExecute(items);
					},
					onQueueExecute: items => {
						return this.#onQueueExecute(items);
					},
					onReload: () => {
						this.#onReload();
					}
				}
			});
		}

		// One binding per grid answers the events of the page: the binding built before this one over the same
		// grid drops its subscriptions, so a read is announced once, the region is made busy once and the focus
		// is moved once, however many times the page built its bindings. A binding rebuilt over the same instance of
		// the grid, as a script of an answer may do it, carries on with what the previous one had going: the requests
		// of the grid in their order, the foreign requests on their way, the focus an answer of ours took from a row with
		// its address, the drawn answer still to be announced with what the rows were last drawn with, and the read of
		// the shell.
		#takePlaceOfPreviousBinding() {
			const previous = Grid.#bindings.get(this.#params.gridId);
			if (previous && previous.#grid === this.#grid) {
				this.#rowUpdates = previous.#rowUpdates;
				this.#shellRead = previous.#shellRead;
				this.#pendingFilterRequests = previous.#pendingFilterRequests;
			}
			previous?.#flowLimitBridge.dispose();
			previous?.#unsubscribeFromEvents();
			Grid.#bindings.set(this.#params.gridId, this);
		}
		#subscribe(eventName, handler) {
			this.#subscriptions.push([eventName, handler]);
			main_core_events.EventEmitter.subscribe(eventName, handler);
		}
		#unsubscribeFromEvents() {
			this.#subscriptions.forEach(([eventName, handler]) => main_core_events.EventEmitter.unsubscribe(eventName, handler));
			this.#subscriptions = [];
		}
		#subscribeToGridEvents() {
			this.#subscribe('Grid::updated', () => {
				this.#activateHint();
				this.#highlightAddedFlow();
				this.#colorPinnedRows();
				this.#nameRowActions();
			});
			this.#subscribe('Grid::updated', this.#onRowsRedrawn.bind(this));
		}

		// Grid events are emitted without an address and arrive from every grid of the page, so each handler
		// checks the grid id first.
		#subscribeToShellReads() {
			this.#subscribe(FilterEvent.readInitiated, this.#onShellReadInitiated.bind(this));
			this.#subscribe('Grid::beforeRequest', this.#onGridBeforeRequest.bind(this));
			this.#subscribe('Grid::disabled', this.#onGridDisabled.bind(this));
			this.#subscribe('Grid::enabled', this.#onGridEnabled.bind(this));
			this.#subscribe('Grid::updated', this.#onShellGridUpdated.bind(this));
			this.#subscribe('onAjaxFailure', this.#onAjaxFailure.bind(this));
		}
		#onShellReadInitiated(event) {
			const {
				gridId,
				findInitiator
			} = event.getData();
			if (gridId !== this.#params.gridId) {
				return;
			}
			if (this.#shellRead === null) {
				this.#shellRead = {
					findInitiator,
					isRequested: false,
					isFadedAfterRequest: false,
					isLoadingAnnounced: false
				};
				return;
			}

			// An action taken while the read is on its way joins the read, and the read ends with the outcome of the
			// last action. A chip reports itself once more after its filter applies, and a chip whose filter does not
			// run reports itself without a fade: neither starts an action.
			if (this.#shellRead.isRequested && this.#shellRead.isFadedAfterRequest) {
				this.#shellRead.findInitiator = findInitiator;
				this.#shellRead.isRequested = false;
			}
		}

		// The filter, its search and the counter chips reload the table with the filter flag; a row request or
		// a Pull reread of the same grid goes without it.
		#onGridBeforeRequest(event) {
			const {
				gridId,
				data
			} = this.#getEventArguments(event)[1] ?? {};
			if (gridId !== this.#params.gridId || data?.apply_filter !== 'Y') {
				return;
			}
			this.#pendingFilterRequests += 1;
			if (this.#shellRead !== null) {
				this.#shellRead.isRequested = true;
				this.#shellRead.isFadedAfterRequest = false;
			}
		}
		#onGridDisabled(event) {
			if (!this.#isOwnGridEvent(event)) {
				return;
			}
			this.#hideLoadError();
			this.#setShellBusy(true);
			if (this.#shellRead === null) {
				return;
			}
			if (this.#shellRead.isRequested) {
				this.#shellRead.isFadedAfterRequest = true;
			}
			if (!this.#shellRead.isLoadingAnnounced) {
				this.#shellRead.isLoadingAnnounced = true;
				this.#announce({
					type: 'loading'
				});
			}
		}

		// An answer of a table read removes the fade and a row request leaves it alone, so a removal settles one filter
		// request; the answer of the first of two filter requests in a row removes it while the second is on its way.
		// A removal that settles no filter request drops an initiator that no request followed.
		#onGridEnabled(event) {
			if (!this.#isOwnGridEvent(event)) {
				return;
			}
			this.#setShellBusy(false);
			if (this.#pendingFilterRequests > 0) {
				this.#pendingFilterRequests -= 1;
			} else if (this.#shellRead !== null && !this.#shellRead.isRequested) {
				this.#shellRead = null;
			}
		}

		// A read of the table removes its fade before it reports the update. A row request reports the same update
		// without touching the fade, so an update that finds the table still faded belongs to another request.
		// The read ends with the update that finds no filter request of it on its way.
		#onShellGridUpdated(event) {
			if (!this.#isOwnGridEvent(event) || this.#isShellBusy() || this.#pendingFilterRequests > 0 || this.#shellRead?.isRequested !== true) {
				return;
			}
			const read = this.#shellRead;
			this.#shellRead = null;
			this.#applyShellFocus(this.#getShellFocusTarget(read));
			const outcome = this.#resolveShellOutcome();
			if (outcome !== null) {
				this.#announce(outcome);
			}
		}

		// The frame reports no outcome of a failed read and keeps its fade, so the failure is taken from the transport.
		// A failure outside a read of ours, such as a row request, is left to its owner, and a failure while the read
		// waits for another filter request is left to that request.
		#onAjaxFailure(event) {
			const config = this.#getEventArguments(event)[2];
			if (!this.#isOwnGridRequest(config) || this.#isRowRequest(config) || this.#rowUpdates.ownConfigs.has(config)) {
				return;
			}

			// A filter request may fail after the answer of an earlier one has already removed the fade.
			const isFilterRequest = this.#isFilterRequest(config);
			if (!isFilterRequest && !this.#isShellBusy()) {
				return;
			}
			const otherFilterRequests = this.#pendingFilterRequests - (isFilterRequest ? 1 : 0);
			if (otherFilterRequests > 0 || isFilterRequest && this.#shellRead?.isRequested === false) {
				this.#pendingFilterRequests = Math.max(otherFilterRequests, 0);
				return;
			}
			const read = this.#shellRead;
			this.#shellRead = null;

			// The message lives inside the region: a text filled while the region is busy is not spoken by some readers.
			// Removing the fade also settles the failed filter request.
			this.#setShellBusy(false);
			this.#grid.tableUnfade();
			if (read?.isRequested === true) {
				this.#applyShellFocus(this.#getShellFocusTarget(read));
			}
			this.#showLoadError();
		}

		// Every request of the frame for the grid redraws what an answer of ours would. From its Grid::beforeRequest to
		// its confirmed end no request of ours goes, and the one already on its way becomes obsolete. Only the transport
		// confirms the end: the success finish or the failure of that very request. A request the transport got no answer
		// to, status 0, ends the same way: BX.ajax has closed it by then and nothing of it comes later. An end only
		// releases the barrier and is no outcome of a request of ours. A request whose end never comes keeps the barrier
		// until the page is left.
		#subscribeToForeignRequests() {
			this.#subscribe('Grid::beforeRequest', this.#onForeignRequestStart.bind(this));
			this.#subscribe('onAjaxSuccess', this.#onForeignRequestAnswer.bind(this));
			this.#subscribe('onAjaxSuccessFinish', this.#onForeignRequestFinish.bind(this));
			this.#subscribe('onAjaxFailure', this.#onForeignRequestFailure.bind(this));
		}
		#onForeignRequestStart(event) {
			const updates = this.#rowUpdates;
			const eventArgs = this.#getEventArguments(event)[1];
			if (updates.isStartingOwnRequest || !main_core.Type.isObject(eventArgs) || eventArgs.gridId !== this.#params.gridId) {
				return;
			}
			const request = {
				config: null
			};
			updates.foreignRequests.push(request);
			updates.viewEpoch += 1;

			// Data.request reads the cancel once every handler of the event has run.
			queueMicrotask(() => {
				if (eventArgs.cancelRequest === true) {
					this.#settleForeignRequest(request);
				}
			});
		}

		// The transport reports the answer before the success finish, so the config is tied to its record here: the finish
		// comes later and ends that very record.
		#onForeignRequestAnswer(event) {
			const config = this.#getEventArguments(event)[1];
			const request = this.#findForeignRequest(config, true);
			if (request !== null) {
				request.config = config;
			}
		}
		#onForeignRequestFinish(event) {
			const config = this.#getEventArguments(event)[0];
			const request = this.#findForeignRequest(config, false);
			if (request !== null) {
				this.#rowUpdates.settledConfigs.add(config);
				this.#settleForeignRequest(request);
			}
		}
		#onForeignRequestFailure(event) {
			const config = this.#getEventArguments(event)[2];
			const request = this.#findForeignRequest(config, true);
			if (request !== null) {
				this.#rowUpdates.settledConfigs.add(config);
				this.#settleForeignRequest(request);
			}
		}

		// A record is found by the config the transport reported for it; an answer or a failure without one takes the
		// earliest record still waiting for its config. Requests of ours, of other grids, and an end reported once
		// already, find nothing.
		#findForeignRequest(config, canTakeWaiting) {
			const updates = this.#rowUpdates;
			if (!this.#isOwnGridRequest(config) || updates.ownConfigs.has(config) || updates.settledConfigs.has(config)) {
				return null;
			}
			const bound = updates.foreignRequests.find(request => request.config === config);
			if (bound !== undefined) {
				return bound;
			}
			return (canTakeWaiting ? updates.foreignRequests.find(request => request.config === null) : null) ?? null;
		}
		#settleForeignRequest(request) {
			const updates = this.#rowUpdates;
			const index = updates.foreignRequests.indexOf(request);
			if (index === -1) {
				return;
			}
			updates.foreignRequests.splice(index, 1);

			// The transport reports the end from inside the handlers of the frame: ours go after them.
			queueMicrotask(() => {
				if (updates.foreignRequests.length > 0) {
					return;
				}
				const binding = this.#getLiveBinding();
				if (updates.isUnfadeOwed && !updates.isFadeHeld) {
					binding.#unfadeOwnRead();
				}
				updates.isUnfadeOwed = false;
				binding.#startNextRowOperation();
			});
		}

		// The failure event carries only the request config: the frame puts the grid id into the address and
		// the id of its instance into a header.
		#isOwnGridRequest(config) {
			if (!main_core.Type.isObject(config) || !main_core.Type.isStringFilled(config.url)) {
				return false;
			}
			const instanceId = (main_core.Type.isArray(config.headers) ? config.headers : []).find(header => header?.name === 'X-Ajax-Grid-UID')?.value;
			return new main_core.Uri(config.url).getQueryParam('grid_id') === this.#params.gridId && instanceId === this.#grid.getAjaxId();
		}

		// Row.update and Row.remove of the frame send the row id with an action and leave the table unfaded.
		#isRowRequest(config) {
			const {
				data
			} = config;
			return data instanceof FormData && data.has('id') && data.has('action');
		}

		// BX.Grid.Data.request repeats the filter flag of the request in the address.
		#isFilterRequest(config) {
			return new main_core.Uri(config.url).getQueryParam('apply_filter') === 'Y';
		}

		// The same alert the other components of the module show a failure with; the host node keeps the role and
		// stays in the tree. The phrase goes in as a text node, so a message is never taken for markup, and the
		// whole alert is appended in one go: the node holds either nothing or a complete message.
		#showLoadError() {
			if (main_core.Type.isElementNode(this.#loadErrorNode) && this.#loadErrorNode.textContent === '') {
				const message = main_core.Tag.render`<span class="ui-alert-message"></span>`;
				message.textContent = main_core.Loc.getMessage('TASKS_FLOW_LIST_LOAD_ERROR');
				main_core.Dom.append(main_core.Tag.render`<div class="ui-alert ui-alert-danger">${message}</div>`, this.#loadErrorNode);
			}
		}
		#hideLoadError() {
			if (main_core.Type.isElementNode(this.#loadErrorNode) && this.#loadErrorNode.textContent !== '') {
				main_core.Dom.clean(this.#loadErrorNode);
			}
		}
		#isOwnGridEvent(event) {
			const grid = this.#getEventArguments(event)[0];
			return main_core.Type.isFunction(grid?.getId) && grid.getId() === this.#params.gridId;
		}

		// BX.onCustomEvent hands the arguments over as compat data, EventEmitter.emit with an array only as data;
		// an event with neither carries nothing to select a grid by.
		#getEventArguments(event) {
			const args = event.getCompatData() ?? event.getData();
			return main_core.Type.isArrayLike(args) ? args : [];
		}
		#setShellBusy(isBusy) {
			main_core.Dom.attr(this.#shellRegion, 'aria-busy', isBusy ? 'true' : null);
		}
		#isShellBusy() {
			return this.#shellRegion?.getAttribute('aria-busy') === 'true';
		}
		#getShellFocusTarget(read) {
			const initiator = read.findInitiator();
			return initiator?.isConnected ? initiator : this.#shellRegion;
		}
		#applyShellFocus(target) {
			if (!target || !this.#isFocusLost(document.activeElement)) {
				return;
			}
			target.focus();
			if (document.activeElement !== target) {
				this.#shellRegion?.focus();
			}
		}

		// Focus that stayed on a live control, including the filter search field the foreign filter moves it to,
		// is left alone: only a focus that fell to the document or to the page container is taken back.
		#isFocusLost(active) {
			return !main_core.Type.isElementNode(active) || active === document.body || active === document.documentElement || !active.isConnected || active.matches('[data-focus-root], main');
		}

		// An empty result is announced by the stub branch the server drew: only the server knows an extranet user and
		// a page beyond the new range.
		#resolveShellOutcome() {
			const stub = this.#grid.getContainer().querySelector('.tasks-flow__list-stub');
			if (!main_core.Type.isElementNode(stub)) {
				return {
					type: 'filterApplied',
					count: this.#getDrawnFlowCount()
				};
			}
			const branch = stub.dataset.branch;
			if (!EMPTY_OUTCOME_TYPES.has(branch)) {
				this.#consoleError('announcement', new Error(`unknown stub branch "${branch}"`));
				return null;
			}
			return {
				type: branch
			};
		}
		#getDrawnFlowCount() {
			const totalCounter = this.#grid.getCounterTotal()?.querySelector('.main-grid-panel-content-text');
			if (main_core.Type.isElementNode(totalCounter)) {
				return main_core.Text.toInteger(totalCounter.textContent);
			}
			return this.#grid.getRows().getBodyChild().length;
		}
		#announce(outcome) {
			try {
				ui_a11y.LiveAnnouncer.announce(Grid.composeAnnouncement(outcome), 'polite');
			} catch (error) {
				this.#consoleError('announcement', error);
			}
		}
		#onBeforePull(event) {
			const {
				pullData: {
					command,
					params
				}
			} = event.data;
			if (this.#instantPullHandlers[command]) {
				const flowId = this.#recognizeFlowId(params);
				this.#instantPullHandlers[command].apply(this, [params, flowId]);
			}
		}
		#onPull(event) {
			const {
				pullData: {
					command,
					params
				},
				promises
			} = event.data;
			if (Object.keys(this.#delayedPullFlowHandlers).includes(command)) {
				const flowId = this.#recognizeFlowId(params);
				if (flowId) {
					promises.push(Promise.resolve({
						data: {
							id: flowId,
							action: command,
							actionParams: params
						}
					}));
				}
			}
			if (Object.keys(this.#delayedPullTasksHandlers).includes(command)) {
				const taskId = this.#recognizeTaskId(params);
				if (taskId) {
					promises.push(Promise.resolve({
						data: {
							id: taskId,
							action: command,
							actionParams: params
						}
					}));
				}
			}
		}
		#onBeforeQueueExecute(items) {
			return Promise.resolve();
		}
		async #onQueueExecute(items) {
			const flowItems = this.#identifyFlowItems(items);
			const taskItems = this.#identifyTaskItems(items);
			if (taskItems.length === 0) {
				await this.#executeQueueAnimation(flowItems);
				return this.#executeQueue(flowItems, this.#delayedPullFlowHandlers);
			}
			let mapIds = await this.#getMapIds(this.#getEntityIds(taskItems));
			const taskRemoveItem = this.#findTaskRemoveAction(taskItems);
			if (taskRemoveItem) {
				mapIds = this.#addTaskRemoveItemToMap(taskRemoveItem, mapIds);
			}
			const convertedTaskItems = this.#convertTaskItems(taskItems, mapIds);
			const taskAddItem = this.#findTaskAddAction(convertedTaskItems);
			if (taskAddItem && this.#isCurrentUserCreatorOfTheTask(taskAddItem)) {
				const {
					data: {
						id
					}
				} = taskAddItem;
				this.#rowIdForMyTasksAhaMoment = id;
			}
			const allItems = [...flowItems, ...convertedTaskItems];
			await this.#executeQueueAnimation(allItems);
			return this.#executeQueue(this.#uniqueItems(allItems), {
				...this.#delayedPullFlowHandlers,
				...this.#delayedPullTasksHandlers
			});
		}
		async #executeQueueAnimation(items) {
			const processItemAnimation = async () => {
				for (const item of items) {
					// eslint-disable-next-line no-await-in-loop
					await this.#processItemAnimation(item);
				}
			};
			await processItemAnimation();
			return Promise.resolve();
		}

		// A failed motion does not stop the queue: the read of the row that follows draws the row anyway.
		async #processItemAnimation(item) {
			const {
				data: {
					action,
					actionParams,
					id
				}
			} = item;
			if (action !== 'flow_update' || !('activity' in actionParams) || !this.#isRowExist(id)) {
				return;
			}
			try {
				if (this.#isFirstPage() && !this.#isFirstRow(id)) {
					await this.#moveRowToFirstPosition(id);
				}
				await new QueueAnimation(this.#grid, actionParams).start();
			} catch {
				// The row is read again right after the motion.
			}
		}

		// A failure rejects, so the batch of the queue ends instead of waiting forever; the queue manager decides
		// whether the batch is tried again.
		#getMapIds(taskIds) {
			return main_core.ajax.runComponentAction('bitrix:tasks.flow.list', 'getMapIds', {
				mode: 'class',
				data: {
					taskIds
				}
			}).then(response => main_core.Type.isArray(response.data) ? {} : response.data).catch(error => {
				this.#consoleError('getMapIds', error);
				throw error;
			});
		}
		#onReload(event) {}

		// The batch ends once every request it started has its outcome: the next batch reads the rows this one drew.
		#executeQueue(items, handlers) {
			const operations = items.map(item => {
				const {
					data: {
						action,
						actionParams,
						id
					}
				} = item;
				return handlers[action]?.apply(this, [actionParams, id]);
			});
			return Promise.all(operations).then(() => {});
		}
		#commentReadAll() {
			return this.#reload();
		}
		#onFlowAdd(data, flowId) {
			if (this.#isRowExist(flowId)) {
				return null;
			}
			if (this.#isFirstPage()) {
				this.#addedFlowId = flowId;
				return this.#reload();
			}
			return null;
		}
		#onFlowUpdate(data, flowId) {
			if (!this.#isRowExist(flowId)) {
				return null;
			}
			return this.#updateRow(flowId, 'update');
		}
		#onFlowPinned(data, flowId) {
			if (!this.#isRowExist(flowId)) {
				return null;
			}
			return this.#updateRow(flowId);
		}
		#onFlowDelete(data, flowId) {
			if (!this.#isRowExist(flowId)) {
				return null;
			}
			return this.#removeRow(flowId);
		}
		#afterRowUpdated(id, data, grid, response) {
			if (this.#rowIdForMyTasksAhaMoment) {
				if (this.#clueMyTasks && this.#clueMyTasks.isShown()) {
					const bindElement = this.#getBindElementForAhaOnCell(this.#rowIdForMyTasksAhaMoment, 'MY_TASKS', '.tasks-flow__list-my-tasks span');
					if (bindElement) {
						this.#clueMyTasks.adjustPosition(bindElement);
					} else {
						this.#clueMyTasks.close();
					}
				}
				if (this.#params.isAhaShownOnMyTasksColumn === false && this.#clueMyTasks === null) {
					this.#showAhaOnMyTasksColumn(this.#rowIdForMyTasksAhaMoment);
				}
			}
		}
		#recognizeFlowId(pullData) {
			if ('FLOW_ID' in pullData) {
				return parseInt(pullData.FLOW_ID, 10);
			}
			return 0;
		}
		#recognizeTaskId(pullData) {
			if ('TASK_ID' in pullData) {
				return parseInt(pullData.TASK_ID, 10);
			}
			if ('taskId' in pullData) {
				return parseInt(pullData.taskId, 10);
			}
			if ('entityXmlId' in pullData && pullData.entityXmlId.indexOf('TASK_') === 0) {
				return parseInt(pullData.entityXmlId.slice(5), 10);
			}
			return 0;
		}
		#getEntityIds(pullItems) {
			const entityIds = [];
			pullItems.forEach(item => {
				const {
					data: {
						id
					}
				} = item;
				entityIds.push(id);
			});
			return entityIds;
		}
		#identifyFlowItems(pullItems) {
			return pullItems.filter(item => {
				const {
					data: {
						action
					}
				} = item;
				return Object.keys(this.#delayedPullFlowHandlers).includes(action);
			});
		}
		#identifyTaskItems(pullItems) {
			return pullItems.filter(item => {
				const {
					data: {
						action
					}
				} = item;
				return Object.keys(this.#delayedPullTasksHandlers).includes(action);
			});
		}
		#convertTaskItems(pullItems, mapIds) {
			const tasksItems = [];

			// Replace the task id with the flow id.
			pullItems.forEach(item => {
				const {
					data: {
						id
					}
				} = item;
				if (id in mapIds) {
					// eslint-disable-next-line no-param-reassign,unicorn/consistent-destructuring
					item.data.id = mapIds[id];
					tasksItems.push(item);
				}
			});
			return tasksItems;
		}
		#uniqueItems(items) {
			const uniqueItems = items.reduce((accumulator, currentItem) => {
				if (!accumulator[currentItem.data.id]) {
					accumulator[currentItem.data.id] = currentItem;
				}
				return accumulator;
			}, {});
			return Object.values(uniqueItems);
		}
		#findTaskAddAction(pullItems) {
			return pullItems.find(item => item.data.action === 'task_add');
		}
		#findTaskRemoveAction(pullItems) {
			return pullItems.find(item => item.data.action === 'task_remove');
		}
		#addTaskRemoveItemToMap(pullItem, mapIds) {
			// eslint-disable-next-line no-param-reassign
			mapIds[pullItem.data.id] = pullItem.data.actionParams?.FLOW_ID;
			return mapIds;
		}
		#isCurrentUserCreatorOfTheTask(pullItem) {
			const createdBy = pullItem.data.actionParams?.AFTER?.CREATED_BY;
			return parseInt(createdBy, 10) === parseInt(this.#params.currentUserId, 10);
		}
		#showAhaOnMyTasksColumn(rowId) {
			const bindElement = this.#getBindElementForAhaOnCell(rowId, 'MY_TASKS', '.tasks-flow__list-my-tasks span');
			if (bindElement) {
				this.#clueMyTasks = new tasks_clue.Clue({
					id: `my_tasks_${this.#params.currentUserId}`,
					autoSave: true
				});
				this.#clueMyTasks.show(tasks_clue.Clue.SPOT.MY_TASKS, bindElement);
				this.#params.isAhaShownOnMyTasksColumn = true;
			}
		}
		#showAhaCopilotAdvice() {
			if (this.#params.isAhaShownCopilotAdvice) {
				return;
			}
			const firstRow = this.#grid.getRows().getBodyChild()[0];
			if (!firstRow) {
				return;
			}
			const bindElement = this.#getBindElementForAhaOnCell(firstRow.getId(), 'EFFICIENCY', '.tasks-flow__efficiency-copilot-icon-wrapper');
			if (bindElement) {
				this.#clueCopilotAdvice = new tasks_clue.Clue({
					id: 'flow_copilot_advice',
					autoSave: true
				});
				this.#clueCopilotAdvice.show(tasks_clue.Clue.SPOT.FLOW_COPILOT_ADVICE, bindElement);
				this.#params.isAhaShownCopilotAdvice = true;
			}
		}
		#getBindElementForAhaOnCell(rowId, columnId, selector) {
			return this.#getCell(rowId, columnId)?.querySelector(selector);
		}
		#consoleError(action, error) {
			// eslint-disable-next-line no-console
			console.error(`BX.Tasks.Flow.Grid: ${action} error`, error);
		}
		#clearAnalyticsParams() {
			const uri = new main_core.Uri(window.location.href);
			const section = uri.getQueryParam('ta_sec');
			if (section) {
				uri.removeQueryParam('ta_cat', 'ta_sec', 'ta_sub', 'ta_el', 'p1', 'p2', 'p3', 'p4', 'p5');
				window.history.replaceState(null, null, uri.toString());
			}
		}
		#activateHint() {
			BX.UI.Hint.init(this.#grid.getContainer());
		}
		#highlightAddedFlow() {
			if (this.#addedFlowId !== null && this.#isRowExist(this.#addedFlowId)) {
				this.#highlightRow(this.#addedFlowId);
				this.#addedFlowId = null;
			}
		}
		#showFlowCreationWizard() {
			const uri = new main_core.Uri(window.location.href);
			const demoFlowId = uri.getQueryParam('demo_flow');
			if (demoFlowId) {
				uri.removeQueryParam('demo_flow');
				window.history.replaceState(null, null, uri.toString());
				tasks_flow_editForm.EditForm.createInstance({
					flowId: demoFlowId,
					demoFlow: 'Y',
					isFeatureTrialable: this.#params.isFeatureTrialable
				});
			}
			const createFlow = uri.getQueryParam('create_flow');
			if (createFlow) {
				uri.removeQueryParam('create_flow');
				window.history.replaceState(null, null, uri.toString());
				tasks_flow_editForm.EditForm.createInstance({
					guideFlow: 'Y',
					isFeatureTrialable: this.#params.isFeatureTrialable
				});
			}
		}
		#colorPinnedRows() {
			const rows = this.#grid.getRows().getRows();
			rows.forEach(row => {
				const node = row.getNode();
				if (this.#isPinned(node)) {
					main_core.Dom.addClass(node, 'tasks-flow_list_row_pinned');
				} else {
					main_core.Dom.removeClass(node, 'tasks-flow_list_row_pinned');
				}
			});
		}

		// main.ui.grid names the actions button of a row after the title of its default action. A flow row has none, so
		// the button would be read by the id of the row; it is named after its flow on every draw instead.
		#nameRowActions() {
			if (!main_core.Loc.hasMessage(ROW_ACTIONS_PHRASE)) {
				return;
			}
			const buttonClass = this.#grid.settings.get('classRowActionButton');
			this.#grid.getRows().getBodyChild().forEach(row => {
				const button = row.getNode().querySelector(`.${buttonClass}`);
				const flowName = this.#readFlowName(row);
				if (!main_core.Type.isElementNode(button) || flowName === '') {
					return;
				}
				const label = main_core.Loc.getMessage(ROW_ACTIONS_PHRASE, {
					[FLOW_PLACEHOLDER]: flowName
				});
				if (button.getAttribute('aria-label') !== label) {
					main_core.Dom.attr(button, 'aria-label', label);
				}
			});
		}
		#isPinned(node) {
			return main_core.Type.isDomNode(node.querySelector('.main-grid-cell-content-action-pin.main-grid-cell-content-action-active'));
		}
	}

	class BIAnalytics {
		#id;
		#flowId;
		#dashboards;
		#target;
		constructor(data) {
			this.#dashboards = Object.values(data.dashboards);
			this.#target = data.target;
			this.#flowId = Number(data.flowId);
			this.#id = `tasks-flow-bi-analytics-menu_${this.#flowId}`;
		}
		static create(data) {
			return new BIAnalytics(data);
		}
		openMenu() {
			const popupMenu = main_popup.MenuManager.create({
				id: this.#id,
				bindElement: this.#target,
				items: this.#getMenuItems(),
				cacheable: false
			});
			popupMenu.show();
		}
		openFirstDashboard() {
			const dashboard = this.#dashboards[0];
			if (dashboard) {
				this.#openDashboard(dashboard);
			}
		}
		#getMenuItems() {
			const menuItems = [];
			this.#dashboards.forEach(dashboard => {
				menuItems.push({
					tabId: dashboard.id,
					text: dashboard.title,
					onclick: () => {
						this.#openDashboard(dashboard);
					}
				});
			});
			return menuItems;
		}
		#openDashboard(dashboard) {
			if (dashboard.isLocked) {
				this.#showTariffSlider();
			} else if (!dashboard.isAvailableWithoutMarketSub) {
				this.#openMarketInfoHelper();
			} else {
				window.open(dashboard.url, '_blank');
			}
		}
		#showTariffSlider() {
			if (top.BX && top.BX.UI && top.BX.UI.InfoHelper) {
				top.BX.UI.InfoHelper.show('limit_crm_BI_constructor');
			}
		}
		#openMarketInfoHelper() {
			new ui_infoHelper.FeaturePromoter({
				code: 'limit_benefit_market_active'
			}).show();
		}
	}

	const CopilotAdviceErrorTypes = Object.freeze({
		NotEnoughTasks: 'notEnoughTasks',
		UnexpectedError: 'unexpectedError',
		AdviceFetching: 'adviceFetching',
		RateLimit: 'rateLimit'
	});
	class CopilotAdviceErrorPopup {
		static show(bindElement, errorType = null) {
			const messages = this.getMessagesByErrorType(errorType);
			const {
				root: popupContent,
				exampleLink
			} = main_core.Tag.render`
			<div class="tasks-flow__copilot-advice-error-popup">
				<div class="tasks-flow__copilot-advice-error-popup-title">
					<span class="tasks-flow__copilot-advice-error-popup-icon ui-icon-set --copilot-ai"/>
					<span class="tasks-flow__copilot-advice-error-popup-title-text">
						${main_core.Loc.getMessage(messages.titleCode, {
			'#COPILOT_NAME#': tasks_flow_copilotAdvice.CopilotAdvice.getCopilotName()
		})}
					</span>
				</div>
				<div class="tasks-flow__copilot-advice-error-popup-description">
					${main_core.Loc.getMessage(messages.descriptionCode, {
			'#COPILOT_NAME#': tasks_flow_copilotAdvice.CopilotAdvice.getCopilotName()
		})}
				</div>
				<div class="tasks-flow__copilot-advice-error-popup-example">
					<span class="tasks-flow__copilot-advice-error-popup-example-text" ref="exampleLink">
						${main_core.Loc.getMessage('TASKS_FLOW_LIST_COPILOT_NOT_ENOUGH_TASKS_POPUP_SHOW_EXAMPLE')}
					</span>
				</div>
			</div>
		`;
			const popup = new main_popup.Popup({
				bindElement,
				content: popupContent,
				cacheable: false,
				autoHide: true,
				minWidth: 270,
				width: 270,
				padding: 12,
				angle: {
					position: 'top',
					offset: 30
				}
			});
			main_core.Event.bind(exampleLink, 'click', () => {
				tasks_flow_copilotAdvice.CopilotAdvice.showExample();
				popup?.close();
			});
			popup.show();
		}
		static getMessagesByErrorType(errorType = null) {
			let titleCode = '';
			let descriptionCode = '';
			switch (errorType) {
				case CopilotAdviceErrorTypes.UnexpectedError:
					{
						titleCode = 'TASKS_FLOW_LIST_COPILOT_UNEXPECTED_ERROR_POPUP_TITLE';
						descriptionCode = 'TASKS_FLOW_LIST_COPILOT_UNEXPECTED_ERROR_POPUP_DESCRIPTION_MSGVER_1';
						break;
					}
				case CopilotAdviceErrorTypes.AdviceFetching:
					{
						titleCode = 'TASKS_FLOW_LIST_COPILOT_ADVICE_FETCHING_POPUP_TITLE_MSGVER_1';
						descriptionCode = 'TASKS_FLOW_LIST_COPILOT_ADVICE_FETCHING_POPUP_DESCRIPTION';
						break;
					}
				case CopilotAdviceErrorTypes.RateLimit:
					{
						titleCode = 'TASKS_FLOW_LIST_COPILOT_RATE_LIMIT_POPUP_TITLE_MSGVER_1';
						descriptionCode = 'TASKS_FLOW_LIST_COPILOT_RATE_LIMIT_POPUP_DESCRIPTION';
						break;
					}
				case CopilotAdviceErrorTypes.NotEnoughTasks:
				default:
					{
						titleCode = 'TASKS_FLOW_LIST_COPILOT_NOT_ENOUGH_TASKS_POPUP_TITLE_MSGVER_1';
						descriptionCode = 'TASKS_FLOW_LIST_COPILOT_NOT_ENOUGH_TASKS_POPUP_DESCRIPTION_MSGVER_1';
						break;
					}
			}
			return {
				titleCode,
				descriptionCode
			};
		}
	}

	exports.BIAnalytics = BIAnalytics;
	exports.CopilotAdviceErrorPopup = CopilotAdviceErrorPopup;
	exports.CopilotAdviceErrorTypes = CopilotAdviceErrorTypes;
	exports.Filter = Filter;
	exports.Grid = Grid;

})(this.BX.Tasks.Flow = this.BX.Tasks.Flow || {}, BX, BX.Event, BX.Tasks.Flow, BX.UI.Dialogs, BX.UI, BX.Pull, BX.Tasks.Flow, BX.Tasks.Flow, BX.Tasks, BX.UI.Manual, BX.UI.Notification, BX.UI.Accessibility, BX.Main, BX.Tasks.Flow);
//# sourceMappingURL=script.js.map
