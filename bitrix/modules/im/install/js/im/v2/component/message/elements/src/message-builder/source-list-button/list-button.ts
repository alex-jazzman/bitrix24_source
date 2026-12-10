import { defineComponent, type PropType } from 'ui.vue3';

import { type SourcesMap } from 'im.v2.const';

import { SourceChip } from './source-chip';
import { toSourceEntries, type SourceEntry } from './components/list-slider/list-slider';

import './list-button.css';

/**
 * One chip under the message for the sources of all its blocks.
 */
// @vue/component
export const SourceListButton = defineComponent({
	name: 'SourceListButton',
	components: { SourceChip } as { SourceChip: typeof SourceChip },
	props: {
		messageBlocks: {
			type: Array as PropType<Array<{ sources?: SourcesMap }>>,
			required: true,
		},
		messageId: {
			type: [Number, String],
			required: true,
		},
	},
	computed: {
		sources(): SourceEntry[]
		{
			return this.messageBlocks.flatMap((block) => toSourceEntries(block.sources));
		},
		hasSources(): boolean
		{
			return this.sources.length > 0;
		},
	},
	template: `
		<span
			v-if="hasSources"
			class="bx-im-message-source-list-button__container"
			data-testid="im-message-source-list-button"
		>
			<SourceChip :sources="sources" :messageId="messageId" />
		</span>
	`,
});
