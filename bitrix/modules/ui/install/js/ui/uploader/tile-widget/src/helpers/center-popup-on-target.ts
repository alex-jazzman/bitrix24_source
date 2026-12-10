import { Popup } from 'main.popup';

/**
 * Centers a shown popup over its target and points the angle at the middle of the target.
 */
export function centerPopupOnTarget(popup: Popup, targetNodeWidth: number): void
{
	const popupWidth = popup.getPopupContainer().offsetWidth;
	const offsetLeft = targetNodeWidth / 2 - popupWidth / 2;
	// the default popup options are numbers
	const angleLeftOffset = Popup.getOption('angleLeftOffset') as number;
	const angleShift = angleLeftOffset - (Popup.getOption('angleMinTop') as number);

	popup.setAngle({ offset: popupWidth / 2 - angleShift });
	popup.setOffset({ offsetLeft: offsetLeft + angleLeftOffset });
}
