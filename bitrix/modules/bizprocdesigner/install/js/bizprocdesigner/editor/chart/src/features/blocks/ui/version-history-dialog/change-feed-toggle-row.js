import { BIcon, Outline } from 'ui.icon-set.api.vue';
import { BLine } from 'ui.system.skeleton.vue';
import { TextSm } from 'ui.system.typography.vue';

const DETAILS_SKELETON_LINE_HEIGHT = 16;
const TOGGLE_ICON_SIZE = 16;

// @vue/component
export const ChangeFeedToggleRow = {
	name: 'BizprocdesignerChangeFeedToggleRow',
	components: {
		BIcon,
		BLine,
		TextSm,
	},
	props: {
		/** @type ToggleRow */
		row: {
			type: Object,
			required: true,
		},
	},
	emits: ['toggle'],
	setup(): Object
	{
		return {
			DETAILS_SKELETON_LINE_HEIGHT,
			Outline,
			TOGGLE_ICON_SIZE,
		};
	},
	template: `
		<li class="bizprocdesigner-change-history__expander">
			<BLine v-if="row.isLoading" :height="DETAILS_SKELETON_LINE_HEIGHT"/>
			<TextSm
				v-else-if="row.errorMessage"
				role="alert"
				class="bizprocdesigner-change-history__details-error"
				:data-testid="'bizprocdesigner-editor-change-history-details-error-' + row.id"
			>
				{{ row.errorMessage }}
			</TextSm>
			<button
				type="button"
				class="bizprocdesigner-change-history__toggle"
				:aria-expanded="row.isExpanded"
				:data-testid="'bizprocdesigner-editor-change-history-toggle-' + row.id"
				@click="$emit('toggle', row.id)"
			>
				<TextSm>{{ row.text }}</TextSm>
				<BIcon
					class="bizprocdesigner-change-history__toggle-icon"
					:name="Outline.CHEVRON_DOWN_S"
					:size="TOGGLE_ICON_SIZE"
				/>
			</button>
		</li>
	`,
};
