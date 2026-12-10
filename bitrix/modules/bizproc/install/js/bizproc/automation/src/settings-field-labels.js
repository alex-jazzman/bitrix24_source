import { Type } from 'main.core';
import { labelFormControls } from 'bizproc.a11y';

const BLOCK_SELECTOR = '.bizproc-automation-popup-settings';

const LABEL_OPTIONS = {
	blockSelector: BLOCK_SELECTOR,
	labelSelector: ':scope > .bizproc-automation-popup-settings-title',
	groupSelector: '[data-role="user-selector"], [data-role="file-selector"], [data-role="bp-entity-selector"]',
};

const labelFromClosestBlock = (node: HTMLElement) => {
	labelFormControls(node.closest(BLOCK_SELECTOR) ?? node, LABEL_OPTIONS);
};

/**
 * Names the unnamed controls of the robot settings by the visible title of their block.
 *
 * Field types and templates initialise their controls before inserting them, so a detached node
 * gets the titles of its own blocks at once and the title of the outer block once it is inserted.
 * A caller that labels the node again after inserting it turns the second pass off.
 */
export function labelSettingsFields(
	node: HTMLElement,
	{ relabelOnInsert = true }: { relabelOnInsert?: boolean } = {},
): void
{
	if (!Type.isElementNode(node))
	{
		return;
	}

	labelFromClosestBlock(node);

	if (relabelOnInsert && !node.isConnected)
	{
		requestAnimationFrame(() => {
			if (node.isConnected)
			{
				labelFromClosestBlock(node);
			}
		});
	}
}
