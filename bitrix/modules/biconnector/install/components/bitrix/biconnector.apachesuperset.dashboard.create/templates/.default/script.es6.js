import { ajax as Ajax, Dom, Event, Loc, Reflection, Tag, Text, Type } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { DashboardParametersSelector } from 'biconnector.dashboard-parameters-selector';
import { ApacheSupersetAnalytics } from 'biconnector.apache-superset-analytics';
import { resolveErrorHtml } from 'biconnector.error-message';
import { Button, ButtonManager, ButtonState } from 'ui.buttons';

const SAVE_REASON_ID = 'dashboard-create-save-reason';

type Props = {
	nodeId: string,
	componentName: string,
	signedParameters: string,
	defaultValues: Object,
	paramList: Object,
	requiredParamList: Array,
	groupIds: number[],
	activeUrlParamsSelector: boolean,
};

/**
 * @namespace BX.BIConnector
 */
class SupersetDashboardCreateManager
{
	#props: Props;
	#node: HTMLElement;
	#paramsSelector: ?DashboardParametersSelector;
	#saveButton: Button;
	#isSaveUnavailable: boolean = false;
	#saveReasonNode: ?HTMLElement = null;

	constructor(props: Props)
	{
		this.#props = props;
		this.#node = document.querySelector(`#${this.#props.nodeId}`);
		this.#render();
		this.#saveButton = ButtonManager.createFromNode(document.querySelector('#dashboard-button-save'));
		this.#bindUnavailableSave();
		this.#setSaveUnavailable(true);
		this.#describeSaveReason(true);

		EventEmitter.subscribe('BIConnector.DashboardParamsSelector:initCompleted', this.#onParamSelectorInit.bind(this));
		EventEmitter.subscribe('BIConnector.DashboardParamsSelector:onChange', this.#onSelectorChange.bind(this));
	}

	#render(): void
	{
		Dom.append(this.#getTopBlock(), this.#node);
		Dom.append(this.#getMainContent(), this.#node);

		this.#paramsSelector = new DashboardParametersSelector({
			groups: new Set(),
			scopes: new Set(),
			params: new Set(),
			paramList: this.#props.paramList,
			activeUrlParamsSelector: this.#props.activeUrlParamsSelector,
			isNewDashboard: true,
			requiredParamList: this.#props.requiredParamList,
			isNew: true,
		});
		Dom.append(this.#paramsSelector.getLayout(), this.#node);
	}

	#getMainContent(): HTMLElement
	{
		return Tag.render`
			<div>
				<div class="dashboard-params-title-container">
					<div class="dashboard-params-title">
						<label for="dashboard-title-field">${Loc.getMessage('DASHBOARD_CREATE_NAME')}</label>
					</div>
				</div>
				<div class="ui-ctl ui-ctl-textbox ui-ctl-w100 dashboard-title-wrapper">
					<input type="text" class="ui-ctl-element" id="dashboard-title-field" value="${this.#props.defaultValues.title}">
				</div>
			</div>
		`;
	}

	#getTopBlock(): HTMLElement
	{
		return Tag.render`
			<div class="dashboard-create-top-block">
				<div class="dashboard-create-top-block-image"></div>
				<div class="dashboard-create-top-block-text">
					${Loc.getMessage('DASHBOARD_CREATE_TOP_BLOCK')}
				</div>
			</div>
		`;
	}

	#onParamSelectorInit(): void
	{
		this.#paramsSelector.selectGroups(this.#props.groupIds);
		const isDisabled = this.#props.groupIds.length <= 0;

		this.#setSaveUnavailable(isDisabled);
		this.#describeSaveReason(isDisabled);
	}

	#onSelectorChange(): void
	{
		const selectorData = this.#paramsSelector.getValues();
		const isDisabled = (selectorData?.groups?.size ?? 0) <= 0;

		this.#setSaveUnavailable(isDisabled);
		this.#describeSaveReason(isDisabled);
	}

	/**
	 * The unavailable save keeps the look of a disabled button but stays in Tab, so its reason can be heard:
	 * `aria-disabled` instead of the native disabled.
	 */
	#setSaveUnavailable(isUnavailable: boolean): void
	{
		const saveButtonNode = this.#saveButton?.getContainer();
		if (!Type.isDomNode(saveButtonNode))
		{
			return;
		}

		this.#isSaveUnavailable = isUnavailable;
		this.#saveButton.setState(isUnavailable ? ButtonState.DISABLED : null);
		Dom.attr(saveButtonNode, 'aria-disabled', isUnavailable ? 'true' : null);
	}

	/**
	 * A click on the unavailable save (a mouse, Enter or Space) reaches neither the save of the form
	 * nor the button panel, which would put the button into waiting.
	 */
	#bindUnavailableSave(): void
	{
		const saveButtonNode = this.#saveButton?.getContainer();
		if (!Type.isDomNode(saveButtonNode))
		{
			return;
		}

		Event.bind(saveButtonNode, 'click', (event: MouseEvent) => {
			if (this.#isSaveUnavailable)
			{
				event.preventDefault();
				event.stopImmediatePropagation();
			}
		}, { capture: true });
	}

	/**
	 * Why the save is unavailable is the description of the button and of the groups.
	 */
	#describeSaveReason(isGroupMissing: boolean): void
	{
		const saveButtonNode = this.#saveButton?.getContainer();
		if (!Type.isDomNode(saveButtonNode))
		{
			return;
		}

		if (!isGroupMissing)
		{
			saveButtonNode.removeAttribute('aria-describedby');
			this.#paramsSelector?.setGroupsDescription(null);

			return;
		}

		if (!this.#saveReasonNode)
		{
			const reason = Loc.getMessage('DASHBOARD_CREATE_SAVE_NEED_GROUP_ARIA') ?? '';
			this.#saveReasonNode = Tag.render`<span id="${SAVE_REASON_ID}" hidden>${Text.encode(reason)}</span>`;
			Dom.insertAfter(this.#saveReasonNode, saveButtonNode);
		}

		Dom.attr(saveButtonNode, 'aria-describedby', SAVE_REASON_ID);
		this.#paramsSelector?.setGroupsDescription(SAVE_REASON_ID);
	}

	// noinspection JSUnusedGlobalSymbols
	onClickSave(): void
	{
		if (this.#isSaveUnavailable)
		{
			return;
		}

		const titleField = document.querySelector('#dashboard-title-field');
		const saveData = {
			title: titleField.value,
		};

		const selectorData = this.#paramsSelector.getValues();
		saveData.groups = [...selectorData.groups];
		saveData.scopes = [...selectorData.scopes];
		saveData.params = [...selectorData.params];

		this.#saveButton.setWaiting(true);

		Ajax.runComponentAction(
			this.#props.componentName,
			'save',
			{
				mode: 'class',
				signedParameters: this.#props.signedParameters,
				data: {
					data: saveData,
				},
			},
		)
			.then((response) => {
				ApacheSupersetAnalytics.sendAnalytics('new', 'report_new', {
					type: 'custom',
					c_element: 'new_button',
				});
				window.open(response.data.dashboard.detailUrl, '_blank')?.focus();
				parent.BX.Event.EventEmitter.emit('BIConnector.CreateForm:onDashboardCreated', {
					dashboard: response.data.dashboard,
				});
				BX.SidePanel.Instance.getTopSlider().close();
			})
			.catch((response) => {
				BX.UI.Notification.Center.notify({
					content: resolveErrorHtml(response, Loc.getMessage('DASHBOARD_CREATE_SAVE_ERROR')),
				});
				this.#saveButton.setWaiting(false);
			});
	}
}

Reflection.namespace('BX.BIConnector').SupersetDashboardCreateManager = SupersetDashboardCreateManager;
