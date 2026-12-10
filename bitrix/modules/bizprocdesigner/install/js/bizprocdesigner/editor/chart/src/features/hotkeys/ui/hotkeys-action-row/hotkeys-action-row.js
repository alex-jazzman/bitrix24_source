import { Loc } from 'main.core';
import { formatComboCaption } from 'bizprocdesigner.block-diagram';
import { HeadlineXs, TextMd, TextSm } from 'ui.system.typography.vue';

import { HotkeyKey } from '../../../../shared/ui';

/**
 * One action of the panel. The row is told what to show and owns no state of its own: which combo
 * is the effective one and whether it differs from the default is answered once for the whole list,
 * not by every row over the same two maps.
 *
 * An action the catalog marks as not reassignable is shown with the others - the list is meant to
 * be the full reference of the editor - but its combo is a plain read-only key: an element offering
 * an assignment that will be refused is worse than no element at all.
 *
 * A row without a combo shows an empty key rather than words: the box is where the combination will
 * stand, and pressing it is how one is given. What the words used to say is said to a screen reader
 * through the label of that button. A row nobody may rebind shows its keys as plain text - a key
 * block would invite a press the panel is going to refuse - and words when it has no keys at all.
 *
 * Reset lives in the block of the recording and not here: an icon appearing beside the combo of a
 * changed row alone moved the whole column left on that row, and the column of the keys is the one
 * thing of this list a person reads down.
 *
 * While the recording is open the key of this row gives way to a field showing what is held at that
 * moment - in the place the answer will land, and next to the hint that asks for it. The name of the
 * action meanwhile stands out from the rest of the list: the hint below it says "press a combination"
 * and names no action, so the one it is about has to be told apart.
 *
 * That weight comes from the headline of the same metrics rather than from a rule of our own: the
 * text scale of the design system carries 400 and its accent 500, and the step above lives on the
 * headline - HeadlineXs and TextMd are both 15/20, so only the weight changes with the swap.
 */
// @vue/component
export const HotkeysActionRow = {
	name: 'HotkeysActionRow',
	components: {
		HeadlineXs,
		HotkeyKey,
		TextMd,
		TextSm,
	},
	props: {
		label: {
			type: String,
			required: true,
		},
		combo: {
			type: String,
			default: '',
		},
		isCustom: {
			type: Boolean,
			default: false,
		},
		isReassignable: {
			type: Boolean,
			default: true,
		},
		// Keys shown on a row nobody may rebind when they belong to the component the action lives in.
		referenceCombos: {
			type: Array,
			default: () => [],
		},
		// The combination as it is held right now, while the recording of this row is open; null when
		// it is not. An empty string is a recording that has nothing held yet - an empty field, not
		// the key the row had before.
		captureCaption: {
			type: String,
			default: null,
		},
	},
	emits: ['assign'],
	computed: {
		hasCombo(): boolean
		{
			return this.combo !== '';
		},
		/**
		 * What a row nobody may rebind says in place of a key: the combinations it answers, written out
		 * rather than drawn. A key block is a control - it says "press me here" - and this row offers
		 * nothing to press, so what it shows is a line of text, and several of them read as a list.
		 */
		referenceCaption(): string
		{
			if (this.hasCombo)
			{
				return formatComboCaption(this.combo);
			}

			return this.referenceCombos
				.map((combo) => formatComboCaption(combo))
				.join(', ')
			;
		},
		isCapturing(): boolean
		{
			return this.captureCaption !== null;
		},
		/**
		 * What a screen reader hears on the key. An empty key is drawn and not written, so the words
		 * that used to stand in it are said here instead: silence tells a person looking at the row
		 * that nothing is assigned, and tells a person listening to it nothing at all.
		 */
		assignLabel(): ?string
		{
			if (!this.isReassignable)
			{
				return null;
			}

			if (!this.hasCombo)
			{
				return `${this.label}. ${this.loc('BIZPROCDESIGNER_EDITOR_HOTKEYS_COMBO_EMPTY')}`;
			}

			return this.isCustom
				? `${this.label}. ${this.loc('BIZPROCDESIGNER_EDITOR_HOTKEYS_ROW_MODIFIED')}`
				: this.label
			;
		},
	},
	methods: {
		loc(phraseCode: string): string
		{
			return Loc.getMessage(phraseCode) ?? '';
		},
		handleAssign(): void
		{
			if (!this.isReassignable)
			{
				return;
			}

			this.$emit('assign');
		},
	},
	template: `
		<div class="bizprocdesigner-hotkeys-row" data-testid="bizprocdesigner-editor-hotkeys-row">
			<component
				:is="isCapturing ? 'HeadlineXs' : 'TextMd'"
				class="bizprocdesigner-hotkeys-row__label"
				:accent="isCapturing"
				tag="span"
				data-testid="bizprocdesigner-editor-hotkeys-row-label"
			>{{ label }}</component>
			<div class="bizprocdesigner-hotkeys-row__state">
				<TextSm
					v-if="isCapturing"
					class="bizprocdesigner-hotkeys-row__field"
					data-testid="bizprocdesigner-editor-hotkeys-row-field"
				>{{ captureCaption }}</TextSm>
				<component
					v-else
					:is="isReassignable ? 'button' : 'span'"
					class="bizprocdesigner-hotkeys-row__combo"
					:class="{ '--assignable': isReassignable, '--custom': isCustom }"
					:type="isReassignable ? 'button' : null"
					:aria-label="assignLabel"
					:data-testid="isReassignable ? 'bizprocdesigner-editor-hotkeys-assign' : 'bizprocdesigner-editor-hotkeys-row-combo'"
					@click="handleAssign"
				>
					<HotkeyKey v-if="hasCombo && isReassignable" :combo="combo"/>
					<span v-else-if="isReassignable" class="bizprocdesigner-hotkeys-row__empty"></span>
					<TextSm
						v-else-if="referenceCaption !== ''"
						class="bizprocdesigner-hotkeys-row__reference"
						data-testid="bizprocdesigner-editor-hotkeys-row-reference"
					>{{ referenceCaption }}</TextSm>
					<TextSm v-else class="bizprocdesigner-hotkeys-row__none">
						{{ loc('BIZPROCDESIGNER_EDITOR_HOTKEYS_COMBO_EMPTY') }}
					</TextSm>
				</component>
			</div>
		</div>
	`,
};
