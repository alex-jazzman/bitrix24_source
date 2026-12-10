import { Alert } from 'ui.system.alert.vue';
import { AlertDesign } from 'ui.system.alert';
import { Button as UiButton, AirButtonStyle, ButtonSize } from 'ui.vue3.components.button';

import './grid-loader.css';

// @vue/component
export const GridLoader = {
	props: {
		label: {
			type: String,
			required: true,
		},
	},
	template: `
		<div class="tasks-replication-grid-loader" role="status" aria-live="polite">
			<div class="tasks-replication-grid-loader-spinner" aria-hidden="true"/>
			<span class="tasks-replication-grid-loader__status">{{ label }}</span>
		</div>
	`,
};

// @vue/component
export const RequestError = {
	components: {
		Alert,
		UiButton,
	},
	props: {
		message: {
			type: String,
			required: true,
		},
		retryLabel: {
			type: String,
			required: true,
		},
		testId: {
			type: String,
			required: true,
		},
	},
	emits: ['retry'],
	setup(): Object
	{
		return {
			AlertDesign,
			AirButtonStyle,
			ButtonSize,
		};
	},
	computed: {
		retryTestId(): string
		{
			return `${this.testId}-retry`;
		},
	},
	template: `
		<div
			class="tasks-replication-request-error"
			:data-testid="testId"
			role="alert"
		>
			<Alert :design="AlertDesign.tintedAlert">
				<div class="tasks-replication-request-error__content">
					<span>{{ message }}</span>
					<UiButton
						:text="retryLabel"
						:size="ButtonSize.SMALL"
						:style="AirButtonStyle.TINTED"
						:dataset="{ testid: retryTestId }"
						@click="$emit('retry')"
					/>
				</div>
			</Alert>
		</div>
	`,
};
