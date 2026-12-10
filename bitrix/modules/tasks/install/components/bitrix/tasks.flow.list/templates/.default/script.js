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

	class QueueAnimationHelper {
		#rowId;
		constructor(rowId) {
			this.#rowId = rowId;
		}
		changeAvatarsToEmpty(nodes) {
			const promises = nodes.map(node => {
				return new Promise(resolve => {
					main_core.Dom.addClass(node, '--icon');
					main_core.Event.bindOnce(node, 'transitionend', () => {
						main_core.Dom.style(node, null);
						main_core.Dom.append(this.#renderPersonNode(), node);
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
				return new Promise(resolve => {
					main_core.Dom.removeClass(node, '--hidden');
					main_core.Event.bindOnce(node, 'transitionend', () => {
						resolve();
					});
				});
			});
			return Promise.all(promises);
		}
		async hideAvatars(nodes) {
			const promises = nodes.map(node => {
				return new Promise(resolve => {
					main_core.Dom.addClass(node, '--hidden');
					main_core.Event.bindOnce(node, 'transitionend', () => {
						resolve(node);
					});
				});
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
			return new Promise(resolve => {
				main_core.Event.bindOnce(node, 'animationend', () => {
					main_core.Dom.removeClass(node, ['--blink']);
					resolve();
				});
				main_core.Dom.addClass(node, ['--blink']);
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
			const processStatusAnimation = async newStateOfStatuses => {
				for (const [statusId, state] of newStateOfStatuses) {
					const animationState = animationStates[state.total] || animationStates.default;
					const node = animationInfo.linkToNodes.get(statusId);
					const users = animationInfo.linkToQueueData.get(statusId);

					// eslint-disable-next-line no-await-in-loop
					await animationState.animate(node, users, state, statusId).then(() => {
						this.#animationHelper.changeNodeAttributes(statusId, node, state, state.total === 0);
					});
				}
			};
			await processStatusAnimation(animationInfo.newStateOfStatuses);

			// eslint-disable-next-line no-promise-executor-return
			return new Promise(resolve => setTimeout(resolve, 500));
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
			const addToList = statusId => {
				list.set(statusId, this.#getCell(statusId));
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
			return this.#getRow(this.#rowId).getCellById(columnId);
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

	// One entry per outcome of a shell read; an outcome without an entry cannot be announced.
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
		}
	};
	const EMPTY_OUTCOME_TYPES = new Set(['filterEmpty', 'empty', 'emptyExtranet', 'pageEmpty']);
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
			this.#clearAnalyticsParams();
			this.#activateHint();
			this.#colorPinnedRows();
			this.#showFlowCreationWizard();
			this.#showAhaCopilotAdvice();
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
			return main_core.Loc.getMessage(code, replacements?.(outcome) ?? null);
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
		showFlowLimit() {
			ui_infoHelper.FeaturePromotersRegistry.getPromoter({
				code: this.#params.flowLimitCode
			}).show();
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
		#reload() {
			this.#grid.reload(this.#params.currentUrl);
		}
		#updateRow(flowId, action) {
			this.#grid.updateRow(flowId, {
				action,
				currentPage: this.#grid.getCurrentPage()
			}, this.#params.currentUrl, this.#afterRowUpdated.bind(this));
		}
		#removeRow(rowId) {
			this.#grid.removeRow(rowId);
		}
		#moveRowToFirstPosition(rowId) {
			return new Promise(resolve => {
				const inputRow = this.#getRowById(rowId);
				const firstRow = this.#isPinned(inputRow.getNode()) ? this.#getFirstPinnedRow() : this.#getFirstUnpinnedRow();

				// eslint-disable-next-line @bitrix24/bitrix24-rules/no-native-dom-methods
				this.#grid.getRows().insertBefore(rowId, firstRow.getId());

				// eslint-disable-next-line promise/catch-or-return
				this.#highlightRow(rowId).then(() => {
					resolve();
				});
			});
		}
		#highlightRow(rowId) {
			return new Promise(resolve => {
				const rowNode = this.#getRowById(rowId).getNode();
				main_core.Event.bindOnce(rowNode, 'animationend', () => {
					resolve();
					main_core.Dom.removeClass(rowNode, 'tasks-flow__list-flow-highlighted');
				});
				main_core.Dom.addClass(rowNode, 'tasks-flow__list-flow-highlighted');
			});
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
		// is moved once, however many times the page built its bindings.
		#takePlaceOfPreviousBinding() {
			Grid.#bindings.get(this.#params.gridId)?.#unsubscribeFromEvents();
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
			});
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
			if (!this.#isOwnGridRequest(config) || this.#isRowRequest(config)) {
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
		#processItemAnimation(item) {
			const {
				data: {
					action,
					actionParams,
					id
				}
			} = item;
			return new Promise((resolve, reject) => {
				if (action === 'flow_update' && 'activity' in actionParams && this.#isRowExist(id)) {
					if (this.#isFirstPage() && !this.#isFirstRow(id)) {
						// eslint-disable-next-line promise/catch-or-return
						this.#moveRowToFirstPosition(id).then(() => {
							new QueueAnimation(this.#grid, actionParams).start().then(() => resolve()).catch(() => resolve());
						});
					} else {
						new QueueAnimation(this.#grid, actionParams).start().then(() => resolve()).catch(() => resolve());
					}
				} else {
					resolve();
				}
			});
		}
		#getMapIds(taskIds) {
			return new Promise(resolve => {
				// eslint-disable-next-line promise/catch-or-return
				main_core.ajax.runComponentAction('bitrix:tasks.flow.list', 'getMapIds', {
					mode: 'class',
					data: {
						taskIds
					}
				}).then(response => {
					resolve(main_core.Type.isArray(response.data) ? {} : response.data);
				}).catch(error => {
					this.#consoleError('getMapIds', error);
				});
			});
		}
		#onReload(event) {}
		#executeQueue(items, handlers) {
			return new Promise((resolve, reject) => {
				items.forEach(item => {
					const {
						data: {
							action,
							actionParams,
							id
						}
					} = item;
					if (handlers[action]) {
						handlers[action].apply(this, [actionParams, id]);
					}
				});
				resolve();
			});
		}
		#commentReadAll() {
			this.#reload();
		}
		#onFlowAdd(data, flowId) {
			if (this.#isRowExist(flowId)) {
				return;
			}
			if (this.#isFirstPage()) {
				this.#addedFlowId = flowId;
				this.#reload();
			}
		}
		#onFlowUpdate(data, flowId) {
			if (!this.#isRowExist(flowId)) {
				return;
			}
			this.#updateRow(flowId, 'update');
		}
		#onFlowPinned(data, flowId) {
			if (!this.#isRowExist(flowId)) {
				return;
			}
			this.#updateRow(flowId);
		}
		#onFlowDelete(data, flowId) {
			if (!this.#isRowExist(flowId)) {
				return;
			}
			this.#removeRow(flowId);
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
