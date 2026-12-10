<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Integration\Im;

use Bitrix\Im\V2\Chat;
use Bitrix\Im\V2\Message;
use Bitrix\Im\V2\MessageCollection;
use Bitrix\Main\Loader;

/**
 * Reads what adopt needs from a copilot chat through the public V2 classes of im: who wrote a message, where,
 * whether it is a system one and which Disk files it carries, who wrote before it and who the members of the chat
 * are. Rights are not asked here: the caller compares the answers against the user and the bot itself.
 *
 * The calls into im sit behind protected seams.
 */
class CopilotMessageGateway
{
	private const PAGE_SIZE = 500;

	/**
	 * @return array{chatId: int, authorId: int, isSystem: bool, diskFileIds: int[]}|null
	 */
	public function find(int $messageId): ?array
	{
		$message = $messageId > 0 ? $this->loadMessage($messageId) : null;
		if ($message === null)
		{
			return null;
		}

		return [
			'chatId' => (int)$message->getChatId(),
			'authorId' => $message->getAuthorId(),
			'isSystem' => $message->isSystem(),
			'diskFileIds' => array_values(array_map('intval', $message->getFileIds())),
		];
	}

	/**
	 * Active members of the chat, sorted; empty when the chat is missing.
	 *
	 * @return int[]
	 */
	public function memberIds(int $chatId): array
	{
		$userIds = $chatId > 0 ? $this->loadActiveMemberIds($chatId) : null;
		if ($userIds === null)
		{
			return [];
		}

		$userIds = array_values(array_unique(array_map('intval', $userIds)));
		sort($userIds);

		return $userIds;
	}

	/**
	 * Whether anybody but the given users wrote in the chat before the message, system messages left out. The chat
	 * is read back page by page, up to its first message or to the first such author; null when it cannot be read.
	 *
	 * @param int[] $userIds
	 */
	public function hasOtherAuthorBefore(int $chatId, int $messageId, array $userIds): ?bool
	{
		if ($chatId <= 0 || $messageId <= 0)
		{
			return null;
		}

		$userIds = array_map('intval', $userIds);
		$lastId = $messageId;
		do
		{
			$page = $this->loadAuthorsBefore($chatId, $lastId, self::PAGE_SIZE);
			if ($page === null)
			{
				return null;
			}

			$pageLastId = $lastId;
			foreach ($page as $id => $authorId)
			{
				if (!in_array((int)$authorId, $userIds, true))
				{
					return true;
				}

				$pageLastId = min($pageLastId, (int)$id);
			}

			if ($page !== [] && $pageLastId >= $lastId)
			{
				// A page that does not go back would be read forever.
				return null;
			}

			$lastId = $pageLastId;
		}
		while (count($page) >= self::PAGE_SIZE);

		return false;
	}

	protected function loadMessage(int $messageId): ?Message
	{
		if (!Loader::includeModule('im'))
		{
			return null;
		}

		$message = new Message($messageId);

		return $message->getId() === null ? null : $message;
	}

	/**
	 * @return int[]|null null when the chat does not exist
	 */
	protected function loadActiveMemberIds(int $chatId): ?array
	{
		if (!Loader::includeModule('im'))
		{
			return null;
		}

		$chat = Chat::getInstance($chatId);
		if (!$chat->isExist())
		{
			return null;
		}

		return $chat->getRelations()->filterActiveMembers()->getUserIds();
	}

	/**
	 * Non-system messages written before $lastId, newest first.
	 *
	 * @return array<int, int>|null author by message id
	 */
	protected function loadAuthorsBefore(int $chatId, int $lastId, int $limit): ?array
	{
		if (!Loader::includeModule('im'))
		{
			return null;
		}

		$messages = MessageCollection::find(
			['CHAT_ID' => $chatId, 'LAST_ID' => $lastId, 'WITHOUT_SYSTEM_MESSAGE' => true],
			['ID' => 'DESC'],
			$limit,
			null,
			['ID', 'AUTHOR_ID'],
		);

		$authors = [];
		foreach ($messages as $message)
		{
			$authors[(int)$message->getId()] = $message->getAuthorId();
		}

		return $authors;
	}
}
