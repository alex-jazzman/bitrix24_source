import { ajax, Loc, Text, Type } from 'main.core';
import { LiveAnnouncer } from 'ui.a11y';

export type CreateBoardParams = {
	newTab: ?Window,
	collabId?: ?number,
	analyticsElement?: string,
	onSuccess?: () => void,
};

type ActionError = {
	code: string,
	message: string,
};

type ActionRejection = {
	errors?: ActionError[],
};

/**
 * The codes a write is refused by in words meant for the employee: the personal disk is out of room
 * (Bitrix\Disk\File::ERROR_PERSONAL_QUOTA_EXCEEDED) and the portal forbids the format
 * (Bitrix\Disk\File::ERROR_FORMAT_RESTRICTED). They reach this channel as they are - the transport
 * codes of WriteErrorTransportMap are the names of other channels, not of this one.
 */
const PERSONAL_QUOTA_ERROR_CODE = 'DISK_FILE_22012';
const FORMAT_RESTRICTED_ERROR_CODE = 'DISK_FILE_22013';
const REFUSAL_CODES = new Set([PERSONAL_QUOTA_ERROR_CODE, FORMAT_RESTRICTED_ERROR_CODE]);

/**
 * Creates a board via the flipchart controller and opens it in a tab prepared by the caller.
 *
 * The tab MUST be opened synchronously by the caller (`window.open('', '_blank')`) inside the
 * click handler to bypass pop-up blockers - this function never opens it. On success the tab is
 * pointed at the new document; on failure the tab is closed and an error toast is shown.
 */
export function createBoard(params: CreateBoardParams): void
{
	const { newTab, analyticsElement, onSuccess } = params;

	const config = {
		data: {
			collabId: params.collabId ?? null,
		},
	};
	if (analyticsElement)
	{
		config.analytics = {
			event: 'create',
			tool: 'boards',
			category: 'boards',
			c_element: analyticsElement,
		};
	}

	ajax.runAction('disk.integration.flipchart.createDocument', config)
		.then((response) => {
			if (response.status === 'success' && response.data.file)
			{
				if (response.data.viewUrl)
				{
					if (newTab)
					{
						newTab.location.href = response.data.viewUrl;
					}
				}
				else
				{
					// Board was created but there is nowhere to navigate - don't leave an empty about:blank tab.
					newTab?.close();
				}

				onSuccess?.();

				return;
			}

			notifyFailure(newTab, findRefusalReason(response));
		})
		.catch((rejection) => {
			notifyFailure(newTab, findRefusalReason(rejection));
		});
}

/**
 * The words of the refusal written for the employee, or null when the answer carries none.
 *
 * A rejection of the action is not a reason by itself: main.core rejects a broken connection with an
 * envelope of its own, and an exception of the server reaches the same place as its raw text. Only a
 * refusal the module states in the words of the user is shown, and it is told apart by its code.
 */
function findRefusalReason(rejection: ActionRejection | Error | null): ?string
{
	if (!Type.isArrayFilled(rejection?.errors))
	{
		return null;
	}

	const refusal = rejection.errors.find((error) => REFUSAL_CODES.has(error?.code));

	return Type.isStringFilled(refusal?.message) ? refusal.message : null;
}

function notifyFailure(newTab: ?Window, reason: ?string = null): void
{
	newTab?.close();

	const hasReason = Type.isStringFilled(reason);
	const message = hasReason ? reason : Loc.getMessage('DISK_BOARD_CREATE_ERROR');

	// The toast renders a string of its own as markup while the live region reads it as text: words
	// that came from the server are encoded for the one and announced to the other as they are.
	BX.UI.Notification.Center.notify({ content: hasReason ? Text.encode(message) : message });
	LiveAnnouncer.announce(message, 'assertive');
}
