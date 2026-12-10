import { BIcon } from 'ui.icon-set.api.vue';
import { Chip, ChipDesign, ChipSize } from 'ui.system.chip.vue';
import { TextMd, TextXs } from 'ui.system.typography.vue';

const BADGE_ICON_SIZE = 18;

// @vue/component
export const ChangeFeedEventRow = {
	name: 'BizprocdesignerChangeFeedEventRow',
	components: {
		BIcon,
		Chip,
		TextMd,
		TextXs,
	},
	props: {
		/** @type EventRow */
		row: {
			type: Object,
			required: true,
		},
	},
	setup(): Object
	{
		return {
			BADGE_ICON_SIZE,
			ChipDesign,
			ChipSize,
		};
	},
	template: `
		<li
			class="bizprocdesigner-change-history__event"
			:data-testid="'bizprocdesigner-editor-change-history-event-' + row.id"
		>
			<div :class="['bizprocdesigner-change-history__badge', '--' + row.eventModifier]">
				<BIcon :name="row.eventIcon" :size="BADGE_ICON_SIZE"/>
			</div>
			<div class="bizprocdesigner-change-history__head">
				<TextMd
					accent
					wrap="truncate"
					class="bizprocdesigner-change-history__title"
				>
					{{ row.eventTitle }}
				</TextMd>
				<Chip
					v-if="row.versionLabel"
					tabindex="-1"
					:text="row.versionLabel"
					:size="ChipSize.Xs"
					:design="ChipDesign.OutlineAccent2"
				/>
				<TextXs class="bizprocdesigner-change-history__event-time">{{ row.time }}</TextXs>
			</div>
		</li>
	`,
};
