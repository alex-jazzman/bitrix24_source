import { Loc, Type } from 'main.core';
import { Center as NotificationCenter } from 'ui.notification';
import { openPlatformUrl } from 'vibecodeconnector.open-platform';

import { type CatalogItem } from '../tab-controller';
import { type CatalogDeleteGroup, type CatalogDeleteOutcome } from './catalog-delete-api';

const MESSAGE_BY_GROUP: { [CatalogDeleteGroup]: string } = {
	complete: 'VIBECODECONNECTOR_CATALOG_DELETE_RESULT_COMPLETE',
	partial: 'VIBECODECONNECTOR_CATALOG_DELETE_RESULT_PARTIAL',
	already_deleted: 'VIBECODECONNECTOR_CATALOG_DELETE_RESULT_ALREADY_DELETED',
	access_denied: 'VIBECODECONNECTOR_CATALOG_DELETE_RESULT_ACCESS_DENIED',
	temporary: 'VIBECODECONNECTOR_CATALOG_DELETE_RESULT_TEMPORARY',
	unknown: 'VIBECODECONNECTOR_CATALOG_DELETE_RESULT_UNKNOWN',
	failed: 'VIBECODECONNECTOR_CATALOG_DELETE_RESULT_FAILED',
};

const PARTIAL_KEPT_MESSAGE = 'VIBECODECONNECTOR_CATALOG_DELETE_RESULT_PARTIAL_KEPT';

const GROUPS_OFFERING_PLATFORM: Set<CatalogDeleteGroup> = new Set(['access_denied', 'failed']);

function getMessageId(outcome: CatalogDeleteOutcome): string
{
	if (outcome.result === 'partial' && outcome.cardRemoved !== true)
	{
		return PARTIAL_KEPT_MESSAGE;
	}

	return MESSAGE_BY_GROUP[outcome.result] ?? MESSAGE_BY_GROUP.unknown;
}

function buildPlatformActions(outcome: CatalogDeleteOutcome, item: CatalogItem): Array<Object>
{
	const editUrl = item.editUrl;
	if (!GROUPS_OFFERING_PLATFORM.has(outcome.result) || !Type.isStringFilled(editUrl))
	{
		return [];
	}

	return [
		{
			title: Loc.getMessage('VIBECODECONNECTOR_CATALOG_DELETE_RESULT_OPEN_PLATFORM'),
			events: {
				click: (event, balloon) => {
					balloon?.close();
					openPlatformUrl(editUrl);
				},
			},
		},
	];
}

export function showDeleteOutcome(outcome: CatalogDeleteOutcome, item: CatalogItem): void
{
	NotificationCenter.notify({
		content: Loc.getMessage(getMessageId(outcome)),
		actions: buildPlatformActions(outcome, item),
	});
}
