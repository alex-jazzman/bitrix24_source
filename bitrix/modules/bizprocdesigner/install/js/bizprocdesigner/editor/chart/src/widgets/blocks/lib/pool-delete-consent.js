/**
 * The consent to a deletion of pools that takes the activities listed in their lanes along. The plan is
 * counted by the pool lanes feature, the question is asked by the confirmation dialog of the blocks; a
 * deletion that takes nothing along is not asked about at all.
 */

import { Dom, Event, Loc, Text } from 'main.core';
import { watch } from 'ui.vue3';

import { FeatureCode } from 'bizprocdesigner.feature';

import {
	PublishConfirmationDialog,
} from '../../../features/blocks/ui/publish-confirmation-dialog/publish-confirmation-dialog';
import { poolDeletePlan } from '../../../features/pool-lanes';
import { useFeature } from '../../../shared/composables';
import { type Block, type BlockId } from '../../../shared/types';
import { captureDialogOpener } from '../../../shared/utils/dialog-focus';

export type PoolDeletePlan = {
	poolIds: Array<BlockId>,
	memberIds: Array<BlockId>,
	deleteIds: Array<BlockId>,
	count: number,
	soloPoolId: BlockId | null,
};

export type PoolDeleteConsentOptions = {
	getBlocks: () => Array<Block>,
	isWriteLocked: () => boolean,
	// Where the focus goes after a refusal when the element it was on is gone; several are tried in order.
	focusFallbackSelector?: ?(string | Array<string>),
};

const TITLE_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_POOL_BLOCK_DELETE_CONFIRM_TITLE';
const GROUP_TITLE_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_POOL_BLOCK_DELETE_CONFIRM_GROUP_TITLE';
const TEXT_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_POOL_BLOCK_DELETE_CONFIRM_TEXT';
const GROUP_TEXT_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_POOL_BLOCK_DELETE_CONFIRM_GROUP_TEXT';
const DELETE_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_POOL_BLOCK_DELETE_CONFIRM_DELETE';
const CANCEL_MESSAGE_ID = 'BIZPROCDESIGNER_EDITOR_POOL_BLOCK_DELETE_CONFIRM_CANCEL';
const CONSEQUENCES_ID_PREFIX = 'editor-chart-pool-delete-consequences-';
const CONSEQUENCES_TEST_ID = 'bizprocdesigner-pool-delete-consequences';
const POPUP_SELECTOR = '.popup-window';
const TAB_KEY = 'Tab';

let isAsking = false;

export function planPoolDelete(ids: Array<BlockId>, blocks: Array<Block>): PoolDeletePlan
{
	return poolDeletePlan(ids, blocks, useFeature().isFeatureAvailable(FeatureCode.poolNode));
}

/**
 * Answers with the ids to delete, or `null` when nothing is to be deleted: the question was refused,
 * closed, asked while another one is open, or the scheme got locked for writing meanwhile. The ids are
 * the ones of the plan the person was shown, less those that are gone by the time of the agreement.
 */
export async function askPoolDeleteConsent(
	plan: PoolDeletePlan,
	options: PoolDeleteConsentOptions,
): Promise<?Array<BlockId>>
{
	if (plan.count === 0)
	{
		return plan.deleteIds;
	}

	if (isAsking || options.isWriteLocked())
	{
		return null;
	}

	isAsking = true;
	try
	{
		const agreed = await askOnce(plan, options);
		if (!agreed || options.isWriteLocked())
		{
			return null;
		}

		const presentIds = new Set(options.getBlocks().map((block) => block.id));

		return plan.deleteIds.filter((id) => presentIds.has(id));
	}
	finally
	{
		isAsking = false;
	}
}

async function askOnce(plan: PoolDeletePlan, options: PoolDeleteConsentOptions): Promise<boolean>
{
	const focusOwner = captureDialogOpener(options.focusFallbackSelector ?? null);
	const soloPool = plan.soloPoolId === null
		? null
		: (options.getBlocks().find((block) => block.id === plan.soloPoolId) ?? null)
	;

	const consequences = Dom.create('p', {
		attrs: {
			id: `${CONSEQUENCES_ID_PREFIX}${Text.getRandom()}`,
			'data-testid': CONSEQUENCES_TEST_ID,
		},
		text: soloPool === null
			? Loc.getMessage(GROUP_TEXT_MESSAGE_ID)
			: Loc.getMessage(TEXT_MESSAGE_ID, { '#TITLE#': poolTitle(soloPool) }),
	});

	const dialog = new PublishConfirmationDialog({
		title: Loc.getMessagePlural(
			soloPool === null ? GROUP_TITLE_MESSAGE_ID : TITLE_MESSAGE_ID,
			plan.count,
			{ '#COUNT#': plan.count },
		),
		consequences,
		focusOwner,
		confirmText: Loc.getMessage(DELETE_MESSAGE_ID),
		cancelText: Loc.getMessage(CANCEL_MESSAGE_ID),
		isAlert: true,
		initialFocus: 'cancel',
	});

	const answer = dialog.open();

	// The shortcuts of the canvas listen on the window: a press answering the dialog must not also delete,
	// undo or drop the selection under it. Tab stays with the focus trap, keyup with the Escape of the popup.
	const container = consequences.closest(POPUP_SELECTOR);
	const keepKeyInDialog = (event: KeyboardEvent): void => {
		if (event.key !== TAB_KEY)
		{
			event.stopPropagation();
		}
	};

	if (container !== null)
	{
		Event.bind(container, 'keydown', keepKeyInDialog);
	}

	const stopWatchingLock = watch(
		() => options.isWriteLocked(),
		(isLocked: boolean): void => {
			if (isLocked)
			{
				dialog.close();
			}
		},
		{ flush: 'sync' },
	);

	try
	{
		return await answer;
	}
	finally
	{
		stopWatchingLock();
		if (container !== null)
		{
			Event.unbind(container, 'keydown', keepKeyInDialog);
		}
	}
}

// The name the user gave the pool; an empty one falls back to the node type, as EditNodeTitle saves it.
function poolTitle(pool: Block): string
{
	return pool.activity?.Properties?.Title || pool.node?.title || '';
}
