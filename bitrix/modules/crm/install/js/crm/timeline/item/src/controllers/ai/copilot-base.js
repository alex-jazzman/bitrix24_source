import { AjaxErrorHandler } from 'ai.ajax-error-handler';
import {
	LaunchAvailability,
	LaunchControl,
	type LaunchContext,
	type ScenarioAvailability,
} from 'crm.ai.launch-availability';
import { NameService } from 'crm.ai.name-service';
import { Router } from 'crm.router';
import { confirm } from 'crm.timeline.dialog';
import { ajax as Ajax, Dom, Event, Extension, Loc, Runtime, Tag, Text, Type } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { LiveAnnouncer } from 'ui.a11y';
import { Button as ButtonUI, ButtonState } from 'ui.buttons';
import { FeaturePromotersRegistry } from 'ui.info-helper';
import { UI } from 'ui.notification';

import { Button } from '../../components/layout/button';
import ConfigurableItem from '../../configurable-item';
import { Base } from '../base';

import 'ui.feedback.form';

const COPILOT_BUTTON_DISABLE_DELAY = 5000;
const COPILOT_HELPDESK_CODE = 18_799_442;
const STICKY_WAITING_MS = 45_000;

declare type CoPilotAdditionalInfoData =
{
	sliderCode: ?string,
	isAiMarketplaceAppsExist: ?boolean,
	code: ?string,
	msgPlainText: ?string,
	msgHtml: ?string,
	msgBBCode: ?string,
	vibePlusLimitState: ?string,
	showSliderWithMsg: ?boolean,
	msgForIm: ?string,
}

export type CopilotConfig =
{
	actionEndpoint: string,
	agreementContext: string,
	onPreLaunch?: (item: ConfigurableItem, actionData: Object) => void,
	onPostLaunch?: (item: ConfigurableItem, actionData: Object, response: Object) => void,
	onError?: (item: ConfigurableItem, actionData: Object, error: Object) => void,
}

export class CopilotBase extends Base
{
	#copilotConfig: CopilotConfig;
	#waitingStickyReleaseList: Set<Function> = new Set();
	#launchItem: ?ConfigurableItem = null;
	#launchContextGeneration: number = 0;
	#launchContexts: Map<string, {
		generation: number,
		loading: boolean,
		client: LaunchAvailability,
		scenarios: ?{ [scenario: string]: ScenarioAvailability },
	}> = new Map();

	#launchBindings: Map<HTMLElement, { control: LaunchControl, availability: ?ScenarioAvailability }> = new Map();
	#launchPopups: Set<HTMLElement> = new Set();
	#launchObserver: ?MutationObserver = null;
	#launchInteraction: boolean = false;
	#restoreTimers: Set<number> = new Set();

	constructor()
	{
		super();

		this.#copilotConfig = this.getCopilotConfig();
	}

	// region Methods to override
	getCopilotConfig(): CopilotConfig
	{
		throw new Error('Method "getCopilotConfig" must be overridden');
	}

	useInfoHelper(): boolean
	{
		return false;
	}
	// endregion

	onInitialize(item: ConfigurableItem): void
	{
		if (this.#isLaunchGuarded())
		{
			this.#launchItem = item;
		}
	}

	onAfterItemLayout(item: ConfigurableItem): void
	{
		if (!this.#isLaunchGuarded())
		{
			return;
		}

		this.#launchItem = item;
		Event.bind(document, 'click', this.#trackLaunchInteraction, true);
		Event.bind(document, 'keydown', this.#trackLaunchInteraction, true);
		Event.bind(document, 'mouseover', this.#trackLaunchInteraction, true);
		EventEmitter.subscribe('BX.Main.Popup:onShow', this.#onLaunchPopupShow);
		EventEmitter.subscribe('BX.Main.Popup:onClose', this.#onLaunchPopupClose);
		EventEmitter.subscribe('BX.Main.Popup:onDestroy', this.#onLaunchPopupClose);
		this.#launchObserver = new MutationObserver(() => this.#applyLaunchControls());
		this.#launchObserver.observe(item.getWrapper(), { childList: true, subtree: true });
		this.#refreshLaunchAvailability();
	}

	onBeforeItemClearLayout(item: ConfigurableItem): void
	{
		this.#launchItem = null;
		this.#launchObserver?.disconnect();
		this.#launchObserver = null;
		Event.unbind(document, 'click', this.#trackLaunchInteraction, true);
		Event.unbind(document, 'keydown', this.#trackLaunchInteraction, true);
		Event.unbind(document, 'mouseover', this.#trackLaunchInteraction, true);
		EventEmitter.unsubscribe('BX.Main.Popup:onShow', this.#onLaunchPopupShow);
		EventEmitter.unsubscribe('BX.Main.Popup:onClose', this.#onLaunchPopupClose);
		EventEmitter.unsubscribe('BX.Main.Popup:onDestroy', this.#onLaunchPopupClose);
		this.#launchPopups.clear();
		this.#releaseLaunchContexts();
		for (const timer of this.#restoreTimers)
		{
			clearTimeout(timer);
		}
		this.#restoreTimers.clear();
		for (const release of this.#waitingStickyReleaseList)
		{
			release();
		}
		this.#waitingStickyReleaseList.clear();
	}

	#isLaunchGuarded(): boolean
	{
		return LaunchAvailability.isEnabled()
			&& this.#copilotConfig.actionEndpoint === 'crm.timeline.ai.launchCopilot';
	}

	#contextKey(data: LaunchContext): string
	{
		return `${data.activityId}:${data.ownerTypeId}:${data.ownerId}`;
	}

	#getLaunchActions(): { title: string, action: { actionParams: LaunchContext & { scenario: string } } }[]
	{
		const actions = [];
		const visit = (value) => {
			if (!Type.isPlainObject(value) && !Type.isArray(value))
			{
				return;
			}

			if (value.action?.type === 'jsEvent'
				&& ['Call:LaunchCopilot', 'Email:LaunchCopilot', 'Openline:LaunchCopilot'].includes(value.action.value))
			{
				actions.push(value);
			}
			Object.values(value).forEach((child) => visit(child));
		};
		visit(this.#launchItem?.getLayout().asPlainObject());

		return actions;
	}

	#releaseLaunchContexts(): void
	{
		for (const entry of this.#launchContexts.values())
		{
			entry.client.dispose();
		}
		this.#launchContexts.clear();
		for (const binding of this.#launchBindings.values())
		{
			binding.control.dispose();
		}
		this.#launchBindings.clear();
	}

	#refreshLaunchAvailability(): void
	{
		if (!this.#launchItem)
		{
			return;
		}
		const previousContexts = new Map(this.#launchContexts);
		this.#releaseLaunchContexts();
		const contexts = this.#getLaunchActions().map((entry) => entry.action.actionParams);
		contexts.push(this.#launchItem.getDataPayload());
		for (const data of contexts)
		{
			if (!data || !this.#validateCopilotParams(data) || this.#launchContexts.has(this.#contextKey(data)))
			{
				continue;
			}
			const key = this.#contextKey(data);
			const entry = {
				generation: previousContexts.get(key)?.generation ?? ++this.#launchContextGeneration,
				loading: true,
				client: new LaunchAvailability(),
				scenarios: null,
			};
			this.#launchContexts.set(key, entry);
			entry.client.load({ activityId: data.activityId, ownerTypeId: data.ownerTypeId, ownerId: data.ownerId })
				.then((response) => {
					if (this.#launchContexts.get(key) === entry && this.#launchItem && entry.loading)
					{
						entry.loading = false;
						entry.scenarios = response.scenarios;
						this.#applyLaunchControls();
					}
				})
				.catch(() => {
					if (this.#launchContexts.get(key) === entry && this.#launchItem && entry.loading)
					{
						entry.loading = false;
						entry.scenarios = null;
						this.#applyLaunchControls();
					}
				});
		}
		this.#applyLaunchControls();
	}

	#scenarioAvailability(data: LaunchContext & { scenario: string }): ?ScenarioAvailability
	{
		return this.#launchContexts.get(this.#contextKey(data))?.scenarios?.[data.scenario] ?? null;
	}

	bindLaunchControl(element: ?HTMLElement, data: LaunchContext & { scenario: string }): void
	{
		if (!Type.isElementNode(element) || !this.#launchItem)
		{
			return;
		}
		const availability = this.#scenarioAvailability(data);
		const previous = this.#launchBindings.get(element);
		if (previous && previous.availability === availability)
		{
			return;
		}
		previous?.control.dispose();
		const control = new LaunchControl();
		this.#launchBindings.set(element, { control, availability });
		const target = control.apply(element, availability);
		if (target !== element && element.matches('[role="menuitem"]'))
		{
			target.setAttribute('role', 'menuitem');
		}
	}

	releaseLaunchControl(element: ?HTMLElement): void
	{
		this.#launchBindings.get(element)?.control.dispose();
		this.#launchBindings.delete(element);
	}

	applyAdditionalLaunchControls(): void
	{}

	#applyLaunchControls(): void
	{
		const item = this.#launchItem;
		if (!item)
		{
			return;
		}

		for (const [element, binding] of this.#launchBindings)
		{
			if (!element.isConnected)
			{
				binding.control.dispose();
				this.#launchBindings.delete(element);
			}
		}
		const buttons = item.getLayout().asPlainObject().footer?.buttons ?? {};
		for (const [id, descriptor] of Object.entries(buttons))
		{
			const data = descriptor.action?.actionParams;
			if (!data || !['Call:LaunchCopilot', 'Email:LaunchCopilot', 'Openline:LaunchCopilot']
				.includes(descriptor.action.value))
			{
				continue;
			}
			const button = item.getLayoutFooterButtonById(id)?.getUiButton();
			this.bindLaunchControl(button?.getMainButton?.().getContainer() ?? button?.getContainer(), data);
		}
		this.#applyPopupLaunchControls();
		this.applyAdditionalLaunchControls(item);
	}

	#applyPopupLaunchControls(): void
	{
		const actions = this.#getLaunchActions();
		for (const container of this.#launchPopups)
		{
			for (const element of container.querySelectorAll('[role="menuitem"], .menu-popup-item'))
			{
				const title = element.getAttribute('title')
					|| element.querySelector('.menu-popup-item-text')?.textContent;
				const matches = actions.filter((entry) => entry.title === title);
				if (matches.length > 0)
				{
					const data = matches[0].action.actionParams;
					const sameContext = matches.every((entry) => this.#contextKey(entry.action.actionParams)
						=== this.#contextKey(data) && entry.action.actionParams.scenario === data.scenario);
					this.bindLaunchControl(element, sameContext ? data : {
						activityId: 0, ownerTypeId: 0, ownerId: 0, scenario: '',
					});
				}
			}
		}
	}

	#trackLaunchInteraction = (event): void => {
		const target = event.target;
		this.#launchInteraction = Boolean(this.#launchItem?.getWrapper()?.contains(target)
			|| [...this.#launchPopups].some((container) => container.contains(target)));
		setTimeout(() => {
			this.#launchInteraction = false;
		}, 0);
	};

	#onLaunchPopupShow = (event): void => {
		const popup = event.getTarget();
		const container = popup.getContentContainer();
		const triggerId = popup.getPopupContainer().getAttribute('aria-labelledby');
		const trigger = triggerId ? document.getElementById(triggerId) : null;
		const ownedTrigger = trigger && (this.#launchItem?.getWrapper()?.contains(trigger)
			|| [...this.#launchPopups].some((surface) => surface.contains(trigger)));
		if ((!this.#launchInteraction && !ownedTrigger)
			|| !container.querySelector('[role="menuitem"], .menu-popup-item'))
		{
			return;
		}
		this.#launchPopups.add(container);
		this.#refreshLaunchAvailability();
	};

	#onLaunchPopupClose = (event): void => {
		const container = event.getTarget().getContentContainer();
		this.#launchPopups.delete(container);
		for (const [element, binding] of this.#launchBindings)
		{
			if (container.contains(element))
			{
				binding.control.dispose();
				this.#launchBindings.delete(element);
			}
		}
	};

	#canLaunch(item: ConfigurableItem, data: Object): boolean
	{
		return !this.#isLaunchGuarded()
			|| (this.#launchItem === item && this.#scenarioAvailability(data)?.allowed === true);
	}

	#isCurrentLaunch(item: ConfigurableItem, data: Object, generation: ?number): boolean
	{
		return !this.#isLaunchGuarded()
			|| (this.#launchItem === item
				&& this.#launchContexts.get(this.#contextKey(data))?.generation === generation);
	}

	onAfterItemRefreshLayout(item: ConfigurableItem): void
	{
		for (const release of this.#waitingStickyReleaseList)
		{
			release();
		}

		this.#waitingStickyReleaseList.clear();
		this.#refreshLaunchAvailability();
	}

	async handleCopilotLaunch(item: ConfigurableItem, actionData: Object): Promise<void>
	{
		if (!this.#canLaunch(item, actionData))
		{
			this.#applyLaunchControls();

			return;
		}

		const isCopilotAgreementNeedShow = actionData.isCopilotAgreementNeedShow || false;
		if (isCopilotAgreementNeedShow)
		{
			await this.#showCopilotAgreement(item, actionData);
		}
		else
		{
			await this.#launchCopilot(item, actionData);
		}
	}

	async openCopilotSummaryPopup(actionData: Object, activityProvider: string, jobId: number = null): void
	{
		Runtime.loadExtension('crm.ai.call').then((exports) => {
			const summary = new exports.Call.Summary({
				activityId: actionData.activityId,
				ownerTypeId: actionData.ownerTypeId,
				ownerId: actionData.ownerId,
				languageTitle: actionData.languageTitle,
				activityProvider,
				jobId,
			});
			summary.open();
		}).catch((exception) => {
			console.error('Error loading "crm.ai.call":', exception);
		});
	}

	getFooterCopilotButton(item: ConfigurableItem, scenario: string = null): ?Button
	{
		const buttonId = Type.isStringFilled(scenario) && ['call_scoring', 'call_scoring_v2'].includes(scenario)
			? 'aiSecondaryScenarioButton'
			: 'aiPrimaryScenarioButton'
		;

		let copilotBtn = item.getLayoutFooterButtonById(buttonId);
		if (copilotBtn === null)
		{
			copilotBtn = item.getLayoutFooterButtonById('aiPrimaryScenarioButton');
		}

		return copilotBtn;
	}

	async #showCopilotAgreement(item: ConfigurableItem, actionData: Object): Promise<void>
	{
		try
		{
			const { CopilotAgreement } = await Runtime.loadExtension('ai.copilot-agreement');
			const copilotAgreementPopup = new CopilotAgreement({
				moduleId: 'crm',
				contextId: this.#copilotConfig.agreementContext,
				events: {
					onAccept: () => this.#launchCopilot(item, actionData),
				},
			});

			const isAgreementAccepted = await copilotAgreementPopup.checkAgreement();
			if (isAgreementAccepted)
			{
				await this.#launchCopilot(item, actionData);
			}
		}
		catch
		{
			await console.error('Cant load "ai.copilot-agreement" extension');
		}
	}

	async #launchCopilot(item: ConfigurableItem, actionData: Object): Promise<void>
	{
		if (!this.#validateCopilotParams(actionData))
		{
			throw new Error('Invalid "actionData" parameters');
		}

		if (!this.#canLaunch(item, actionData))
		{
			return;
		}

		const generation = this.#launchContexts.get(this.#contextKey(actionData))?.generation;
		const aiCopilotBtn = this.getFooterCopilotButton(item, actionData.scenario);
		const aiCopilotBtnUI = aiCopilotBtn?.getUiButton();
		if (aiCopilotBtnUI?.getState() === ButtonState.AI_WAITING)
		{
			return;
		}

		this.#copilotConfig.onPreLaunch?.(item, actionData);

		const previousButtonState = aiCopilotBtnUI?.getState();
		aiCopilotBtnUI?.setState(ButtonState.AI_WAITING);
		const releaseSticky = this.#keepWaitingSticky(aiCopilotBtnUI?.getContainer?.());
		if (releaseSticky)
		{
			this.#waitingStickyReleaseList.add(releaseSticky);
		}

		try
		{
			const response = await this.#executeCopilotRequest(actionData);
			if (!this.#isCurrentLaunch(item, actionData, generation))
			{
				return;
			}
			this.#copilotConfig.onPostLaunch?.(item, actionData, response);
			this.#refreshLaunchAvailability();
		}
		catch (response)
		{
			releaseSticky?.();
			this.#waitingStickyReleaseList.delete(releaseSticky);
			if (this.#isCurrentLaunch(item, actionData, generation))
			{
				this.#handleCopilotError(item, actionData, response, aiCopilotBtnUI, previousButtonState);
			}
		}
	}

	#keepWaitingSticky(clickedElement: ?HTMLElement): ?() => void
	{
		if (!clickedElement)
		{
			return null;
		}

		const AI_WAITING_CLASS = 'ui-btn-ai-waiting';
		const DISABLED_CLASS = 'ui-btn-disabled';

		const buttonText = clickedElement.textContent.trim();
		const activityId = clickedElement.dataset?.activityId ?? '';
		if (activityId === '')
		{
			return null;
		}

		const ownerDoc = clickedElement.ownerDocument ?? document;
		const root = ownerDoc.body ?? ownerDoc;

		let stopped = false;
		let observer = null;
		let releaseTimer = null;

		const findEl = (): ?HTMLElement => {
			const selector = `button.ui-btn-icon-ai[data-activity-id="${activityId}"]`;
			for (const btn of root.querySelectorAll(selector))
			{
				if (btn.textContent.trim() === buttonText)
				{
					return btn;
				}
			}

			return null;
		};

		const stop = () => {
			stopped = true;
			observer?.disconnect();
			observer = null;
			if (releaseTimer)
			{
				clearTimeout(releaseTimer);
				releaseTimer = null;
			}
		};

		const ensureWaiting = () => {
			if (stopped)
			{
				return;
			}

			const el = findEl();
			if (!el)
			{
				return;
			}

			if (Dom.hasClass(el, DISABLED_CLASS))
			{
				stop();

				return;
			}

			if (!Dom.hasClass(el, AI_WAITING_CLASS))
			{
				Dom.addClass(el, AI_WAITING_CLASS);
			}
		};

		observer = new MutationObserver(ensureWaiting);
		observer.observe(root, {
			subtree: true,
			childList: true,
			attributes: true,
			attributeFilter: ['class'],
		});

		ensureWaiting();
		releaseTimer = setTimeout(stop, STICKY_WAITING_MS);

		return stop;
	}

	#validateCopilotParams(actionData: Object): boolean
	{
		// Admissibility of the entity type is enforced by the backend
		// (AIActivityService::isAIScope / AIManager::isEntityTypeSupported):
		// the launch button is not rendered for unsupported entities, so no
		// duplicating entity-type whitelist is kept on the frontend.
		return Type.isNumber(actionData.activityId)
			&& Type.isNumber(actionData.ownerId)
			&& Type.isNumber(actionData.ownerTypeId)
		;
	}

	#executeCopilotRequest(actionData: Object): Promise
	{
		const settings: Object<string, any> = Extension.getSettings('crm.timeline.item');
		const scenarioList: Array = settings.aiScenarioList ?? [];
		const isValidScenario = Type.isStringFilled(actionData.scenario)
			&& scenarioList.includes(actionData.scenario)
		;

		return Ajax.runAction(this.#copilotConfig.actionEndpoint, {
			data: {
				activityId: actionData.activityId,
				ownerTypeId: actionData.ownerTypeId,
				ownerId: actionData.ownerId,
				scenario: isValidScenario ? actionData.scenario : null,
				...(Object.hasOwn(actionData, 'analyticsSource') ? { analyticsSource: actionData.analyticsSource } : {}),
			},
		});
	}

	#handleCopilotError(
		item: ConfigurableItem,
		actionData: Object,
		response: Object,
		btnUI: ?ButtonUI,
		previousButtonState: ?string,
	): void
	{
		const entry = this.#launchContexts.get(this.#contextKey(actionData));
		if (entry)
		{
			entry.loading = false;
		}
		const denial = response?.errors?.every((error) => error.customData?.scenario === actionData.scenario)
			? entry?.client.fromErrors(response.errors)
			: null;
		if (this.#isLaunchGuarded() && denial)
		{
			entry.scenarios = { ...entry.scenarios, [actionData.scenario]: denial };
			this.#restoreButtonState(btnUI, previousButtonState);
			this.#copilotConfig.onError?.(item, actionData, response);
			this.#applyLaunchControls();

			return;
		}

		if (this.#isLaunchGuarded() && entry)
		{
			entry.scenarios = null;
			this.#applyLaunchControls();
		}
		const error = response?.errors?.[0];
		const customData: ?CoPilotAdditionalInfoData = error?.customData;
		if (error?.code === 'AI_FILL_FIELDS_ENTITY_DISABLED')
		{
			this.#showGenericError(response, btnUI, previousButtonState);
		}
		else if (customData)
		{
			this.#showAdditionalInfo(customData, item);

			this.#restoreButtonState(btnUI, previousButtonState);
		}
		else
		{
			this.#showGenericError(response, btnUI, previousButtonState);
		}

		this.#copilotConfig.onError?.(item, actionData, response);
	}

	#restoreButtonState(btnUI: ?ButtonUI, previousButtonState: ?string): void
	{
		btnUI?.setState(Type.isStringFilled(previousButtonState) ? previousButtonState : ButtonState.ACTIVE);
		this.#applyLaunchControls();
	}

	#showGenericError(response: Object, btnUI: ?ButtonUI, previousButtonState: ?string): void
	{
		btnUI?.setState(ButtonState.DISABLED);

		UI.Notification.Center.notify({
			content: Text.encode(response?.errors?.[0]?.message ?? Loc.getMessage('CRM_COMMON_ERROR')),
			autoHideDelay: COPILOT_BUTTON_DISABLE_DELAY,
		});

		const timer = setTimeout(() => {
			this.#restoreTimers.delete(timer);
			this.#restoreButtonState(btnUI, previousButtonState);
		}, COPILOT_BUTTON_DISABLE_DELAY);
		this.#restoreTimers.add(timer);
	}

	#showAdditionalInfo(data: CoPilotAdditionalInfoData, item: ConfigurableItem): void
	{
		const technicalLimitMessage = AjaxErrorHandler.getVibePlusTechnicalLimitMessage(data);
		if (Type.isStringFilled(technicalLimitMessage))
		{
			LiveAnnouncer.announce(technicalLimitMessage, 'assertive');
			UI.Notification.Center.notify({
				content: Text.encode(technicalLimitMessage),
				autoHideDelay: COPILOT_BUTTON_DISABLE_DELAY,
				closeButton: false,
			});

			return;
		}

		if (this.#isSliderCodeExist(data))
		{
			this.#showInfoSlider(data.sliderCode);
		}
		else if (this.#isAiMarketplaceAppsExist(data))
		{
			this.#showMarketMessageBox();
		}
		else if (data.code === 'blocked_provider')
		{
			if (Type.isStringFilled(data.sliderCode))
			{
				this.#showInfoSlider(data.sliderCode);

				return;
			}

			let msg = '';
			if (Type.isStringFilled(data.msgPlainText))
			{
				msg = data.msgPlainText;
			}

			if (Type.isStringFilled(data.msgHtml))
			{
				msg = data.msgHtml;
			}

			UI.Notification.Center.notify({
				content: msg,
				autoHideDelay: COPILOT_BUTTON_DISABLE_DELAY,
			});
		}
		else
		{
			this.#showFeedbackMessageBox();
		}
	}

	#showInfoSlider(sliderCode: string): void
	{
		if (sliderCode?.includes('redirect=detail&code'))
		{
			top.BX.Helper.show(sliderCode);
		}
		else if (this.useInfoHelper())
		{
			BX?.UI?.InfoHelper.show(sliderCode);
		}
		else
		{
			FeaturePromotersRegistry.getPromoter({ code: sliderCode }).show();
		}
	}

	#showFeedbackMessageBox(): void
	{
		// eslint-disable-next-line @bitrix24/bitrix24-rules/no-native-dialogs
		confirm({
			title: Loc.getMessage('CRM_TIMELINE_ITEM_NO_AI_PROVIDER_POPUP_TITLE', NameService.copilotNameReplacement()),
			content: Tag.render`<div>${Text.encode(Loc.getMessage('CRM_TIMELINE_ITEM_NO_AI_PROVIDER_POPUP_TEXT', NameService.copilotNameReplacement()))}</div>`,
			preset: 'OK_CANCEL',
			confirmText: Loc.getMessage('CRM_TIMELINE_ITEM_NO_AI_PROVIDER_POPUP_OK_TEXT', NameService.copilotNameReplacement()),
			onConfirm: () => this.#openFeedbackForm(),
		});
	}

	#openFeedbackForm(): void
	{
		BX.UI.Feedback.Form.open({
			id: 'b24_ai_provider_partner_crm_feedback',
			forms: [{
				zones: ['cn'],
				id: 678,
				lang: 'cn',
				sec: 'wyufoe',
			}, {
				zones: ['vn'],
				id: 680,
				lang: 'vn',
				sec: '2v97xr',
			}, {
				zones: ['en'],
				id: 682,
				lang: 'en',
				sec: '3sd3le',
			}],
		});
	}

	#showMarketMessageBox(): void
	{
		// eslint-disable-next-line @bitrix24/bitrix24-rules/no-native-dialogs
		confirm({
			title: Loc.getMessage('CRM_TIMELINE_ITEM_AI_PROVIDER_POPUP_TITLE', NameService.copilotNameReplacement()),
			content: this.#buildMarketMessageBoxContent(),
			preset: 'OK_CANCEL',
			confirmText: Loc.getMessage('CRM_TIMELINE_ITEM_AI_PROVIDER_POPUP_OK_TEXT'),
			onConfirm: () => Router.openSlider(Loc.getMessage('AI_APP_COLLECTION_MARKET_LINK')),
		});
	}

	#buildMarketMessageBoxContent(): HTMLElement
	{
		const messageText = Loc.getMessage('CRM_TIMELINE_ITEM_AI_PROVIDER_POPUP_TEXT', {
			'#COPILOT_NAME#': NameService.copilotName(),
		});
		const [beforeLink, linkAndAfter] = messageText.split('[helpdesklink]');
		if (linkAndAfter === undefined)
		{
			return Dom.create('div', { text: messageText });
		}

		const [linkLabel, afterLink] = linkAndAfter.split('[/helpdesklink]');
		if (afterLink === undefined)
		{
			return Dom.create('div', { text: messageText });
		}

		const helpdeskLink = Dom.create('a', {
			attrs: { href: '##', 'data-testid': 'crm-timeline-copilot-market-helpdesk-link' },
			text: linkLabel,
		});
		Event.bind(helpdeskLink, 'click', (e) => {
			e.preventDefault();
			top.BX.Helper.show(`redirect=detail&code=${COPILOT_HELPDESK_CODE}`);
		});

		return Dom.create('div', {
			children: [beforeLink, Dom.create('br'), Dom.create('br'), helpdeskLink, afterLink],
		});
	}

	#isSliderCodeExist(data: CoPilotAdditionalInfoData): boolean
	{
		return Object.hasOwn(data, 'sliderCode') && Type.isStringFilled(data.sliderCode);
	}

	#isAiMarketplaceAppsExist(data: CoPilotAdditionalInfoData): boolean
	{
		return Object.hasOwn(data, 'isAiMarketplaceAppsExist')
			&& Type.isBoolean(data.isAiMarketplaceAppsExist)
			&& data.isAiMarketplaceAppsExist
		;
	}
}
