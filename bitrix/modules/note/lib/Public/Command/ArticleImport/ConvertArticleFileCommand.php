<?php

declare(strict_types=1);

namespace Bitrix\Note\Public\Command\ArticleImport;

use Bitrix\Main\Application;
use Bitrix\Main\Command\AbstractCommand;
use Bitrix\Main\Data\ConnectionPool;
use Bitrix\Main\DB\Connection;
use Bitrix\Main\DB\MysqlCommonConnection;
use Bitrix\Main\Error;
use Bitrix\Main\Result;
use Bitrix\Note\Internal\Service\ArticleImport\ArticleFileConverter;
use Bitrix\Note\Internal\Service\ArticleImport\ArticleImportException;
use Bitrix\Note\Public\Provider\Param\Document\DocumentLimits;

/**
 * Turns a file uploaded into an article into the markdown of that article: `{markdown, skippedImages}`.
 * The article itself is not changed; the editor puts the markdown in. A refusal is an error whose code is
 * one of {@see ArticleImportException}.
 *
 * One user converts one file at a time: a conversion may download pictures for a while, and a second one
 * started meanwhile is refused at once instead of waiting. On MySQL the lock is held by a session of its own: before
 * 5.7.5 a session holds one named lock, and the lock of `b_file` taken to save a picture would release this one.
 */
final class ConvertArticleFileCommand extends AbstractCommand
{
	private const LOCK_PREFIX = 'note_article_import_';
	private const LOCK_CONNECTION = 'note_article_import_lock';

	private readonly ArticleFileConverter $converter;

	public function __construct(
		private readonly int $documentId,
		private readonly int $userId,
		private readonly string $tmpPath,
		private readonly string $fileName,
		?ArticleFileConverter $converter = null,
	)
	{
		$this->converter = $converter ?? new ArticleFileConverter();
	}

	protected function execute(): Result
	{
		$result = new Result();
		$lockName = self::LOCK_PREFIX . $this->userId;
		[$connection, $isOwn] = $this->lockConnection();
		try
		{
			if (!$connection->lock($lockName, 0))
			{
				return $result->addError(new Error('Another file is being imported', ArticleImportException::BUSY));
			}

			try
			{
				$result->setData(
					$this->converter->convert(
						$this->documentId,
						$this->userId,
						$this->tmpPath,
						$this->fileName,
						DocumentLimits::MAX_MARKDOWN_BYTES,
					),
				);
			}
			catch (ArticleImportException $exception)
			{
				$result->addError(new Error($exception->getMessage(), $exception->getErrorCode()));
			}
			finally
			{
				$connection->unlock($lockName);
			}
		}
		finally
		{
			if ($isOwn)
			{
				$connection->disconnect();
			}
		}

		return $result;
	}

	/**
	 * @return array{Connection, bool} the connection of the lock and whether it was opened for it
	 */
	private function lockConnection(): array
	{
		$pool = Application::getInstance()->getConnectionPool();
		$default = $pool->getConnection();
		// Advisory locks of PostgreSQL do not release one another.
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
}
