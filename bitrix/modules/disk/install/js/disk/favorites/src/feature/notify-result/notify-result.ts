import { Loc, Text } from 'main.core';
import { type NotifyOptions } from 'ui.notification';

export type FavoriteRetry = () => void;

export type FavoriteBulkAction = 'add' | 'remove';

export type FavoriteNotifier = {
	changed(isFavorite: boolean, isFolder: boolean, name?: string): void,
	error(retry: FavoriteRetry | null): void,
	gone(): void,
	bulkSucceeded(action: FavoriteBulkAction): void,
	bulkPartial(succeeded: number, failed: number, retry: FavoriteRetry | null): void,
	bulkFailed(retry: FavoriteRetry | null): void,
};

type NotificationBalloon = {
	close(): void,
};

/**
 * BX.UI.Notification.Center of ui.notification; the application passes it in.
 */
export type NotificationCenter = {
	notify(options: NotifyOptions): unknown,
};

function phrase(code: string, replacements?: Record<string, string>): string
{
	return Loc.getMessage(code, replacements) ?? '';
}

function show(center: NotificationCenter, content: string, retry: FavoriteRetry | null = null): void
{
	const actions = retry
		? [{
			title: phrase('DISK_FAVORITES_NOTIFY_RETRY'),
			events: {
				click: (event: Event, balloon: NotificationBalloon): void => {
					balloon.close();
					retry();
				},
			},
		}]
		: null;

	center.notify({ content, autoHide: true, actions });
}

function changedPhrase(isFavorite: boolean, isFolder: boolean): string
{
	if (isFavorite)
	{
		return isFolder ? 'DISK_FAVORITES_NOTIFY_ADDED_FOLDER' : 'DISK_FAVORITES_NOTIFY_ADDED_FILE';
	}

	return isFolder ? 'DISK_FAVORITES_NOTIFY_REMOVED_FOLDER' : 'DISK_FAVORITES_NOTIFY_REMOVED_FILE';
}

const NAME_LIMIT = 60;

function changedContent(isFavorite: boolean, isFolder: boolean, name: string): string
{
	const trimmed = name.trim();
	if (trimmed === '')
	{
		return phrase(changedPhrase(isFavorite, isFolder));
	}

	const shortened = trimmed.length > NAME_LIMIT ? `${trimmed.slice(0, NAME_LIMIT - 1)}…` : trimmed;

	// The balloon of ui.notification takes the content as markup.
	return phrase(`${changedPhrase(isFavorite, isFolder)}_NAME`, { '#NAME#': Text.encode(shortened) });
}

/**
 * The notifications of the changes of the favorites, shown only through the center of ui.notification.
 */
export function createNotifyResult(center: NotificationCenter): FavoriteNotifier
{
	return {
		changed(isFavorite: boolean, isFolder: boolean, name: string = ''): void
		{
			show(center, changedContent(isFavorite, isFolder, name));
		},

		error(retry: FavoriteRetry | null): void
		{
			show(center, phrase('DISK_FAVORITES_NOTIFY_ERROR'), retry);
		},

		gone(): void
		{
			show(center, phrase('DISK_FAVORITES_NOTIFY_GONE'));
		},

		bulkSucceeded(action: FavoriteBulkAction): void
		{
			show(center, phrase(action === 'add' ? 'DISK_FAVORITES_BULK_ADDED' : 'DISK_FAVORITES_BULK_REMOVED'));
		},

		bulkPartial(succeeded: number, failed: number, retry: FavoriteRetry | null): void
		{
			show(
				center,
				phrase('DISK_FAVORITES_BULK_PARTIAL', {
					'#SUCCESS#': String(succeeded),
					'#FAILED#': String(failed),
				}),
				retry,
			);
		},

		bulkFailed(retry: FavoriteRetry | null): void
		{
			show(center, phrase('DISK_FAVORITES_BULK_FAILED'), retry);
		},
	};
}
