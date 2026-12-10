<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\InteractiveBlock;

use Bitrix\Main\Error;
use Bitrix\Main\Result;
use Bitrix\Note\Internal\Access\Service\DocumentAccessService;
use Bitrix\Note\Internal\Integration\AiAssistant\AiChatAvailability;
use Bitrix\Note\Internal\Repository\DocumentRepository;
use Bitrix\Note\Internal\Repository\RecycleBinRepository;
use Bitrix\Note\Internal\Service\Template\TemplatesCollection;

/**
 * The check every action of the interactive block passes, anew on each call: the user may edit the article, it is
 * neither a template nor archived nor in the recycle bin, and BitrixGPT is reachable where needed.
 *
 * A missing article and an article the user may not edit are answered alike: the existence of an article is closed
 * information in itself. Its state is told only to somebody who holds the right to edit it.
 *
 * The state is read uncached, like DocumentStateResolver does: it decides whether the article may be written,
 * and a cached row would decide it by an older state. Every source sits behind a protected seam.
 */
class InteractiveBlockAccess
{
	public const DOCUMENT_UNAVAILABLE = 'DOCUMENT_UNAVAILABLE';
	public const ACCESS_DENIED = 'ACCESS_DENIED';
	public const AI_UNAVAILABLE = 'AI_UNAVAILABLE';

	private const META_SELECT = ['ID', 'COLLECTION_ID', 'TITLE', 'IS_ARCHIVED'];

	public function __construct(
		private readonly AiChatAvailability $aiChatAvailability = new AiChatAvailability(),
	)
	{
	}

	/**
	 * @return Result data: collectionId and title of the article as they are now
	 */
	public function check(int $userId, int $documentId): Result
	{
		$result = new Result();

		$meta = $documentId > 0 ? $this->loadMeta($documentId) : null;
		if ($meta === null || !$this->hasEditLevel($documentId, $meta['collectionId'], $userId))
		{
			return $result->addError(new Error('The user may not edit the article.', self::ACCESS_DENIED));
		}

		if ($meta['isArchived'] || $this->isTemplate($meta['collectionId']) || $this->isInRecycleBin($documentId))
		{
			return $result->addError(new Error('The article is not available.', self::DOCUMENT_UNAVAILABLE));
		}

		if (!$this->aiChatAvailability->isAvailable())
		{
			return $result->addError(new Error('BitrixGPT is not available.', self::AI_UNAVAILABLE));
		}

		return $result->setData([
			'collectionId' => $meta['collectionId'],
			'title' => $meta['title'],
		]);
	}

	/**
	 * @return array{collectionId: int, title: string, isArchived: bool}|null
	 */
	protected function loadMeta(int $documentId): ?array
	{
		$meta = (new DocumentRepository())->getMetaById($documentId, self::META_SELECT, useCache: false);
		if ($meta === null)
		{
			return null;
		}

		return [
			'collectionId' => (int)$meta->getCollectionId(),
			'title' => (string)$meta->getTitle(),
			'isArchived' => (bool)$meta->getIsArchived(),
		];
	}

	protected function isTemplate(int $collectionId): bool
	{
		return TemplatesCollection::isTemplates($collectionId);
	}

	protected function isInRecycleBin(int $documentId): bool
	{
		return (new RecycleBinRepository())->isInRecycleBin($documentId);
	}

	protected function hasEditLevel(int $documentId, int $collectionId, int $userId): bool
	{
		return DocumentAccessService::userHasLevel(
			$documentId,
			$collectionId,
			$userId,
			DocumentAccessService::LEVEL_EDIT,
		);
	}
}
