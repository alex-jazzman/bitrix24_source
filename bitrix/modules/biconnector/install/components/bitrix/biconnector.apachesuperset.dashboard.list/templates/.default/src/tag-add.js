import { Loc } from 'main.core';

const REPORT_ROW_SELECTOR = 'tr[data-bic-title]';

/**
 * main.ui.grid names every «+» of the tags alike; the name of the report tells the rows apart.
 * Only the button is named: a span the grid draws for a row added on the client has no role to carry a name.
 * The selector of the button comes from biconnector.focus-keeper through the caller: the test page of a template
 * loads no extensions.
 */
export const labelTagAddButtons = (container: HTMLElement, tagAddSelector: string): void => {
	for (const button of container.querySelectorAll(`${REPORT_ROW_SELECTOR} ${tagAddSelector}`))
	{
		const title = button.closest(REPORT_ROW_SELECTOR).dataset.bicTitle;
		button.setAttribute(
			'aria-label',
			Loc.getMessage('BICONNECTOR_SUPERSET_DASHBOARD_GRID_TAG_ADD_ARIA', { '#TITLE#': title }) ?? '',
		);
	}
};
