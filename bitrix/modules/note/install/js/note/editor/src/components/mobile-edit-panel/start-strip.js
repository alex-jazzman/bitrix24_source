import { Loc } from 'main.core';
import { BIcon } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';

type StartStripAction = {
	id: string,
	icon?: string,
	title: string,
	run: () => void,
	disabled?: boolean,
};

/**
 * "Where to start" of the phone: the actions of the block of the empty article as a row of chips over the pill
 * of the edit panel. The row scrolls sideways; a press leaves the focus where it is, as the ribbon does.
 */
export const StartStripComponent = {
	name: 'NoteMobileStartStrip',
	components: { BIcon },
	props: {
		actions: {
			type: Array,
			default: () => [],
		},
	},
	computed: {
		label(): string
		{
			return Loc.getMessage('NOTE_EDITOR_START_STRIP_ARIA') ?? '';
		},
	},
	methods: {
		run(action: StartStripAction): void
		{
			if (action.disabled !== true)
			{
				action.run?.();
			}
		},
	},
	// language=Vue
	template: `
		<div class="note-mobile-start-strip" role="group" :aria-label="label" data-testid="note-start-strip">
			<button
				v-for="action in actions"
				:key="action.id"
				type="button"
				class="note-mobile-start-strip__chip"
				:data-testid="'note-start-strip-' + action.id"
				:aria-disabled="action.disabled ? 'true' : null"
				@pointerdown.prevent
				@click="run(action)"
			>
				<BIcon v-if="action.icon" :name="action.icon" :size="20" aria-hidden="true" />
				<span class="note-mobile-start-strip__title">{{ action.title }}</span>
			</button>
		</div>
	`,
};
