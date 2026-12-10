/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, main_core_events, ui_a11y, biconnector_focusHint, ui_entitySelector) {
	'use strict';

	/* eslint-disable operator-linebreak */
	class DashboardParametersSelector {
		#isAllowedClearGroups;
		#groups;
		#initialGroups;
		#scopes;
		#initialScopes;
		#params;
		#initialParams;
		#paramList;
		#requiredParamList;
		#groupSelector;
		#paramsSelector;
		#isNew;
		#scopeOwners = new Map();
		#groupsField = null;
		constructor(params) {
			this.#groups = params.groups;
			this.#initialGroups = new Set(params.groups);
			this.#scopes = params.scopes;
			this.#initialScopes = new Set(params.scopes);
			this.#params = params.params;
			this.#initialParams = new Set(params.params);
			this.#isNew = params.isNew ?? false;
			this.#paramList = params.paramList;
			this.#requiredParamList = new Map(Object.entries(params.requiredParamList ?? {}));
			this.activeUrlParamsSelector = params.activeUrlParamsSelector ?? true;
			this.isNewDashboard = params.isNewDashboard ?? false;
			this.#isAllowedClearGroups = params.isAllowedClearGroups ?? false;
		}
		getValues() {
			return {
				groups: this.#groups,
				scopes: this.#scopes,
				params: this.#params
			};
		}
		getLayout() {
			const uid = main_core.Text.getRandom().toLowerCase();
			const groupsTitleId = `dashboard-params-groups-title-${uid}`;
			const paramsTitleId = `dashboard-params-params-title-${uid}`;
			const container = main_core.Tag.render`
			<div class="dashboard-params-container">
				<div class="dashboard-params-title-container">
					<div class="dashboard-params-title">
						<span id="${groupsTitleId}">${main_core.Loc.getMessage('DASHBOARD_PARAMS_SELECTOR_GROUPS')}</span>
						${this.#isAllowedClearGroups ? '' : '<span class="ui-require-sign" aria-hidden="true">*</span>'}
						${this.#renderHintButton(main_core.Loc.getMessage('DASHBOARD_PARAMS_SELECTOR_GROUPS_HINT_ARIA'), main_core.Loc.getMessage('DASHBOARD_PARAMS_SELECTOR_GROUPS_HINT_MSGVER_1'))}
					</div>
				</div>
				<div
					class="dashboard-params-groups-selector"
					role="group"
					aria-labelledby="${groupsTitleId}"
				></div>

				<div class="dashboard-params-title-container">
					<div>
						<div class="dashboard-params-title">
							<span id="${paramsTitleId}">${main_core.Loc.getMessage('DASHBOARD_PARAMS_SELECTOR_PARAMS')}</span>
							${this.isNewDashboard && this.activeUrlParamsSelector ? this.#renderHintButton(main_core.Loc.getMessage('DASHBOARD_PARAMS_SELECTOR_PARAMS_HINT_ARIA'), main_core.Loc.getMessage('DASHBOARD_PARAMS_SELECTOR_PARAMS_HINT')) : ''}
						</div>
					</div>
					<button type="button" class="dashboard-params-list-link">
						${main_core.Loc.getMessage('DASHBOARD_PARAMS_SELECTOR_PARAMS_LIST')}
					</button>
				</div>
				<div
					class="dashboard-params-params-selector"
					role="group"
					aria-labelledby="${paramsTitleId}"
				></div>
			</div>
		`;
			if (!this.#isAllowedClearGroups) {
				const requiredText = new ui_a11y.VisuallyHidden();
				// The leading space keeps the phrase a word of its own in the name of the group.
				requiredText.textContent = ` ${main_core.Loc.getMessage('DASHBOARD_PARAMS_SELECTOR_GROUPS_REQUIRED_ARIA')}`;
				main_core.Dom.append(requiredText, container.querySelector(`#${groupsTitleId}`));
			}
			this.#groupsField = container.querySelector('.dashboard-params-groups-selector');
			BX.UI.Hint.init(container);
			this.#initGroupSelector();
			this.#groupSelector.renderTo(container.querySelector('.dashboard-params-groups-selector'));
			this.#renderStubParamsSelector(container.querySelector('.dashboard-params-params-selector'));
			main_core.Event.bind(container.querySelector('.dashboard-params-list-link'), 'click', this.#openParamListSlider.bind(this));
			return container;
		}

		/**
		 * The parameters are drawn when the groups are loaded. Till then "+ Add" stays in Tab and is heard
		 * as unavailable, but does nothing; locked is kept only when the real selector is locked too.
		 */
		#renderStubParamsSelector(field) {
			const stub = new ui_entitySelector.TagSelector({
				locked: !this.activeUrlParamsSelector
			});
			stub.renderTo(field);
			main_core.Dom.attr(stub.getAddButtonLink(), 'aria-disabled', 'true');
			main_core.Event.bind(field, 'click', event => {
				if (!this.#paramsSelector) {
					event.preventDefault();
					event.stopPropagation();
				}
			}, {
				capture: true
			});
		}

		/**
		 * The "?" of a title: a button named by its own phrase and described by the text of the hint. The pointer
		 * shows the hint as ui.hint does; the focus from the keyboard, Enter and Space show it too; blur and Esc
		 * hide it, and Esc then goes no further, so the slider stays open.
		 */
		#renderHintButton(name, text) {
			const descriptionId = `dashboard-params-hint-${main_core.Text.getRandom().toLowerCase()}`;
			const button = main_core.Tag.render`
			<button
				type="button"
				class="dashboard-params-hint-button"
				data-hint="${main_core.Text.encode(text)}"
				aria-label="${main_core.Text.encode(name)}"
				aria-describedby="${descriptionId}"
			></button>
		`;
			const description = main_core.Tag.render`<span id="${descriptionId}" hidden>${main_core.Text.encode(text)}</span>`;
			const hint = biconnector_focusHint.FocusHint.bind(button, {
				getManager: () => BX.UI.Hint,
				getText: () => main_core.Text.encode(text),
				focusVisibleOnly: true,
				escapePreventsDefault: true
			});
			main_core.Event.bind(button, 'click', event => {
				// Enter and Space click with no pointer; the pointer shows the hint by hovering already.
				if (event.detail === 0) {
					hint.show(button);
				}
			});
			return main_core.Tag.render`<span class="dashboard-params-hint">${button}${description}</span>`;
		}

		/**
		 * Points the description of the groups field at a node of the caller, such as the reason why
		 * the form cannot be saved yet; null takes the description off.
		 */
		setGroupsDescription(id) {
			if (!this.#groupsField) {
				return;
			}
			if (main_core.Type.isStringFilled(id)) {
				main_core.Dom.attr(this.#groupsField, 'aria-describedby', id);
				return;
			}
			this.#groupsField.removeAttribute('aria-describedby');
		}
		selectGroups(groupIds) {
			for (const groupId of groupIds) {
				const groupItem = this.#groupSelector.getDialog().getItem({
					id: groupId,
					entityId: 'biconnector-superset-group'
				});
				if (groupItem) {
					groupItem.select();
				}
			}
		}
		#initGroupSelector() {
			const preselectedItems = [];
			this.#groups.forEach(groupId => {
				preselectedItems.push(['biconnector-superset-group', groupId]);
			});
			const groupSelector = new ui_entitySelector.TagSelector({
				multiple: true,
				dialogOptions: {
					id: 'biconnector-superset-group',
					context: 'biconnector-superset-group',
					enableSearch: false,
					dropdownMode: true,
					showAvatars: true,
					compactView: false,
					dynamicLoad: true,
					preload: true,
					width: 383,
					height: 419,
					entities: [{
						id: 'biconnector-superset-group',
						dynamicLoad: true,
						options: {
							checkAccessRights: true,
							onlyEditGroupsSelectable: !this.#isAllowedClearGroups
						}
					}],
					preselectedItems,
					events: {
						onLoad: () => {
							this.#initParamsSelector();
							if (!this.#isAllowedClearGroups) {
								this.#bindLockedGroupHints();
							}
						},
						'Item:onSelect': event => {
							const item = event.getData().item;
							this.#groups.add(item.getId());
							const groupScopes = item.getCustomData().get('groupScopes') ?? [];
							for (const groupScopeCode of groupScopes) {
								this.#acquireScope(groupScopeCode, this.#getOwnerCode('group', item.getId()));
							}
							this.#onChange();
						},
						'Item:onDeselect': event => {
							const item = event.getData().item;
							this.#groups.delete(item.getId());
							const groupScopes = item.getCustomData().get('groupScopes') ?? [];
							for (const groupScopeCode of groupScopes) {
								this.#releaseScope(groupScopeCode, this.#getOwnerCode('group', item.getId()));
							}
							this.#onChange();
						}
					}
				}
			});
			main_core.Dom.addClass(groupSelector.getDialog().getContainer(), 'biconnector-settings-entity-selector');
			this.#groupSelector = groupSelector;
		}
		#initParamsSelector() {
			const items = [];
			Object.values(this.#paramList).forEach(param => {
				const itemTitle = this.#getParamTitle(param.code);
				const isRequired = this.#requiredParamList.has(param.code);
				items.push({
					id: param.code,
					entityId: 'biconnector-superset-params',
					title: itemTitle.title,
					supertitle: itemTitle.supertitle,
					tabs: 'params',
					deselectable: !isRequired,
					selected: this.#isNew && isRequired
				});
				if (this.#isNew && isRequired) {
					this.#params.add(param.code);
					this.#onChange();
				}
			});
			const preselectedItems = [];
			const tagItems = [];
			this.#params.forEach(paramCode => {
				preselectedItems.push(['biconnector-superset-params', paramCode]);
				const itemTitle = this.#getParamTitle(paramCode);
				const isRequired = this.#requiredParamList.has(paramCode);
				tagItems.push({
					id: paramCode,
					entityId: 'biconnector-superset-params',
					title: itemTitle.title,
					supertitle: itemTitle.supertitle,
					deselectable: !isRequired
				});
			});
			const paramSelector = new ui_entitySelector.TagSelector({
				id: 'biconnector-superset-params',
				multiple: true,
				locked: !this.activeUrlParamsSelector,
				items: tagItems,
				dialogOptions: {
					id: 'biconnector-superset-params',
					context: 'biconnector-superset-params',
					enableSearch: false,
					dropdownMode: true,
					showAvatars: false,
					compactView: false,
					dynamicLoad: true,
					items,
					preselectedItems,
					width: 383,
					height: 419,
					entities: [{
						id: 'biconnector-superset-params'
					}],
					tabs: [{
						id: 'params',
						title: 'params'
					}]
				},
				events: {
					onBeforeTagAdd: event => {
						const {
							tag
						} = event.getData();
						this.#params.add(tag.getId());
						this.#onChange();
					},
					onBeforeTagRemove: event => {
						const {
							tag
						} = event.getData();
						this.#params.delete(tag.getId());
						this.#onChange();
					}
				}
			});
			main_core.Dom.addClass(paramSelector.getDialog().getContainer(), 'biconnector-settings-entity-selector');
			const field = document.querySelector('.dashboard-params-params-selector');
			const hadFocus = field.contains(document.activeElement);
			main_core.Dom.clean(field);
			paramSelector.renderTo(field);
			this.#paramsSelector = paramSelector;
			if (hadFocus && !paramSelector.isLocked()) {
				paramSelector.getAddButtonLink().focus();
			}
			this.#addHintsToExistingTags();
			if (!this.activeUrlParamsSelector) {
				const listLink = document.querySelector('.dashboard-params-list-link');
				if (listLink) {
					main_core.Dom.style(listLink, 'display', 'none');
				}
			}
			this.#buildInitialScopeOwners();
			main_core_events.EventEmitter.emit('BIConnector.DashboardParamsSelector:initCompleted');
		}
		#addHintsToExistingTags() {
			for (const tag of this.#paramsSelector.getTags()) {
				const hintText = this.#requiredParamList.get(tag.getId());
				if (hintText) {
					const container = tag.getContainer();
					container.setAttribute('data-hint', hintText);
					container.setAttribute('data-hint-no-icon', '');
					BX.UI.Hint.initNode(container);
				}
			}
		}
		#getParamTitle(paramCode) {
			const param = this.#paramList[paramCode];
			if (!param) {
				return {
					title: paramCode,
					supertitle: ''
				};
			}
			const title = param.title ?? paramCode;
			const supertitle = param.superTitle ?? '';
			return {
				title,
				supertitle
			};
		}
		#onChange() {
			const isGroupsChanged = this.#groups.size !== this.#initialGroups.size || [...this.#groups].some(groupId => !this.#initialGroups.has(groupId));
			const isScopeChanged = this.#scopes.size !== this.#initialScopes.size || [...this.#scopes].some(scopeCode => !this.#initialScopes.has(scopeCode));
			const isParamsChanged = this.#params.size !== this.#initialParams.size || [...this.#params].some(paramCode => !this.#initialParams.has(paramCode));
			const isChanged = isScopeChanged || isParamsChanged || isGroupsChanged;
			const isLocked = !this.#isAllowedClearGroups && this.#groups.size === 0;
			main_core_events.EventEmitter.emit('BIConnector.DashboardParamsSelector:onChange', {
				isChanged,
				isLocked
			});
		}
		#openParamListSlider() {
			const componentLink = '/bitrix/components/bitrix/biconnector.apachesuperset.dashboard.url.parameter.list/slider.php';
			const sliderLink = new main_core.Uri(componentLink);
			BX.SidePanel.Instance.open(sliderLink.toString(), {
				width: 600,
				allowChangeHistory: false
			});
		}
		#bindLockedGroupHints() {
			const hint = BX.UI.Hint.createInstance();
			const hintText = main_core.Loc.getMessage('DASHBOARD_PARAMS_SELECTOR_GROUP_NOT_EDITABLE_HINT');
			this.#groupSelector.getTags().forEach(tag => {
				if (!tag.isDeselectable()) {
					const node = tag.getContainer();
					main_core.Event.bind(node, 'click', () => {
						hint.show(node, hintText);
					});
					main_core.Event.bind(node, 'mouseleave', () => {
						hint.hide(node);
					});
				}
			});
		}
		#buildInitialScopeOwners() {
			for (const paramCode of this.#initialParams) {
				const parameter = this.#paramList[paramCode];
				if (!parameter) {
					continue;
				}
				if (!this.#initialScopes.has(parameter.scope)) {
					continue;
				}
				this.#acquireScope(parameter.scope, this.#getOwnerCode('param', paramCode));
			}
			for (const groupId of this.#initialGroups) {
				const groupItem = this.#groupSelector?.getDialog()?.getItem({
					id: groupId,
					entityId: 'biconnector-superset-group'
				});
				if (!groupItem) {
					continue;
				}
				const groupScopes = groupItem.getCustomData().get('groupScopes') ?? [];
				for (const scopeCode of groupScopes) {
					this.#acquireScope(scopeCode, this.#getOwnerCode('group', groupId));
				}
			}
		}
		#acquireScope(scopeCode, ownerCode) {
			let owners = this.#scopeOwners.get(scopeCode);
			if (!owners) {
				owners = new Set();
				this.#scopeOwners.set(scopeCode, owners);
				this.#scopes.add(scopeCode);
			}
			owners.add(ownerCode);
		}
		#releaseScope(scopeCode, ownerCode) {
			const owners = this.#scopeOwners.get(scopeCode);
			if (!owners?.delete(ownerCode)) {
				return;
			}
			if (owners.size === 0) {
				this.#scopeOwners.delete(scopeCode);
				this.#scopes.delete(scopeCode);
			}
		}
		#getOwnerCode(type, code) {
			return `${type}_${code}`;
		}
	}

	exports.DashboardParametersSelector = DashboardParametersSelector;

})(this.BX.BIConnector = this.BX.BIConnector || {}, BX, BX.Event, BX.UI.Accessibility, BX.BIConnector, BX.UI.EntitySelector);
//# sourceMappingURL=dashboard-parameters-selector.bundle.js.map
