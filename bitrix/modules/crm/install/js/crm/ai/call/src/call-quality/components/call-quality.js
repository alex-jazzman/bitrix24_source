import { AudioPlayerComponent } from 'crm.audio-player';
import { LaunchAvailability, type LaunchContext, type ScenarioAvailability } from 'crm.ai.launch-availability';
import { DatetimeConverter } from 'crm.timeline.tools';
import { ajax as Ajax, Loc, Text, Type } from 'main.core';
import { type BaseEvent, EventEmitter } from 'main.core.events';
import { Pull } from '../pull';
import { ViewMode, type ViewModeType } from './common/view-mode';
import { Compliance as ComplianceComponent } from './compliance';
import { AssessmentSettingsPendingBlock } from './explanation/assessment-settings-pending-block';
import { EmptyScriptListBlock } from './explanation/empty-script-list-block';
import { ErrorBlock } from './explanation/error-block';
import { NotAssessmentScriptBlock } from './explanation/not-assessment-script-block';
import { OtherScriptBlock } from './explanation/other-script-block';
import { PendingBlock } from './explanation/pending-block';
import { RecommendationBlock } from './explanation/recommendation-block';
import { ScriptSelector as ScriptSelectorComponent } from './script-selector';

type Quality = {
	id: number;
	createdAt: number;
	assessmentSettingsId: number;
	assessmentSettingsStatus: ?string;
	assessment: number;
	assessmentAvg: number;
	prevAssessmentAvg: number;
	isPromptChanged: boolean;
	useInRating: boolean;
	prompt: string;
	actualPrompt: string;
	promptUpdatedAt: string;
	title: string;
	recommendations: string;
	summary: string;
	lowBorder: number;
	highBorder: number;
}

type PullData = {
	assessmentSettingsId: ?number;
	activityId: number;
	jobId: ?number;
	ratedUserId: ?number;
	status?: string;
}

export const CallQuality = {
	components: {
		AudioPlayerComponent,
		ScriptSelectorComponent,
		RecommendationBlock,
		OtherScriptBlock,
		NotAssessmentScriptBlock,
		AssessmentSettingsPendingBlock,
		PendingBlock,
		ErrorBlock,
		EmptyScriptListBlock,
		ComplianceComponent,
	},

	props: {
		client: {
			type: Object,
			required: true,
		},
		data: {
			type: Object,
			required: true,
		},
		audioProps: {
			type: Object,
			required: true,
		},
		context: {
			type: Object,
			required: true,
		},
	},

	data(): Object
	{
		const quality = this.getPreparedQualityProps(this.data);
		let prompt = quality.prompt;

		const currentQualityAssessmentId = quality.id ?? null;
		let viewMode: ?ViewModeType = null;
		if (this.data.viewMode === ViewMode.usedNotAssessmentScript)
		{
			viewMode = ViewMode.usedNotAssessmentScript;
		}
		else if (this.data.viewMode === ViewMode.pending)
		{
			viewMode = ViewMode.pending;
		}
		else if (this.data.viewMode === ViewMode.emptyScriptList)
		{
			viewMode = ViewMode.emptyScriptList;
		}
		else if (quality.id)
		{
			viewMode = this.data.viewMode ?? ViewMode.usedCurrentVersionOfScript;
		}
		else
		{
			viewMode = ViewMode.error;
		}

		return {
			quality,
			currentQualityAssessmentId,
			viewMode,
			prompt,
			isShowAudioPlayer: false,
			direction: this.data.callDirection,
			selectedAssessmentSettingsId: quality.assessmentSettingsId,
			launchAvailability: null,
			availabilityContextKey: '',
			launchPending: false,
			scriptLoading: false,
		};
	},

	created(): void
	{
		this.availabilityClient = null;
		this.availabilityGeneration = 0;
		this.availabilityReadId = 0;
		this.qualityReadId = 0;
		this.isClosed = false;
	},

	mounted()
	{
		top.BX.Event.EventEmitter.subscribe(
			'crm:copilot:callAssessment:beforeSave',
			this.onBeforeAssessmentSettingsChange,
		);

		top.BX.Event.EventEmitter.subscribe(
			'crm:copilot:callAssessment:save',
			this.onAssessmentSettingsChange,
		);

		this.pull = new Pull(
			this.onPullChangeScript,
			this.onPullChangeAssessment,
		);
		this.pull.init();
		this.refreshLaunchAvailability();
	},

	beforeUnmount(): void
	{
		this.close();
	},

	methods: {
		refreshLaunchAvailability(): void
		{
			if (this.isClosed)
			{
				return;
			}

			const key = this.launchContextKey;
			if (key !== this.availabilityContextKey)
			{
				this.availabilityContextKey = key;
				this.availabilityGeneration++;
				this.launchPending = false;
			}

			this.availabilityClient?.dispose();
			this.availabilityClient = new LaunchAvailability();
			this.launchAvailability = null;
			const readId = ++this.availabilityReadId;
			const generation = this.availabilityGeneration;
			this.availabilityClient.load(this.launchContext)
				.then((response) => {
					if (this.isCurrentLaunchContext(generation, key) && readId === this.availabilityReadId)
					{
						this.launchAvailability = response.scenarios.call_scoring ?? null;
					}
				})
				.catch(() => {
					if (this.isCurrentLaunchContext(generation, key) && readId === this.availabilityReadId)
					{
						this.launchAvailability = null;
					}
				})
			;
		},
		isCurrentLaunchContext(generation: number, key: string): boolean
		{
			return !this.isClosed
				&& generation === this.availabilityGeneration
				&& key === this.availabilityContextKey
				&& key === this.launchContextKey;
		},
		onBeforeAssessmentSettingsChange(event: BaseEvent): void
		{
			if (this.isClosed)
			{
				return;
			}

			const { data } = event.getData();
			if (!this.isPromptChanged(data.prompt))
			{
				return;
			}

			this.quality.assessmentSettingsStatus = 'PENDING';
			this.refreshLaunchAvailability();
		},
		onAssessmentSettingsChange(event: BaseEvent): void
		{
			if (this.isClosed)
			{
				return;
			}

			const { id, data } = event.getData();
			if (!this.isPromptChanged(data.prompt))
			{
				this.refreshLaunchAvailability();

				return;
			}

			this.onChangeScript(id);
		},
		isPromptChanged(newPrompt: string): boolean
		{
			return this.quality.actualPrompt !== newPrompt;
		},
		showAudioPlayer(): void
		{
			this.isShowAudioPlayer = true;
		},
		onShowActualPrompt(): void
		{
			this.viewMode = ViewMode.usedOtherVersionOfScript;
			this.prompt = this.quality.actualPrompt;
		},
		onShowCurrentAssessment(): void
		{
			this.viewMode = ViewMode.usedCurrentVersionOfScript;
			this.prompt = this.quality.prompt;
		},
		onDoAssessment(): void
		{
			if (this.launchDisabled)
			{
				return;
			}

			const generation = this.availabilityGeneration;
			const key = this.launchContextKey;
			const previousViewMode = this.viewMode;
			this.launchPending = true;
			this.viewMode = ViewMode.pending;
			this.$refs.scriptSelector?.disable();

			const config = {
				data: {
					...this.context,
					assessmentSettingsId: this.selectedAssessmentSettingsId,
				},
			};

			Ajax
				.runAction('crm.copilot.callqualityassessment.doAssessment', config)
				.then((response) => {
					if (!this.isCurrentLaunchContext(generation, key))
					{
						return;
					}

					const { status, data } = response;
					this.launchPending = false;
					this.$refs.scriptSelector?.enable();

					if (status !== 'success')
					{
						this.onAssessmentError(response, previousViewMode);

						return;
					}

					EventEmitter.emit('crm.ai.callQuality:doAssessment', { data });
					this.refreshLaunchAvailability();
				})
				.catch((response) => {
					if (!this.isCurrentLaunchContext(generation, key))
					{
						return;
					}

					this.onAssessmentError(response, previousViewMode);
					this.$refs.scriptSelector?.enable();
				})
			;
		},
		onAssessmentError(response, previousViewMode: ViewModeType): void
		{
			const errors = response?.errors;
			const isAssessmentError = Type.isArrayFilled(errors) && errors.every((error) => (
				['call_scoring', 'call_scoring_v2'].includes(error?.customData?.scenario)
			));
			const denial = isAssessmentError ? this.availabilityClient?.fromErrors(errors) : null;
			this.launchPending = false;
			this.scriptLoading = false;
			this.qualityReadId++;
			this.availabilityReadId++;
			this.availabilityClient?.dispose();
			this.availabilityClient = null;
			this.launchAvailability = denial ?? null;
			if (denial)
			{
				this.viewMode = previousViewMode;

				return;
			}

			this.showError(response);
		},
		onChangeScript(assessmentSettingsId: number): void
		{
			if (this.isClosed)
			{
				return;
			}

			this.selectedAssessmentSettingsId = Number(assessmentSettingsId) || 0;
			this.scriptLoading = true;
			this.refreshLaunchAvailability();
			const readId = ++this.qualityReadId;
			const generation = this.availabilityGeneration;
			const key = this.launchContextKey;
			const config = {
				data: {
					...this.context,
					assessmentSettingsId,
				},
			};

			Ajax
				.runAction('crm.copilot.callqualityassessment.get', config)
				.then((response) => {
					if (!this.isCurrentLaunchContext(generation, key) || readId !== this.qualityReadId)
					{
						return;
					}

					this.scriptLoading = false;
					this.$refs.scriptSelector?.enable();

					const { status, data } = response;

					if (status !== 'success')
					{
						this.launchAvailability = null;
						this.availabilityReadId++;
						this.showError(response);

						return;
					}

					if (!Type.isPlainObject(data))
					{
						this.launchAvailability = null;
						this.availabilityReadId++;

						return;
					}

					if (Type.isObject(data))
					{
						this.quality = this.getPreparedQualityProps(data);

						if (!(
							this.quality.isPromptChanged
							&& data.viewMode === ViewMode.assessmentSettingsPending
							//&& this.viewMode === ViewMode.usedCurrentVersionOfScript
						))
						{
							this.viewMode = data.viewMode;
						}
					}

					this.refreshLaunchAvailability();
				})
				.catch((response) => {
					if (!this.isCurrentLaunchContext(generation, key) || readId !== this.qualityReadId)
					{
						return;
					}

					this.scriptLoading = false;
					this.launchAvailability = null;
					this.availabilityReadId++;
					this.$refs.scriptSelector?.enable();
					top.BX.UI.Notification.Center.notify({
						content: Text.encode(response?.errors?.[0]?.message ?? ''),
						autoHideDelay: 5000,
					});
				})
			;
		},
		showError(response)
		{
			const key = this.launchContextKey;
			this.viewMode = ViewMode.error;
			this.$nextTick(() => {
				if (!this.isClosed && key === this.launchContextKey)
				{
					this.$refs.errorBlock?.setErrorMessage(Text.encode(response?.errors?.[0]?.message ?? ''));
				}
			});
		},
		getPreparedQualityProps({ callQuality: quality }): Quality
		{
			if (!Type.isPlainObject(quality))
			{
				// eslint-disable-next-line no-param-reassign
				quality = {};
			}

			return {
				id: Number(quality.ID ?? 0),
				createdAt: quality.CREATED_AT ?? null,
				assessmentSettingsId: Number(quality.ASSESSMENT_SETTING_ID ?? 0),
				assessmentSettingsStatus: quality.ASSESSMENT_SETTINGS_STATUS ?? null,
				assessment: Number(quality.ASSESSMENT ?? 0),
				assessmentAvg: Number(quality.ASSESSMENT_AVG ?? 0),
				prevAssessmentAvg: Number(quality.PREV_ASSESSMENT_AVG ?? 0),
				isPromptChanged: Boolean(quality.IS_PROMPT_CHANGED ?? false),
				useInRating: Boolean(quality.USE_IN_RATING ?? false),
				prompt: quality.PROMPT ?? '',
				actualPrompt: quality.ACTUAL_PROMPT ?? '',
				promptUpdatedAt: quality.PROMPT_UPDATED_AT ?? '',
				title: quality.TITLE ?? '',
				recommendations: quality.RECOMMENDATIONS ?? '',
				summary: quality.SUMMARY ?? '',
				lowBorder: Number(quality.LOW_BORDER ?? 30),
				highBorder: Number(quality.HIGH_BORDER ?? 70),
			};
		},
		close(): void
		{
			if (this.isClosed)
			{
				return;
			}

			this.isClosed = true;
			this.availabilityGeneration++;
			this.availabilityReadId++;
			this.qualityReadId++;
			this.availabilityClient?.dispose();
			this.availabilityClient = null;
			this.launchAvailability = null;
			this.$refs.scriptSelector?.close();
			this.$refs.otherScriptBlock?.close();
			this.$refs.notAssessmentScriptBlock?.close();
			this.pull?.unsubscribe();
			top.BX.Event.EventEmitter.unsubscribe(
				'crm:copilot:callAssessment:beforeSave',
				this.onBeforeAssessmentSettingsChange,
			);
			top.BX.Event.EventEmitter.unsubscribe(
				'crm:copilot:callAssessment:save',
				this.onAssessmentSettingsChange,
			);
		},
		onPullChangeScript(params: PullData): void
		{
			if (this.isClosed || this.context.activityId !== params.activityId)
			{
				return;
			}

			if (params.status === 'error' || !Type.isNumber(params.assessmentSettingsId))
			{
				this.viewMode = ViewMode.error;
				this.refreshLaunchAvailability();
			}
			else
			{
				this.onChangeScript(params.assessmentSettingsId);
			}
		},
		onPullChangeAssessment(params: PullData): void
		{
			const assessmentSettingsId = params.assessmentSettingsId ?? null;
			const currentAssessmentSettingsId = this.quality.assessmentSettingsId;

			if (this.isClosed || this.context.activityId !== params.activityId
				|| assessmentSettingsId !== currentAssessmentSettingsId)
			{
				return;
			}

			this.onChangeScript(assessmentSettingsId);
		},
	},

	watch: {
		launchContextKey(): void
		{
			this.refreshLaunchAvailability();
		},
		context: {
			handler(): void
			{
				this.onChangeScript(this.selectedAssessmentSettingsId);
			},
			deep: true,
		},
		quality: {
			handler(quality) {
				this.prompt = quality.prompt;
			},
			deep: true,
		},
	},

	computed: {
		launchContext(): LaunchContext
		{
			const context = {
				activityId: this.context.activityId,
				ownerTypeId: this.context.ownerTypeId,
				ownerId: this.context.ownerId,
				mode: this.quality.id > 0 && this.quality.assessmentSettingsId === this.selectedAssessmentSettingsId
					? 'reassess' : 'launch',
			};
			if (this.selectedAssessmentSettingsId > 0)
			{
				context.assessmentSettingsId = this.selectedAssessmentSettingsId;
			}

			return context;
		},
		launchContextKey(): string
		{
			const { activityId, ownerTypeId, ownerId, assessmentSettingsId, mode } = this.launchContext;

			return [activityId, ownerTypeId, ownerId, assessmentSettingsId ?? 0, mode, this.context.jobId].join(':');
		},
		currentLaunchAvailability(): ?ScenarioAvailability
		{
			if (!LaunchAvailability.isEnabled())
			{
				return { allowed: true, reasons: [], missingPermissions: [] };
			}

			return this.availabilityContextKey === this.launchContextKey ? this.launchAvailability : null;
		},
		launchDisabled(): boolean
		{
			return this.isClosed || this.scriptLoading || this.launchPending || this.isPendingViewMode
				|| this.quality.assessmentSettingsStatus === 'PENDING'
				|| (LaunchAvailability.isEnabled() && this.currentLaunchAvailability?.allowed !== true);
		},
		clientNameClassList(): Object
		{
			return {
				'call-quality__call-client-name': true,
				'--incoming': Number(this.direction) === 1,
				'--outgoing': Number(this.direction) === 2,
			}
		},
		clientName(): string
		{
			return Loc.getMessage('CRM_COPILOT_CALL_QUALITY_AI_CALL_TITLE', {
				'[clientname]': `<a href="${this.client.detailUrl}">`,
				'[/clientname]': '</a>',
				'#CLIENT_NAME#': Text.encode(this.client.fullName),
			});
		},
		formattedDate(): string
		{
			const datetimeConverter = DatetimeConverter.createFromServerTimestamp(this.client.activityCreated);

			return datetimeConverter.toDatetimeString({
				withDayOfWeek: false,
				delimiter: ', ',
			});
		},
		isUsedCurrentVersionOfScriptViewMode(): boolean
		{
			return this.viewMode === ViewMode.usedCurrentVersionOfScript;
		},
		isUsedOtherVersionOfScriptViewMode(): boolean
		{
			return this.viewMode === ViewMode.usedOtherVersionOfScript;
		},
		isUsedNotAssessmentScriptViewMode(): boolean
		{
			return this.viewMode === ViewMode.usedNotAssessmentScript;
		},
		isAssessmentSettingsPendingViewMode(): boolean
		{
			return this.viewMode === ViewMode.assessmentSettingsPending;
		},
		isPendingViewMode(): boolean
		{
			return this.viewMode === ViewMode.pending;
		},
		isErrorViewMode(): boolean
		{
			return this.viewMode === ViewMode.error;
		},
		isEmptyScriptListViewMode(): boolean
		{
			return this.viewMode === ViewMode.emptyScriptList;
		},
	},

	template: `
		<div class="call-quality__column --info">
			<div>
				<div class="call-quality__header">
					<div class="call-quality__header-row --flex">
						<div :class="clientNameClassList" v-html="clientName">
						</div>
						<div class="call-quality__call-date">
							{{ formattedDate }}
						</div>
					</div>
					<div class="call-quality__header-row">
						<div id="crm-textbox-audio-player" ref="audioPlayer">
							<AudioPlayerComponent v-if="isShowAudioPlayer" v-bind="audioProps" />
						</div>
					</div>
				</div>
				<ComplianceComponent 
					:assessment="quality.assessment"
					:title="quality.title"
					:viewMode="viewMode"
					:lowBorder="quality.lowBorder"
					:highBorder="quality.highBorder"
				/>
				<RecommendationBlock
					v-if="isUsedCurrentVersionOfScriptViewMode"
					:recommendations="quality.recommendations"
					:summary="quality.summary"
					:use-in-rating="quality.useInRating"
				/>
				<OtherScriptBlock
					ref="otherScriptBlock"
					:availability="currentLaunchAvailability"
					:disabled="launchDisabled"
					v-if="isUsedOtherVersionOfScriptViewMode"
					@showAssessment="onShowCurrentAssessment"
					@doAssessment="onDoAssessment"
				/>
				<NotAssessmentScriptBlock
					ref="notAssessmentScriptBlock"
					:availability="currentLaunchAvailability"
					:disabled="launchDisabled"
					v-if="isUsedNotAssessmentScriptViewMode"
					@doAssessment="onDoAssessment"
				/>
				<AssessmentSettingsPendingBlock v-if="isAssessmentSettingsPendingViewMode"/>
				<PendingBlock v-if="isPendingViewMode"/>
				<ErrorBlock v-if="isErrorViewMode" ref="errorBlock"/>
				<EmptyScriptListBlock v-if="isEmptyScriptListViewMode"/>
			</div>
		</div>
		<div class="call-quality__column --prompt">
			<ScriptSelectorComponent
				ref="scriptSelector"
				:availability="currentLaunchAvailability"
				:disabled="launchDisabled"
				:assessmentSettingsId="quality.assessmentSettingsId"
				:assessmentSettingsStatus="quality.assessmentSettingsStatus"
				:assessmentSettingsTitle="quality.title"
				:isPromptChanged="quality.isPromptChanged"
				:promptUpdatedAt="quality.promptUpdatedAt"
				:prompt="prompt"
				:viewMode="viewMode"
				@onBeforeSelect="onChangeScript"
				@onShowActualPrompt="onShowActualPrompt"
				@doAssessment="onDoAssessment"
			/>
		</div>
	`,
};
