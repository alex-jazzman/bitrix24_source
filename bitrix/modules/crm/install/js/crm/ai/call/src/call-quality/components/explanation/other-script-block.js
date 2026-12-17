import { NameService } from 'crm.ai.name-service';
import { LaunchControl, type ScenarioAvailability } from 'crm.ai.launch-availability';
import { Loc } from 'main.core';

export const OtherScriptBlock = {
	props: {
		availability: {
			/** @type ScenarioAvailability */
			type: Object,
			default: null,
		},
		disabled: {
			type: Boolean,
			default: true,
		},
	},

	created(): void
	{
		this.launchControl = null;
		this.isClosed = false;
	},

	mounted(): void
	{
		this.applyLaunchControl();
	},

	beforeUpdate(): void
	{
		this.releaseLaunchControl();
	},

	updated(): void
	{
		this.applyLaunchControl();
	},

	beforeUnmount(): void
	{
		this.close();
	},

	methods: {
		applyLaunchControl(): void
		{
			if (this.isClosed)
			{
				return;
			}

			this.launchControl = new LaunchControl();
			const availability: ?ScenarioAvailability = this.disabled && this.availability?.allowed
				? null : this.availability;
			this.launchControl.apply(this.$refs.assessmentButton, availability);
		},
		releaseLaunchControl(): void
		{
			this.launchControl?.dispose();
			this.launchControl = null;
		},
		close(): void
		{
			this.isClosed = true;
			this.releaseLaunchControl();
		},
		showAssessment(): void
		{
			this.$emit('showAssessment');
		},
		doAssessment(): void
		{
			if (this.isClosed || this.disabled || this.availability?.allowed !== true)
			{
				return;
			}

			this.$emit('doAssessment');
		},
	},

	computed: {
		title(): string
		{
			return Loc.getMessage('CRM_COPILOT_CALL_QUALITY_OLD_EXPLANATION_TITLE');
		},
		text(): string
		{
			return Loc.getMessage('CRM_COPILOT_CALL_QUALITY_OLD_EXPLANATION_TEXT', NameService.copilotNameReplacement());
		},
		buttonShowText(): string
		{
			return Loc.getMessage('CRM_COPILOT_CALL_QUALITY_OLD_EXPLANATION_SHOW_ASSESSMENT');
		},
		buttonDoText(): string
		{
			return Loc.getMessage('CRM_COPILOT_CALL_QUALITY_OLD_EXPLANATION_ASSESSMENT');
		},
	},

	template: `
		<div class="call-quality__explanation">
			<div class="call-quality__explanation__container ">
				<div class="call-quality__explanation-title" v-html="title">
				</div>
				<div class="call-quality__explanation-text" v-html="text">
				</div>
			</div>
			<div class="call-quality__explanation__buttons-container">
				<button
					class="ui-btn ui-btn-md ui-btn-no-caps ui-btn-color-ai ui-btn-round ui-btn-active"
					ref="assessmentButton"
					:disabled="disabled || availability?.allowed !== true"
					@click="doAssessment"
				>
					{{ buttonDoText }}
				</button>
				<button
					class="ui-btn ui-btn-md ui-btn-no-caps ui-btn-light-border ui-btn-round"
					@click="showAssessment"
				>
					{{ buttonShowText }}
				</button>
			</div>
		</div>
	`,
};
