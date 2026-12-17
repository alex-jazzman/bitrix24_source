/* eslint-disable */
this.BX = this.BX || {};
this.BX.Tasks = this.BX.Tasks || {};
(function (exports, main_core, main_popup, ui_a11y, tasks_sidePanelIntegration) {
	'use strict';

	const PAGE_SIZE = 10;

	/**
	 * State of one show() call: its popup, request cursor and the right to return focus.
	 */
	class Generation {
		popup = null;
		layout = null;
		handlers = null;
		page = 1;
		count = 0;
		pending = false;
		ended = false;
		failed = false;
		active = true;
		finished = false;
		focusInside = false;
		constructor(key, bindElement, context) {
			this.key = key;
			this.bindElement = bindElement;
			this.context = context;
		}
		attach(layout, handlers) {
			this.layout = layout;
			this.handlers = handlers;
		}
		setPopup(popup) {
			this.popup = popup;
		}
		canLoad() {
			return this.active && !this.pending && !this.ended;
		}
		startRequest() {
			this.pending = true;
		}
		commitPage(size) {
			this.pending = false;
			this.failed = false;
			this.count += size;
			this.ended = size < PAGE_SIZE;
			if (!this.ended) {
				this.page++;
			}
		}
		failRequest() {
			this.pending = false;
			this.failed = true;
		}
		rememberFocus(inside) {
			this.focusInside = inside;
		}
		deactivate() {
			if (!this.active) {
				return null;
			}
			const handlers = this.handlers;
			this.active = false;
			this.pending = false;
			this.handlers = null;
			return handlers;
		}
		markFinished() {
			if (this.finished) {
				return false;
			}
			this.finished = true;
			return true;
		}
	}

	class Member {
		#id;
		#name;
		#avatar;
		#pathToProfile;
		constructor(data) {
			this.#id = parseInt(data.id, 10);
			this.#name = data.name;
			this.#avatar = data.avatar;
			this.#pathToProfile = data.pathToProfile;
		}
		render(roleMessageId = 'TASKS_FLOW_TASK_QUEUE_POPUP_ARIA_RESPONSIBLE') {
			const label = main_core.Loc.getMessage(roleMessageId, {
				'#NAME#': this.#name ?? ''
			});
			return main_core.Tag.render`
			<div class="tasks-flow__task-queue-member" data-id="tasks-flow-task-queue-member-${this.getId()}">
				${this.#renderAvatar(label)}
			</div>
		`;
		}
		#renderAvatar(label) {
			const {
				root,
				photo
			} = main_core.Tag.render`
			<a
				href="${main_core.Text.encode(this.getPathToProfile())}"
				class="tasks-flow__task-queue-member_avatar ui-icon ui-icon-common-user"
				aria-label="${main_core.Text.encode(label)}"
			>
				<i ref="photo" aria-hidden="true"></i>
			</a>
		`;
			if (this.getAvatar()) {
				main_core.Dom.style(photo, 'background-image', `url("${encodeURI(this.getAvatar())}")`);
			}
			return root;
		}
		getId() {
			return this.#id;
		}
		getName() {
			return this.#name;
		}
		getAvatar() {
			return this.#avatar;
		}
		getPathToProfile() {
			return this.#pathToProfile;
		}
	}

	class Line {
		#serial;
		#title;
		#url;
		#creator;
		#responsible;
		#timeInStatus;
		#canRead;
		constructor(lineData) {
			this.#serial = parseInt(lineData.serial, 10);
			this.#creator = new Member(lineData.creator);
			this.#responsible = new Member(lineData.responsible);
			this.#timeInStatus = lineData.timeInStatus.formatted;
			this.#title = lineData.title;
			this.#url = lineData.url;
			this.#canRead = Boolean(lineData.canRead);
		}
		render() {
			const timeInStatus = main_core.Text.encode(this.#timeInStatus);
			return main_core.Tag.render`
			<div class="tasks-flow__task-queue-line-container" role="listitem">
				<div class="tasks-flow__task-queue-line">
					<span class="tasks-flow__task-queue-line_number">${this.#getSerial()}</span>
					${this.#getTitleElement()}
					<span class="tasks-flow__task-queue-line_time" title="${timeInStatus}">${timeInStatus}</span>
				</div>
				<div class="tasks-flow__task-queue-line-avatars">
					<div class="tasks-flow__task-queue-line_avatar">${this.#creator.render('TASKS_FLOW_TASK_QUEUE_POPUP_ARIA_CREATOR')}</div>
					<span class="ui-icon-set --chevron-right tasks-flow__task-queue-line_arrow" aria-hidden="true"></span>
					<div class="tasks-flow__task-queue-line_avatar">${this.#responsible.render('TASKS_FLOW_TASK_QUEUE_POPUP_ARIA_RESPONSIBLE')}</div>
				</div>
			</div>
		`;
		}
		#getTitleElement() {
			const title = main_core.Text.encode(this.#title);
			if (this.#canRead) {
				return main_core.Tag.render`<a class="tasks-flow__task-queue-line_title-access" href="${main_core.Text.encode(this.#url)}">${title}</a>`;
			}
			return main_core.Tag.render`<span class="tasks-flow__task-queue-line_title">${title}</span>`;
		}
		#getSerial() {
			if (this.#serial < 10) {
				return `0${this.#serial}`;
			}
			return String(this.#serial);
		}
	}

	class QueueSidePanelIntegration extends tasks_sidePanelIntegration.SidePanelIntegration {
		#popup;
		#previousLooped = null;
		constructor(popup) {
			super(popup);
			this.#popup = popup;
		}
		freeze() {
			super.freeze();
			const focusTrap = this.#popup.getFocusTrap();
			if (focusTrap && this.#previousLooped === null) {
				this.#previousLooped = focusTrap.isLooped();
				focusTrap.setLooped(false);
			}
		}
		unfreeze() {
			super.unfreeze();
			if (this.#previousLooped !== null) {
				this.#popup.getFocusTrap()?.setLooped(this.#previousLooped);
				this.#previousLooped = null;
			}
		}
	}

	const ENDPOINTS = {
		PENDING: 'Pending',
		AT_WORK: 'Progress',
		COMPLETED: 'Completed'
	};
	const MESSAGE_PREFIX = 'TASKS_FLOW_TASK_QUEUE_POPUP_';
	let headingSerial = 0;
	class TaskQueue {
		static TYPES = {
			PENDING: 'PENDING',
			AT_WORK: 'AT_WORK',
			COMPLETED: 'COMPLETED'
		};
		static #owners = new Map();
		#flowId;
		#type;
		#bindElement;
		#openingContext;
		#shown = false;
		#generation = null;
		constructor(params) {
			if (!Object.prototype.hasOwnProperty.call(TaskQueue.TYPES, params.type)) {
				throw new Error('The specified queue type is incorrect');
			}
			this.#flowId = parseInt(params.flowId, 10);
			this.#type = params.type;
			this.#bindElement = params.bindElement;
			this.#openingContext = params.openingContext;
		}
		static showInstance(params) {
			new this(params).show(params.bindElement, params.openingContext);
		}
		show(bindElement = this.#bindElement, openingContext) {
			let context = null;
			if (arguments.length > 1) {
				context = openingContext;
			} else if (!this.#shown) {
				context = this.#openingContext;
			}
			this.#shown = true;
			const key = `${this.#flowId}${this.#type}`;
			this.#finish(this.#generation, 'transferred');
			const owner = TaskQueue.#owners.get(key);
			if (owner && owner !== this) {
				owner.close('transferred');
			}
			const generation = new Generation(key, bindElement, this.#normalizeContext(context));
			this.#generation = generation;
			TaskQueue.#owners.set(key, this);
			try {
				this.#render(generation);
				const popup = this.#createPopup(generation);
				generation.setPopup(popup);
				popup.setContent(generation.layout.container);
				popup.setBindElement(bindElement);
				popup.show();
			} catch (error) {
				this.#finish(generation, 'origin-destroyed', false);
				throw error;
			}
			void this.#load(generation);
		}
		getPopup() {
			return this.#generation?.popup ?? null;
		}
		close(reason = 'closed') {
			this.#finish(this.#generation, reason);
		}
		destroy(reason = 'origin-destroyed') {
			this.#finish(this.#generation, reason);
		}
		#normalizeContext(context) {
			if (!main_core.Type.isObject(context)) {
				return {};
			}
			return {
				resolveReturnFocus: main_core.Type.isFunction(context.resolveReturnFocus) ? context.resolveReturnFocus : null,
				isOriginAlive: main_core.Type.isFunction(context.isOriginAlive) ? context.isOriginAlive : null,
				onTerminal: main_core.Type.isFunction(context.onTerminal) ? context.onTerminal : null
			};
		}
		#createPopup(generation) {
			const popup = new main_popup.Popup({
				id: `tasks-flow-task-queue-popup-${generation.key}`,
				className: 'tasks-flow__task-queue-popup',
				padding: 2,
				autoHide: true,
				closeByEsc: true,
				ariaLabelledBy: generation.layout.heading.id,
				focusTrap: {
					looped: true,
					isolateOutside: false,
					restoreFocus: false,
					initialFocus: () => generation.layout?.heading ?? null
				},
				events: {
					onClose: () => {
						this.#finish(generation, 'closed');
					},
					onDestroy: () => {
						if (generation.finished) {
							return;
						}
						generation.rememberFocus(this.#hasFocusWithin(popup));
						this.#cleanup(generation);
						queueMicrotask(() => {
							this.#finish(generation, 'closed');
						});
					}
				}
			});
			new QueueSidePanelIntegration(popup);
			return popup;
		}
		#finish(generation, requestedReason, allowReturn = true) {
			if (!generation?.markFinished()) {
				return;
			}
			const popup = generation.popup;
			const container = popup?.getPopupContainer() ?? null;
			const focusInside = generation.focusInside || this.#hasFocusWithin(popup);
			this.#cleanup(generation);
			if (popup && !popup.isDestroyed()) {
				popup.destroy();
			}
			if (this.#generation === generation) {
				this.#generation = null;
				if (TaskQueue.#owners.get(generation.key) === this) {
					TaskQueue.#owners.delete(generation.key);
				}
			}
			const reason = this.#resolveReason(generation, requestedReason);
			if (reason === 'closed' && allowReturn && focusInside && this.#isFocusFree(container)) {
				this.#returnFocus(generation);
			}
			try {
				generation.context.onTerminal?.({
					reason
				});
			} catch (error) {
				this.#consoleError('onTerminal', error);
			}
		}
		#resolveReason(generation, requestedReason) {
			if (requestedReason !== 'closed' || !generation.context.isOriginAlive) {
				return requestedReason;
			}
			try {
				return generation.context.isOriginAlive() === false ? 'origin-destroyed' : 'closed';
			} catch {
				return 'origin-destroyed';
			}
		}
		#cleanup(generation) {
			const handlers = generation.deactivate();
			if (handlers && generation.layout) {
				const {
					list,
					action,
					close
				} = generation.layout;
				main_core.Event.unbind(list, 'scroll', handlers.scroll);
				main_core.Event.unbind(action, 'click', handlers.action);
				main_core.Event.unbind(close, 'click', handlers.close);
			}
		}
		#returnFocus(generation) {
			let target = null;
			try {
				target = generation.context.resolveReturnFocus ? generation.context.resolveReturnFocus() : generation.bindElement;
			} catch {
				return;
			}
			if (main_core.Type.isElementNode(target) && ui_a11y.InteractivityChecker.isFocusable(target) && !ui_a11y.InteractivityChecker.isDisabled(target)) {
				ui_a11y.FocusNavigator.restoreFocus(target, {
					preventScroll: true
				});
			}
		}
		#hasFocusWithin(popup) {
			// main.popup marks itself destroyed before onDestroy, but keeps its container until the handlers return.
			const container = popup?.getPopupContainer() ?? null;
			const activeElement = document.activeElement;
			return Boolean(container && activeElement && container.contains(activeElement));
		}
		#isFocusFree(container) {
			const activeElement = document.activeElement;
			return !activeElement || activeElement === document.body || activeElement === document.documentElement || !activeElement.isConnected || Boolean(container?.contains(activeElement));
		}
		#render(generation) {
			headingSerial++;
			const headingId = `tasks-flow-task-queue-heading-${headingSerial}`;
			const label = main_core.Text.encode(main_core.Loc.getMessage(`${MESSAGE_PREFIX}LABEL_${this.#type}`));
			const status = main_core.Text.encode(main_core.Loc.getMessage(`${MESSAGE_PREFIX}STATUS_${this.#type}`));
			const closeLabel = main_core.Text.encode(main_core.Loc.getMessage(`${MESSAGE_PREFIX}ARIA_CLOSE`));
			const layout = main_core.Tag.render`
			<div ref="container" class="tasks-flow__task-queue-popup_container" data-testid="flow-task-queue">
				<button
					ref="close"
					type="button"
					class="popup-window-close-icon tasks-flow__task-queue-popup_close"
					aria-label="${closeLabel}"
					data-testid="flow-task-queue-close"
				>
					<span class="ui-icon-set --cross-l --hoverable-default" style="--ui-icon-set__icon-size: 24px;" aria-hidden="true"></span>
				</button>
				<h2 ref="heading" id="${headingId}" class="tasks-flow__task-queue-popup_label" tabindex="-1" data-testid="flow-task-queue-heading">${label}</h2>
				<div class="tasks-flow__task-queue-popup_status-counter-box">
					<span class="tasks-flow__task-queue-popup_status">${status}</span>
					<span ref="counterBox" class="tasks-flow__total-task-counter-container ui-counter" hidden>
						<span ref="counter" class="tasks-flow__total-task-counter ui-counter-inner" aria-hidden="true"></span>
					</span>
					<span ref="counterText" class="tasks-flow__task-queue-popup_hidden-text" data-testid="flow-task-queue-total"></span>
				</div>
				<div class="tasks-flow__task-queue-popup_delimiter"></div>
				<div ref="list" class="tasks-flow__task-queue-popup_inner" role="list" aria-busy="false" hidden data-testid="flow-task-queue-list"></div>
				<div ref="status" class="tasks-flow__task-queue-popup_message" role="status" tabindex="-1" data-testid="flow-task-queue-status"></div>
				<button ref="action" type="button" class="popup-window-button popup-window-button-link tasks-flow__task-queue-popup_action" hidden data-testid="flow-task-queue-action"></button>
			</div>
		`;
			const handlers = {
				scroll: () => {
					const {
						list
					} = layout;
					const nearEnd = list.scrollHeight - list.scrollTop - list.clientHeight < 1;
					if (nearEnd && !generation.failed) {
						void this.#load(generation);
					}
				},
				action: event => {
					event.preventDefault();
					void this.#load(generation);
				},
				close: () => {
					this.#finish(generation, 'closed');
				}
			};
			main_core.Event.bind(layout.list, 'scroll', handlers.scroll);
			main_core.Event.bind(layout.action, 'click', handlers.action);
			main_core.Event.bind(layout.close, 'click', handlers.close);
			generation.attach(layout, handlers);
		}
		async #load(generation) {
			if (!generation.canLoad()) {
				return;
			}
			generation.startRequest();
			this.#setState(generation, 'loading');
			try {
				const response = await main_core.ajax.runAction(`tasks.flow.Task.${ENDPOINTS[this.#type]}.list`, {
					data: {
						flowData: {
							id: this.#flowId
						},
						ago: {
							days: 30
						}
					},
					navigation: {
						page: generation.page,
						size: PAGE_SIZE
					}
				});
				if (generation.active) {
					this.#commit(generation, response);
				}
			} catch (error) {
				if (generation.active) {
					generation.failRequest();
					this.#setState(generation, 'error');
					this.#consoleError('getList', error);
				}
			}
		}
		#commit(generation, response) {
			const {
				tasks,
				totalCount
			} = this.#parseResponse(response);
			const lines = tasks.map(task => new Line(task).render());
			generation.commitPage(lines.length);
			main_core.Dom.append(this.#createFragment(lines), generation.layout.list);
			this.#setTotalCount(generation, totalCount);
			let state = 'ready';
			if (generation.count === 0) {
				state = 'empty';
			} else if (generation.ended) {
				state = 'end';
			}
			this.#setState(generation, state);
		}
		#parseResponse(response) {
			const tasks = response?.data?.tasks;
			const totalCount = response?.data?.totalCount;
			if (response?.status !== 'success' || !main_core.Type.isArray(tasks) || !main_core.Type.isNumber(totalCount) || !Number.isFinite(totalCount) || totalCount < 0) {
				throw new Error('TaskQueue: invalid response');
			}
			return {
				tasks,
				totalCount
			};
		}
		#createFragment(elements) {
			const fragment = document.createDocumentFragment();
			elements.forEach(element => fragment.append(element));
			return fragment;
		}
		#setTotalCount(generation, totalCount) {
			const {
				counterBox,
				counter,
				counterText
			} = generation.layout;
			counter.textContent = totalCount > 99 ? '99+' : String(totalCount);
			counterText.textContent = main_core.Loc.getMessage(`${MESSAGE_PREFIX}ARIA_TOTAL_COUNT`, {
				'#COUNT#': totalCount
			});
			counterBox.hidden = false;
		}
		#setState(generation, state) {
			const {
				list,
				status,
				action
			} = generation.layout;
			const statusMessages = {
				loading: 'LOADING',
				empty: 'EMPTY',
				end: 'END',
				error: 'ERROR'
			};
			const actionMessages = {
				ready: 'LOAD_MORE',
				error: 'RETRY'
			};
			list.hidden = generation.count === 0;
			main_core.Dom.attr(list, 'aria-busy', state === 'loading' ? 'true' : 'false');
			status.textContent = statusMessages[state] ? main_core.Loc.getMessage(`${MESSAGE_PREFIX}${statusMessages[state]}`) : '';
			if (state === 'loading') {
				main_core.Dom.attr(action, 'aria-disabled', 'true');
				return;
			}
			main_core.Dom.attr(action, 'aria-disabled', null);
			const actionMessage = actionMessages[state];
			if (actionMessage) {
				action.textContent = main_core.Loc.getMessage(`${MESSAGE_PREFIX}${actionMessage}`);
				action.hidden = false;
				return;
			}
			if (document.activeElement === action) {
				status.focus({
					preventScroll: true
				});
			}
			action.hidden = true;
		}
		#consoleError(action, error) {
			console.error(`TaskQueue: ${action} error`, error);
		}
	}

	exports.TaskQueue = TaskQueue;

})(this.BX.Tasks.Flow = this.BX.Tasks.Flow || {}, BX, BX.Main, BX.UI.Accessibility, BX.Tasks);
//# sourceMappingURL=task-queue.bundle.js.map
