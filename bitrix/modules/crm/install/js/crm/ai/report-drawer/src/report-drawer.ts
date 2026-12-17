import { ajax as Ajax, Dom, Loc, Tag, Text, Type } from 'main.core';
import { type BaseEvent, EventEmitter } from 'main.core.events';
import { LaunchAvailability, LaunchControl, type LaunchContext } from 'crm.ai.launch-availability';
import { DateTimeFormat } from 'main.date';
import { Popup } from 'main.popup';
import { SidePanel } from 'main.sidepanel';
import { Router } from 'crm.router';
import { Builder, Dictionary } from 'crm.integration.analytics';
import { DatetimeConverter } from 'crm.timeline.tools';
import { sendData } from 'ui.analytics';
import { AirButtonStyle, Button, ButtonSize } from 'ui.buttons';
import { Dialog } from 'ui.entity-selector';
import { TextSm } from 'ui.system.typography.vue';
import 'crm_common';

import { type App as VueApp, BitrixVue, reactive } from 'ui.vue3';
import { locMixin } from 'ui.vue3.mixins.loc-mixin';

import { App } from './components/app';
import { Pull } from './pull';

import {
	type AppParams,
	type DrawerLaunchState,
	type AssessmentSettingData,
	type BlockData,
	type ViewData,
	type ResponseData, ResponseError,
	type CallScoringPullData, DrawerRequest,
	type ReassessmentSource,
} from './types';

import 'ui.buttons.icons';
import 'ui.typography';
import 'ui.design-tokens';
import 'ui.icons.b24';
import 'ui.icon-set.crm';
import 'ui.icon-set.outline';
import 'ui.forms';

const SCENARIO = {
	CALL_ASSESSMENT: {
		ajaxAction: 'crm.timeline.aireportdrawer.loadCallAssessmentDrawer',
		code: 'call-assessment',
	},
	SUMMARY_HISTORY: {
		ajaxAction: 'crm.timeline.aireportdrawer.loadSummaryHistoryDrawer',
		code: 'summary-history',
	},
	TRANSCRIPT: {
		ajaxAction: 'crm.timeline.aireportdrawer.loadTranscriptDrawer',
		code: 'transcript',
	},
};

export class ReportDrawer
{
	private app: null | VueApp = null;
	private viewData: null | ViewData = null;
	private container: null | Element = null;
	private pull: null | Pull = null;
	private scriptSelectorDialog: null | Dialog = null;
	private confirmationPopup: null | Popup = null;
	private isDestroyed: boolean = false;
	private hasHandledInitialNavigation: boolean = false;
	private isReloading: boolean = false;
	private isAssessmentInProgress: boolean = false;
	private pendingAssessmentSettingsId: null | number = null;
	private readonly sliderId: string;
	#availabilityClient: LaunchAvailability = new LaunchAvailability();
	#confirmationControl: LaunchControl | null = null;
	#confirmationButton: Button | null = null;
	#launchState: DrawerLaunchState = reactive({ availability: null, disabled: true });
	#contextKey: string = '';
	#contextGeneration: number = 0;
	#availabilityReadId: number = 0;
	#reloadReadId: number = 0;
	#confirmationIntentId: number = 0;
	#selectedScriptId: number | null = null;
	#priorDrawerRequest: DrawerRequest | null = null;
	#settingsSubscribed: boolean = false;
	#settingsEvents: typeof EventEmitter = (
		window.top as Window & { BX?: { Event?: { EventEmitter?: typeof EventEmitter } } }
	)?.BX?.Event?.EventEmitter ?? EventEmitter;

	#onSettingsChange = (): void => {
		if (!this.isDestroyed)
		{
			this.destroyConfirmationPopup();
			this.destroyScriptSelectorDialog();
			if (!this.isAssessmentInProgress)
			{
				this.#selectedScriptId = null;
			}
			void this.refreshLaunchAvailability();
		}
	};

	public constructor(
		private params: AppParams,
	)
	{
		this.sliderId = `crm-ai-report-drawer-slider-${Text.getRandom()}`;
	}

	public async open(): Promise<void>
	{
		const newWindowUrl = this.getSliderLink();

		SidePanel.Instance.open(
			this.sliderId,
			{
				width: 800,
				contentCallback: (): Promise<Element> => Promise.resolve(this.createApp()),
				containerClassName: 'crm-ai-report-drawer-slider',
				cacheable: false,
				allowChangeHistory: false,
				copyLinkLabel: Type.isStringFilled(newWindowUrl),
				newWindowLabel: false,
				newWindowUrl: newWindowUrl ?? undefined,
				events: {
					onOpenComplete: () => {
						void this.reloadData();
					},
					onCloseComplete: () => {
						this.destroy();
					},
					onDestroyComplete: () => {
						this.destroy();
					},
				},
			},
		);
	}

	public async renderTo(container: Element): Promise<void>
	{
		if (!Type.isDomNode(container))
		{
			return;
		}

		Dom.addClass(container, 'crm-ai-report-drawer__slider-wrapper');
		this.container = container;
		this.syncContentVisibility();

		if (!Type.isNull(this.viewData))
		{
			this.mountApp(this.viewData);
		}

		await this.reloadData();
	}

	public destroy(): void
	{
		if (this.isDestroyed)
		{
			return;
		}

		this.isDestroyed = true;
		this.#contextGeneration++;
		this.#availabilityReadId++;
		this.#reloadReadId++;
		this.#availabilityClient.dispose();
		this.#launchState.availability = null;
		this.#launchState.disabled = true;
		if (this.#settingsSubscribed)
		{
			this.#settingsEvents.unsubscribe('crm:copilot:callAssessment:save', this.#onSettingsChange);
			this.#settingsEvents.unsubscribe('crm:copilot:callAssessment:beforeSave', this.#onSettingsChange);
			this.#settingsSubscribed = false;
		}

		this.destroyScriptSelectorDialog();
		this.destroyConfirmationPopup();

		this.pull?.unsubscribe();
		this.pull = null;

		this.app?.unmount();
		this.app = null;
		this.viewData = null;
		this.container = null;
	}

	private createApp(): Element
	{
		const container = Tag.render`<div id="crm-ai-report-drawer" class="crm-ai-report-drawer__slider-wrapper"></div>`;
		this.container = container;
		this.syncContentVisibility();

		if (Type.isNull(this.viewData))
		{
			return container;
		}

		this.mountApp(this.viewData);

		return container;
	}

	private getSliderLink(): string | null
	{
		const scenario = this.getScenario();
		if (!Type.isStringFilled(scenario))
		{
			return null;
		}

		const uri = Router.Instance.getAiReportDrawerUrl(scenario, this.params.drawerRequest);

		if (!uri)
		{
			return null;
		}

		return new URL(uri.toString(), window.location.origin).toString();
	}

	private getScenario(): string | null
	{
		switch (this.params.ajaxAction)
		{
			case SCENARIO.CALL_ASSESSMENT.ajaxAction:
				return SCENARIO.CALL_ASSESSMENT.code;

			case SCENARIO.SUMMARY_HISTORY.ajaxAction:
				return SCENARIO.SUMMARY_HISTORY.code;

			case SCENARIO.TRANSCRIPT.ajaxAction:
				return SCENARIO.TRANSCRIPT.code;

			default:
				return null;
		}
	}

	private mountApp(data: ViewData): void
	{
		if (this.isDestroyed || Type.isNull(this.container))
		{
			return;
		}

		this.app?.unmount();

		this.app = BitrixVue.createApp(
			App,
			{
				viewData: data,
				launchState: this.#launchState,
				ownerTypeId: Number(this.params.drawerRequest.ownerTypeId),
				shareLink: this.getSliderLink(),
				targetBlock: this.hasHandledInitialNavigation ? null : this.params.drawerRequest.targetBlock ?? null,
				onShowReassessmentPopup: this.onShowReassessmentPopup.bind(this),
				onChooseNewScript: this.onChooseNewScript.bind(this),
				onRefreshLaunchAvailability: this.refreshLaunchAvailability.bind(this),
			},
		);
		this.app.mixin(locMixin);
		this.app.mount(this.container);
		this.hasHandledInitialNavigation = true;
	}

	private onShowReassessmentPopup(assessmentSetting: AssessmentSettingData): void
	{
		if (
			this.isDestroyed
			|| this.isAssessmentInProgress
			|| this.isReloading
			|| !this.canLaunch()
			|| !Type.isInteger(assessmentSetting?.id)
		)
		{
			return;
		}

		this.destroyConfirmationPopup();
		this.destroyScriptSelectorDialog();
		void this.prepareConfirmation(assessmentSetting, Dictionary.ELEMENT_UPDATED_SCRIPT);
	}

	private onChooseNewScript(bindElement: HTMLElement): void
	{
		if (
			this.isDestroyed
			|| this.isAssessmentInProgress
			|| this.isReloading
			|| !this.canLaunch()
			|| !Type.isDomNode(bindElement)
		)
		{
			return;
		}

		this.destroyConfirmationPopup();
		this.destroyScriptSelectorDialog();

		const preselectedItems: ItemId[] = [];
		const currentAssessmentSettingsId = this.getCurrentAssessmentSettingsId();
		const scriptSelectorEntityId = 'copilot_call_script';
		if (Type.isInteger(currentAssessmentSettingsId))
		{
			preselectedItems.push([scriptSelectorEntityId, currentAssessmentSettingsId]);
		}

		void this.refreshLaunchAvailability();
		const dialog = new Dialog({
			targetNode: bindElement,
			context: 'CRM_AI_REPORT_DRAWER_CALL_SCRIPT_SELECTOR',
			multiple: false,
			dropdownMode: true,
			enableSearch: true,
			showAvatars: true,
			preselectedItems,
			entities: [{
				id: scriptSelectorEntityId,
				dynamicLoad: true,
				dynamicSearch: true,
			}],
			events: {
				'Item:onSelect': (event: BaseEvent) => {
					void this.onScriptSelected(event, dialog);
				},
				onHide: () => {
					if (this.scriptSelectorDialog === dialog)
					{
						this.destroyScriptSelectorDialog();
					}
				},
			},
		});
		this.scriptSelectorDialog = dialog;
		dialog.show();
	}

	private async onScriptSelected(event: BaseEvent, dialog: Dialog): Promise<void>
	{
		if (this.scriptSelectorDialog !== dialog || !this.canLaunch())
		{
			return;
		}

		const { item } = event.getData();
		if (!Type.isFunction(item?.getId) || !Type.isFunction(item?.getTitle))
		{
			return;
		}

		const assessmentSettingsId = item.getId();
		if (!Type.isInteger(assessmentSettingsId))
		{
			return;
		}

		const assessmentSetting = this.prepareAssessmentSettingFromItem(item);
		if (assessmentSetting === null || this.isDestroyed)
		{
			return;
		}

		const generation = this.#contextGeneration;
		await Promise.resolve();
		if (this.scriptSelectorDialog !== dialog || !this.isCurrentContext(generation))
		{
			return;
		}

		this.destroyScriptSelectorDialog();
		await this.prepareConfirmation(assessmentSetting, Dictionary.ELEMENT_OTHER_SCRIPT);
	}

	private prepareAssessmentSettingFromItem(item: any): AssessmentSettingData | null
	{
		const assessmentSettingsId = item.getId();
		if (!Type.isInteger(assessmentSettingsId))
		{
			return null;
		}

		const customData = Type.isFunction(item.getCustomData)
			? Object.fromEntries(item.getCustomData())
			: {}
		;

		const currentAssessmentSetting = this.viewData?.assessmentSetting ?? null;
		if (Type.isNull(currentAssessmentSetting))
		{
			return null;
		}

		return {
			id: assessmentSettingsId,
			title: Type.isStringFilled(item.getTitle()) ? item.getTitle() : currentAssessmentSetting.title,
			promptUpdatedAt: Type.isStringFilled(customData.promptUpdatedAt)
				? customData.promptUpdatedAt
				: (
					currentAssessmentSetting.id === assessmentSettingsId
						? currentAssessmentSetting.promptUpdatedAt
						: ''
				),
			shouldShowReassessmentBadge:
				currentAssessmentSetting.id === assessmentSettingsId
					? currentAssessmentSetting.shouldShowReassessmentBadge
					: false,
		};
	}

	private async prepareConfirmation(
		assessmentSetting: AssessmentSettingData,
		source: ReassessmentSource,
	): Promise<void>
	{
		if (!this.canLaunch())
		{
			return;
		}

		this.#selectedScriptId = assessmentSetting.id;
		const generation = this.synchronizeLaunchContext();
		const intentId = ++this.#confirmationIntentId;
		await this.refreshLaunchAvailability();
		if (
			intentId === this.#confirmationIntentId
			&& this.isCurrentContext(generation)
			&& this.canLaunch(assessmentSetting.id)
		)
		{
			this.showConfirmationPopup(assessmentSetting, source);
		}
	}

	private showConfirmationPopup(assessmentSetting: AssessmentSettingData, source: ReassessmentSource): void
	{
		if (!this.canLaunch(assessmentSetting.id))
		{
			return;
		}

		this.destroyConfirmationPopup();
		const generation = this.#contextGeneration;

		const buttons = [
			new Button(({
				text: Loc.getMessage('CRM_AI_REPORT_DRAWER_CONFIRM_SCRIPT_BUTTON_CONFIRM') ?? '',
				size: ButtonSize.MEDIUM,
				useAirDesign: true,
				style: AirButtonStyle.FILLED,
				onclick: () => {
					if (
						this.confirmationPopup !== popup
						|| !this.isCurrentContext(generation)
						|| !this.canLaunch(assessmentSetting.id)
					)
					{
						return {};
					}

					void this.doAssessment(assessmentSetting.id, source);
					popup.close();

					return {};
				},
			}) as any),
			new Button(({
				text: Loc.getMessage('CRM_AI_REPORT_DRAWER_CONFIRM_SCRIPT_BUTTON_CANCEL') ?? '',
				size: ButtonSize.MEDIUM,
				useAirDesign: true,
				style: AirButtonStyle.OUTLINE_NO_ACCENT,
				onclick: () => {
					popup.close();

					return {};
				},
			}) as any),
		];

		const popup = new Popup({
			id: `crm-ai-report-drawer-confirm-script-popup-${Text.getRandom()}`,
			targetContainer: document.body,
			cacheable: false,
			autoHide: false,
			closeByEsc: true,
			closeIcon: true,
			fixed: true,
			width: 400,
			overlay: true,
			className: 'crm-ai-report-drawer__confirm-popup-wrapper',
			contentBackground: 'none',
			titleBar: Loc.getMessage(
				'CRM_AI_REPORT_DRAWER_CONFIRM_SCRIPT_TITLE',
				{
					'#SCRIPT_NAME#': Text.encode(assessmentSetting.title),
				},
			) ?? '',
			content: this.renderConfirmationPopupContent(assessmentSetting),
			events: {
				onClose: () => {
					if (this.confirmationPopup === popup)
					{
						this.confirmationPopup = null;
						this.releaseConfirmationControl();
						if (!this.isAssessmentInProgress && !this.isDestroyed)
						{
							this.#selectedScriptId = null;
							void this.refreshLaunchAvailability();
						}
					}
				},
				onDestroy: () => {
					if (this.confirmationPopup === popup)
					{
						this.confirmationPopup = null;
						this.releaseConfirmationControl();
						this.#selectedScriptId = null;
						void this.refreshLaunchAvailability();
					}
				},
			},
		});
		popup.setButtons(buttons as any);

		this.confirmationPopup = popup;
		popup.show();
		this.#confirmationButton = buttons[0];
		this.updateConfirmationControl();
	}

	private renderConfirmationPopupContent(assessmentSetting: AssessmentSettingData): HTMLElement
	{
		const lastUpdatedMsg = Loc.getMessage(
			'CRM_AI_REPORT_DRAWER_CONFIRM_SCRIPT_LAST_UPDATED',
			{
				'#LAST_UPDATED#': this.formatScriptUpdatedAt(assessmentSetting.promptUpdatedAt),
			},
		);

		return Tag.render`
			<div class="crm-ai-report-drawer__confirm-popup">
				<div class="crm-ai-report-drawer__confirm-popup-description ui-typography-text-md">
					${lastUpdatedMsg}
				</div>
			</div>
		`;
	}

	private formatScriptUpdatedAt(promptUpdatedAt: null | string): string
	{
		if (!Type.isStringFilled(promptUpdatedAt))
		{
			return Loc.getMessage('CRM_AI_REPORT_DRAWER_CONFIRM_SCRIPT_UPDATED_AT_EMPTY') ?? '';
		}

		const date = new Date(promptUpdatedAt);
		if (Number.isNaN(date.getTime()))
		{
			return Loc.getMessage('CRM_AI_REPORT_DRAWER_CONFIRM_SCRIPT_UPDATED_AT_EMPTY') ?? '';
		}

		return DateTimeFormat.format(DatetimeConverter.getSiteDateTimeFormat(), date);
	}

	private async doAssessment(assessmentSettingsId: number, source: ReassessmentSource): Promise<void>
	{
		if (!this.canLaunch(assessmentSettingsId))
		{
			return;
		}

		const generation = this.#contextGeneration;
		const {
			activityId,
			ownerTypeId,
			ownerId,
		} = this.params.drawerRequest;

		this.#priorDrawerRequest = { ...this.params.drawerRequest };
		this.isAssessmentInProgress = true;
		this.updateLaunchDisabled();
		this.pendingAssessmentSettingsId = assessmentSettingsId;
		this.params.drawerRequest.jobId = null;
		this.syncContentVisibility();

		const drawer = SidePanel.Instance.getSlider(this.sliderId);
		drawer?.showLoader();

		try
		{
			const response = await Ajax.runAction(
				'crm.copilot.callqualityassessment.doAssessment',
				{
					data: {
						activityId,
						ownerTypeId,
						ownerId,
						assessmentSettingsId,
					},
				},
			);

			if (!this.isCurrentContext(generation))
			{
				return;
			}

			if (response?.status !== 'success')
			{
				this.finishAssessmentWithError(response, 'ReportDrawer doAssessment failed');

				return;
			}

			this.sendReassessmentAnalytics(activityId, assessmentSettingsId, source);

			this.params.drawerRequest.jobId = Type.isInteger(response?.data?.jobId)
				? response.data.jobId
				: null
			;
		}
		catch (error)
		{
			if (this.isCurrentContext(generation))
			{
				this.finishAssessmentWithError(error, 'ReportDrawer doAssessment error');
			}
		}
	}

	private sendReassessmentAnalytics(
		activityId: number,
		assessmentSettingsId: number,
		source: ReassessmentSource,
	): void
	{
		try
		{
			const data = Builder.CallAssessment.CallReassessmentEvent
				.createDefault(activityId, assessmentSettingsId, source)
				.buildData()
			;
			if (data !== null)
			{
				sendData(data);
			}
		}
		catch (error)
		{
			console.error('ReportDrawer call reassessment analytics error', error);
		}
	}

	private onCallScoringPull(params: CallScoringPullData): void
	{
		if (this.isDestroyed || this.params.drawerRequest.activityId !== params.activityId)
		{
			return;
		}

		if (
			this.isAssessmentInProgress
			&& Type.isInteger(params.jobId)
			&& (params.jobId === this.#priorDrawerRequest?.jobId
				|| (Type.isInteger(this.params.drawerRequest.jobId) && params.jobId !== this.params.drawerRequest.jobId))
		)
		{
			return;
		}

		const expectedAssessmentSettingsId = this.pendingAssessmentSettingsId
			?? this.params.drawerRequest.assessmentSettingsId
		;
		if (
			Type.isInteger(expectedAssessmentSettingsId)
			&& Type.isInteger(params.assessmentSettingsId)
			&& expectedAssessmentSettingsId !== params.assessmentSettingsId
		)
		{
			return;
		}

		if (params.status === 'error')
		{
			this.finishAssessmentWithError(null, 'ReportDrawer pull returned error');

			return;
		}

		this.params.drawerRequest.jobId = Type.isInteger(params.jobId) ? params.jobId : null;
		if (Type.isInteger(params.assessmentSettingsId))
		{
			this.params.drawerRequest.assessmentSettingsId = params.assessmentSettingsId;
		}

		this.pendingAssessmentSettingsId = null;
		this.isReloading = false;
		this.#selectedScriptId = null;
		this.#priorDrawerRequest = null;
		this.synchronizeLaunchContext();
		void this.refreshLaunchAvailability();

		void this.reloadData();
	}

	private async reloadData(): Promise<void>
	{
		if (this.isDestroyed || this.isReloading || Type.isNull(this.container))
		{
			return;
		}

		const generation = this.synchronizeLaunchContext();
		const readId = ++this.#reloadReadId;
		let loaded = false;
		const drawer = SidePanel.Instance.getSlider(this.sliderId);
		drawer?.showLoader();
		this.isReloading = true;
		this.updateLaunchDisabled();
		void this.refreshLaunchAvailability();

		try
		{
			const response: ResponseData = await this.loadData({ ...this.params.drawerRequest });
			if (!this.isCurrentContext(generation) || readId !== this.#reloadReadId)
			{
				return;
			}
			const errors: ResponseError[] = Type.isArray(response.errors) ? response.errors : [];

			if (errors.length !== 0)
			{
				if (this.mountNotFoundPlaceholder(response))
				{
					return;
				}

				this.showRequestError(response, 'Errors while reloading data for ReportDrawer');
				this.closeSliderOnInitialLoadError();

				return;
			}

			loaded = true;
			this.viewData = this.parseData(response);
			this.initializePull();
			this.mountApp(this.viewData);
		}
		catch (error)
		{
			if (!this.isCurrentContext(generation) || readId !== this.#reloadReadId)
			{
				return;
			}

			if (this.mountNotFoundPlaceholder(error))
			{
				return;
			}

			this.showRequestError(error, 'ReportDrawer reload error');
			this.closeSliderOnInitialLoadError();
		}
		finally
		{
			this.finishReload(readId, loaded);
		}
	}

	private finishReload(readId: number, loaded: boolean): void
	{
		if (this.isDestroyed || readId !== this.#reloadReadId)
		{
			return;
		}

		this.isReloading = false;
		this.isAssessmentInProgress = false;
		this.syncContentVisibility();
		this.#priorDrawerRequest = null;
		this.updateLaunchDisabled();
		SidePanel.Instance.getSlider(this.sliderId)?.closeLoader();
		if (loaded)
		{
			void this.refreshLaunchAvailability();
		}
		else
		{
			this.#availabilityReadId++;
			this.#launchState.availability = null;
			this.updateLaunchDisabled();
		}
	}

	private initializePull(): void
	{
		if (!this.#settingsSubscribed)
		{
			this.#settingsEvents.subscribe('crm:copilot:callAssessment:save', this.#onSettingsChange);
			this.#settingsEvents.subscribe('crm:copilot:callAssessment:beforeSave', this.#onSettingsChange);
			this.#settingsSubscribed = true;
		}

		if (
			this.pull === null
			&& this.params.ajaxAction === 'crm.timeline.aireportdrawer.loadCallAssessmentDrawer'
		)
		{
			this.pull = new Pull(this.onCallScoringPull.bind(this));
		}
	}

	private closeSliderOnInitialLoadError(): void
	{
		if (this.viewData === null)
		{
			SidePanel.Instance.getSlider(this.sliderId)?.close();
		}
	}

	private mountNotFoundPlaceholder(response: unknown): boolean
	{
		const error = this.getResponseErrors(response).find((item) => item.code === 'NOT_FOUND');
		if (!error || Type.isNull(this.container))
		{
			return false;
		}

		this.app?.unmount();
		this.app = BitrixVue.createApp(
			{
				components: { TextSm },
				props: {
					message: {
						type: String,
						required: true,
					},
				},
				template: '<TextSm tag="div" className="crm-ai-report-drawer__not-found">{{ message }}</TextSm>',
			},
			{ message: error.message },
		);
		this.app.mount(this.container);

		return true;
	}

	private getResponseErrors(response: unknown): ResponseError[]
	{
		if (!Type.isObjectLike(response))
		{
			return [];
		}

		const errors = (response as { errors?: unknown }).errors;
		if (!Type.isArray(errors))
		{
			return [];
		}

		return errors.filter(
			(error): error is ResponseError => (
				Type.isObjectLike(error)
				&& Type.isString(error.message)
				&& (Type.isUndefined(error.code) || Type.isString(error.code))
			),
		);
	}

	private getCurrentAssessmentSettingsId(): null | number
	{
		const currentId = this.viewData?.assessmentSetting?.id ?? this.params.drawerRequest.assessmentSettingsId;
		if (Type.isInteger(currentId) && currentId > 0)
		{
			return currentId;
		}

		return null;
	}

	private finishAssessmentWithError(error: any, logMessage: string): void
	{
		this.#availabilityReadId++;
		this.#reloadReadId++;
		this.#availabilityClient.dispose();
		this.#availabilityClient = new LaunchAvailability();
		this.#launchState.availability = this.getLaunchDenial(error);
		if (this.#priorDrawerRequest)
		{
			Object.assign(this.params.drawerRequest, this.#priorDrawerRequest);
		}
		this.#priorDrawerRequest = null;
		this.pendingAssessmentSettingsId = null;
		this.isReloading = false;
		this.isAssessmentInProgress = false;
		this.updateLaunchDisabled();
		this.syncContentVisibility();
		SidePanel.Instance.getSlider(this.sliderId)?.closeLoader();

		if (this.#launchState.availability === null)
		{
			this.showRequestError(error, logMessage);
		}
	}

	private syncContentVisibility(): void
	{
		if (Type.isNull(this.container))
		{
			return;
		}

		if (this.isAssessmentInProgress)
		{
			Dom.addClass(this.container, '--content-hidden');

			return;
		}

		Dom.removeClass(this.container, '--content-hidden');
	}

	private showRequestError(error: any, logMessage: string): void
	{
		if (error !== null)
		{
			console.error(logMessage, error);
		}
		else
		{
			console.error(logMessage);
		}

		const message = error?.errors?.[0]?.message ?? null;
		if (Type.isStringFilled(message))
		{
			const topWindow = window.top ?? window;
			(topWindow as any).BX?.UI?.Notification?.Center?.notify?.({
				content: Text.encode(message),
				autoHideDelay: 5000,
			});
		}
	}

	private destroyScriptSelectorDialog(): void
	{
		const dialog = this.scriptSelectorDialog;
		this.scriptSelectorDialog = null;
		dialog?.destroy();
	}

	private destroyConfirmationPopup(): void
	{
		this.#confirmationIntentId++;
		const popup = this.confirmationPopup;
		this.confirmationPopup = null;
		this.releaseConfirmationControl();
		popup?.destroy();
	}

	private getLaunchContext(): LaunchContext
	{
		const { activityId, ownerTypeId, ownerId } = this.params.drawerRequest;
		const assessmentSettingsId = this.#selectedScriptId ?? this.getCurrentAssessmentSettingsId();
		const mode = this.viewData?.assessmentBlocks.length ? 'reassess' : 'launch';

		return {
			activityId,
			ownerTypeId,
			ownerId,
			mode,
			...(Type.isInteger(assessmentSettingsId) && assessmentSettingsId > 0 ? { assessmentSettingsId } : {}),
		};
	}

	private getLaunchContextKey(): string
	{
		const jobId = this.#priorDrawerRequest === null
			? this.params.drawerRequest.jobId
			: this.#priorDrawerRequest.jobId
		;

		return JSON.stringify([this.getLaunchContext(), jobId]);
	}

	private synchronizeLaunchContext(): number
	{
		const key = this.getLaunchContextKey();
		if (key !== this.#contextKey)
		{
			this.#contextKey = key;
			this.#contextGeneration++;
			this.#availabilityReadId++;
			this.#reloadReadId++;
			this.#launchState.availability = null;
			this.destroyConfirmationPopup();
		}

		return this.#contextGeneration;
	}

	private isCurrentContext(generation: number): boolean
	{
		return !this.isDestroyed
			&& generation === this.#contextGeneration
			&& this.#contextKey === this.getLaunchContextKey()
		;
	}

	private canLaunch(assessmentSettingsId: number | null = null): boolean
	{
		this.synchronizeLaunchContext();

		return !this.isDestroyed
			&& !this.isReloading
			&& !this.isAssessmentInProgress
			&& (!LaunchAvailability.isEnabled() || this.#launchState.availability?.allowed === true)
			&& (assessmentSettingsId === null || this.getLaunchContext().assessmentSettingsId === assessmentSettingsId)
		;
	}

	private async refreshLaunchAvailability(): Promise<void>
	{
		if (this.isDestroyed)
		{
			return;
		}

		const generation = this.synchronizeLaunchContext();
		const readId = ++this.#availabilityReadId;
		this.#launchState.availability = null;
		this.updateLaunchDisabled();
		try
		{
			const response = await this.#availabilityClient.load(this.getLaunchContext());
			if (this.isCurrentContext(generation) && readId === this.#availabilityReadId)
			{
				this.#launchState.availability = response.scenarios.call_scoring ?? response.scenarios.call_scoring_v2 ?? null;
			}
		}
		catch
		{
			if (this.isCurrentContext(generation) && readId === this.#availabilityReadId)
			{
				this.#launchState.availability = null;
			}
		}

		if (this.isCurrentContext(generation) && readId === this.#availabilityReadId)
		{
			this.updateLaunchDisabled();
		}
	}

	private getLaunchDenial(error: any): DrawerLaunchState['availability']
	{
		const errors = error?.errors;
		if (!Type.isArrayFilled(errors) || !errors.every((entry) => (
			['call_scoring', 'call_scoring_v2'].includes((entry as ResponseError)?.customData?.scenario ?? '')
		)))
		{
			return null;
		}

		return this.#availabilityClient.fromErrors(errors);
	}

	private updateLaunchDisabled(): void
	{
		this.#launchState.disabled = this.isDestroyed || this.isReloading || this.isAssessmentInProgress;
		this.updateConfirmationControl();
	}

	private updateConfirmationControl(): void
	{
		if (!this.#confirmationButton)
		{
			return;
		}

		this.#confirmationControl?.dispose();
		this.#confirmationControl = new LaunchControl();
		this.#confirmationButton.setDisabled(this.#launchState.disabled);
		const availability = this.#launchState.disabled && this.#launchState.availability?.allowed
			? null
			: this.#launchState.availability
		;
		this.#confirmationControl.apply(this.#confirmationButton.getContainer(), availability);
	}

	private releaseConfirmationControl(): void
	{
		this.#confirmationControl?.dispose();
		this.#confirmationControl = null;
		this.#confirmationButton = null;
	}

	private loadData(params: DrawerRequest): Promise<ResponseData>
	{
		const data = {
			data: params,
		};

		return Ajax.runAction(this.params.ajaxAction, data);
	}

	private parseData(response: ResponseData): ViewData
	{
		const data = response.data;
		const isEmailReport = data.subtitle?.type === 'email' || data.infoPopup?.type === 'email';

		return {
			title: data.title ?? '',
			subtitle: data.subtitle ?? null,
			settings: data.settings ?? [],
			record: data.record ?? null,
			infoPopup: data.infoPopup ?? null,
			anchors: data.anchors ?? [],
			assessmentBlocks: data.assessmentBlocks ?? [],
			blocks: this.parseBlocks(data, isEmailReport),
			aiDisclaimer: data.aiDisclaimer ?? '',
			assessmentSetting: data.assessmentSetting ?? null,
		};
	}

	private parseBlocks(data: any, isEmailReport: boolean): BlockData[]
	{
		const blocks: BlockData[] = Type.isArray(data.blocks) ? data.blocks : [];
		if (!isEmailReport)
		{
			return blocks;
		}

		return blocks.map((block: BlockData): BlockData => {
			if (!Type.isPlainObject(block) || block.blockType !== 'summary')
			{
				return block;
			}

			return {
				...block,
				preserveWhitespace: true,
			};
		});
	}
}
