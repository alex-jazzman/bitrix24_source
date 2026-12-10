import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';

import './css/counter-control.css';

const ICON_SIZE = 20;

// @vue/component
export const CounterControl = {
	name: 'CounterControl',
	components: { BIcon },
	props:
	{
		messagePosition: {
			type: Number,
			required: true,
		},
		totalPinCounter: {
			type: Number,
			required: true,
		},
		// The control is on screen only while the panel is closed, so what it reports is "collapsed".
		isListOpened: {
			type: Boolean,
			required: true,
		},
		// A set still being read has no honest place and no honest total, so the control keeps the press
		// that opens the panel and shows no numbers until the set is whole.
		isSetComplete: {
			type: Boolean,
			default: true,
		},
	},
	emits: ['toggleList'],
	computed:
	{
		Outline: () => Outline,
		ICON_SIZE: () => ICON_SIZE,
	},
	methods:
	{
		loc(phraseCode: string): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode);
		},
	},
	template: `
		<!--
			The fraction leaves the button while the set is being read, and an icon alone carries no name
			at all, so the name is the action and it holds whatever the numbers are doing.
		-->
		<button
			type="button"
			@click="$emit('toggleList')"
			class="bx-im-dialog-chat__pinned_counter_control"
			data-testid="im-pinned-counter-control"
			:aria-expanded="isListOpened"
			:aria-label="loc('IM_DIALOG_CHAT_PINNED_LIST_OPEN')"
		>
			<BIcon :name="Outline.PIN" :size="ICON_SIZE" />
			<span v-if="isSetComplete" class="bx-im-dialog-chat__pinned_counter_control-text">
				<span class="bx-im-dialog-chat__pinned_counter_control-position">{{ messagePosition }}</span>
				<span class="bx-im-dialog-chat__pinned_counter_control-total"> / {{ totalPinCounter }}</span>
			</span>
		</button>
	`,
};
