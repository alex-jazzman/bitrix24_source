import { Dom, Loc } from 'main.core';

import { confirmDialog } from '../../lib/confirm/confirm';
import type { RulePlace } from '../../model/rule/types';

import './delete-confirm.css';

function getMessage(code: string): string
{
	return Loc.getMessage(code) ?? '';
}

// Names of tables and roles are user data: they go into the nodes as text only.
function renderMessage(places: RulePlace[], usageCount: number): HTMLElement
{
	const text = Dom.create('p', {
		attrs: { className: 'biconnector-row-rules-delete-confirm__text' },
		text: getMessage('BICONNECTOR_ROW_RULES_CONFIRM_DELETE_TEXT').replace('#CELL_COUNT#', String(usageCount)),
	});
	const list = Dom.create('ul', {
		attrs: {
			className: 'biconnector-row-rules-delete-confirm__places',
			'aria-label': getMessage('BICONNECTOR_ROW_RULES_CONFIRM_DELETE_PLACES_ARIA'),
			'data-testid': 'biconnector-row-rules-delete-confirm-places',
		},
	});
	places.forEach((place) => {
		const item = Dom.create('li', {
			attrs: {
				className: `biconnector-row-rules-delete-confirm__place${place.isLast ? ' --last' : ''}`,
				'data-role-id': String(place.roleId),
				'data-table-code': place.tableCode,
			},
			text: Loc.getMessage(
				place.isLast
					? 'BICONNECTOR_ROW_RULES_CONFIRM_DELETE_PLACE_LAST'
					: 'BICONNECTOR_ROW_RULES_CONFIRM_DELETE_PLACE',
				{ '#TABLE_NAME#': place.tableName, '#ROLE_NAME#': place.roleName },
			) ?? '',
		});

		Dom.append(item, list);
	});

	return Dom.create('div', {
		attrs: { className: 'biconnector-row-rules-delete-confirm' },
		children: [text, list],
	});
}

/**
 * Asks to delete a used rule: the cells of roles that refer to it are listed, the cells where it is the only rule
 * are marked, since their roles will see every row.
 */
export function showDeleteConfirm(
	places: RulePlace[],
	usageCount: number,
	returnFocusTo?: () => HTMLElement | null,
): Promise<boolean>
{
	return confirmDialog.ask({
		title: getMessage('BICONNECTOR_ROW_RULES_CONFIRM_DELETE_TITLE'),
		message: renderMessage(places, usageCount),
		okCaption: getMessage('BICONNECTOR_ROW_RULES_CONFIRM_DELETE_OK'),
		dataTestId: 'biconnector-row-rules-confirm-delete',
		returnFocusTo,
	});
}
