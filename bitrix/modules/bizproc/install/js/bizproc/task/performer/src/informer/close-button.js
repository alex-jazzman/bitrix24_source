import { Loc, Tag } from 'main.core';
import { Icon, IconHoverMode, Outline } from 'ui.icon-set.api.core';
import 'ui.icon-set.outline';

const MESSAGE_CLOSE = 'UI_BUTTONS_CLOSE_BTN_TEXT';

/**
 * The cross of a surface of this layer, drawn by the surface itself.
 *
 * The dialog of the design system draws its own cross inside its header, and a header shows only with
 * a title in it - the surfaces here name their subject in the content instead, so the header stays
 * hidden and the cross comes from here. The icon is the very one the dialog uses, so the two look
 * alike wherever both are shown.
 *
 * @param options.testId The test marker of the cross.
 * @param options.className The class of the layout the cross is placed by.
 */
export function renderCloseButton(
	onClose: () => void,
	options: { testId: string, className: string },
): HTMLElement
{
	const icon = new Icon({
		icon: Outline.CROSS_L,
		size: 24,
		color: 'var(--ui-color-base-4)',
		hoverMode: IconHoverMode.DEFAULT,
	});

	return Tag.render`
		<button
			type="button"
			class="${options.className} bizproc-a11y-focusable"
			aria-label="${Loc.getMessage(MESSAGE_CLOSE)}"
			data-testid="${options.testId}"
			onclick="${onClose}"
		>
			${icon.render()}
		</button>
	`;
}
