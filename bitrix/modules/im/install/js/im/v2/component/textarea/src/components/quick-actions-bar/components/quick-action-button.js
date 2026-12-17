import { BIcon } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';
import 'ui.icon-set.solid';
import { Text2Xs } from 'ui.system.typography.vue';

/**
 * One button of the bar: a glyph, a label and the action they stand for.
 *
 * A button of its own and not a chip of the design system, so the tag states the role, the browser
 * acts on Space and on Enter, and nothing here leans on the private variables of a foreign component.
 * The look is flat - no fill and no stroke - and the styles of the bar carry it.
 */
// @vue/component
export const QuickActionButton = {
	name: 'QuickActionButton',
	components: { BIcon, Text2Xs },
	props: {
		action: {
			/** @type QuickAction */
			type: Object,
			required: true,
		},
	},
	computed:
	{
		// the poll takes the path of its glyph by this class, and the show more button its own look
		actionClass(): string
		{
			return `--${this.action.id}`;
		},
		// the colour of the glow follows the place of the action in the composition, not its name
		glowClass(): ?string
		{
			return this.action.glowIndex ? `--glow-${this.action.glowIndex}` : null;
		},
		title(): string
		{
			return this.loc(this.action.labelCode);
		},
	},
	methods:
	{
		loc(phraseCode: string): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode);
		},
		onActionClick(): void
		{
			// The press hands nothing over, so the control itself goes to the handler: whatever an action
			// opens binds to the button it was called from.
			this.action.clickHandler(this.$refs.button);
		},
	},
	template: `
		<button
			ref="button"
			type="button"
			class="bx-im-quick-actions-bar__button"
			:class="[actionClass, glowClass]"
			:data-testid="action.testId"
			:aria-haspopup="action.withMenu ? 'menu' : undefined"
			@click="onActionClick"
		>
			<span v-if="action.icon" class="bx-im-quick-actions-bar__button-icon">
				<BIcon :name="action.icon"/>
			</span>
			<Text2Xs tag="span" accent className="bx-im-quick-actions-bar__button-text">{{ title }}</Text2Xs>
		</button>
	`,
};
