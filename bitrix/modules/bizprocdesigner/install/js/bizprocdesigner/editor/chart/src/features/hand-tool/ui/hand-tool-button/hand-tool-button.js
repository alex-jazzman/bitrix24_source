/**
 * The switch of the hand mode in the toolbar of the canvas. The mode belongs to the editor - the
 * button, the shortcut and the exit by Escape all reach the same model - so the button only reports
 * a press and draws the state it is given.
 *
 * The accessible name stays the same in both states: the state itself is declared by aria-pressed.
 */

import { BIcon, Outline } from 'ui.icon-set.api.vue';
import { defineComponent } from 'ui.vue3';
import { hint } from 'ui.vue3.directives.hint';
import { useActionShortcut } from 'bizprocdesigner.block-diagram';

import { EDITOR_ACTION_ID } from '../../../../entities/hotkeys';
import { useLoc } from '../../../../shared/composables';

import './hand-tool-button.css';

const BUTTON_TEST_ID = 'bizprocdesigner-hand-tool-button';
const ICON_SIZE = 20;
const HINT_TIMEOUT_MS = 2000;

type HandToolButtonHint = {
	text: string,
	timeout: number,
	popupOptions: { closeByEsc: boolean, ariaLabel: string, role: string },
};

export const HandToolButton = defineComponent({
	name: 'BizprocdesignerHandToolButton',
	components: { BIcon },
	directives: { hint },
	props: {
		active: {
			type: Boolean,
			default: false,
		},
		disabled: {
			type: Boolean,
			default: false,
		},
	},
	emits: ['toggle'],
	setup(): Object
	{
		const { getMessage } = useLoc();

		return {
			getMessage,
			shortcut: useActionShortcut(EDITOR_ACTION_ID.TOGGLE_HAND_TOOL),
			iconName: Outline.STOP_HAND,
			iconSize: ICON_SIZE,
		};
	},
	computed: {
		accessibleName(): string
		{
			return this.getMessage('BIZPROCDESIGNER_EDITOR_HAND_TOOL_NAME');
		},
		// The shape of "action (shortcut)" the hints of the canvas tools use, so the row reads as one.
		hintText(): string
		{
			if (!this.accessibleName)
			{
				return '';
			}

			return this.shortcut === '' ? this.accessibleName : `${this.accessibleName} (${this.shortcut})`;
		},
		buttonHint(): HandToolButtonHint
		{
			return {
				text: this.hintText,
				timeout: HINT_TIMEOUT_MS,
				popupOptions: { closeByEsc: true, ariaLabel: this.hintText, role: 'tooltip' },
			};
		},
		buttonTestId(): string
		{
			return this.$testId(BUTTON_TEST_ID);
		},
	},
	methods: {
		handleClick(): void
		{
			if (this.disabled)
			{
				return;
			}

			this.$emit('toggle');
		},
	},
	template: `
		<div class="editor-chart-hand-tool-button" v-hint="buttonHint">
			<button
				type="button"
				class="editor-chart-hand-tool-button__control"
				:class="{ '--active': active }"
				:disabled="disabled"
				:aria-pressed="active"
				:aria-label="accessibleName"
				:data-testid="buttonTestId"
				@click="handleClick"
			>
				<BIcon :name="iconName" :size="iconSize"/>
			</button>
		</div>
	`,
});
