import { BIcon } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';

import './publish-option-graphic.css';

// The glyph is drawn for a box of 24 and scales as a whole, so at this size its lines scale with it -
// the contour stays a contour and does not thin out into a hairline. The column around it is a size token
// of 64, so the glyph keeps five pixels of air on either side.
const ICON_SIZE = 54;

/**
 * The picture of a card of the publish menu: the outline glyph of the mode, standing in the column of its
 * own to the left of the text.
 *
 * The component only names the glyph; what it is painted with is decided by the stylesheet, and it is one
 * and the same for the three cards - the mode is told apart by its words and by the mark of the card in
 * force, not by the colour of a picture.
 */
// @vue/component
export const PublishOptionGraphic = {
	name: 'PublishOptionGraphic',
	components: {
		BIcon,
	},
	props: {
		// A name of the outline set: the card names its own glyph.
		icon: {
			type: String,
			required: true,
		},
	},
	setup(): Object
	{
		return {
			ICON_SIZE,
		};
	},
	template: `
		<BIcon
			class="editor-chart-publish-option-graphic__icon"
			:name="icon"
			:size="ICON_SIZE"
			data-testid="bizprocdesigner-editor-publish-option-icon"
			aria-hidden="true"
		/>
	`,
};
