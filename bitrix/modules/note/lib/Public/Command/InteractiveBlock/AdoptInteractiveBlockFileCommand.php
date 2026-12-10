<?php

declare(strict_types=1);

namespace Bitrix\Note\Public\Command\InteractiveBlock;

use Bitrix\Main\Application;
use Bitrix\Main\Command\AbstractCommand;
use Bitrix\Main\Data\ConnectionPool;
use Bitrix\Main\DB\Connection;
use Bitrix\Main\DB\MysqlCommonConnection;
use Bitrix\Main\Error;
use Bitrix\Main\Result;
use Bitrix\Note\Internal\Integration\AiAssistant\CopilotRequestGate;
use Bitrix\Note\Internal\Integration\Im\CopilotMessageGateway;
use Bitrix\Note\Internal\Service\InteractiveBlock\HtmlFileImporter;
use Bitrix\Note\Internal\Service\InteractiveBlock\InteractiveBlockAccess;
use Bitrix\Note\Internal\Service\InteractiveBlock\LaunchToken;

/**
 * Takes the HTML file the bot answered with into a file of the article. Nothing the page sends is trusted: the
 * article is checked anew, the token must be the one issued to this user for this article and this chat, the
 * chat must still be the private one of the user and the bot, and the file must be in a message of that bot in
 * that chat. A chat that turned into a group one is refused for good: an answer to somebody else's request
 * must not change the article. The members of now are not enough for that: before the answer only the user and
 * the bot may have written in the chat, so a member who asked and left is still seen.
 *
 * One answer is taken once: the import of the same file holds a lock, a repeat a little later gets the copy it made.
 * On MySQL the lock is held by a session of its own: before 5.7.5 a session holds one named lock, and the lock
 * CFile::SaveFile takes would release this one. Advisory locks of PostgreSQL do not release one another.
 *
 * @return Result data: fileId, name, size, collectionId
 */
class AdoptInteractiveBlockFileCommand extends AbstractCommand
{
	public const INVALID_TOKEN = 'INVALID_TOKEN';
	public const CHAT_NOT_PRIVATE = 'CHAT_NOT_PRIVATE';
	public const NOT_BOT_FILE = 'NOT_BOT_FILE';
	public const BUSY = 'BUSY';

	protected const LOCK_TIMEOUT = 10;
	private const LOCK_CONNECTION = 'note_interactive_block_lock';

	public function __construct(
		private readonly int $userId,
		private readonly int $documentId,
		private readonly int $chatId,
		private readonly int $messageId,
		private readonly int $diskFileId,
		private readonly string $launchToken,
		private readonly InteractiveBlockAccess $access = new InteractiveBlockAccess(),
		private readonly CopilotRequestGate $gate = new CopilotRequestGate(),
		private readonly CopilotMessageGateway $messages = new CopilotMessageGateway(),
		private readonly HtmlFileImporter $importer = new HtmlFileImporter(),
		private readonly LaunchToken $token = new LaunchToken(),
	)
	{
	}

	protected function execute(): Result
	{
		$result = new Result();

		$access = $this->access->check($this->userId, $this->documentId);
		if (!$access->isSuccess())
		{
			return $result->addErrors($access->getErrors());
		}

		if (!$this->token->verify($this->launchToken, $this->documentId, $this->chatId, $this->userId))
		{
			return $result->addError(new Error('The launch token does not match.', self::INVALID_TOKEN));
		}

		$botId = $this->gate->getBotId();
		if (!$this->isPrivateChat($botId) || !$this->isOnlyUserAndBotWrote($botId))
		{
			return $result->addError(
				new Error('The chat is not private to the user and the bot.', self::CHAT_NOT_PRIVATE),
			);
		}

		if (!$this->isBotFile($botId))
		{
			return $result->addError(
				new Error('The file is not in a message of the bot in this chat.', self::NOT_BOT_FILE),
			);
		}

		$imported = $this->import();
		if (!$imported->isSuccess())
		{
			return $result->addErrors($imported->getErrors());
		}

		return $result->setData([
			'fileId' => $imported->getData()['fileId'],
			'name' => $imported->getData()['name'],
			'size' => $imported->getData()['size'],
			'collectionId' => (int)$access->getData()['collectionId'],
		]);
	}

	private function import(): Result
	{
		$prepared = $this->importer->prepare($this->documentId, $this->userId, $this->diskFileId, $this->messageId);
		if (!$prepared->isSuccess())
		{
			return $prepared;
		}

		['source' => $source, 'origin' => $origin] = $prepared->getData();
		[$connection, $isOwn] = $this->lockConnection();
		try
		{
			if (!$connection->lock($origin, static::LOCK_TIMEOUT))
			{
				return (new Result())->addError(
					new Error('The same file is being taken into the article.', self::BUSY),
				);
			}

			try
			{
				return $this->importer->import($this->documentId, $this->userId, $source, $origin);
			}
			finally
			{
				$connection->unlock($origin);
			}
		}
		finally
		{
			if ($isOwn)
			{
				$connection->disconnect();
			}
		}
	}

	/**
	 * @return array{Connection, bool} the connection of the lock and whether it was opened for it
	 */
	protected function lockConnection(): array
	{
		$pool = Application::getInstance()->getConnectionPool();
		$default = $pool->getConnection();
		if (!$default instanceof MysqlCommonConnection)
		{
			return [$default, false];
		}

		$options = (int)($default->getConfiguration()['options'] ?? 0) & ~Connection::PERSISTENT;
		$connection = $pool->cloneConnection(
			ConnectionPool::DEFAULT_CONNECTION_NAME,
			self::LOCK_CONNECTION,
			['options' => $options],
		);

		return [$connection, true];
	}

	private function isPrivateChat(int $botId): bool
	{
		if ($botId <= 0)
		{
			return false;
		}

		$expected = [$this->userId, $botId];
		$members = $this->messages->memberIds($this->chatId);
		sort($expected);
		sort($members);

		return $members === $expected;
	}

	private function isOnlyUserAndBotWrote(int $botId): bool
	{
		$userIds = [$this->userId, $botId];

		return $this->messages->hasOtherAuthorBefore($this->chatId, $this->messageId, $userIds) === false;
	}

	private function isBotFile(int $botId): bool
	{
		$message = $this->messages->find($this->messageId);

		return $message !== null
			&& $message['chatId'] === $this->chatId
			&& $message['authorId'] === $botId
			&& !$message['isSystem']
			&& in_array($this->diskFileId, $message['diskFileIds'], true)
		;
	}
}
