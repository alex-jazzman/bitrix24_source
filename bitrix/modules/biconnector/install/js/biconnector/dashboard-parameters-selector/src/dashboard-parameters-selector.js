/* eslint-disable operator-linebreak */
import { Dom, Event, Loc, Tag, Text, Type, Uri } from 'main.core';
import { BaseEvent, EventEmitter } from 'main.core.events';
import { VisuallyHidden } from 'ui.a11y';
import { FocusHint } from 'biconnector.focus-hint';
import { Item, TagSelector } from 'ui.entity-selector';
import type { Parameter, ParameterSelectorParams } from './types';
import './css/main.css';

export class DashboardParametersSelector
{
	#isAllowedClearGroups: boolean;
	#groups: Set<number>;
	#initialGroups: Set<number>;
	#scopes: Set<string>;
	#initialScopes: Set<string>;
	#params: Set<string>;
	#initialParams: Set<string>;
	#paramList: { [paramCode: string]: Parameter };
	#requiredParamList: Map<string, string>;
	#groupSelector: TagSelector;
	#paramsSelector: TagSelector;

	#isNew: boolean;

	#scopeOwners: Map<string, Set<string>> = new Map();

	#groupsField: ?HTMLElement = null;

	constructor(params: ParameterSelectorParams)
	{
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

	getValues(): { groups: Set<number>, scopes: Set<string>, params: Set<string> }
	{
		return {
			groups: this.#groups,
			scopes: this.#scopes,
			params: this.#params,
		};
	}

	getLayout(): HTMLElement
	{
		const uid = Text.getRandom().toLowerCase();
		const groupsTitleId = `dashboard-params-groups-title-${uid}`;
		const paramsTitleId = `dashboard-params-params-title-${uid}`;

		const container = Tag.render`
			<div class="dashboard-params-container">
				<div class="dashboard-params-title-container">
					<div class="dashboard-params-title">
						<span id="${groupsTitleId}">${Loc.getMessage('DASHBOARD_PARAMS_SELECTOR_GROUPS')}</span>
						${this.#isAllowedClearGroups ? '' : '<span class="ui-require-sign" aria-hidden="true">*</span>'}
						${this.#renderHintButton(
							Loc.getMessage('DASHBOARD_PARAMS_SELECTOR_GROUPS_HINT_ARIA'),
							Loc.getMessage('DASHBOARD_PARAMS_SELECTOR_GROUPS_HINT_MSGVER_1'),
						)}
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
							<span id="${paramsTitleId}">${Loc.getMessage('DASHBOARD_PARAMS_SELECTOR_PARAMS')}</span>
							${this.isNewDashboard && this.activeUrlParamsSelector
								? this.#renderHintButton(
									Loc.getMessage('DASHBOARD_PARAMS_SELECTOR_PARAMS_HINT_ARIA'),
									Loc.getMessage('DASHBOARD_PARAMS_SELECTOR_PARAMS_HINT'),
								)
								: ''}
						</div>
					</div>
					<button type="button" class="dashboard-params-list-link">
						${Loc.getMessage('DASHBOARD_PARAMS_SELECTOR_PARAMS_LIST')}
					</button>
				</div>
				<div
					class="dashboard-params-params-selector"
					role="group"
					aria-labelledby="${paramsTitleId}"
				></div>
			</div>
		`;

		if (!this.#isAllowedClearGroups)
		{
			const requiredText = new VisuallyHidden();
			// The leading space keeps the phrase a word of its own in the name of the group.
			requiredText.textContent = ` ${Loc.getMessage('DASHBOARD_PARAMS_SELECTOR_GROUPS_REQUIRED_ARIA')}`;
			Dom.append(requiredText, container.querySelector(`#${groupsTitleId}`));
		}

		this.#groupsField = container.querySelector('.dashboard-params-groups-selector');

		BX.UI.Hint.init(container);

		this.#initGroupSelector();
		this.#groupSelector.renderTo(container.querySelector('.dashboard-params-groups-selector'));

		this.#renderStubParamsSelector(container.querySelector('.dashboard-params-params-selector'));

		Event.bind(
			container.querySelector('.dashboard-params-list-link'),
			'click',
			this.#openParamListSlider.bind(this),
		);

		return container;
	}

	/**
	 * The parameters are drawn when the groups are loaded. Till then "+ Add" stays in Tab and is heard
	 * as unavailable, but does nothing; locked is kept only when the real selector is locked too.
	 */
	#renderStubParamsSelector(field: HTMLElement): void
	{
		const stub: TagSelector = new TagSelector({ locked: !this.activeUrlParamsSelector });
		stub.renderTo(field);
		Dom.attr(stub.getAddButtonLink(), 'aria-disabled', 'true');

		Event.bind(field, 'click', (event: MouseEvent) => {
			if (!this.#paramsSelector)
			{
				event.preventDefault();
				event.stopPropagation();
			}
		}, { capture: true });
	}

	/**
	 * The "?" of a title: a button named by its own phrase and described by the text of the hint. The pointer
	 * shows the hint as ui.hint does; the focus from the keyboard, Enter and Space show it too; blur and Esc
	 * hide it, and Esc then goes no further, so the slider stays open.
	 */
	#renderHintButton(name: string, text: string): HTMLElement
	{
		const descriptionId = `dashboard-params-hint-${Text.getRandom().toLowerCase()}`;
		const button: HTMLElement = Tag.render`
			<button
				type="button"
				class="dashboard-params-hint-button"
				data-hint="${Text.encode(text)}"
				aria-label="${Text.encode(name)}"
				aria-describedby="${descriptionId}"
			></button>
		`;
		const description: HTMLElement = Tag.render`<span id="${descriptionId}" hidden>${Text.encode(text)}</span>`;

		const hint = FocusHint.bind(button, {
			getManager: () => BX.UI.Hint,
			getText: () => Text.encode(text),
			focusVisibleOnly: true,
			escapePreventsDefault: true,
		});
		Event.bind(button, 'click', (event: MouseEvent) => {
			// Enter and Space click with no pointer; the pointer shows the hint by hovering already.
			if (event.detail === 0)
			{
				hint.show(button);
			}
		});

		return Tag.render`<span class="dashboard-params-hint">${button}${description}</span>`;
	}

	/**
	 * Points the description of the groups field at a node of the caller, such as the reason why
	 * the form cannot be saved yet; null takes the description off.
	 */
	setGroupsDescription(id: ?string): void
	{
		if (!this.#groupsField)
		{
			return;
		}

		if (Type.isStringFilled(id))
		{
			Dom.attr(this.#groupsField, 'aria-describedby', id);

			return;
		}

		this.#groupsField.removeAttribute('aria-describedby');
	}

	selectGroups(groupIds: number[]): void
	{
		for (const groupId: number of groupIds)
		{
			const groupItem: ?Item = this.#groupSelector.getDialog().getItem({
				id: groupId,
				entityId: 'biconnector-superset-group',
			});
			if (groupItem)
			{
				groupItem.select();
			}
		}
	}

	#initGroupSelector(): void
	{
		const preselectedItems = [];
		this.#groups.forEach((groupId: number) => {
			preselectedItems.push(['biconnector-superset-group', groupId]);
		});

		const groupSelector: TagSelector = new TagSelector({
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
				entities: [
					{
						id: 'biconnector-superset-group',
						dynamicLoad: true,
						options: {
							checkAccessRights: true,
							onlyEditGroupsSelectable: !this.#isAllowedClearGroups,
						},
					},
				],
				preselectedItems,
				events: {
					onLoad: () => {
						this.#initParamsSelector();
						if (!this.#isAllowedClearGroups)
						{
							this.#bindLockedGroupHints();
						}
					},
					'Item:onSelect': (event: BaseEvent) => {
						const item: Item = event.getData().item;
						this.#groups.add(item.getId());
						const groupScopes: string[] = item.getCustomData().get('groupScopes') ?? [];
						for (const groupScopeCode: string of groupScopes)
						{
							this.#acquireScope(groupScopeCode, this.#getOwnerCode('group', item.getId()));
						}
						this.#onChange();
					},
					'Item:onDeselect': (event: BaseEvent) => {
						const item: Item = event.getData().item;
						this.#groups.delete(item.getId());
						const groupScopes: string[] = item.getCustomData().get('groupScopes') ?? [];
						for (const groupScopeCode: string of groupScopes)
						{
							this.#releaseScope(groupScopeCode, this.#getOwnerCode('group', item.getId()));
						}
						this.#onChange();
					},
				},
			},
		});
		Dom.addClass(groupSelector.getDialog().getContainer(), 'biconnector-settings-entity-selector');

		this.#groupSelector = groupSelector;
	}

	#initParamsSelector(): void
	{
		const items = [];

		Object.values(this.#paramList).forEach((param: Parameter) => {
			const itemTitle = this.#getParamTitle(param.code);
			const isRequired = this.#requiredParamList.has(param.code);
			items.push({
				id: param.code,
				entityId: 'biconnector-superset-params',
				title: itemTitle.title,
				supertitle: itemTitle.supertitle,
				tabs: 'params',
				deselectable: !isRequired,
				selected: this.#isNew && isRequired,
			});
			if (this.#isNew && isRequired)
			{
				this.#params.add(param.code);
				this.#onChange();
			}
		});

		const preselectedItems = [];
		const tagItems = [];
		this.#params.forEach((paramCode: string) => {
			preselectedItems.push(['biconnector-superset-params', paramCode]);
			const itemTitle = this.#getParamTitle(paramCode);
			const isRequired = this.#requiredParamList.has(paramCode);
			tagItems.push({
				id: paramCode,
				entityId: 'biconnector-superset-params',
				title: itemTitle.title,
				supertitle: itemTitle.supertitle,
				deselectable: !isRequired,
			});
		});

		const paramSelector: TagSelector = new TagSelector({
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
				entities: [
					{
						id: 'biconnector-superset-params',
					},
				],
				tabs: [
					{
						id: 'params',
						title: 'params',
					},
				],
			},
			events: {
				onBeforeTagAdd: (event: BaseEvent) => {
					const { tag } = event.getData();
					this.#params.add(tag.getId());
					this.#onChange();
				},
				onBeforeTagRemove: (event: BaseEvent) => {
					const { tag } = event.getData();
					this.#params.delete(tag.getId());
					this.#onChange();
				},
			},
		});

		Dom.addClass(paramSelector.getDialog().getContainer(), 'biconnector-settings-entity-selector');

		const field: HTMLElement = document.querySelector('.dashboard-params-params-selector');
		const hadFocus: boolean = field.contains(document.activeElement);
		Dom.clean(field);
		paramSelector.renderTo(field);

		this.#paramsSelector = paramSelector;
		if (hadFocus && !paramSelector.isLocked())
		{
			paramSelector.getAddButtonLink().focus();
		}

		this.#addHintsToExistingTags();

		if (!this.activeUrlParamsSelector)
		{
			const listLink = document.querySelector('.dashboard-params-list-link');
			if (listLink)
			{
				Dom.style(listLink, 'display', 'none');
			}
		}

		this.#buildInitialScopeOwners();

		EventEmitter.emit('BIConnector.DashboardParamsSelector:initCompleted');
	}

	#addHintsToExistingTags(): void
	{
		for (const tag of this.#paramsSelector.getTags())
		{
			const hintText = this.#requiredParamList.get(tag.getId());
			if (hintText)
			{
				const container = tag.getContainer();
				container.setAttribute('data-hint', hintText);
				container.setAttribute('data-hint-no-icon', '');
				BX.UI.Hint.initNode(container);
			}
		}
	}

	#getParamTitle(paramCode: string): { title: string, supertitle: string }
	{
		const param: Parameter = this.#paramList[paramCode];

		if (!param)
		{
			return { title: paramCode, supertitle: '' };
		}

		const title = param.title ?? paramCode;
		const supertitle = param.superTitle ?? '';

		return {
			title,
			supertitle,
		};
	}

	#onChange(): void
	{
		const isGroupsChanged: boolean =
			this.#groups.size !== this.#initialGroups.size
			|| [...this.#groups].some((groupId: number) => !this.#initialGroups.has(groupId))
		;

		const isScopeChanged: boolean =
			this.#scopes.size !== this.#initialScopes.size
			|| [...this.#scopes].some((scopeCode: string) => !this.#initialScopes.has(scopeCode))
		;

		const isParamsChanged: boolean =
			this.#params.size !== this.#initialParams.size
			|| [...this.#params].some((paramCode: string) => !this.#initialParams.has(paramCode))
		;

		const isChanged: boolean = isScopeChanged || isParamsChanged || isGroupsChanged;

		const isLocked: boolean = !this.#isAllowedClearGroups && this.#groups.size === 0;

		EventEmitter.emit('BIConnector.DashboardParamsSelector:onChange', { isChanged, isLocked });
	}

	#openParamListSlider(): void
	{
		const componentLink = '/bitrix/components/bitrix/biconnector.apachesuperset.dashboard.url.parameter.list/slider.php';
		const sliderLink = new Uri(componentLink);

		BX.SidePanel.Instance.open(
			sliderLink.toString(),
			{
				width: 600,
				allowChangeHistory: false,
			},
		);
	}

	#bindLockedGroupHints(): void
	{
		const hint = BX.UI.Hint.createInstance();
		const hintText = Loc.getMessage('DASHBOARD_PARAMS_SELECTOR_GROUP_NOT_EDITABLE_HINT');

		this.#groupSelector.getTags().forEach((tag) => {
			if (!tag.isDeselectable())
			{
				const node = tag.getContainer();
				Event.bind(node, 'click', () => {
					hint.show(node, hintText);
				});
				Event.bind(node, 'mouseleave', () => {
					hint.hide(node);
				});
			}
		});
	}

	#buildInitialScopeOwners(): void
	{
		for (const paramCode of this.#initialParams)
		{
			const parameter: Parameter | undefined = this.#paramList[paramCode];
			if (!parameter)
			{
				continue;
			}

			if (!this.#initialScopes.has(parameter.scope))
			{
				continue;
			}

			this.#acquireScope(
				parameter.scope,
				this.#getOwnerCode('param', paramCode),
			);
		}

		for (const groupId of this.#initialGroups)
		{
			const groupItem: ?Item =
				this.#groupSelector
					?.getDialog()
					?.getItem({ id: groupId, entityId: 'biconnector-superset-group' })
			;

			if (!groupItem)
			{
				continue;
			}

			const groupScopes: string[] = groupItem.getCustomData().get('groupScopes') ?? [];

			for (const scopeCode of groupScopes)
			{
				this.#acquireScope(
					scopeCode,
					this.#getOwnerCode('group', groupId),
				);
			}
		}
	}

	#acquireScope(scopeCode: string, ownerCode: string): void
	{
		let owners = this.#scopeOwners.get(scopeCode);

		if (!owners)
		{
			owners = new Set();
			this.#scopeOwners.set(scopeCode, owners);
			this.#scopes.add(scopeCode);
		}

		owners.add(ownerCode);
	}

	#releaseScope(scopeCode: string, ownerCode: string): void
	{
		const owners = this.#scopeOwners.get(scopeCode);

		if (!owners?.delete(ownerCode))
		{
			return;
		}

		if (owners.size === 0)
		{
			this.#scopeOwners.delete(scopeCode);
			this.#scopes.delete(scopeCode);
		}
	}

	#getOwnerCode(type: 'group' | 'param', code: string | number): string
	{
		return `${type}_${code}`;
	}
}
