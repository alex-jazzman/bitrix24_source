<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Document;

use Bitrix\Note\Internal\Service\User\AuthorResolver;
use Bitrix\Note\Internal\Service\User\SystemUser;

/**
 * Builds card meta (excerpt + author) for a batch of documents.
 *
 * A card carries no preview of the text, so the body is never read: the excerpt is always an empty
 * string, kept in the answer for the callers and clients that still read the key. Only the authors
 * are resolved, in one batch.
 */
final class DocumentCardMetaResolver
{
	public const DEFAULT_PREVIEW_MAX_LINES = 3;
	public const DEFAULT_PREVIEW_LINE_MAX_LEN = 160;

	public function __construct(
		private readonly AuthorResolver $authorResolver = new AuthorResolver(),
	) {}

	/**
	 * @param array<int, int> $authorIdByDocumentId Map [documentId => authorUserId];
	 *   authorUserId is SystemUser::ID for system-authored documents (welcome content)
	 *   and a positive user id for regular ones. Negative ids are skipped.
	 * @param int $previewMaxLines No longer used: the excerpt is always empty.
	 * @param int $previewLineMaxLen No longer used: the excerpt is always empty.
	 * @return array<int, array{excerpt: string, author: ?array{id: int, name: string, photoUrl: ?string, color: string, isSystem?: true}}>
	 */
	public function resolve(
		array $authorIdByDocumentId,
		int $previewMaxLines = self::DEFAULT_PREVIEW_MAX_LINES,
		int $previewLineMaxLen = self::DEFAULT_PREVIEW_LINE_MAX_LEN,
	): array
	{
		if ($authorIdByDocumentId === [])
		{
			return [];
		}

		$authorIds = array_values(array_unique(array_filter(
			array_map(static fn($id): int => (int)$id, $authorIdByDocumentId),
			static fn(int $id): bool => $id > 0 || SystemUser::isSystem($id),
		)));
		$authors = $this->authorResolver->resolve($authorIds);

		$result = [];
		foreach ($authorIdByDocumentId as $docId => $authorId)
		{
			$documentId = (int)$docId;
			if ($documentId <= 0)
			{
				continue;
			}

			$normalizedAuthorId = (int)$authorId;
			$author = ($normalizedAuthorId > 0 || SystemUser::isSystem($normalizedAuthorId))
				? ($authors[$normalizedAuthorId] ?? null)
				: null
			;

			$result[$documentId] = [
				'excerpt' => '',
				'author' => $author,
			];
		}

		return $result;
	}
}
