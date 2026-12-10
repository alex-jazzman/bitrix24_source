<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Integration\Im;

use Bitrix\Main\Config\Feature;
use Bitrix\Main\Localization\Loc;
use Bitrix\Note\Internal\Config\Feature\DocumentNotifications;
use Bitrix\Note\Internal\Configuration;
use Bitrix\Note\Internal\Service\Notification\NotificationShippingPolicy;

/**
 * OnGetNotifySchema handler, registered in install/migrations/events.php via
 * EventManager::registerEventHandler('im', 'OnGetNotifySchema', ...) — same spot
 * as note's existing pull/mobile handlers. Declares note's own notification
 * group/types in the user's im settings, by the disk example (NotifySchema).
 * Without this, NOTIFY_MODULE='note' notifications fall into the generic
 * im/default group with mail/push off and no per-type toggle for the user.
 */
final class NotifySchemaHandler
{
	/**
	 * Explicit kind -> lang key map for every notification note knows how to render, mirroring
	 * ImNotificationGateway's message maps. Only the kinds delivered right now reach the settings
	 * screen: a toggle for something never delivered switches nothing. The rest stay here, and in
	 * the lang files, so that shipping one more kind is an edit of NotificationShippingPolicy alone.
	 */
	private const SCHEMA_MESSAGE_KEYS = [
		'created' => 'NOTE_NOTIFY_SCHEMA_CREATED',
		'content_changed' => 'NOTE_NOTIFY_SCHEMA_CONTENT_CHANGED',
		'title_changed' => 'NOTE_NOTIFY_SCHEMA_TITLE_CHANGED',
		'moved' => 'NOTE_NOTIFY_SCHEMA_MOVED',
		'archived' => 'NOTE_NOTIFY_SCHEMA_ARCHIVED',
		'archive_restored' => 'NOTE_NOTIFY_SCHEMA_ARCHIVE_RESTORED',
		'trashed' => 'NOTE_NOTIFY_SCHEMA_TRASHED',
		'trash_restored' => 'NOTE_NOTIFY_SCHEMA_TRASH_RESTORED',
		'access_changed' => 'NOTE_NOTIFY_SCHEMA_ACCESS_CHANGED',
	];

	/**
	 * Kinds published whatever the journal notifications feature says. An access request is a
	 * transactional message addressed to one person: it travels outside the journal and outside
	 * NotificationShippingPolicy, so its row belongs on the settings screen even on a portal that
	 * keeps the journal notifications off. They follow the access request scenario flag instead:
	 * with it off neither of them is delivered.
	 */
	private const ALWAYS_PUBLISHED_MESSAGE_KEYS = [
		'access_request' => 'NOTE_NOTIFY_SCHEMA_ACCESS_REQUEST',
		'access_request_result' => 'NOTE_NOTIFY_SCHEMA_ACCESS_REQUEST_RESULT',
	];

	public static function onGetNotifySchema(): array
	{
		$messageKeys = self::journalMessageKeys();
		if (Configuration::isAccessRequestEnabled())
		{
			$messageKeys += self::ALWAYS_PUBLISHED_MESSAGE_KEYS;
		}

		return [
			'note' => [
				'NOTIFY' => array_map(
					static fn(string $nameCode): array => self::schemaItem($nameCode),
					$messageKeys,
				),
			],
		];
	}

	/**
	 * Journal kinds reach the screen only while the feature is on: nothing of them is delivered with
	 * it off, and a toggle for something never delivered switches nothing.
	 */
	private static function journalMessageKeys(): array
	{
		if (!Feature::isEnabled(DocumentNotifications::class))
		{
			return [];
		}

		return array_intersect_key(
			self::SCHEMA_MESSAGE_KEYS,
			array_flip(NotificationShippingPolicy::shippedKinds()),
		);
	}

	/**
	 * SITE on by default (the notify-center balloon), mail/push off by default but
	 * left togglable by the user (no DISABLED entry, unlike disk's fully-locked
	 * channels) — the whole point of registering a schema is giving note its own
	 * per-type settings row instead of falling into im/default.
	 */
	private static function schemaItem(string $nameCode): array
	{
		return [
			'NAME' => Loc::getMessage($nameCode),
			'SITE' => 'Y',
			'MAIL' => 'N',
			'PUSH' => 'N',
		];
	}
}
