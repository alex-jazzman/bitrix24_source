import { NameService } from 'crm.ai.name-service';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import { AlertDesign } from 'ui.system.alert';
import { Alert } from 'ui.system.alert.vue';
import { HeadlineLg, HeadlineSm, TextSm } from 'ui.system.typography.vue';
import { mapActions, mapGetters } from 'ui.vue3.vuex';
import { getTopBX } from '../services/top-window';
import { getAvailabilityReasonText, splitPhraseByPlaceholder } from '../store/helpers';
import { SavePanel } from './save-panel';
import { ScenarioRow, SUBSCRIPTION_REASON_TEXT_ID } from './scenario-row';
import { WarningBanner } from './warning-banner';

import '../style.css';

const SCENARIOS_HELP_ARTICLE_CODE = '18799442';
const COPILOT_NAME_PLACEHOLDER = '#COPILOT_NAME#';

// @vue/component
export const Main = {
	name: 'Main',
	components: {
		Alert,
		BIcon,
		HeadlineLg,
		HeadlineSm,
		SavePanel,
		ScenarioRow,
		TextSm,
		WarningBanner,
	},
	computed: {
		...mapGetters([
			'slider',
			'scenariosWithChannelState',
			'scenarioStatuses',
			'scenarioRowStates',
			'subscriptionBanner',
			'isLoading',
			'isSaving',
			'isDirty',
			'isSaveDisabled',
			'errorCode',
			'isLoadError',
		]),

		sliderTitle(): string
		{
			return this.getMessage('CRM_AI_SETTINGS_SLIDER_HEADER', NameService.copilotNameReplacement());
		},

		sliderTitleParts(): { before: string, after: string, found: boolean }
		{
			return splitPhraseByPlaceholder(this.getMessage('CRM_AI_SETTINGS_SLIDER_HEADER'), COPILOT_NAME_PLACEHOLDER);
		},

		copilotName(): string
		{
			return NameService.copilotName();
		},

		categoryIconName(): string
		{
			return Outline.FILTER_FUNNEL;
		},

		cardIconName(): string
		{
			return Outline.BITRIX_GPT;
		},

		subscriptionBannerText(): string
		{
			return this.getMessage('CRM_AI_SETTINGS_SLIDER_SUBSCRIPTION_BANNER', NameService.copilotNameReplacement());
		},

		subscriptionReasonTextId(): string
		{
			return SUBSCRIPTION_REASON_TEXT_ID;
		},

		// Without infoHelper there is nothing to open: the banner goes without its button.
		subscriptionActionText(): string
		{
			return this.subscriptionBanner?.action
				? this.getMessage('CRM_AI_AUTOMATION_SLIDER_PICK_PACKAGE_BUTTON')
				: ''
			;
		},

		loadAlertDesign(): string
		{
			return AlertDesign.tintedAlert;
		},

		currentLanguageLabel(): string
		{
			const { languageTitle, languageId } = this.slider.header;

			return languageTitle || (languageId ? languageId.toUpperCase() : '');
		},

		categoryName(): string
		{
			return this.slider.scope?.categoryName ?? '';
		},

		languageButtonText(): string
		{
			if (this.currentLanguageLabel)
			{
				return this.getMessage(
					'CRM_AI_SETTINGS_SLIDER_LANGUAGE_BUTTON_SELECTED',
					{ '#LANGUAGE#': this.currentLanguageLabel },
				);
			}

			return this.getMessage('CRM_AI_SETTINGS_SLIDER_LANGUAGE_BUTTON');
		},
	},
	methods: {
		...mapActions([
			'loadSlider',
			'saveSlider',
			'openLanguageSelector',
			'setScenarioChannelSelection',
			'cancelChanges',
		]),

		getMessage(messageKey, replacements = {}): string
		{
			return this.$Bitrix.Loc.getMessage(messageKey, replacements);
		},

		openSubscriptionPlans(): void
		{
			getTopBX()?.UI?.InfoHelper?.show(this.subscriptionBanner.action.code);
		},

		openHelp(): void
		{
			getTopBX()?.Helper?.show(`redirect=detail&code=${SCENARIOS_HELP_ARTICLE_CODE}`);
		},

		getErrorMessage(errorCode): string
		{
			const fallbackMessageId = this.isLoadError
				? 'CRM_AI_SETTINGS_SLIDER_LOAD_ERROR'
				: 'CRM_AI_SETTINGS_SLIDER_GENERIC_ERROR'
			;

			return getAvailabilityReasonText(errorCode, this.getMessage.bind(this))
				|| this.getMessage(fallbackMessageId)
			;
		},
	},
	mounted(): void
	{
		this.loadSlider();
	},
	// language=Vue
	template: `
		<div
			class="crm-ai-settings-slider ui-sidepanel-layout-content-inner --ui-context-content-light"
			:class="{ '--panel-shown': isDirty }"
		>
			<div v-if="isLoading" class="crm-ai-settings-slider__loader">
				<div class="crm-ai-settings-slider__loader-bar"></div>
			</div>
			<header class="crm-ai-settings-slider__header">
				<div class="crm-ai-settings-slider__heading">
					<div class="crm-ai-settings-slider__title-row">
						<HeadlineLg tag="h2" class="crm-ai-settings-slider__title">
							<template v-if="sliderTitleParts.found">{{ sliderTitleParts.before }}<span
								class="crm-ai-settings-slider__title-name"
							>{{ copilotName }}</span>{{ sliderTitleParts.after }}</template>
							<template v-else>{{ sliderTitle }}</template>
						</HeadlineLg>
						<div v-if="categoryName" class="crm-ai-settings-slider__category" :title="categoryName">
							<BIcon
								:name="categoryIconName"
								class="crm-ai-settings-slider__category-icon"
								aria-hidden="true"
							/>
							<TextSm wrap="truncate" class="crm-ai-settings-slider__category-name">
								{{ categoryName }}
							</TextSm>
						</div>
					</div>
				</div>
				<div class="crm-ai-settings-slider__header-actions">
					<button
						type="button"
						class="ui-btn ui-btn-sm ui-btn-no-caps --air --style-outline crm-ai-settings-slider__help"
						@click="openHelp"
					>
						<span class="ui-btn-text">{{ $Bitrix.Loc.getMessage('CRM_AI_SETTINGS_SLIDER_SCENARIOS_HELP') }}</span>
					</button>
				</div>
			</header>
			<Alert
				v-if="errorCode && errorCode !== 'slider_state_conflict'"
				:design="loadAlertDesign"
				class="crm-ai-settings-slider__load-alert"
			>
				{{ getErrorMessage(errorCode) }}
			</Alert>
			<section class="crm-ai-settings-slider__scenarios">
				<div class="crm-ai-settings-slider__card">
					<div class="crm-ai-settings-slider__card-head">
						<BIcon :name="cardIconName" class="crm-ai-settings-slider__card-icon" aria-hidden="true"/>
						<HeadlineSm tag="h3" class="crm-ai-settings-slider__card-title">
							{{ $Bitrix.Loc.getMessage('CRM_AI_AUTOMATION_SLIDER_SCENARIOS_TITLE') }}
						</HeadlineSm>
						<button
							v-if="slider.header.isLanguageSelectorAvailable"
							type="button"
							class="ui-btn ui-btn-sm ui-btn-no-caps --air --style-outline ui-btn-dropdown crm-ai-settings-slider__language"
							@click="openLanguageSelector"
						>
							<span class="ui-btn-text">{{ languageButtonText }}</span>
						</button>
					</div>
					<div class="crm-ai-settings-slider__card-body">
						<TextSm tag="div" class="crm-ai-settings-slider__card-intro">
							{{ $Bitrix.Loc.getMessage('CRM_AI_SETTINGS_SLIDER_SUBTITLE') }}
						</TextSm>
						<WarningBanner
							v-if="subscriptionBanner"
							:text="subscriptionBannerText"
							:text-id="subscriptionReasonTextId"
							:action-text="subscriptionActionText"
							primary
							class="crm-ai-settings-slider__subscription-banner"
							@action="openSubscriptionPlans"
						/>
						<div
							v-if="scenariosWithChannelState.length > 0"
							class="crm-ai-settings-slider__rows"
						>
							<ScenarioRow
								v-for="scenario in scenariosWithChannelState"
								:key="scenario.code"
								:scenario="scenario"
								:status="scenarioStatuses[scenario.code]"
								:row-state="scenarioRowStates[scenario.code]"
								:subscription-banner-shown="Boolean(subscriptionBanner)"
								@select-channel-mode="setScenarioChannelSelection"
							/>
						</div>
					</div>
				</div>
			</section>
			<SavePanel
				v-if="isDirty"
				:saving="isSaving"
				:save-disabled="isSaveDisabled"
				@save="saveSlider"
				@cancel="cancelChanges"
			/>
		</div>
	`,
};
