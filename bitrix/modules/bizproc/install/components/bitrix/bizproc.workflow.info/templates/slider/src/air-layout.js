import { Dom, Type } from 'main.core';

import { type AirLayoutViews } from './air-views';

/** A tab as the server describes it in `data-tabs`; its texts are texts, not markup. */
type AirTabItem = {
	id: string,
	text: string,
	workflowId?: string,
	href?: string,
};

type AirTabs = {
	label: string,
	items: Array<AirTabItem>,
};

const TABS_SELECTOR = '[data-role="bp-air-tabs"]';
const ALERT_SELECTOR = '[data-role="bp-air-alert"]';

// the tab of the card itself (a task or a process) is the one open
const CURRENT_TAB_ID = 'main';
const TIMELINE_TAB_ID = 'timeline';
const DOCUMENT_TAB_ID = 'document';

/**
 * Mounts the navigation and the warning of the design system into the Air skeleton of the card (contract C2).
 * The item of «Протокол» gets the hooks the legacy tab carried, so the script and the tests find it as before;
 * a node the skeleton lacks is passed by. The components are loaded first, and only when there is something to
 * mount: the promise settles once the skeleton is drawn, so whatever reads the hooks waits for it.
 */
export function mountAirLayout(root: ?HTMLElement, loadViews: () => Promise<AirLayoutViews>): Promise<void>
{
	const tabsNode = root?.querySelector(TABS_SELECTOR) ?? null;
	const tabs = tabsNode ? readTabs(tabsNode) : null;
	const alertNode = root?.querySelector(ALERT_SELECTOR) ?? null;
	const message = alertNode?.dataset.message ?? '';

	if (!tabs && message === '')
	{
		return Promise.resolve();
	}

	return loadViews().then((views: AirLayoutViews) => {
		if (tabsNode && tabs)
		{
			mountTabs(tabsNode, tabs, views);
		}

		if (alertNode && message !== '')
		{
			mountAlert(alertNode, message, views);
		}
	});
}

function mountTabs(node: HTMLElement, tabs: AirTabs, views: AirLayoutViews): void
{
	const panel = new views.NavigationPanel({
		target: node,
		ariaLabel: tabs.label,
		items: tabs.items.map((item) => toNavigationItem(item, views)),
	});
	panel.init();

	// the landmark the legacy tabs were announced by
	Dom.attr(node, {
		role: 'navigation',
		'aria-label': tabs.label,
	});

	const timelineTab = panel.getItemById(TIMELINE_TAB_ID)?.getContainer();
	if (timelineTab)
	{
		Dom.attr(timelineTab, {
			'data-role': 'wfi-timeline-tab',
			'data-testid': 'workflow-info-timeline-tab',
			'aria-haspopup': 'dialog',
			// the role bizproc.a11y gave the legacy tab
			role: 'button',
		});
	}
}

function toNavigationItem(item: AirTabItem, views: AirLayoutViews): Object
{
	const navigationItem = {
		id: item.id,
		title: item.text,
		active: item.id === CURRENT_TAB_ID,
	};

	if (item.id === TIMELINE_TAB_ID)
	{
		const workflowId = Type.isString(item.workflowId) ? item.workflowId : '';
		navigationItem.events = {
			click: () => views.openTimeline(workflowId),
		};
	}

	if (item.id === DOCUMENT_TAB_ID && Type.isStringFilled(item.href))
	{
		navigationItem.link = {
			href: item.href,
			target: '_blank',
		};
	}

	return navigationItem;
}

function readTabs(node: HTMLElement): ?AirTabs
{
	let tabs = null;
	try
	{
		tabs = JSON.parse(node.dataset.tabs ?? '');
	}
	catch
	{
		return null;
	}

	if (!Type.isPlainObject(tabs) || !Type.isArray(tabs.items))
	{
		return null;
	}

	return {
		label: Type.isString(tabs.label) ? tabs.label : '',
		items: tabs.items.filter((item) => (
			Type.isPlainObject(item)
			&& Type.isString(item.id)
			&& Type.isString(item.text)
		)),
	};
}

function mountAlert(node: HTMLElement, message: string, views: AirLayoutViews): void
{
	// a string is put into the alert as a text
	const alert = new views.Alert({
		design: views.AlertDesign.tinted,
		content: message,
	});

	Dom.clean(node);
	Dom.append(alert.render(), node);
}
