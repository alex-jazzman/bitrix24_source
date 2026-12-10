import { Loc } from 'main.core';
import { computed } from 'ui.vue3';
import { BIcon, Outline } from 'ui.icon-set.api.vue';

import { useNodeSettingsStore } from '../../../test-run';

// @vue/component
export const TestRunPinBadge = {
	name: 'TestRunPinBadge',
	components: {
		BIcon,
	},
	props: {
		blockId: {
			type: String,
			default: null,
		},
	},
	setup(props): { isPinned: { value: boolean }, label: string, icon: string }
	{
		const nodeSettingsStore = useNodeSettingsStore();

		return {
			isPinned: computed((): boolean => nodeSettingsStore.rootPinnedBlockIds.has(props.blockId)),
			label: Loc.getMessage('BIZPROCDESIGNER_EDITOR_TEST_RUN_NODE_PIN_BADGE_ARIA') ?? '',
			icon: Outline.PIN,
		};
	},
	template: `
		<span
			v-if="isPinned"
			class="editor-chart-block-container__test-run-pin-badge"
			role="img"
			:aria-label="label"
			:title="label"
			data-testid="bizprocdesigner-block-test-run-pin-badge"
		>
			<BIcon :name="icon" :size="16"/>
		</span>
	`,
};
