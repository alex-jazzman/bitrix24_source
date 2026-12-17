/* eslint-disable */
this.BX = this.BX || {};
this.BX.Tasks = this.BX.Tasks || {};
(function (exports, main_core, main_core_events, main_loader, main_popup, main_sidepanel, ui_a11y, ui_buttons, tasks_sidePanelIntegration) {
	'use strict';

	class TeamAjax {
		#flowId;
		#pageSize = 10;
		#pages = new Map();
		#pending = new Map();
		constructor(flowId) {
			this.#flowId = flowId;
		}
		async get(page = 1) {
			if (this.#pages.has(page)) {
				return this.#pages.get(page);
			}
			if (!this.#pending.has(page)) {
				const request = this.#request(page).finally(() => this.#pending.delete(page));
				this.#pending.set(page, request);
			}
			return this.#pending.get(page);
		}
		async #request(page) {
			const {
				data
			} = await main_core.ajax.runAction('tasks.flow.Team.list', {
				data: {
					flowData: {
						id: this.#flowId
					},
					withNavigation: true
				},
				navigation: {
					page,
					size: this.#pageSize
				}
			});
			if (!this.#isValidPage(data, page)) {
				throw new Error('TeamPopup: invalid team page response');
			}
			const members = data.members.map(member => this.#normalizeMember(member));
			const result = {
				page: members,
				members,
				navigation: data.navigation
			};
			this.#pages.set(page, result);
			return result;
		}
		#isValidPage(data, page) {
			if (!main_core.Type.isPlainObject(data) || !main_core.Type.isArray(data.members) || !main_core.Type.isPlainObject(data.navigation)) {
				return false;
			}
			const {
				navigation
			} = data;
			const validNavigation = navigation.page === page && navigation.pageSize === this.#pageSize && main_core.Type.isBoolean(navigation.hasMore) && (navigation.hasMore ? navigation.nextPage === page + 1 : main_core.Type.isNull(navigation.nextPage));
			return validNavigation && data.members.every(member => this.#isValidMember(member));
		}
		#isValidMember(member) {
			return main_core.Type.isPlainObject(member) && (main_core.Type.isStringFilled(member.id) || main_core.Type.isInteger(member.id) && member.id > 0) && main_core.Type.isString(member.name) && (main_core.Type.isNull(member.workPosition) || main_core.Type.isString(member.workPosition));
		}
		#normalizeMember(member) {
			return {
				id: member.id,
				name: member.name,
				avatar: main_core.Type.isStringFilled(member.avatar) ? member.avatar : null,
				workPosition: member.workPosition,
				pathToProfile: main_core.Type.isString(member.pathToProfile) ? member.pathToProfile : ''
			};
		}
	}

	class TeamMember {
		#data;
		constructor(data) {
			this.#data = data;
		}
		render() {
			return main_core.Tag.render`
			<li class="tasks-flow__team-popup_member"
				data-id="tasks-flow-team-popup-member-${main_core.Text.encode(String(this.#data.id))}">
				<a class="tasks-flow__team-popup_member-link" href="${main_core.Text.encode(this.#data.pathToProfile)}">
					${this.#renderIcon()}
					<span class="tasks-flow__team-popup_member-name-content">
						<span class="tasks-flow__team-popup_member-name">${main_core.Text.encode(this.#data.name)}</span>
						${this.#renderWorkPosition()}
					</span>
				</a>
			</li>
		`;
		}
		#renderIcon() {
			const icon = main_core.Tag.render`
			<span class="tasks-flow__team-popup_member-avatar ui-icon ui-icon-common-user" aria-hidden="true">
				<i></i>
			</span>
		`;
			if (main_core.Type.isStringFilled(this.#data.avatar)) {
				main_core.Dom.style(icon.firstElementChild, 'background-image', `url("${encodeURI(this.#data.avatar)}")`);
			}
			return icon;
		}
		#renderWorkPosition() {
			if (!main_core.Type.isStringFilled(this.#data.workPosition)) {
				return '';
			}
			return main_core.Tag.render`
			<span class="tasks-flow__team-popup_member-position">${main_core.Text.encode(this.#data.workPosition)}</span>
		`;
		}
	}

	const LOADER_SIZE = 40;
	const toFlowId = value => {
		const flowId = Number(value);
		return Number.isSafeInteger(flowId) && flowId > 0 ? flowId : 0;
	};
	class TeamPopup {
		static instances = {};
		#flowId;
		#teamAjax;
		#nextExcluded = [];
		#current = null;
		#popup = null;
		#generation = 0;
		#disposed = false;
		#afterSaveHandler;
		constructor(params) {
			this.#flowId = toFlowId(params.flowId);
			this.#nextExcluded = params.excludeMembers ?? [];
			this.#teamAjax = new TeamAjax(this.#flowId);
			this.#afterSaveHandler = event => {
				if (Number(event.getData()?.id) === Number(this.#flowId)) {
					TeamPopup.removeInstance(this.#flowId);
				}
			};
			main_core_events.EventEmitter.subscribe('BX.Tasks.Flow.EditForm:afterSave', this.#afterSaveHandler);
		}
		static showInstance(params) {
			this.getInstance(params).show(params.bindElement, params.openingContext);
		}
		static getInstance(params) {
			const flowId = toFlowId(params.flowId);
			this.instances[flowId] ??= new this(params);
			const instance = this.instances[flowId];
			instance.#nextExcluded = params.excludeMembers ?? [];
			return instance;
		}
		static removeInstance(flowId) {
			const key = toFlowId(flowId);
			const instance = this.instances[key];
			if (!instance) {
				return;
			}
			delete this.instances[key];
			instance.#disposed = true;
			main_core_events.EventEmitter.unsubscribe('BX.Tasks.Flow.EditForm:afterSave', instance.#afterSaveHandler);
			instance.#nextExcluded = [];
			instance.#teamAjax = new TeamAjax(instance.#flowId);
			instance.#popup?.destroy();
		}
		show(bindElement, openingContext) {
			if (this.#disposed) {
				TeamPopup.getInstance({
					flowId: this.#flowId
				}).show(bindElement, openingContext);
				return;
			}
			const excluded = this.#nextExcluded;
			this.#nextExcluded = [];
			const previous = this.#current;
			if (previous && !previous.terminal) {
				this.#beginClose(previous);
				previous.popup.destroy();
				this.#finish(previous, 'transferred');
			} else {
				this.#popup?.destroy();
			}
			const context = {
				generation: ++this.#generation,
				bindElement,
				openingContext: openingContext ?? {},
				excluded: new Set(excluded.map(String)),
				members: new Map(),
				page: 1,
				hasMore: true,
				pending: false,
				error: false,
				terminal: false,
				closing: false,
				userIntent: false,
				parentSlider: main_sidepanel.SidePanel.Instance.getTopSlider(),
				loader: null,
				layout: {}
			};
			this.#current = context;
			context.popup = this.#createPopup(context);
			this.#popup = context.popup;
			context.popup.setContent(this.#render(context));
			context.popup.setBindElement(bindElement);
			context.popup.show();
			context.zIndex = context.popup.getZindex();
			this.#watchIntent(context);
			void this.#load(context);
		}
		getPopup() {
			if (!this.#popup || this.#popup.isDestroyed()) {
				this.#popup = this.#createPopup(null);
			}
			return this.#popup;
		}
		#createPopup(context) {
			const popup = new main_popup.Popup({
				id: `tasks-flow-team-popup-${this.#flowId}`,
				className: 'tasks-flow__team-popup',
				width: 280,
				padding: 2,
				autoHide: true,
				closeByEsc: true,
				ariaLabelledBy: `tasks-flow-team-title-${this.#flowId}`,
				focusTrap: {
					looped: true,
					// The trap moves the focus round the list itself: the member it lands on is scrolled into the list.
					preventScroll: false,
					isolateOutside: false,
					restoreFocus: false,
					initialFocus: '[data-team-heading]'
				},
				events: context ? {
					onBeforeAdjustPosition: event => {
						const height = context.popup.getPopupContainer().offsetHeight;
						const minTop = window.scrollY + 12;
						const maxTop = window.scrollY + window.innerHeight - height - 12;
						Object.assign(event, {
							top: Math.max(minTop, Math.min(event.top, maxTop))
						});
					},
					onClose: () => this.#beginClose(context),
					onAfterClose: () => this.#finish(context),
					onDestroy: () => {
						this.#beginClose(context);
						queueMicrotask(() => this.#finish(context));
					}
				} : {}
			});
			new tasks_sidePanelIntegration.SidePanelIntegration(popup);
			return popup;
		}
		#isCurrent(context) {
			return this.#current === context && !context.closing && !context.terminal && !this.#disposed;
		}
		#beginClose(context) {
			context.popup.getFocusTrap()?.setRestoreFocus(false);
			context.closing = true;
			this.#destroyLoader(context);
			main_core.Event.unbind(document, 'focusin', context.focusHandler);
			main_core.Event.unbind(document, 'pointerdown', context.pointerHandler);
		}
		#finish(context, forcedReason) {
			if (context.terminal) {
				return;
			}
			context.terminal = true;
			const originAlive = context.openingContext.isOriginAlive?.() !== false;
			const reason = forcedReason ?? (originAlive ? 'closed' : 'origin-destroyed');
			if (reason === 'closed' && this.#current === context && !context.userIntent && !this.#hasUpperSurface(context)) {
				const target = main_core.Type.isFunction(context.openingContext.resolveReturnFocus) ? context.openingContext.resolveReturnFocus() : context.bindElement;
				if (ui_a11y.InteractivityChecker.isFocusable(target) && !ui_a11y.InteractivityChecker.isDisabled(target)) {
					ui_a11y.FocusNavigator.restoreFocus(target);
				}
			}
			context.openingContext.onTerminal?.({
				reason
			});
		}
		#hasUpperSurface(context) {
			const slider = main_sidepanel.SidePanel.Instance.getTopSlider();
			return slider && slider !== context.parentSlider && slider.isOpen() || main_popup.PopupManager.getPopups().some(popup => popup !== context.popup && popup.isShown() && popup.getZindex() > context.zIndex);
		}
		#watchIntent(context) {
			const track = event => {
				const target = event.target;
				if (!this.#isCurrent(context) || target === document.body) {
					return;
				}
				if (context.popup.getPopupContainer().contains(target)) {
					context.userIntent = false;
				} else if (!this.#hasUpperSurface(context)) {
					context.userIntent = true;
				}
			};
			context.focusHandler = track;
			context.pointerHandler = track;
			main_core.Event.bind(document, 'focusin', context.focusHandler);
			main_core.Event.bind(document, 'pointerdown', context.pointerHandler);
		}
		async #load(context) {
			if (!this.#isCurrent(context) || context.pending || !context.hasMore) {
				return;
			}
			context.pending = true;
			this.#updateState(context, 'LOADING');
			let hasAdded = false;
			try {
				const {
					page,
					navigation
				} = await this.#teamAjax.get(context.page);
				if (!this.#isCurrent(context)) {
					return;
				}
				let firstAdded = null;
				page.forEach(member => {
					const id = String(member.id);
					if (!context.excluded.has(id) && !context.members.has(id)) {
						context.members.set(id, member);
						const node = new TeamMember(member).render();
						main_core.Dom.append(node, context.layout.members);
						firstAdded ??= node.querySelector('a');
					}
				});
				context.hasMore = navigation.hasMore;
				context.page = navigation.nextPage;
				context.error = false;
				hasAdded = Boolean(firstAdded);
				this.#updateState(context, this.#getLoadedState(context, hasAdded), firstAdded);
			} catch {
				if (this.#isCurrent(context)) {
					context.error = true;
					this.#updateState(context, 'ERROR');
				}
			} finally {
				context.pending = false;
				if (this.#isCurrent(context)) {
					main_core.Dom.attr(context.layout.members, 'aria-busy', 'false');
					main_core.Dom.attr(context.layout.retry, 'aria-disabled', null);
					// A page that adds nobody gives no new end to scroll or tab to, and a list that does not scroll gives
					// no scroll at all: in either case the next page is requested at once.
					if (!hasAdded || !this.#canScroll(context)) {
						queueMicrotask(() => this.#loadNext(context));
					}
				}
			}
		}
		#loadNext(context) {
			if (!context.error) {
				void this.#load(context);
			}
		}
		#canScroll(context) {
			const {
				scroller
			} = context.layout;
			return scroller.scrollHeight - scroller.clientHeight >= 1;
		}
		#getLoadedState(context, hasAdded) {
			if (context.hasMore) {
				return hasAdded ? 'LOADED' : 'INTERMEDIATE_EMPTY';
			}
			return context.members.size === 0 ? 'EMPTY' : 'END';
		}
		#updateState(context, state, firstAdded = null) {
			const {
				layout
			} = context;
			const active = ui_a11y.FocusNavigator.getActiveElement();
			const wasRetryFocused = active === layout.retry;
			layout.status.textContent = main_core.Loc.getMessage(`TASKS_FLOW_TEAM_POPUP_${state}`);
			main_core.Dom.attr(layout.members, 'aria-busy', state === 'LOADING' ? 'true' : 'false');
			main_core.Dom.toggleClass(layout.status, '--visible', context.error);
			main_core.Dom.attr(layout.retry, 'hidden', context.error ? null : true);
			main_core.Dom.attr(layout.retry, 'aria-disabled', context.pending ? 'true' : null);
			if (state === 'LOADING') {
				this.#showLoader(context);
			} else {
				this.#destroyLoader(context);
			}
			context.popup.adjustPosition({
				forceBindPosition: true
			});
			if (wasRetryFocused && layout.retry.hidden && !context.userIntent && !this.#hasUpperSurface(context)) {
				ui_a11y.FocusNavigator.focusTarget(firstAdded ?? layout.members.querySelector('li:last-child a') ?? layout.heading);
			}
		}
		#showLoader(context) {
			if (context.loader) {
				return;
			}
			context.loader = new main_loader.Loader({
				target: context.layout.scroller,
				size: LOADER_SIZE,
				mode: 'inline',
				offset: {
					left: `${context.layout.scroller.offsetWidth / 2 - LOADER_SIZE / 2}px`
				}
			});
			void context.loader.show();
		}
		#destroyLoader(context) {
			context.loader?.destroy();
			context.loader = null;
		}
		#render(context) {
			context.layout.heading = main_core.Tag.render`
			<h2 class="tasks-flow__team-popup_label" id="tasks-flow-team-title-${this.#flowId}"
				data-team-heading tabindex="-1">
				<span class="tasks-flow__team-popup_label-text">${main_core.Loc.getMessage('TASKS_FLOW_TEAM_POPUP_LABEL')}</span>
			</h2>
		`;
			context.layout.members = main_core.Tag.render`<ul class="tasks-flow__team-popup_list"></ul>`;
			context.layout.scroller = main_core.Tag.render`<div class="tasks-flow__team-popup_members">${context.layout.members}</div>`;
			context.layout.status = main_core.Tag.render`
			<div class="tasks-flow__team-popup_status" role="status"
				aria-live="polite" aria-atomic="true"></div>
		`;
			context.layout.retry = this.#renderRetry(context);
			context.layout.retry.hidden = true;
			context.layout.wrap = main_core.Tag.render`
			<div class="tasks-flow__team-popup_container">
				<div class="tasks-flow__team-popup_content">
					<div class="tasks-flow__team-popup_content-box">
						${context.layout.heading}
						${context.layout.scroller}
						<div class="tasks-flow__team-popup_error">${context.layout.status}${context.layout.retry}</div>
					</div>
				</div>
			</div>
		`;
			main_core.Event.bind(context.layout.scroller, 'scroll', () => {
				const {
					scroller
				} = context.layout;
				if (Math.abs(scroller.scrollTop - (scroller.scrollHeight - scroller.offsetHeight)) < 1) {
					this.#loadNext(context);
				}
			});
			// Keyboard users reach the end of the list by Tab, which does not always scroll it to the very bottom.
			main_core.Event.bind(context.layout.members, 'focusin', event => {
				if (event.target.closest('li') === context.layout.members.lastElementChild) {
					this.#loadNext(context);
				}
			});
			return context.layout.wrap;
		}
		#renderRetry(context) {
			return new ui_buttons.Button({
				text: main_core.Loc.getMessage('TASKS_FLOW_TEAM_POPUP_RETRY'),
				color: ui_buttons.Button.Color.LINK,
				size: ui_buttons.Button.Size.EXTRA_SMALL,
				noCaps: true,
				className: 'tasks-flow__team-popup_retry',
				onclick: () => {
					void this.#load(context);
				}
			}).render();
		}
	}

	exports.TeamPopup = TeamPopup;

})(this.BX.Tasks.Flow = this.BX.Tasks.Flow || {}, BX, BX.Event, BX, BX.Main, BX.SidePanel, BX.UI.Accessibility, BX.UI, BX.Tasks);
//# sourceMappingURL=team-popup.bundle.js.map
