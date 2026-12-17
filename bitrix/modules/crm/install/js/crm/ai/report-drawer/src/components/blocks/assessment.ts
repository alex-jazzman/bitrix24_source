import { type Button as NativeButton } from 'ui.buttons';
import { defineComponent, PropType, markRaw } from 'ui.vue3';
import { ProgressRound } from 'ui.progressround';
import { Type, Dom, Loc, Tag, Text } from 'main.core';
import { Outline } from 'ui.icon-set.api.core';
import { AirButtonStyle, Button, ButtonIcon, ButtonSize } from 'ui.vue3.components.button';
import { hint } from 'ui.vue3.directives.hint';

import { LaunchAvailability, LaunchControl } from 'crm.ai.launch-availability';

import { FailedCriterion } from '../elements/failed-criterion';
import { Criterion } from '../elements/criterion';
import { ScriptName } from '../elements/script-name';

import { type DrawerLaunchState, type AssessmentBlockData, type AssessmentSettingData } from '../../types';
import { formatAssessmentDate, formatCreatedAt } from '../../lib/datetime';
import { buildAssessmentMarkdown } from '../../lib/assessment-markdown';
import { copyToClipboard } from '../../lib/clipboard';
import { showCopiedInformer } from '../../lib/copied-informer';
import { sendReaction, type ReactionType } from '../../feature/send-reaction/send-reaction';
import { openFeedback } from '../../feature/open-feedback/open-feedback';

export const Assessment = defineComponent({
	name: 'Assessment',

	components: {
		FailedCriterion,
		Criterion,
		Button,
		ScriptName,
	},

	directives: { hint },

	props: {
		launchState: {
			type: Object as PropType<DrawerLaunchState>,
			required: true,
		},
		assessmentBlockData: {
			type: Object as PropType<AssessmentBlockData>,
			required: true,
		},
		assessmentSetting: {
			type: Object as PropType<AssessmentSettingData | null>,
			default: null,
		},
		ownerTypeId: {
			type: Number,
			required: true,
		},
	},

	emits: ['showReassessmentPopup'],

	setup()
	{
		return {
			launchBinding: markRaw({ control: null as LaunchControl | null }),
			AirButtonStyle,
			ButtonIcon,
			ButtonSize,
			Outline,
		};
	},

	computed: {
		testIdPrefix(): string
		{
			return `crm-ai-report-drawer-assessment-${this.assessmentBlockData.blockId}`;
		},

		chartColor(): string
		{
			if (this.assessmentBlockData.callScore <= this.assessmentBlockData.lowerScoreBoundary)
			{
				return ProgressRound.Color.DANGER;
			}

			if (this.assessmentBlockData.callScore >= this.assessmentBlockData.upperScoreBoundary)
			{
				return ProgressRound.Color.SUCCESS;
			}

			return ProgressRound.Color.PRIMARY;
		},

		successCriteriaCount(): number
		{
			return this.assessmentBlockData.successCriteria.length;
		},

		unusedCriteriaCount(): number
		{
			return this.assessmentBlockData.unusedCriteria.length;
		},

		assessmentDate(): string
		{
			return formatAssessmentDate(this.assessmentBlockData.createdAt);
		},

		hasCreatedAt(): boolean
		{
			return Type.isInteger(this.assessmentBlockData.createdAt) && this.assessmentBlockData.createdAt > 0;
		},

		createdAtText(): string
		{
			return formatCreatedAt(this.assessmentBlockData.createdAt);
		},

		isHistory(): boolean
		{
			return this.assessmentBlockData.isHistory && Type.isStringFilled(this.assessmentDate);
		},

		headerTitle(): string
		{
			if (!this.isHistory)
			{
				return Loc.getMessage('CRM_AI_REPORT_DRAWER_ASSESSMENT_BLOCK_TITLE') ?? '';
			}

			return Loc.getMessage(
				'CRM_AI_REPORT_DRAWER_ASSESSMENT_HISTORY_BLOCK_TITLE',
				{
					'#DATE#': this.assessmentDate,
					'#SCRIPT_NAME#': this.assessmentBlockData.scriptName,
				},
			) ?? '';
		},

		successCriteriaNameElement(): HTMLElement
		{
			const stringElement = Loc.getMessage(
				'CRM_AI_REPORT_DRAWER_ASSESSMENT_SUCCESS_CRITERIA_TITLE',
				{
					'#COUNT#': `
						<span class="crm-ai-report-drawer__content-block-assessment-criteria-footer-cell-counter ui-typography-text-md">
							${this.successCriteriaCount}
						</span>
					`,
				},
			);

			return Tag.render`<span>${stringElement}</span>`;
		},

		unusedCriteriaNameElement(): HTMLElement
		{
			const stringElement = Loc.getMessage(
				'CRM_AI_REPORT_DRAWER_ASSESSMENT_UNUSED_CRITERIA_TITLE',
				{
					'#COUNT#': `
						<span class="crm-ai-report-drawer__content-block-assessment-criteria-footer-cell-counter ui-typography-text-md">
							${this.unusedCriteriaCount}
						</span>
					`,
				},
			);

			return Tag.render`<span>${stringElement}</span>`;
		},

		hasChevron(): boolean
		{
			return !this.assessmentBlockData.useInRating;
		},

		showScriptUpdatedBadge(): boolean
		{
			return (
				!Type.isNull(this.assessmentSetting)
				&& this.assessmentBlockData.shouldShowReassessmentBadge
			);
		},

		roundChartHintHtml(): string
		{
			const title = Text.encode(Loc.getMessage('CRM_AI_REPORT_DRAWER_ASSESSMENT_CHART_HINT_TITLE') ?? '');
			const text = Text.encode(Loc.getMessage('CRM_AI_REPORT_DRAWER_ASSESSMENT_CHART_HINT_TEXT') ?? '')
				.replace(/\n/g, '<br>');

			return `
				<div class="ui-typography-text-lg ui-typography-text-bold">${title}</div>
				<br>
				<div class="ui-typography-text-md">${text}</div>
			`;
		},

		roundChartHintOptions(): Object | null
		{
			if (this.hasChevron)
			{
				return null;
			}

			return {
				html: this.roundChartHintHtml,
			};
		},
	},

	data(): {
		minimized: boolean,
		isCompletedCriteriaHidden: boolean,
		isUnusedCriteriaHidden: boolean,
		selectedReaction: ReactionType | null,
	}
	{
		return {
			minimized: !this.assessmentBlockData.useInRating,
			isCompletedCriteriaHidden: true,
			isUnusedCriteriaHidden: true,
			selectedReaction: null,
		};
	},

	watch: {
		assessmentBlockData(): void
		{
			this.selectedReaction = null;
		},
	},

	beforeUpdate(): void
	{
		this.launchBinding.control?.dispose();
		this.launchBinding.control = null;
	},

	updated(): void
	{
		this.updateLaunchControl();
	},

	beforeUnmount(): void
	{
		this.launchBinding.control?.dispose();
		this.launchBinding.control = null;
	},

	methods: {
		updateLaunchControl(): void
		{
			this.launchBinding.control?.dispose();
			this.launchBinding.control = new LaunchControl();
			const component = this.$refs.reassessmentButton as { button?: NativeButton } | undefined;
			const element = component?.button?.getContainer();
			if (Type.isDomNode(element))
			{
				const availability = this.launchState.disabled && this.launchState.availability?.allowed
					? null
					: this.launchState.availability
				;
				this.launchBinding.control.apply(element, availability);
			}
		},
		handleReactionClick(type: ReactionType): void
		{
			if (this.selectedReaction === type)
			{
				return;
			}

			this.selectedReaction = type;
			sendReaction(type, 'call_scoring', this.ownerTypeId, this.assessmentBlockData.jobId);
			if (type === 'dislike')
			{
				void openFeedback();
			}
		},

		async copyAssessment(event: MouseEvent): Promise<void>
		{
			// Read before the await: currentTarget is nulled once the event finishes dispatching.
			const icon = event.currentTarget as HTMLElement;

			if (await copyToClipboard(buildAssessmentMarkdown(this.assessmentBlockData)))
			{
				showCopiedInformer(icon);
			}
		},

		handleHowItWorksClick(): Object
		{
			const topWindow = window.top as any;
			topWindow?.BX?.Helper?.show('redirect=detail&code=23240682');

			return {};
		},

		toggleContentSpoiler(): void
		{
			this.minimized = !this.minimized;
		},

		toggleCompletedCriteriaSpoiler(canToggle: boolean): void
		{
			if (!canToggle)
			{
				return;
			}

			this.isCompletedCriteriaHidden = !this.isCompletedCriteriaHidden;
		},

		toggleUnusedCriteriaSpoiler(canToggle: boolean): void
		{
			if (!canToggle)
			{
				return;
			}

			this.isUnusedCriteriaHidden = !this.isUnusedCriteriaHidden;
		},

		handleShowReassessmentPopup(): void
		{
			if (
				Type.isNull(this.assessmentSetting)
				|| this.launchState.disabled
				|| (LaunchAvailability.isEnabled() && this.launchState.availability?.allowed !== true)
			)
			{
				return;
			}

			this.$emit('showReassessmentPopup', this.assessmentSetting);
		},

		createRoundChart(): void
		{
			if (!this.hasChevron)
			{
				const chart = new ProgressRound({
					value: this.assessmentBlockData.callScore,
					maxValue: 100,
					color: this.chartColor,
					width: 76,
					textBefore: '',
					textAfter: '',
					colorTrack: '',
					colorBar: '',
					statusType: ProgressRound.Status.INCIRCLE,
					lineSize: 9,
					fill: true,
					finished: false,
					rotation: false,
					useAirDesign: true,
				});

				chart.renderTo(this.$refs.assessmentChart as HTMLElement);
			}
			else
			{
				const chart = new ProgressRound({
					value: this.assessmentBlockData.callScore,
					maxValue: 100,
					color: ProgressRound.Color.DEFAULT,
					width: 32,
					textBefore: '',
					textAfter: this.assessmentBlockData.callScore + '%',
					colorTrack: 'var(--ui-color-base-8)',
					colorBar: 'var(--ui-color-base-6)',
					statusType: ProgressRound.Status.NONE,
					lineSize: 9,
					fill: true,
					finished: false,
					rotation: false,
					useAirDesign: true,
				});

				const container = Tag.render`
					<span class="crm-ai-report-drawer__content-block-header-chart-disabled" />
				`;
				chart.renderTo(container as HTMLElement);

				const chevron = Tag.render`
					<div class="crm-ai-report-drawer__spoiler-chevron"/>
				`;
				Dom.append(chevron, container);

				Dom.append(container, this.$refs.assessmentChart as HTMLElement);
			}
		},
	},

	mounted(): void
	{
		this.updateLaunchControl();
		this.createRoundChart();
		Dom.append(this.successCriteriaNameElement, this.$refs.successCriteriaNameSection as HTMLElement);
		Dom.append(this.unusedCriteriaNameElement, this.$refs.unusedCriteriaNameSection as HTMLElement);
	},

	template: `
		<div
			:class="[
				'crm-ai-report-drawer__content-block',
				'crm-ai-report-drawer__assessment-block',
				'--ui-context-edge-dark',
				{ '--minimized': minimized },
			]"
			:data-testid="testIdPrefix"
		>
			<div
				v-if="hasChevron"
				class="crm-ai-report-drawer__content-block-assessment-header crm-ai-report-drawer__content-block-assessment-header--collapsible"
				:data-testid="testIdPrefix + '-header'"
			>
				<div
					class="crm-ai-report-drawer__content-block-assessment-header-main crm-ai-report-drawer__spoiler-toggle-trigger"
					@click="toggleContentSpoiler"
					:data-testid="testIdPrefix + '-collapse-toggle'"
				>
					<h4 class="crm-ai-report-drawer__content-block-header-title ui-typography-heading-h4" :data-testid="testIdPrefix + '-title'">
						{{ headerTitle }}
					</h4>
					<div
						class="crm-ai-report-drawer__content-block-header-chart"
						ref="assessmentChart"
					/>
				</div>
				<div v-show="!minimized" class="crm-ai-report-drawer__content-block-assessment-header-extra">
					<ScriptName
						v-if="!isHistory"
						:scriptName="assessmentBlockData.scriptName"
						:assessmentSettingId="assessmentBlockData.assessmentSettingId"
						class="crm-ai-report-drawer__content-block-assessment-header-script-name"
					/>
					<Button
						:text="loc('CRM_AI_REPORT_DRAWER_ASSESSMENT_NOT_USED_IN_RATING')"
						:style="AirButtonStyle.OUTLINE_NO_ACCENT"
						:size="ButtonSize.SMALL"
						:collapsedIcon="ButtonIcon.DOTS"
						:leftIcon="Outline.QUESTION"
						class="crm-ai-report-drawer__content-block-header-assessment-badge crm-ai-report-drawer__content-block-header-assessment-not-used-in-rating-badge"
						@click="handleHowItWorksClick"
					/>
					<div
						class="crm-ai-report-drawer__content-block-header-assessment-review ui-typography-text-lg"
						:data-testid="testIdPrefix + '-recommendation'"
					>
						{{ assessmentBlockData.recommendation }}
					</div>
				</div>
			</div>
			<div
				v-else
				class="crm-ai-report-drawer__content-block-assessment-header"
				:data-testid="testIdPrefix + '-header'"
			>
				<div class="crm-ai-report-drawer__content-block-assessment-header-text">
					<h4 class="crm-ai-report-drawer__content-block-header-title ui-typography-heading-h4" :data-testid="testIdPrefix + '-title'">
						{{ headerTitle }}
					</h4>
					<ScriptName
						v-if="!isHistory"
						:scriptName="assessmentBlockData.scriptName"
						:assessmentSettingId="assessmentBlockData.assessmentSettingId"
						class="crm-ai-report-drawer__content-block-assessment-header-script-name"
					/>
					<Button
						v-if="showScriptUpdatedBadge"
						ref="reassessmentButton"
						:disabled="launchState.disabled"
						:text="loc('CRM_AI_REPORT_DRAWER_ASSESSMENT_SCRIPT_UPDATED_REASSESS')"
						:style="AirButtonStyle.OUTLINE_NO_ACCENT"
						:size="ButtonSize.SMALL"
						:collapsedIcon="ButtonIcon.DOTS"
						class="crm-ai-report-drawer__content-block-header-assessment-badge crm-ai-report-drawer__content-block-header-assessment-script-updated-badge"
						@click="handleShowReassessmentPopup"
					/>
				<div
					class="crm-ai-report-drawer__content-block-header-assessment-review ui-typography-text-lg"
					:data-testid="testIdPrefix + '-recommendation'"
				>
						{{ assessmentBlockData.recommendation }}
					</div>
				</div>
				<div
					class="crm-ai-report-drawer__content-block-header-chart"
					ref="assessmentChart"
					v-hint="roundChartHintOptions"
				/>
			</div>
			<div class="crm-ai-report-drawer__content-block-assessment-criteria">
				<div
					v-show="!minimized"
					class="crm-ai-report-drawer__content-block-assessment-criteria-ai-logo"
				/>
				<div
					:class="[
						'crm-ai-report-drawer__content-block-assessment-criteria-failures-spoiler',
						'crm-ai-report-drawer__spoiler-content',
						minimized ? '--hidden' : '',
					]"
					:aria-hidden="minimized ? 'true' : 'false'"
					:inert="minimized"
				>
					<div class="crm-ai-report-drawer__spoiler-content-inner">
						<div
						class="crm-ai-report-drawer__content-block-assessment-criteria-failures-list"
						:data-testid="testIdPrefix + '-criteria-list'"
						>
							<FailedCriterion
								v-for="(failedCriterion, index) in assessmentBlockData.failedCriteria"
								:key="index"
								:title="failedCriterion.title"
								:description="failedCriterion.description"
								:summary="failedCriterion.summary"
								:data-testid="testIdPrefix + '-failed-criterion-' + index"
							/>
							<div class="crm-ai-report-drawer__content-block-assessment-criteria-footer --ui-context-content-light">
								<div
									:class="[
										'crm-ai-report-drawer__content-block-assessment-criteria-footer-cell',
										successCriteriaCount !== 0 ? 'crm-ai-report-drawer__spoiler-toggle-trigger' : '',
									]"
									@click="toggleCompletedCriteriaSpoiler(successCriteriaCount !== 0)"
									:data-testid="testIdPrefix + '-success-toggle'"
								>
									<div class="crm-ai-report-drawer__content-block-assessment-criteria-footer-cell-title">
										<span class="crm-ai-report-drawer__content-block-assessment-criteria-footer-cell-title-check" />
										<span class="ui-typography-text-lg ui-typography-text-bold" ref="successCriteriaNameSection" />
									</div>
									<div
										v-if="successCriteriaCount !== 0"
										class="crm-ai-report-drawer__spoiler-chevron"
									/>
								</div>
								<div :class="['crm-ai-report-drawer__spoiler-content', isCompletedCriteriaHidden ? '--hidden' : '']">
									<div class="crm-ai-report-drawer__spoiler-content-inner">
										<div class="crm-ai-report-drawer__footer-criteria-container">
											<Criterion
												v-for="(criterion, index) in assessmentBlockData.successCriteria"
												:key="index"
												:status="criterion.status"
												:name="criterion.title"
												:text="criterion.summary"
												:data-testid="testIdPrefix + '-success-criterion-' + index"
											/>
										</div>
									</div>
								</div>
								<div class="crm-ai-report-drawer__content-block-assessment-criteria-footer-cell-divider" />
								<div
									:class="[
										'crm-ai-report-drawer__content-block-assessment-criteria-footer-cell',
										unusedCriteriaCount !== 0 ? 'crm-ai-report-drawer__spoiler-toggle-trigger' : '',
									]"
									@click="toggleUnusedCriteriaSpoiler(unusedCriteriaCount !== 0)"
									:data-testid="testIdPrefix + '-unused-toggle'"
								>
									<div class="crm-ai-report-drawer__content-block-assessment-criteria-footer-cell-title">
										<span class="crm-ai-report-drawer__content-block-assessment-criteria-footer-cell-title-circle-minus" />
										<span class="ui-typography-text-lg ui-typography-text-bold" ref="unusedCriteriaNameSection" />
									</div>
									<div
										v-if="unusedCriteriaCount !== 0"
										class="crm-ai-report-drawer__spoiler-chevron"
									/>
								</div>
								<div :class="['crm-ai-report-drawer__spoiler-content', isUnusedCriteriaHidden ? '--hidden' : '']">
									<div class="crm-ai-report-drawer__spoiler-content-inner">
										<div class="crm-ai-report-drawer__footer-criteria-container">
											<Criterion
												v-for="(criterion, index) in assessmentBlockData.unusedCriteria"
												:key="index"
												:status="criterion.status"
												:name="criterion.title"
												:text="criterion.summary"
												:data-testid="testIdPrefix + '-unused-criterion-' + index"
											/>
										</div>
									</div>
								</div>
							</div>
						</div>
					</div>
				</div>
			</div>
			<div
				v-if="hasCreatedAt"
				:class="['crm-ai-report-drawer__spoiler-content', minimized ? '--hidden' : '']"
				:aria-hidden="minimized ? 'true' : 'false'"
				:inert="minimized"
			>
				<div class="crm-ai-report-drawer__spoiler-content-inner">
					<div class="crm-ai-report-drawer__content-block-footer" :data-testid="testIdPrefix + '-footer'">
						<div class="crm-ai-report-drawer__content-block-actions">
							<button
								type="button"
								class="crm-ai-report-drawer__content-block-action --copy"
								:data-testid="testIdPrefix + '-copy-button'"
								:aria-label="loc('CRM_AI_REPORT_DRAWER_ACTION_COPY')"
								@click="copyAssessment"
							/>
							<button
								type="button"
								:data-testid="testIdPrefix + '-like-button'"
								:class="[
									'crm-ai-report-drawer__content-block-action',
									'--like',
									{ '--selected': selectedReaction === 'like' },
								]"
								:aria-label="loc('CRM_AI_REPORT_DRAWER_ACTION_LIKE')"
								:aria-pressed="selectedReaction === 'like'"
								@click="handleReactionClick('like')"
							/>
							<button
								type="button"
								:data-testid="testIdPrefix + '-dislike-button'"
								:class="[
									'crm-ai-report-drawer__content-block-action',
									'--dislike',
									{ '--selected': selectedReaction === 'dislike' },
								]"
								:aria-label="loc('CRM_AI_REPORT_DRAWER_ACTION_DISLIKE')"
								:aria-pressed="selectedReaction === 'dislike'"
								@click="handleReactionClick('dislike')"
							/>
						</div>
						<div class="crm-ai-report-drawer__content-block-date ui-typography-text-xs" :data-testid="testIdPrefix + '-date'">
							{{ createdAtText }}
						</div>
					</div>
				</div>
			</div>
		</div>
	`,
})
