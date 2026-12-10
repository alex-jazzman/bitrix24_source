/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, main_core_events, main_popup, ui_vue3, ui_a11y, ui_vue3_vuex, ui_iconSet_api_vue, ui_notification, biconnector_errorMessage, ui_entitySelector, ui_iconSet_api_core, ui_vue3_components_button, ui_vue3_directives_hint) {
	'use strict';

	const GroupType = {
		system: 'SYSTEM',
		custom: 'CUSTOM'
	};
	const DashboardType = {
		system: 'SYSTEM',
		market: 'MARKET'};

	/* eslint-disable no-param-reassign */
	class Store {
		// eslint-disable-next-line max-lines-per-function
		static buildStore(defaultValues) {
			Store.initialGroup = main_core.Runtime.clone(defaultValues.group);
			return ui_vue3_vuex.createStore({
				state() {
					return defaultValues;
				},
				mutations: {
					setIsLoading(state, isLoading) {
						state.isLoading = isLoading;
					},
					setGroupName(state, groupName) {
						state.group.name = groupName;
					},
					setEmptyGroupName(state, groupName) {
						state.group.name = groupName;
						Store.initialGroup.name = groupName;
					},
					addDashboard(state, dashboard) {
						state.group.dashboardIds.unshift(dashboard.id);
						const groupScopes = state.group.scopes;
						if (state.dashboards.get(dashboard.id)) {
							dashboard.scopes = state.dashboards.get(dashboard.id).scopes;
						}
						const dashboardScopeCodes = new Set(dashboard.scopes.map(dashScope => dashScope.code));
						for (const groupScope of groupScopes) {
							if (!dashboardScopeCodes.has(groupScope.code)) {
								dashboard.scopes.push(groupScope);
							}
						}
						state.dashboards.set(dashboard.id, dashboard);
					},
					removeDashboard(state, dashboardId) {
						const dashboard = state.dashboards.get(dashboardId);
						if (!dashboard) {
							return;
						}
						state.group.dashboardIds = state.group.dashboardIds.filter(id => id !== dashboardId);
						for (const groupScope of state.group.scopes) {
							let dashboardIsInOtherGroupWithScope = false;
							for (const otherGroup of state.otherGroups) {
								if (otherGroup.dashboardIds.includes(dashboardId) && otherGroup.scopes.some(item => item.code === groupScope.code)) {
									dashboardIsInOtherGroupWithScope = true;
								}
							}
							if (!dashboardIsInOtherGroupWithScope && dashboard.scopes.some(item => item.code === groupScope.code)) {
								dashboard.scopes = dashboard.scopes.filter(item => item.code !== groupScope.code);
								state.dashboards.set(dashboardId, dashboard);
							}
						}
					},
					setDashboardScopes(state, data) {
						const {
							dashboardId,
							scopes
						} = data;
						const dashboard = state.dashboards.get(dashboardId);
						dashboard.scopes = scopes;
					},
					addGroupScope(state, scope) {
						state.group.scopes.push(scope);
						const newScopeCode = scope.code;
						for (const dashboardId of state.group.dashboardIds) {
							const dashboard = state.dashboards.get(dashboardId);
							if (!dashboard.scopes.some(item => item.code === newScopeCode)) {
								dashboard.scopes.push(scope);
								state.dashboards.set(dashboardId, dashboard);
							}
						}
					},
					removeGroupScope(state, scope) {
						state.group.scopes = state.group.scopes.filter(existingScope => existingScope.code !== scope.code);
						const deletedScopeCode = scope.code;
						for (const dashboardId of state.group.dashboardIds) {
							let dashboardIsInOtherGroupWithScope = false;
							for (const otherGroup of state.otherGroups) {
								if (otherGroup.dashboardIds.includes(dashboardId) && otherGroup.scopes.some(item => item.code === deletedScopeCode)) {
									dashboardIsInOtherGroupWithScope = true;
								}
							}
							if (!dashboardIsInOtherGroupWithScope) {
								const dashboard = state.dashboards.get(dashboardId);
								if (dashboard.scopes.some(item => item.code === deletedScopeCode)) {
									dashboard.scopes = dashboard.scopes.filter(item => item.code !== deletedScopeCode);
									state.dashboards.set(dashboardId, dashboard);
								}
							}
						}
					}
				},
				getters: {
					user(state) {
						return state.user;
					},
					groupName(state) {
						return state.group.name;
					},
					groupScopes(state) {
						return state.group.scopes;
					},
					dashboards(state) {
						return state.dashboards;
					},
					otherGroups(state) {
						return state.otherGroups;
					},
					groupDashboardsData(state) {
						const result = [];
						for (const dashboardId of state.group.dashboardIds) {
							result.push(state.dashboards.get(dashboardId));
						}
						return result;
					},
					isSystemGroup(state) {
						return state.group.type === GroupType.system;
					},
					isNewGroup(state) {
						return String(state.group.id ?? '').startsWith('new_');
					},
					groupData(state) {
						return {
							id: state.group.id,
							name: state.group.name,
							type: state.group.type,
							scopes: state.group.scopes,
							dashboardIds: state.group.dashboardIds
						};
					},
					isSaveEnabled(state) {
						return state.saveEnabled;
					},
					isLoading(state) {
						return state.isLoading;
					},
					isGroupScope(state) {
						return (dashboardId, scopeCode) => {
							if (state.group.scopes.some(groupScope => groupScope.code === scopeCode)) {
								return true;
							}
							for (const otherGroup of state.otherGroups) {
								if (otherGroup.dashboardIds.includes(dashboardId) && otherGroup.scopes.some(groupScope => groupScope.code === scopeCode)) {
									return true;
								}
							}
							return false;
						};
					},
					accessibleDashboardIdsSet(state) {
						return new Set(state.otherGroups.filter(group => state.user.accessibleGroupIds.includes(group.id)).flatMap(group => group.dashboardIds));
					},
					shouldShowDeleteWarning(state, getters) {
						return dashboardId => {
							const user = state.user;
							if (user.isAdmin || user.hasAccessToPermission) {
								return false;
							}
							const dashboard = state.dashboards.get(dashboardId);
							if (!dashboard) {
								return false;
							}
							if (dashboard.createdById === user.id) {
								return false;
							}
							return !getters.accessibleDashboardIdsSet.has(dashboardId);
						};
					},
					getGroupsNameForDashboardScope(state) {
						return (dashboardId, scopeCode) => {
							const groups = [];
							if (state.group.scopes.some(groupScope => groupScope.code === scopeCode)) {
								groups.push(state.group.name);
							}
							for (const otherGroup of state.otherGroups) {
								if (otherGroup.dashboardIds.includes(dashboardId) && otherGroup.scopes.some(groupScope => groupScope.code === scopeCode)) {
									groups.push(otherGroup.name);
								}
							}
							return groups;
						};
					},
					isTitleEdited(state) {
						return state.group.name !== Store.initialGroup.name;
					},
					isDashboardListEdited(state) {
						return !Store.areSetsEqual(new Set(Store.initialGroup.dashboardIds), new Set(state.group.dashboardIds));
					},
					isScopeListEdited(state) {
						return !Store.areSetsEqual(new Set(Store.initialGroup.scopes.map(scope => scope.code)), new Set(state.group.scopes.map(scope => scope.code)));
					}
				}
			});
		}
		static areSetsEqual(setA, setB) {
			if (setA.size !== setB.size) {
				return false;
			}
			for (const item of setA) {
				if (!setB.has(item)) {
					return false;
				}
			}
			return true;
		}
	}

	const DIALOG_HEIGHT$2 = 370;
	const ADD_BUTTON_ID = 'biconnector-dashboard-group-add-dashboard';
	// The gap the popup keeps under its button and above the bottom edge of the screen.
	const SCREEN_MARGIN = 16;
	const MIN_DIALOG_HEIGHT = 120;

	/**
	 * The selector opens under its button and is never moved above it, so on a low or zoomed screen
	 * its height is the room left below the button.
	 */
	function fitDialogHeight(targetNode, maxHeight) {
		const room = window.innerHeight - targetNode.getBoundingClientRect().bottom - SCREEN_MARGIN * 2;
		return Math.max(Math.min(maxHeight, Math.floor(room)), Math.min(maxHeight, MIN_DIALOG_HEIGHT));
	}

	/**
	 * A selector moves the focus into its search when it has opened and when its items have loaded, even while it is
	 * being closed, and one closed before its focus trap is on does not give the focus back: the focus would die with
	 * the hidden field, so while the selector closes it goes back to the element the selector was opened from.
	 */
	function keepFocusOffClosingSelector(getDialog, getOpener) {
		let closing = false;
		let watchedContainer = null;
		const returnFocus = () => {
			const container = getDialog()?.getPopup().getPopupContainer();
			if (closing && container?.contains(document.activeElement)) {
				getOpener()?.focus({
					preventScroll: true
				});
			}
		};
		return {
			onShow: () => {
				closing = false;
			},
			onClose: () => {
				closing = true;
				const container = getDialog()?.getPopup().getPopupContainer();
				if (container && container !== watchedContainer) {
					watchedContainer = container;
					main_core.Event.bind(container, 'focusin', returnFocus);
				}
				setTimeout(returnFocus);
			}
		};
	}
	const DashboardSelector = {
		props: {
			dashboards: {
				/** @type Dashboard[] */
				type: Array,
				required: true
			}
		},
		data() {
			return {
				initialDashboardIds: [],
				bypassDeselectHandler: false,
				addButtonId: ADD_BUTTON_ID
			};
		},
		mounted() {
			this.initDialog();
		},
		methods: {
			onAddDashboardClick() {
				this.initialDashboardIds = this.dashboards.map(dashboard => dashboard.id);
				void this.dialog.setHeight(fitDialogHeight(this.$refs.addDashboardButton, DIALOG_HEIGHT$2));
				this.dialog.show();
			},
			initDialog() {
				const preselectedItems = [];
				for (const dashboard of this.dashboards) {
					preselectedItems.push(['biconnector-superset-dashboard', dashboard.id]);
				}
				const focusGuard = keepFocusOffClosingSelector(() => this.dialog, () => this.$refs.addDashboardButton);
				this.dialog = new ui_entitySelector.Dialog({
					id: 'group-dashboard-selector',
					targetNode: this.$refs.addDashboardButton,
					width: 400,
					height: DIALOG_HEIGHT$2,
					dropdownMode: true,
					popupOptions: {
						ariaLabelledBy: ADD_BUTTON_ID,
						className: 'biconnector-dashboard-group-selector-dialog',
						events: focusGuard
					},
					enableSearch: true,
					preload: true,
					preselectedItems,
					entities: [{
						id: 'biconnector-superset-dashboard',
						dynamicLoad: true,
						dynamicSearch: true,
						options: {
							loadProxyData: false,
							checkAccessRights: this.$store.getters.isSaveEnabled
						}
					}],
					tagSelectorOptions: {
						events: {
							onBeforeTagRemove: event => {
								this.askBeforeRemoval(event, event.data.tag.getId(), 'tag');
							}
						}
					},
					events: {
						'Item:onSelect': event => {
							const item = event.data.item;
							const dashboard = {
								id: item.getId(),
								name: item.getTitle(),
								type: item.getCustomData().get('type') ?? DashboardType.system,
								createdById: item.getCustomData().get('createdById'),
								scopes: item.getCustomData().get('scopes') ?? []
							};
							this.$store.commit('addDashboard', dashboard);
							this.$emit('onDashboardsChange');
						},
						'Item:onBeforeDeselect': event => {
							this.askBeforeRemoval(event, event.data.item.getId(), 'item');
						},
						'Item:onDeselect': event => {
							const item = event.data.item;
							this.$store.commit('removeDashboard', item.getId());
							this.$emit('onDashboardsChange');
						},
						onHide: event => {
							const wasChanged = !Store.areSetsEqual(new Set(this.initialDashboardIds), new Set(this.dashboards.map(dashboard => dashboard.id)));
							main_core_events.EventEmitter.emit('BIConnector.GroupPopup.DashboardSelector:onDialogHide', {
								isDashboardListEdited: wasChanged
							});
						}
					}
				});
			},
			askBeforeRemoval(event, dashboardId, source) {
				if (this.bypassDeselectHandler) {
					return;
				}
				if (this.$store.getters.isSaveEnabled && this.$store.getters.shouldShowDeleteWarning(dashboardId)) {
					event.preventDefault();
					this.dialog.setAutoHide(false);
					this.$emit('onBeforeRemoveConfirmation', {
						dashboardId,
						source
					});
				}
			},
			deselect(dashboardId) {
				this.bypassDeselectHandler = true;
				this.dialog.getItem({
					entityId: 'biconnector-superset-dashboard',
					id: dashboardId
				})?.deselect();
			},
			resetDialog() {
				this.dialog.setAutoHide(true);
				this.bypassDeselectHandler = false;
			}
		},
		emits: ['onBeforeRemoveConfirmation', 'onDashboardsChange'],
		watch: {
			dashboards(newValue, oldValue) {
				const dialog = this.dialog;
				for (const oldItem of oldValue) {
					if (!newValue.includes(oldItem)) {
						dialog.getItem(['biconnector-superset-dashboard', oldItem.id])?.deselect();
					}
				}
			}
		},
		template: `
		<button
			type="button"
			class="ui-btn --air ui-btn-md ui-btn-icon-add ui-icon-set__scope --with-left-icon --style-tinted ui-btn-no-caps"
			:id="addButtonId"
			:aria-label="$Bitrix.Loc.getMessage('BI_GROUP_ADD_DASHBOARD')"
			@click="onAddDashboardClick"
			ref="addDashboardButton"
		>
			<span class="ui-btn-text">
				{{ $Bitrix.Loc.getMessage('BI_GROUP_ADD_DASHBOARD') }}
			</span>
		</button>
	`
	};

	const DIALOG_HEIGHT$1 = 370;
	const TITLE_ID = 'biconnector-dashboard-group-scope-title';
	const QUESTION_HINT_ID = 'biconnector-dashboard-group-scope-question-hint';
	const QUESTION_HINT_TEXT_ID = 'biconnector-dashboard-group-scope-question-hint-text';
	const SCOPE_NAMES_ID = 'biconnector-dashboard-group-scope-names';
	const SYSTEM_SCOPE_REASON_ID = 'biconnector-dashboard-group-system-scope-reason';
	const POPUP_ANGLE_HALF_WIDTH = 17;
	// The pointer may cross the gap between "?" and its hint without hiding it.
	const QUESTION_HINT_HIDE_DELAY = 100;
	const MORE_SCOPES_HINT = {
		id: 'group-scope-hint',
		popupParameters: {
			bindOptions: {
				position: 'bottom'
			},
			width: 190,
			offsetLeft: -80,
			angle: {
				position: 'top',
				offset: 130
			},
			cacheable: false
		}
	};
	const SYSTEM_SCOPE_HINT = {
		id: 'system-scope-hint',
		popupParameters: {
			bindOptions: {
				position: 'bottom'
			},
			width: 244,
			offsetLeft: -140,
			angle: {
				position: 'top',
				offset: 180
			},
			cacheable: false
		}
	};

	/**
	 * A hint closed once is destroyed, and its manager keeps showing the dead popup, so every showing gets
	 * a manager of its own; a hint of the same id still fading out goes at once.
	 */
	function createScopesHint({
		id,
		popupParameters
	}) {
		main_popup.PopupManager.getPopupById(id)?.destroy();
		return main_core.UI.Hint.createInstance({
			id,
			popupParameters
		});
	}

	/** The phrases of the scopes carry their title in `[title]...[/title]`; the scopes themselves follow it. */
	function splitTitle(message) {
		const match = message.match(/\[title](.*?)\[\/title]/);
		return {
			title: match ? match[1].trim() : '',
			rest: (match ? message.replace(match[0], '') : message).trim()
		};
	}
	function isKeyboardFocus(element) {
		return element.matches(':focus-visible');
	}

	/**
	 * A hint shown inside a scrolled window stays in it, the way the hints of ui.vue3 place themselves;
	 * otherwise it goes into the window around it, so the focus put into the hint stays in the modal window.
	 */
	function getHintTargetContainer(element) {
		let parent = element.parentElement;
		while (parent && parent !== element.ownerDocument.body) {
			if (main_core.Dom.hasClass(parent, 'popup-window')) {
				return parent;
			}
			const {
				overflowY,
				position
			} = getComputedStyle(parent);
			if (['auto', 'scroll', 'overlay'].includes(overflowY) && parent.scrollHeight > parent.clientHeight) {
				if (position === 'static') {
					main_core.Dom.style(parent, 'position', 'relative');
				}
				return parent;
			}
			parent = parent.parentElement;
		}
		return element.ownerDocument.body;
	}
	const GroupScopeSelector = {
		props: {
			canEdit: {
				type: Boolean,
				required: true
			}
		},
		inject: ['escapeLock'],
		compilerOptions: {
			// <visually-hidden> comes from ui.a11y as a custom element, so it is not looked up among components.
			isCustomElement: tag => tag === 'visually-hidden'
		},
		data() {
			return {
				initialScopedIds: [],
				isDialogOpen: false,
				isQuestionHintShown: false,
				titleId: TITLE_ID,
				questionHintTextId: QUESTION_HINT_TEXT_ID,
				scopeNamesId: SCOPE_NAMES_ID,
				systemScopeReasonId: SYSTEM_SCOPE_REASON_ID
			};
		},
		computed: {
			scopes() {
				return this.$store.getters.groupScopes;
			},
			scopeMessage() {
				if (this.scopes.length === 0) {
					return this.$Bitrix.Loc.getMessage('BI_GROUP_SCOPES_GROUP_EMPTY_MSGVER_1');
				}
				if (this.scopes.length === 1) {
					return this.$Bitrix.Loc.getMessage('BI_GROUP_SCOPES_GROUP_MSGVER_1');
				}
				return this.$Bitrix.Loc.getMessage('BI_GROUP_SCOPES_GROUP_MANY_MSGVER_1');
			},
			scopeTitle() {
				return splitTitle(this.scopeMessage).title;
			},
			hasMoreScopes() {
				return this.scopes.length > 1;
			},
			scopeNames() {
				return this.scopes.map(scope => scope.name).join(', ');
			},
			scopeButtonDescribedBy() {
				return this.hasMoreScopes ? `${this.titleId} ${this.scopeNamesId}` : this.titleId;
			},
			systemScopeReason() {
				return this.$Bitrix.Loc.getMessage('BI_GROUP_SYSTEM_SCOPES_HINT');
			},
			scopeElement() {
				if (this.scopes.length === 0) {
					return '';
				}
				const name = main_core.Text.encode(this.scopes[0].name);
				if (this.canEdit) {
					return `<span class="scope-name" title="${name}">${name}</span>`;
				}

				// The scope of a system group cannot be changed: it is no button, but its hint is reached by Tab.
				// Its name carries every scope, the ones behind "+N" too.
				const label = main_core.Text.encode(`${this.scopeTitle} ${this.scopeNames}`);
				return `
				<span
					class="scope-name scope-list-system"
					title="${name}"
					tabindex="0"
					role="group"
					aria-label="${label}"
					aria-describedby="${SYSTEM_SCOPE_REASON_ID}"
				>${name}</span>
			`;
			},
			scopeButtonHtml() {
				return this.formatScopes(splitTitle(this.scopeMessage).rest);
			},
			scopeText() {
				return this.formatScopes(this.scopeMessage.replace('[title]', '<span class="group-scope-title">').replace('[/title]', '</span>'));
			},
			set() {
				return ui_iconSet_api_vue.Outline;
			}
		},
		methods: {
			formatScopes(message) {
				return message.replace('#SCOPE#', this.scopeElement).replace('#FIRST_SCOPES#', this.scopeElement).replace('[hint]', '<span class="scope-list scope-list-more group-scope-hint">').replace('[/hint]', '</span>').replace('#NUMBER#', this.scopes.length - 1);
			},
			openScopeSelector() {
				if (!this.canEdit) {
					return;
				}
				if (!this.dialog) {
					this.initDialog();
				}
				this.hideMoreScopesHint();
				this.initialScopedIds = this.scopes.map(scope => scope.code);
				void this.dialog.setHeight(fitDialogHeight(this.$refs.groupScopes, DIALOG_HEIGHT$1));
				this.dialog.show();
			},
			initDialog() {
				const preselectedItems = [];
				for (const scope of this.scopes) {
					preselectedItems.push(['biconnector-superset-scope', scope.code]);
				}
				const focusGuard = keepFocusOffClosingSelector(() => this.dialog, () => this.$refs.scopeButton);
				this.dialog = new ui_entitySelector.Dialog({
					id: 'group-scope-selector',
					targetNode: this.$refs.groupScopes,
					width: 350,
					height: DIALOG_HEIGHT$1,
					dropdownMode: true,
					compactView: true,
					showAvatars: false,
					enableSearch: true,
					preload: true,
					preselectedItems,
					popupOptions: {
						ariaLabel: this.$Bitrix.Loc.getMessage('BI_GROUP_SCOPE_DIALOG_ARIA'),
						className: 'biconnector-dashboard-group-scope-dialog',
						events: {
							onShow: () => {
								focusGuard.onShow();
								this.isDialogOpen = true;
							},
							onClose: () => {
								focusGuard.onClose();
								this.isDialogOpen = false;
							}
						}
					},
					entities: [{
						id: 'biconnector-superset-scope',
						dynamicLoad: true,
						dynamicSearch: true
					}],
					events: {
						'Item:onSelect': this.onGroupScopeAdd,
						'Item:onDeselect': this.onGroupScopeRemove,
						onHide: this.onDialogHide
					}
				});
				this.dialog.getPopup().setOffset({
					offsetLeft: -320
				});
				this.dialog.adjustPosition();
				main_core.Dom.addClass(this.dialog.getContainer(), 'biconnector-scope-selector');
			},
			onGroupScopeAdd(event) {
				const item = event.getData().item;
				const scope = {
					code: item.getId(),
					name: item.getTitle()
				};
				this.$emit('onGroupScopeAdd', scope);
			},
			onGroupScopeRemove(event) {
				const item = event.getData().item;
				const scope = {
					code: item.getId(),
					name: item.getTitle()
				};
				this.$emit('onGroupScopeRemove', scope);
			},
			onDialogHide(event) {
				const wasChanged = !Store.areSetsEqual(new Set(this.initialScopedIds), new Set(this.scopes.map(scope => scope.code)));
				main_core_events.EventEmitter.emit('BIConnector.GroupPopup.ScopeSelector:onDialogHide', {
					isScopeListEdited: wasChanged
				});
			},
			onScopeButtonFocus(event) {
				if (isKeyboardFocus(event.currentTarget) && !this.isDialogOpen) {
					this.showMoreScopesHint({
						byKeyboard: true
					});
				}
			},
			onScopeButtonKeyDown(event) {
				if (event.key === 'Escape' && this.isScopesHintHoldingEscape) {
					this.hideMoreScopesHint({
						byEscape: true
					});
				}
			},
			showMoreScopesHint({
				byKeyboard = false
			} = {}) {
				const hintNode = this.$el.querySelector('.group-scope-hint');
				if (hintNode) {
					if (byKeyboard) {
						this.holdScopesHintEscape();
					}
					const names = this.scopes.slice(1).map(scope => main_core.Text.encode(scope.name)).join(', ');
					this.hintManager = createScopesHint(MORE_SCOPES_HINT);
					this.hintManager.show(hintNode, names, false);
				}
			},
			hideMoreScopesHint({
				byEscape = false
			} = {}) {
				this.hintManager?.hide();
				this.releaseScopesHintEscape({
					byEscape
				});
			},
			onSystemScopeFocus(event) {
				if (isKeyboardFocus(event.currentTarget)) {
					this.showSystemScopesHint({
						byKeyboard: true
					});
				}
			},
			onSystemScopeKeyDown(event) {
				if (event.key === 'Escape' && this.isScopesHintHoldingEscape) {
					this.hideSystemScopesHint({
						byEscape: true
					});
				}
			},
			showSystemScopesHint({
				byKeyboard = false
			} = {}) {
				const hintNode = this.$el.querySelector('.scope-list-system');
				let text = main_core.Text.encode(this.systemScopeReason);
				if (byKeyboard) {
					this.holdScopesHintEscape();
					// "+N" cannot be focused in a system group, so the keyboard gets its scopes in this hint.
					if (this.hasMoreScopes) {
						const names = this.scopes.slice(1).map(scope => scope.name).join(', ');
						text += `<br>${main_core.Text.encode(this.$Bitrix.Loc.getMessage('BI_GROUP_SYSTEM_SCOPES_MORE_HINT', {
						'#SCOPES#': names
					}))}`;
					}
				}
				this.systemScopeHintManager = createScopesHint(SYSTEM_SCOPE_HINT);
				this.systemScopeHintManager.show(hintNode, text, false);
			},
			hideSystemScopesHint({
				byEscape = false
			} = {}) {
				this.systemScopeHintManager?.hide();
				this.releaseScopesHintEscape({
					byEscape
				});
			},
			/** A hint of the scopes shown by the keyboard is hidden by Esc, which must not close the window then. */
			holdScopesHintEscape() {
				if (!this.isScopesHintHoldingEscape) {
					this.isScopesHintHoldingEscape = true;
					this.escapeLock.lock();
				}
			},
			releaseScopesHintEscape({
				byEscape = false
			} = {}) {
				if (this.isScopesHintHoldingEscape) {
					this.isScopesHintHoldingEscape = false;
					this.escapeLock.unlock({
						byEscape
					});
				}
			},
			attachHintHandlers() {
				const node = this.$el.querySelector('.group-scope-hint');
				if (node) {
					main_core.Event.unbindAll(node);
					main_core.Event.bind(node, 'mouseenter', () => this.showMoreScopesHint());
					main_core.Event.bind(node, 'mouseleave', () => this.hideMoreScopesHint());
				}
				if (!this.canEdit) {
					const scopeName = this.$el.querySelector('.scope-list-system');
					if (scopeName) {
						main_core.Event.unbindAll(scopeName);
						main_core.Event.bind(scopeName, 'mouseenter', () => this.showSystemScopesHint());
						main_core.Event.bind(scopeName, 'mouseleave', () => this.hideSystemScopesHint());
						main_core.Event.bind(scopeName, 'focus', this.onSystemScopeFocus);
						main_core.Event.bind(scopeName, 'blur', () => this.hideSystemScopesHint());
						main_core.Event.bind(scopeName, 'keydown', this.onSystemScopeKeyDown);
					}
				}
			},
			renderQuestionHintContent() {
				const content = main_core.Dom.create('span', {
					props: {
						className: 'ui-hint-content',
						id: QUESTION_HINT_TEXT_ID
					}
				});
				content.innerHTML = this.$Bitrix.Loc.getMessage('BI_GROUP_SCOPE_HINT_MSGVER_1').replace('[link]', '<button type="button" class="scope-hint-link">').replace('[/link]', '</button>');
				const link = content.querySelector('.scope-hint-link');
				if (link) {
					main_core.Event.bind(link, 'click', () => top.BX.Helper.show('redirect=detail&code=25556500'));
					main_core.Event.bind(link, 'keydown', this.onQuestionHintLinkKeyDown);
					main_core.Event.bind(link, 'blur', this.onQuestionHintBlur);
				}
				return content;
			},
			showQuestionHint({
				byKeyboard = false
			} = {}) {
				clearTimeout(this.questionHintHideTimeout);
				if (byKeyboard) {
					this.holdEscape();
				}
				if (this.questionHint) {
					return;
				}
				const anchor = this.$refs.groupScopes;
				this.questionHint = new main_popup.Popup({
					id: QUESTION_HINT_ID,
					className: 'ui-hint-popup ui-hint-popup-interactivity',
					ariaLabel: this.$Bitrix.Loc.getMessage('BI_GROUP_SCOPE_HINT_BUTTON_ARIA'),
					bindElement: anchor,
					bindOptions: {
						position: 'bottom'
					},
					targetContainer: getHintTargetContainer(anchor),
					content: this.renderQuestionHintContent(),
					darkMode: true,
					autoHide: false,
					closeByEsc: false,
					cacheable: false,
					focusTrap: false,
					animation: 'fading',
					angle: true,
					width: 244,
					offsetTop: -4,
					events: {
						onDestroy: () => {
							this.questionHint = null;
							this.isQuestionHintShown = false;
						}
					}
				});
				this.questionHint.show();
				this.isQuestionHintShown = true;
				this.alignQuestionHintAngle(anchor);
				const container = this.questionHint.getPopupContainer();
				main_core.Event.bind(container, 'mouseenter', () => {
					this.isCursorOnQuestionHint = true;
				});
				main_core.Event.bind(container, 'mouseleave', () => {
					this.isCursorOnQuestionHint = false;
					this.hideQuestionHintLater();
				});
			},
			alignQuestionHintAngle(anchor) {
				const anchorRect = anchor.getBoundingClientRect();
				const popupRect = this.questionHint.getPopupContainer().getBoundingClientRect();
				this.questionHint.setAngle({
					offset: anchorRect.left + anchorRect.width / 2 - popupRect.left - POPUP_ANGLE_HALF_WIDTH
				});
			},
			hideQuestionHint({
				byEscape = false
			} = {}) {
				clearTimeout(this.questionHintHideTimeout);
				this.isCursorOnQuestionHint = false;
				// The state is reset first: removing the focused link blurs it, and the blur comes back here.
				const questionHint = this.questionHint;
				this.questionHint = null;
				this.isQuestionHintShown = false;
				if (this.isQuestionHintHoldingEscape) {
					this.isQuestionHintHoldingEscape = false;
					this.escapeLock.unlock({
						byEscape
					});
				}
				questionHint?.destroy();
			},
			hideQuestionHintLater() {
				clearTimeout(this.questionHintHideTimeout);
				this.questionHintHideTimeout = setTimeout(() => {
					if (!this.isCursorOnQuestionHint && !this.isQuestionHintFocused()) {
						this.hideQuestionHint();
					}
				}, QUESTION_HINT_HIDE_DELAY);
			},
			isQuestionHintFocused() {
				const active = document.activeElement;
				return active === this.$refs.groupScopes || Boolean(this.questionHint?.getPopupContainer().contains(active));
			},
			focusQuestionQuietly() {
				this.isQuestionFocusQuiet = true;
				this.$refs.groupScopes.focus();
				this.isQuestionFocusQuiet = false;
			},
			onQuestionFocus(event) {
				if (!this.isQuestionFocusQuiet && isKeyboardFocus(event.currentTarget)) {
					this.showQuestionHint({
						byKeyboard: true
					});
				}
			},
			onQuestionHintBlur(event) {
				const next = event.relatedTarget;
				const isInside = next === this.$refs.groupScopes || this.questionHint?.getPopupContainer().contains(next);
				if (!isInside && !this.isCursorOnQuestionHint) {
					this.hideQuestionHint();
				}
			},
			onQuestionKeyDown(event) {
				if (event.key === 'Enter') {
					// Enter takes the focus to the link of the hint instead of the click that hides it.
					event.preventDefault();
					this.showQuestionHint({
						byKeyboard: true
					});
					this.questionHint?.getPopupContainer().querySelector('.scope-hint-link')?.focus();
					return;
				}
				if (event.key === 'Escape' && this.questionHint) {
					this.holdEscape();
					this.hideQuestionHint({
						byEscape: true
					});
				}
			},
			/** The Esc that hides the hint is released later; the window must not close on it. */
			holdEscape() {
				if (!this.isQuestionHintHoldingEscape) {
					this.isQuestionHintHoldingEscape = true;
					this.escapeLock.lock();
				}
			},
			onQuestionHintLinkKeyDown(event) {
				if (event.key === 'Escape') {
					this.holdEscape();
					this.hideQuestionHint({
						byEscape: true
					});
					this.focusQuestionQuietly();
					return;
				}
				if (event.key !== 'Tab') {
					return;
				}

				// The hint lies outside the order of the window: Tab leaves it for the controls around "?".
				event.preventDefault();
				this.hideQuestionHint();
				if (event.shiftKey) {
					this.focusQuestionQuietly();
					return;
				}
				ui_a11y.FocusNavigator.focusNext(this.$el.closest('.popup-window') ?? document.body, {
					from: this.$refs.groupScopes,
					wrap: true
				});
			}
		},
		mounted() {
			this.attachHintHandlers();
		},
		updated() {
			this.attachHintHandlers();
		},
		beforeUnmount() {
			if (this.dialog) {
				this.dialog.destroy();
			}
			this.dialog = null;
			this.hideQuestionHint();
			this.hideMoreScopesHint();
			this.hideSystemScopesHint();
			const node = this.$el.querySelector('.group-scope-hint');
			if (node) {
				main_core.Event.unbindAll(node);
			}
			const scopeName = this.$el.querySelector('.scope-list-system');
			if (scopeName) {
				main_core.Event.unbindAll(scopeName);
			}
		},
		emits: ['onGroupScopeAdd', 'onGroupScopeRemove'],
		components: {
			BIcon: ui_iconSet_api_vue.BIcon
		},
		template: `
		<div class="group-scope-selector">
			<template v-if="canEdit">
				<span class="group-scope-title" :id="titleId">{{ scopeTitle }}</span>
				<button
					type="button"
					class="scope-list scope-list-group"
					:aria-expanded="isDialogOpen ? 'true' : 'false'"
					:aria-describedby="scopeButtonDescribedBy"
					ref="scopeButton"
					@click="openScopeSelector"
					@focus="onScopeButtonFocus"
					@blur="hideMoreScopesHint()"
					@keydown="onScopeButtonKeyDown"
					v-html="scopeButtonHtml"
				></button>
				<visually-hidden v-if="hasMoreScopes" :id="scopeNamesId">{{ scopeNames }}</visually-hidden>
			</template>
			<template v-else>
				<span
					class="scope-list scope-list-group"
					v-html="scopeText"
				></span>
				<visually-hidden :id="systemScopeReasonId">{{ systemScopeReason }}</visually-hidden>
			</template>
			<button
				type="button"
				class="group-scope-list-hint"
				ref="groupScopes"
				:aria-label="$Bitrix.Loc.getMessage('BI_GROUP_SCOPE_HINT_BUTTON_ARIA')"
				:aria-describedby="isQuestionHintShown ? questionHintTextId : null"
				@mouseenter="showQuestionHint()"
				@mouseleave="hideQuestionHintLater"
				@click="hideQuestionHint()"
				@focus="onQuestionFocus"
				@blur="onQuestionHintBlur"
				@keydown="onQuestionKeyDown"
			>
				<BIcon
					:name="set.QUESTION"
					:size="20"
					color="var(--ui-color-base-4)"
					aria-hidden="true"
				></BIcon>
			</button>
		</div>
	`
	};

	// eslint-disable-next-line no-unused-vars

	const DIALOG_HEIGHT = 370;
	const DashboardScopeSelector = {
		props: {
			dashboard: {
				/** @type Dashboard */
				type: Object,
				required: true
			}
		},
		inject: {
			escapeLock: {
				default: () => ({
					lock: () => {},
					unlock: () => {}
				})
			}
		},
		compilerOptions: {
			// <visually-hidden> comes from ui.a11y as a custom element, so it is not looked up among components.
			isCustomElement: tag => tag === 'visually-hidden'
		},
		data() {
			return {
				initialScopedIds: [],
				isDialogOpen: false
			};
		},
		beforeUnmount() {
			if (this.dialog) {
				this.dialog.destroy();
			}
			this.dialog = null;
			this.hideMoreScopesHint();
			if (this.hintManagers) {
				this.hintManagers.forEach(manager => {
					if (manager.popup) {
						manager.popup.destroy();
					}
				});
				this.hintManagers = [];
			}
			const node = this.$el.querySelector('.scope-hint');
			if (node) {
				main_core.Event.unbindAll(node);
			}
		},
		computed: {
			visibleScopes() {
				return this.scopes.slice(0, 3);
			},
			scopes() {
				return [...this.dashboard.scopes];
			},
			hasMoreScopes() {
				return this.scopes.length > 3;
			},
			scopeNames() {
				return this.scopes.map(scope => scope.name).join(', ');
			},
			scopeNamesId() {
				return `biconnector-dashboard-group-row-scope-names-${this.dashboard.id}`;
			},
			isGroupScope() {
				return scopeCode => this.$store.getters.isGroupScope(this.dashboard.id, scopeCode);
			},
			scopeText() {
				const formattedScopes = [];
				for (const [index, scope] of this.visibleScopes.entries()) {
					const name = scope.name;
					const suffix = index < this.visibleScopes.length - 1 ? ', ' : '';
					const element = `
					<span 
						class="scope-name"
						title="${main_core.Text.encode(scope.name)}"
					>
						${main_core.Text.encode(name + suffix)}
					</span>
				`;
					formattedScopes.push(element);
				}
				if (this.scopes.length <= 3) {
					return formattedScopes.join('');
				}
				return this.$Bitrix.Loc.getMessage('BI_GROUP_SCOPES_DASHBOARD').replace('#FIRST_SCOPES#', formattedScopes.join('')).replace('[hint]', '<span class="scope-list scope-list-more scope-hint">').replace('[/hint]', '</span>').replace('#NUMBER#', this.dashboard.scopes.length - 3);
			}
		},
		emits: ['onScopeChange'],
		methods: {
			openSelector() {
				if (!this.dialog) {
					this.initDialog();
				}
				this.hideMoreScopesHint();
				this.initialScopedIds = this.dashboard.scopes.map(scope => scope.code);
				void this.dialog.setHeight(fitDialogHeight(this.$refs.dashboardScopes, DIALOG_HEIGHT));
				this.dialog.show();
			},
			initDialog() {
				const preselectedItems = [];
				const undeselectedItems = [];
				for (const scope of this.dashboard.scopes) {
					preselectedItems.push(['biconnector-superset-scope', scope.code]);
					if (this.isGroupScope(scope.code)) {
						undeselectedItems.push(['biconnector-superset-scope', scope.code]);
					}
				}
				const focusGuard = keepFocusOffClosingSelector(() => this.dialog, () => this.$refs.scopeButton);
				this.dialog = new ui_entitySelector.Dialog({
					id: 'dashboard-scope-selector',
					targetNode: this.$refs.dashboardScopes,
					width: 350,
					height: DIALOG_HEIGHT,
					dropdownMode: true,
					compactView: true,
					showAvatars: false,
					enableSearch: true,
					preload: true,
					preselectedItems,
					undeselectedItems,
					popupOptions: {
						ariaLabel: this.$Bitrix.Loc.getMessage('BI_GROUP_SCOPE_DIALOG_ARIA'),
						className: 'biconnector-dashboard-group-scope-dialog',
						events: {
							onShow: () => {
								focusGuard.onShow();
								this.isDialogOpen = true;
							},
							onClose: () => {
								focusGuard.onClose();
								this.isDialogOpen = false;
							}
						}
					},
					entities: [{
						id: 'biconnector-superset-scope',
						dynamicLoad: true,
						dynamicSearch: true
					}],
					events: {
						'Item:onSelect': this.handleScopeAdd,
						'Item:onDeselect': this.handleScopeRemove,
						onHide: this.handleDialogHide,
						onLoad: () => {
							this.addHintsForUndeselectedScopes();
						}
					}
				});
				this.dialog.getPopup().setOffset({
					offsetLeft: -320
				});
				this.dialog.adjustPosition();
				main_core.Dom.addClass(this.dialog.getContainer(), 'biconnector-scope-selector');
			},
			addHintsForUndeselectedScopes() {
				if (!this.dialog) {
					return;
				}
				const undeselectedItems = [];
				for (const scope of this.scopes) {
					const groupNameList = this.$store.getters.getGroupsNameForDashboardScope(this.dashboard.id, scope.code);
					if (groupNameList.length > 0) {
						undeselectedItems.push({
							scopeName: scope.name,
							groupNameList
						});
					}
				}
				undeselectedItems.forEach(mapItem => {
					const scopeName = mapItem.scopeName;
					const groupNameList = mapItem.groupNameList;
					this.createHintForUndeselectebleScope(scopeName, groupNameList);
				});
			},
			handleScopeAdd(event) {
				const addedItem = event.getData().item;
				const scopes = this.scopes;
				scopes.push({
					code: addedItem.getId(),
					name: addedItem.getTitle()
				});
				this.$store.commit('setDashboardScopes', {
					dashboardId: this.dashboard.id,
					scopes
				});
				this.$emit('onScopeChange');
			},
			handleScopeRemove(event) {
				const removedItem = event.getData().item;
				const scopes = this.scopes.filter(item => item.code !== removedItem.id);
				this.$store.commit('setDashboardScopes', {
					dashboardId: this.dashboard.id,
					scopes
				});
				this.$emit('onScopeChange');
			},
			handleDialogHide(event) {
				const wasChanged = !Store.areSetsEqual(new Set(this.initialScopedIds), new Set(this.dashboard.scopes.map(scope => scope.code)));
				main_core_events.EventEmitter.emit('BIConnector.GroupPopup.DashboardScopeSelector:onDialogHide', {
					isScopeListEdited: wasChanged
				});
			},
			showMoreScopesHint({
				byKeyboard = false
			} = {}) {
				const hintNode = this.$el.querySelector('.scope-hint');
				if (hintNode) {
					if (byKeyboard) {
						this.holdScopesHintEscape();
					}
					const names = this.scopes.slice(3).map(scope => main_core.Text.encode(scope.name)).join(', ');
					this.hintManager = createScopesHint(this.moreScopesHint);
					this.hintManager.show(hintNode, names, false);
				}
			},
			hideMoreScopesHint({
				byEscape = false
			} = {}) {
				this.hintManager?.hide();
				if (this.isScopesHintHoldingEscape) {
					this.isScopesHintHoldingEscape = false;
					this.escapeLock.unlock({
						byEscape
					});
				}
			},
			/** The hint shown by the keyboard is hidden by Esc, which must not close the window then. */
			holdScopesHintEscape() {
				if (!this.isScopesHintHoldingEscape) {
					this.isScopesHintHoldingEscape = true;
					this.escapeLock.lock();
				}
			},
			onScopeButtonKeyDown(event) {
				if (event.key === 'Escape' && this.isScopesHintHoldingEscape) {
					this.hideMoreScopesHint({
						byEscape: true
					});
				}
			},
			onGroupScopeChanged() {
				this.dialog?.destroy();
				this.dialog = null;
				this.isDialogOpen = false;
			},
			onScopeButtonFocus(event) {
				if (event.currentTarget.matches(':focus-visible') && !this.isDialogOpen) {
					this.showMoreScopesHint({
						byKeyboard: true
					});
				}
			},
			attachHintHandlers() {
				const node = this.$el.querySelector('.scope-hint');
				if (node) {
					main_core.Event.unbindAll(node);
					main_core.Event.bind(node, 'mouseenter', () => this.showMoreScopesHint());
					main_core.Event.bind(node, 'mouseleave', () => this.hideMoreScopesHint());
				}
			},
			createHintForUndeselectebleScope(scopeName, groupNameList) {
				const popupContent = this.dialog.getPopup().getContentContainer();
				const tagContentNode = this.findSelectorItemByTitle(popupContent, scopeName);
				this.hintManagers = this.hintManagers ?? [];
				let hintText = '';
				if (groupNameList.length === 1) {
					hintText = main_core.Loc.getMessage('DASHBOARD_PARAMS_SELECTOR_NO_DELETE_GROUP_SCOPE', {
						'#GROUP_NAME#': main_core.Text.encode(groupNameList[0])
					});
				} else {
					const contextText = main_core.Loc.getMessage('DASHBOARD_PARAMS_SELECTOR_NO_DELETE_GROUP_SCOPE_MANY');
					const groupListHtml = `<ul style="margin: 3px 0; padding-left: 20px;">${groupNameList.map(groupName => `<li>${main_core.Text.encode(groupName)}</li>`).join('')}</ul>`;
					hintText = contextText + groupListHtml;
				}
				const hintId = `scope-hint-dash-${this.dashboard.id}-${scopeName.replaceAll(/\s/g, '-')}`;
				const hintManager = BX.UI.Hint.createInstance({
					id: hintId,
					popupParameters: {
						offsetLeft: 340,
						offsetTop: -45,
						autoHide: true,
						width: 330,
						angle: {
							position: 'left',
							offset: 15
						}
					}
				});
				this.hintManagers.push(hintManager);
				main_core.Event.bind(tagContentNode, 'click', () => {
					hintManager.show(tagContentNode, hintText, false, false);
				});
				main_core.Event.bind(tagContentNode, 'mouseleave', () => {
					hintManager.hide();
				});
			},
			findSelectorItemByTitle(rootElement, titleText) {
				const items = rootElement.querySelectorAll('.ui-selector-item');
				for (const item of items) {
					const titleElement = item.querySelector('.ui-selector-item-title');
					if (titleElement && titleElement.textContent.trim() === titleText) {
						return item;
					}
				}
				return null;
			}
		},
		mounted() {
			this.moreScopesHint = {
				id: `dashboard-scope-hint-${this.dashboard.id}`,
				popupParameters: {
					bindOptions: {
						position: 'bottom'
					},
					width: 190,
					offsetLeft: -80,
					angle: {
						position: 'top',
						offset: 130
					},
					cacheable: false
				}
			};
			this.attachHintHandlers();
		},
		updated() {
			this.attachHintHandlers();
		},
		template: `
		<div class="group-dashboard-scopes-container">
			<button
				type="button"
				class="scope-list scope-list-dashboard"
				:aria-expanded="isDialogOpen ? 'true' : 'false'"
				:aria-describedby="hasMoreScopes ? scopeNamesId : null"
				ref="scopeButton"
				@click="openSelector"
				@focus="onScopeButtonFocus"
				@blur="hideMoreScopesHint()"
				@keydown="onScopeButtonKeyDown"
				v-if="scopes.length > 0"
				v-html="scopeText"
			></button>
			<button
				type="button"
				class="scope-list-empty"
				:aria-expanded="isDialogOpen ? 'true' : 'false'"
				ref="scopeButton"
				@click="openSelector"
				v-else
			>
				{{$Bitrix.Loc.getMessage('BI_GROUP_DASHBOARD_SCOPES_EMPTY')}}
			</button>
			<visually-hidden v-if="hasMoreScopes" :id="scopeNamesId">{{ scopeNames }}</visually-hidden>
			<span ref="dashboardScopes"></span>
		</div>
	`
	};

	const DashboardItem = {
		props: {
			dashboard: {
				/** @type Dashboard */
				type: Object,
				required: true
			}
		},
		computed: {
			iconPath() {
				if (this.dashboard.type === DashboardType.system) {
					return '/bitrix/images/biconnector/database-connections/system.svg';
				}
				if (this.dashboard.type === DashboardType.market) {
					return '/bitrix/images/biconnector/superset-dashboard-selector/icon-type-market.webp';
				}
				return '/bitrix/images/biconnector/superset-dashboard-selector/icon-type-custom.webp';
			},
			set() {
				return ui_iconSet_api_vue.Outline;
			},
			removeLabel() {
				return this.$Bitrix.Loc.getMessage('BI_GROUP_DASHBOARD_REMOVE_ARIA', {
					'#NAME#': this.dashboard.name
				});
			}
		},
		methods: {
			onRemoveClick() {
				main_core_events.EventEmitter.emit('BIConnector.GroupPopup.DashboardList:onDashboardRemove', {
					isDashboardListEdited: true
				});
				this.$emit('onDashboardRemove', {
					dashboardId: this.dashboard.id
				});
				this.emitDashboardChange();
			},
			emitDashboardChange() {
				this.$emit('onDashboardChange');
			},
			onGroupScopeChanged() {
				this.$refs.scopeSelector.onGroupScopeChanged();
			}
		},
		emits: ['onDashboardChange', 'onDashboardRemove'],
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			DashboardScopeSelector
		},
		template: `
		<div class="group-dashboard">
			<img class="group-dashboard-icon" :src="iconPath" width="32" height="32" alt="Dashboard icon">
			<div class="group-dashboard-name" :title="dashboard.name">{{dashboard.name}}</div>
			<DashboardScopeSelector :dashboard="dashboard" ref="scopeSelector" @on-scope-change="emitDashboardChange"/>
			<button
				type="button"
				class="group-dashboard-remove-icon"
				:aria-label="removeLabel"
				@click="onRemoveClick"
			>
				<BIcon
					:name="set.CROSS_L"
					:size="20"
					color="var(--ui-color-base-4)"
					aria-hidden="true"
				></BIcon>
			</button>
		</div>
	`
	};

	const DeletionWarningPopup = {
		emits: ['confirm', 'close'],
		props: {
			// The removal confirmed in the selector keeps its item, so the focus may go back to it.
			restoreFocusOnConfirm: {
				type: Boolean,
				default: false
			}
		},
		setup() {
			return {
				ButtonSize: ui_vue3_components_button.ButtonSize,
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				Outline: ui_iconSet_api_core.Outline
			};
		},
		data() {
			return {
				popupId: 'biconnector-dashboard-deletion',
				titleId: 'biconnector-dashboard-deletion-title',
				textId: 'biconnector-dashboard-deletion-text',
				dontShow: false,
				confirmed: false
			};
		},
		computed: {
			popupOptions() {
				return {
					id: this.popupId,
					className: 'biconnector-dashboard-group-confirm-popup',
					ariaLabelledBy: this.titleId,
					ariaDescribedBy: this.textId,
					focusTrap: true,
					closeByEsc: true,
					content: this.$refs.content,
					width: 410,
					padding: 12,
					borderRadius: '16px',
					autoHide: true,
					overlay: true,
					events: {
						onPopupClose: this.closePopup
					},
					fixed: true
				};
			}
		},
		methods: {
			closePopup() {
				if (!this.popupInstance) {
					return;
				}
				const popup = this.popupInstance;
				this.popupInstance = null;
				if (this.confirmed && !this.restoreFocusOnConfirm) {
					// The removed element is gone, so the owner of the list puts the focus itself.
					popup.getFocusTrap()?.setRestoreFocus(false);
				}
				popup.destroy();
				this.$emit('close', {
					confirmed: this.confirmed
				});
			},
			onConfirm() {
				if (!this.popupInstance) {
					return;
				}
				this.confirmed = true;
				this.$emit('confirm', {
					dontShow: this.dontShow
				});
				this.closePopup();
			},
			getPopupText() {
				return this.$Bitrix.Loc.getMessage('BI_GROUP_SAVE_WARN_TEXT_MSGVER_1');
			}
		},
		mounted() {
			// Kept out of the reactive data: a proxy of the popup cannot reach its private fields.
			this.popupInstance = new main_popup.Popup(this.popupOptions);
			this.popupInstance.show();
		},
		beforeUnmount() {
			this.closePopup();
		},
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			UiButton: ui_vue3_components_button.Button
		},
		template: `
		<div ref="content" class="group-warn-popup">
			<div class="group-warn-popup-title-block">
				<div class="group-warn-popup-title" :id="titleId">
					{{ $Bitrix.Loc.getMessage('BI_GROUP_SAVE_WARN_TITLE') }}
				</div>
				<button
					type="button"
					class="group-warn-popup-close"
					:aria-label="$Bitrix.Loc.getMessage('BI_GROUP_CLOSE_ARIA')"
					@click="closePopup"
				>
					<BIcon
						:name="Outline.CROSS_L"
						:size="24"
						color="#A7A7A7"
						aria-hidden="true"
					></BIcon>
				</button>
			</div>
			<div class="group-warn-popup-box" :id="textId" v-html="getPopupText()"></div>
			<div class="group-warn-popup-buttons">
				<UiButton
					:text="$Bitrix.Loc.getMessage('BI_GROUP_SAVE_WARN_YES')"
					:size="ButtonSize.MEDIUM"
					:style="AirButtonStyle.FILLED"
					@click="onConfirm"
				/>
				<UiButton
					:text="$Bitrix.Loc.getMessage('BI_GROUP_SAVE_WARN_NO')"
					:size="ButtonSize.MEDIUM"
					:style="AirButtonStyle.PLAIN"
					@click="closePopup"
				/>
			</div>
		</div>
	`
	};

	const TitleEditor = {
		props: {
			canEdit: {
				type: Boolean,
				required: true
			}
		},
		data() {
			return {
				editMode: false
			};
		},
		inject: {
			escapeLock: {
				default: () => ({
					lock: () => {},
					unlock: () => {}
				})
			}
		},
		directives: {
			hint: ui_vue3_directives_hint.hint
		},
		computed: {
			namePlaceholder() {
				return this.isNewGroup ? this.$Bitrix.Loc.getMessage('BI_GROUP_NAME_NEW') : '';
			},
			displayedGroupName() {
				if (this.isNewGroup && !this.groupName) {
					return this.namePlaceholder;
				}
				return this.groupName;
			},
			isNewGroup() {
				return this.$store.getters.isNewGroup;
			},
			groupName: {
				get() {
					return this.$store.getters.groupName;
				},
				set(value) {
					this.$store.commit('setGroupName', value);
				}
			},
			set() {
				return ui_iconSet_api_vue.Outline;
			},
			nameHintOptions() {
				return {
					text: this.$Bitrix.Loc.getMessage('BI_GROUP_SYSTEM_NAME_HINT'),
					popupOptions: {
						bindOptions: {
							position: 'bottom'
						},
						width: 220,
						offsetLeft: 40,
						angle: {
							position: 'top',
							offset: 0
						}
					}
				};
			}
		},
		methods: {
			setEditMode() {
				this.editMode = true;
				this.escapeLock.lock();
				this.$nextTick(() => {
					this.$refs.nameInput.focus();
				});
			},
			setViewMode({
				byEscape = false
			} = {}) {
				// The field removed by the keydown still sends its blur: the edit is left once.
				if (!this.editMode) {
					return false;
				}
				this.editMode = false;
				this.escapeLock.unlock({
					byEscape
				});
				this.$emit('onNameUpdate');
				return true;
			},
			onNameKeyDown(event) {
				// Enter and Esc of an input method finish its composition, not the editing of the name.
				if (event.key !== 'Enter' && event.key !== 'Escape' || event.isComposing) {
					return;
				}
				event.preventDefault();
				if (this.setViewMode({
					byEscape: event.key === 'Escape'
				})) {
					this.$nextTick(() => {
						this.$refs.editButton?.focus();
					});
				}
			}
		},
		emits: ['onNameUpdate'],
		components: {
			BIcon: ui_iconSet_api_vue.BIcon
		},
		template: `
		<div class="group-header-title" :style="{ width: editMode ? '80%' : 'auto' }">
			<template v-if="canEdit">
				<input
					v-if="editMode"
					class="group-name-input"
					data-testid="biconnector-dashboard-group-name-input"
					:aria-label="$Bitrix.Loc.getMessage('BI_GROUP_NAME_INPUT_ARIA')"
					@blur="setViewMode()"
					@keydown="onNameKeyDown"
					v-model="groupName"
					ref="nameInput"
					:placeholder="namePlaceholder"
				>
				<template v-else>
					<div class="group-name" data-testid="biconnector-dashboard-group-name">{{displayedGroupName}}</div>
					<button
						type="button"
						class="group-name-edit-icon"
						data-testid="biconnector-dashboard-group-name-edit"
						:aria-label="$Bitrix.Loc.getMessage('BI_GROUP_NAME_EDIT_ARIA')"
						ref="editButton"
						@click="setEditMode"
					>
						<BIcon
							:name="set.EDIT_L"
							:size="20"
							color="var(--ui-color-base-4)"
							aria-hidden="true"
						></BIcon>
					</button>
				</template>
			</template>
			<template v-else>
				<div
					class="group-name"
					data-testid="biconnector-dashboard-group-name"
					v-hint="nameHintOptions"
				>{{displayedGroupName}}</div>
			</template>
		</div>
	`
	};

	const GROUP_POPUP_ID = 'biconnector-dashboard-group';

	const App = {
		mounted() {
			main_core_events.EventEmitter.subscribe('BIConnector.Internal.GroupPopup:onPopupClose', this.onGroupPopupClose);
		},
		beforeUnmount() {
			main_core_events.EventEmitter.unsubscribe('BIConnector.Internal.GroupPopup:onPopupClose', this.onGroupPopupClose);
		},
		data() {
			return {
				deletionWarning: {
					popupShown: false,
					dashboardId: null,
					source: null,
					index: -1
				}
			};
		},
		computed: {
			isNoDashboards() {
				return this.$store.state.group.dashboardIds.length === 0;
			},
			dashboards() {
				return this.$store.getters.groupDashboardsData;
			},
			isSystemGroup() {
				return this.$store.getters.isSystemGroup;
			},
			isSaveEnabled() {
				return this.$store.getters.isSaveEnabled;
			},
			isLoading() {
				return this.$store.getters.isLoading;
			},
			isDashboardListScrollable() {
				if (this.isSaveEnabled) {
					return this.dashboards.length > 6;
				}
				return this.dashboards.length > 7;
			},
			set() {
				return ui_iconSet_api_vue.Outline;
			}
		},
		methods: {
			handleDeletionConfirmationRequest(event) {
				this.deletionWarning.dashboardId = event.dashboardId;
				this.deletionWarning.source = event.source;
				this.deletionWarning.popupShown = true;
			},
			updateRight() {
				main_core_events.EventEmitter.emit('BIConnector.GroupPopup:onGroupUpdated', {
					group: main_core.Runtime.clone(this.$store.getters.groupData),
					dashboards: main_core.Runtime.clone(this.$store.getters.dashboards)
				});
			},
			onGroupScopeAdd(event) {
				this.$store.commit('addGroupScope', event);
				this.updateRight();
				for (const dashboardItem of this.$refs.dashboardItem ?? []) {
					dashboardItem.onGroupScopeChanged();
				}
			},
			onGroupScopeRemove(event) {
				this.$store.commit('removeGroupScope', event);
				this.updateRight();
				for (const dashboardItem of this.$refs.dashboardItem ?? []) {
					dashboardItem.onGroupScopeChanged();
				}
			},
			onDashboardRemove(event) {
				const dashboardId = event.dashboardId;
				if (this.isSaveEnabled && this.$store.getters.shouldShowDeleteWarning(dashboardId)) {
					this.handleDeletionConfirmationRequest({
						dashboardId,
						source: 'row'
					});
				} else {
					const index = this.dashboards.findIndex(dashboard => dashboard.id === dashboardId);
					this.$store.commit('removeDashboard', dashboardId);
					this.updateRight();
					this.focusAfterRemoval(index);
				}
			},
			focusAfterRemoval(index) {
				this.$nextTick(() => {
					// The selector of the reports keeps the focus while it is open.
					if (this.$refs.dashboardSelector?.dialog?.isOpen()) {
						return;
					}
					const removeButtons = this.$refs.dashboardList?.querySelectorAll('.group-dashboard-remove-icon') ?? [];
					const target = removeButtons[index] ?? removeButtons[index - 1] ?? this.$refs.dashboardSelector?.$refs.addDashboardButton;
					target?.focus({
						preventScroll: true
					});
				});
			},
			confirmDashboardDeletion() {
				const {
					dashboardId,
					source
				} = this.deletionWarning;
				// A tag is removed once the confirmation is closed: the selector then moves the focus off it.
				if (source === 'tag') {
					return;
				}
				this.deletionWarning.index = this.dashboards.findIndex(dashboard => dashboard.id === dashboardId);
				this.removeConfirmedDashboard(dashboardId);
			},
			onDeletionWarningClose({
				confirmed
			}) {
				const {
					dashboardId,
					source,
					index
				} = this.deletionWarning;
				if (confirmed && source === 'tag') {
					this.removeConfirmedDashboard(dashboardId);
				}
				this.$refs.dashboardSelector?.resetDialog();
				this.deletionWarning.dashboardId = null;
				this.deletionWarning.source = null;
				this.deletionWarning.index = -1;
				this.deletionWarning.popupShown = false;
				if (confirmed && source === 'row') {
					this.focusAfterRemoval(index);
				}
			},
			removeConfirmedDashboard(dashboardId) {
				this.$store.commit('removeDashboard', dashboardId);
				this.$refs.dashboardSelector?.deselect(dashboardId);
				this.updateRight();
			},
			saveGroup() {
				if (this.isLoading) {
					return;
				}
				this.ensureNewGroupName();
				this.$store.commit('setIsLoading', true);
				main_core.ajax.runAction('biconnector.group.save', {
					data: {
						group: this.$store.getters.groupData,
						dashboards: [...this.$store.getters.dashboards.values()]
					}
				}).then(() => {
					this.$store.commit('setIsLoading', false);
					this.closePopup();
					ui_a11y.LiveAnnouncer.announce(this.$Bitrix.Loc.getMessage('BI_GROUP_SAVED_ARIA'));
					main_core_events.EventEmitter.emit('BIConnector.GroupPopup:onGroupSaved', {
						group: main_core.Runtime.clone(this.$store.getters.groupData),
						dashboards: main_core.Runtime.clone(this.$store.getters.dashboards),
						isTitleEdited: this.$store.getters.isTitleEdited,
						isDashboardListEdited: this.$store.getters.isDashboardListEdited,
						isScopeListEdited: this.$store.getters.isScopeListEdited
					});
				}).catch(response => {
					ui_notification.Center.notify({
						content: biconnector_errorMessage.resolveErrorHtml(response, this.$Bitrix.Loc.getMessage('BI_GROUP_SAVE_ERROR'))
					});
					this.$store.commit('setIsLoading', false);
				});
			},
			ensureNewGroupName() {
				if (this.$store.getters.isNewGroup && !this.$store.getters.groupName) {
					this.$store.commit('setEmptyGroupName', this.$Bitrix.Loc.getMessage('BI_GROUP_NAME_NEW'));
				}
			},
			closePopup() {
				const popup = main_popup.PopupManager.getPopupById(GROUP_POPUP_ID);
				popup.close();
			},
			onGroupPopupClose() {
				main_core_events.EventEmitter.emit('BIConnector.GroupPopup:onPopupClose', {
					group: this.$store.getters.groupData,
					isTitleEdited: this.$store.getters.isTitleEdited,
					isDashboardListEdited: this.$store.getters.isDashboardListEdited,
					isScopeListEdited: this.$store.getters.isScopeListEdited
				});
			}
		},
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			DashboardItem,
			DashboardSelector,
			GroupScopeSelector,
			TitleEditor,
			DeletionWarningPopup
		},
		template: `
		<div class="group-header">
			<TitleEditor @on-name-update="updateRight" :can-edit="!isSystemGroup"/>
			<div class="group-header-controls">
				<button
					type="button"
					class="group-close"
					data-testid="biconnector-dashboard-group-close"
					:aria-label="$Bitrix.Loc.getMessage('BI_GROUP_CLOSE_ARIA')"
					@click="closePopup"
				>
					<BIcon
						:name="set.CROSS_L"
						:size="20"
						color="var(--ui-color-base-4)"
						aria-hidden="true"
					></BIcon>
				</button>
			</div>
		</div>
		<div class="group-button-panel">
			<div class="group-button-wrapper">
				<DashboardSelector
					:dashboards="dashboards"
					@on-dashboards-change="updateRight"
					@on-before-remove-confirmation="handleDeletionConfirmationRequest"
					ref="dashboardSelector"
				/>
			</div>
			<GroupScopeSelector @on-group-scope-add="onGroupScopeAdd" @on-group-scope-remove="onGroupScopeRemove" :can-edit="!isSystemGroup"/>
		</div>
		<div class="group-dashboard-empty" v-if="isNoDashboards">
			<div class="group-dashboard-empty-image"></div>
			<div class="group-dashboard-empty-title">{{ $Bitrix.Loc.getMessage('BI_GROUP_EMPTY_TITLE') }}</div>
			<div class="group-dashboard-empty-subtitle">{{ $Bitrix.Loc.getMessage('BI_GROUP_EMPTY_SUBTITLE') }}</div>
		</div>
		<div
			class="group-dashboard-list"
			:class="{'group-dashboard-list-scroll': isDashboardListScrollable}"
			ref="dashboardList"
			v-else
		>
			<DashboardItem
				v-for="dashboard of dashboards"
				:key="dashboard.id"
				ref="dashboardItem"
				:dashboard="dashboard"
				@on-dashboard-change="updateRight"
				@on-dashboard-remove="onDashboardRemove"
			/>
		</div>
		<div class="group-footer" v-if="isSaveEnabled">
			<button
				type="button"
				:class="['ui-btn --air ui-btn-lg --style-filled ui-btn-no-caps', {'ui-btn-disabled ui-btn-wait': isLoading}]"
				:aria-disabled="isLoading ? 'true' : null"
				ref="saveButton"
				@click="saveGroup"
			>
				{{ $Bitrix.Loc.getMessage('BI_GROUP_SAVE') }}
			</button>
			<button
				type="button"
				class="ui-btn --air ui-btn-lg --style-plain ui-btn-no-caps"
				@click="closePopup"
			>
				{{ $Bitrix.Loc.getMessage('BI_GROUP_SAVE_CANCEL_MSGVER_1') }}
			</button>
		</div>
		<div class="group-loader" v-if="isLoading"></div>
		<DeletionWarningPopup
			v-if="deletionWarning.popupShown"
			:restore-focus-on-confirm="deletionWarning.source === 'item'"
			@confirm="confirmDashboardDeletion"
			@close="onDeletionWarningClose"
		/>
	`
	};

	class DashboardGroup {
		static open(appParams = {}) {
			// The popup is not cacheable, so it exists only while it is open.
			if (main_popup.PopupManager.isPopupExists(GROUP_POPUP_ID)) {
				return;
			}
			const app = this.getApp(appParams);
			const popup = new main_popup.Popup({
				id: GROUP_POPUP_ID,
				className: 'biconnector-dashboard-group-popup',
				ariaLabel: main_core.Loc.getMessage('BI_GROUP_POPUP_ARIA'),
				focusTrap: {
					initialFocus: () => DashboardGroup.focusOnOpen(popup.getContentContainer())
				},
				closeByEsc: true,
				width: 800,
				height: 560,
				overlay: true,
				closeIcon: false,
				autoHide: true,
				padding: 0,
				cacheable: false,
				content: '<div id="app"></div>',
				events: {
					onPopupClose: () => {
						main_core_events.EventEmitter.emit('BIConnector.Internal.GroupPopup:onPopupClose');
						app.unmount();
					}
				}
			});
			// Mounted first: the focus trap of a popup with no animation looks for the first control within show().
			app.mount(popup.getContentContainer().querySelector('#app'));
			popup.show();
		}

		/**
		 * The window opened by the pointer still shows where the focus has landed: the browser draws no
		 * :focus-visible after a click, so the first control carries a mark of its own until it loses the focus.
		 */
		static focusOnOpen(container) {
			const target = ui_a11y.FocusNavigator.getFirst(container);
			if (!target) {
				return null;
			}
			main_core.Dom.attr(target, 'data-bic-initial-focus', 'true');
			main_core.Event.bind(target, 'blur', () => main_core.Dom.attr(target, 'data-bic-initial-focus', null), {
				once: true
			});
			target.focus({
				preventScroll: true
			});
			return target;
		}

		/**
		 * Keeps the window open on Esc while a nested state of it, such as the editing of the name, owns the key.
		 */
		static lockEscape() {
			main_popup.PopupManager.getPopupById(GROUP_POPUP_ID)?.setClosingByEsc(false);
		}

		/**
		 * The window closes on the keyup of Esc, so a nested state left by the keydown of Esc gives the key back
		 * to the window only once that Esc is released.
		 */
		static unlockEscape({
			byEscape = false
		} = {}) {
			const unlock = () => {
				main_popup.PopupManager.getPopupById(GROUP_POPUP_ID)?.setClosingByEsc(true);
			};
			if (!byEscape) {
				unlock();
				return;
			}
			const onKeyUp = event => {
				if (event.key !== 'Escape') {
					return;
				}
				main_core.Event.unbind(document, 'keyup', onKeyUp, true);
				unlock();
			};
			main_core.Event.bind(document, 'keyup', onKeyUp, true);
		}
		static getApp(appParams = {}) {
			let group = appParams.groups.find(item => item.id === appParams.groupId);
			if (!group) {
				group = {
					id: 'new_G0',
					name: '',
					type: GroupType.custom,
					scopes: [],
					dashboardIds: []
				};
			}
			const state = {
				group,
				otherGroups: appParams.groups.filter(item => item.id !== appParams.groupId),
				dashboards: appParams.dashboards,
				saveEnabled: appParams.saveEnabled,
				isLoading: false,
				user: appParams.user
			};
			const app = ui_vue3.BitrixVue.createApp({
				name: 'GroupPopupApp',
				data() {
					return {};
				},
				components: {
					App
				},
				computed: {
					componentName() {
						return App;
					}
				},
				// language=Vue
				template: `
				<App/>
			`
			});
			const store = Store.buildStore(state);
			app.use(store);
			app.provide('escapeLock', {
				lock: () => DashboardGroup.lockEscape(),
				unlock: options => DashboardGroup.unlockEscape(options)
			});
			return app;
		}
	}

	exports.DashboardGroup = DashboardGroup;
	exports.GroupType = GroupType;

})(this.BX.BIConnector = this.BX.BIConnector || {}, BX, BX.Event, BX.Main, BX.Vue3, BX.UI.Accessibility, BX.Vue3.Vuex, BX.UI.IconSet, BX.UI.Notification, BX.BIConnector, BX.UI.EntitySelector, BX.UI.IconSet, BX.Vue3.Components, BX.Vue3.Directives);
//# sourceMappingURL=dashboard-group.bundle.js.map
