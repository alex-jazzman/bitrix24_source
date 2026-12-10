import { Button, ButtonSize } from 'ui.buttons';

type DialogButtonOptions = {
	text: string,
	style: string,
	testid: string,
	onPress: () => void,
};

export function createDialogButton(options: DialogButtonOptions): Button
{
	return new Button({
		useAirDesign: true,
		size: ButtonSize.LARGE,
		// a footer button never collapses, so it has no icon of the collapsed state
		collapsedIcon: '',
		text: options.text,
		style: options.style,
		dataset: { testid: options.testid },
		onclick: () => {
			options.onPress();

			return {};
		},
	});
}
