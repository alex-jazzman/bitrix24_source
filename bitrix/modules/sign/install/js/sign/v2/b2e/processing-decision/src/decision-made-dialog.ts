import { Loc, Tag, Type } from 'main.core';
import { DateTimeFormat } from 'main.date';
import { AirButtonStyle } from 'ui.buttons';
import { Dialog } from 'ui.system.dialog';
import { Text } from 'ui.system.typography';

import { createDialogButton } from './dialog-button';

export type DecisionAuthor = {
	decidedByName?: string,
	decidedAt?: number,
};

/**
 * Tells the fact and stops the person: the document has to be read anew, so the message
 * neither vanishes on its own nor offers anything but closing.
 */
export function showDecisionMadeDialog(author: DecisionAuthor | null): Promise<void>
{
	return new Promise((resolve: () => void) => {
		const dialog = new Dialog({
			title: Loc.getMessage('SIGN_B2E_PROCESSING_DECISION_MADE_TITLE') ?? '',
			content: Tag.render`<div>${renderAuthor(author)}</div>`,
			hasOverlay: true,
			leftButtons: [
				createDialogButton({
					text: Loc.getMessage('SIGN_B2E_PROCESSING_DECISION_MADE_CLOSE') ?? '',
					style: AirButtonStyle.FILLED,
					testid: 'sign-b2e-processing-decision-made-close',
					onPress: () => dialog.hide(),
				}),
			],
		});
		dialog.subscribe('onHide', () => resolve());
		dialog.show();
	});
}

function renderAuthor(author: DecisionAuthor | null): HTMLElement | string
{
	const name = author?.decidedByName;
	const decidedAt = author?.decidedAt;
	if (!Type.isStringFilled(name) || !Type.isNumber(decidedAt))
	{
		return '';
	}

	const text = Loc.getMessage('SIGN_B2E_PROCESSING_DECISION_MADE_TEXT', {
		'#NAME#': name,
		'#DATE#': DateTimeFormat.format(DateTimeFormat.getFormat('SHORT_DATE_FORMAT'), decidedAt),
		'#TIME#': DateTimeFormat.format(DateTimeFormat.getFormat('SHORT_TIME_FORMAT'), decidedAt),
	}) ?? '';

	return Text.render(text, { size: 'md', tag: 'div' });
}
