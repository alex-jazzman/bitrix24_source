import { Illustration as UiIllustration } from 'ui.system.illustration.vue';
import { AirButtonStyle, Button as UiButton, ButtonSize } from 'ui.vue3.components.button';
import { TextMd, TextXs } from 'ui.system.typography.vue';
import { defineComponent } from 'ui.vue3';

import './empty-state.css';

const IMAGE_SIZE = 84;

// A centred illustration, a title, an optional explanation and an optional action.
// Everything the work area shows in place of the tree goes through here: the disk
// that is gone, the disk without folders, the level that failed to load. It carries
// no domain knowledge - the caller picks the illustration, the wording and the action.
export const EmptyState = defineComponent({
	name: 'DiskDestinationPickerEmptyState',
	components: {
		TextMd,
		TextXs,
		UiButton,
		UiIllustration,
	},
	props: {
		image: {
			type: String,
			required: true,
		},
		title: {
			type: String,
			required: true,
		},
		description: {
			type: String,
			default: '',
		},
		actionLabel: {
			type: String,
			default: '',
		},
		testId: {
			type: String,
			required: true,
		},
		actionTestId: {
			type: String,
			default: '',
		},
	},
	emits: ['action'],
	setup(): Object
	{
		// The action of an empty state repeats what failed; it is a small button of the
		// design system rather than a link, so the retry reads as something to press.
		return { IMAGE_SIZE, AirButtonStyle, ButtonSize };
	},
	template: `
		<div class="disk-destination-picker-empty-state" :data-testid="testId">
			<UiIllustration
				class="disk-destination-picker-empty-state__image"
				:name="image"
				:size="IMAGE_SIZE"
			/>
			<TextMd
				class="disk-destination-picker-empty-state__title"
				:data-testid="testId + '-title'"
			>{{ title }}</TextMd>
			<TextXs
				v-if="description"
				class="disk-destination-picker-empty-state__description"
				:data-testid="testId + '-description'"
			>{{ description }}</TextXs>
			<UiButton
				v-if="actionLabel"
				class="disk-destination-picker-empty-state__action"
				:dataset="{ testid: actionTestId }"
				:text="actionLabel"
				:style="AirButtonStyle.FILLED"
				:size="ButtonSize.SMALL"
				@click="$emit('action')"
			/>
		</div>
	`,
});
