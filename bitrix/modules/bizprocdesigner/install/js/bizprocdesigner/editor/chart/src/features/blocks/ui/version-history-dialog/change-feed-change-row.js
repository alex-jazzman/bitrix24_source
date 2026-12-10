import { TextSm, TextXs } from 'ui.system.typography.vue';

// @vue/component
export const ChangeFeedChangeRow = {
	name: 'BizprocdesignerChangeFeedChangeRow',
	components: {
		TextSm,
		TextXs,
	},
	props: {
		/** @type ChangeRow */
		row: {
			type: Object,
			required: true,
		},
	},
	template: `
		<li
			class="bizprocdesigner-change-history__change"
			:data-testid="'bizprocdesigner-editor-change-history-change-' + row.eventId + '-' + row.index"
		>
			<span :class="['bizprocdesigner-change-history__change-mark', '--' + row.kind]"></span>
			<TextSm wrap="break-words" class="bizprocdesigner-change-history__change-text">
				{{ row.text }}
			</TextSm>
			<TextXs class="bizprocdesigner-change-history__change-time">{{ row.time }}</TextXs>
		</li>
	`,
};
