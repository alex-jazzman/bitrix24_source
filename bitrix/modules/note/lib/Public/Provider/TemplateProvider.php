<?php

declare(strict_types=1);

namespace Bitrix\Note\Public\Provider;

use Bitrix\Note\Internal\Access\PortalAdmin;
use Bitrix\Note\Internal\Repository\TemplateRepository;
use Bitrix\Note\Internal\Service\NoteFileUrlService;
use Bitrix\Note\Internal\Service\Template\TemplatesCollection;
use Bitrix\Note\Internal\Service\User\AuthorResolver;

/**
 * The templates of the "Mine" and "All" tabs, from the most recently changed, a page at a time. "Mine" are the person's own
 * templates, private and public; "All" are the public ones, the person's own among them, and for a portal
 * administrator every template there is.
 */
class TemplateProvider
{
	public const MAX_QUERY_LENGTH = 255;
	public const SCOPE_MINE = 'mine';
	public const SCOPE_ALL = 'all';

	public function __construct(
		private readonly TemplateRepository $repository = new TemplateRepository(),
		private readonly AuthorResolver $authorResolver = new AuthorResolver(),
	)
	{
	}

	/**
	 * A page of the list. A non-empty $query keeps the templates whose title or description holds it,
	 * whatever the case; $after is the nextCursor of the previous page, null asks for the first one.
	 *
	 * @param string $scope self::SCOPE_MINE or self::SCOPE_ALL
	 * @param array{updatedAt?: mixed, id?: mixed}|null $after
	 * @return array{
	 *   nextCursor: array{updatedAt: string, id: int}|null,
	 *   templates: list<array{
	 *     id: int, title: string, emoji: string|null, description: string, excerpt: string,
	 *     imageUrls: array<int, string>, sourceTitle: string,
	 *     updatedAt: string, authorId: int, authorName: string, authorPhotoUrl: string|null, authorColor: string,
	 *     isPublic: bool, canManage: bool,
	 *   }>,
	 * }
	 */
	public function listForUser(int $userId, string $scope, string $query = '', ?array $after = null): array
	{
		if ($userId <= 0 || TemplatesCollection::id() <= 0)
		{
			return ['nextCursor' => null, 'templates' => []];
		}

		$search = mb_substr(trim($query), 0, self::MAX_QUERY_LENGTH);
		$isAdmin = PortalAdmin::isAdmin($userId);
		// One row past the page tells whether another one follows.
		$budget = TemplateRepository::PAGE_SIZE + 1;
		$rows = $scope === self::SCOPE_MINE
			? $this->repository->listPage($userId, false, $budget, $search, $after)
			// The other tab holds what others made: the shared ones, and for an administrator all of them.
			: $this->repository->listPage(null, !$isAdmin, $budget, $search, $after, $userId)
		;

		$nextCursor = null;
		if (count($rows) > TemplateRepository::PAGE_SIZE)
		{
			$rows = array_slice($rows, 0, TemplateRepository::PAGE_SIZE);
			$nextCursor = TemplateRepository::cursorOf($rows[array_key_last($rows)]);
		}

		return [
			'nextCursor' => $nextCursor,
			'templates' => $this->mapRows($rows, $userId, $isAdmin),
		];
	}

	/**
	 * One live template as a card of the list, if the user sees it in the list at all: their own, a public
	 * one, or any for a portal administrator.
	 *
	 * @return array<string, mixed>|null the shape of an item of listForUser()
	 */
	public function getForUser(int $userId, int $templateId): ?array
	{
		if ($userId <= 0 || $templateId <= 0 || TemplatesCollection::id() <= 0)
		{
			return null;
		}

		$row = $this->repository->getById($templateId);
		if ($row === null || $row['IN_RECYCLE_BIN'])
		{
			return null;
		}

		$isAdmin = PortalAdmin::isAdmin($userId);
		if (!$isAdmin && !$row['IS_PUBLIC'] && (int)$row['CREATED_BY'] !== $userId)
		{
			return null;
		}

		return $this->mapRows([$row], $userId, $isAdmin)[0] ?? null;
	}

	/**
	 * @param list<array<string, mixed>> $rows
	 */
	private function mapRows(array $rows, int $userId, bool $isAdmin): array
	{
		if ($rows === [])
		{
			return [];
		}

		$authors = $this->authorResolver->resolve(array_column($rows, 'CREATED_BY'));

		$templates = [];
		foreach ($rows as $row)
		{
			$id = (int)$row['DOCUMENT_ID'];
			$authorId = (int)$row['CREATED_BY'];
			$updatedAt = $row['UPDATED_AT'];
			$excerpt = (string)($row['EXCERPT'] ?? '');
			$templates[] = [
				'id' => $id,
				'title' => (string)$row['TITLE'],
				'emoji' => ($row['EMOJI'] ?? '') !== '' ? (string)$row['EMOJI'] : null,
				'description' => (string)($row['DESCRIPTION'] ?? ''),
				'excerpt' => $excerpt,
				'imageUrls' => $this->imageUrls($excerpt),
				'sourceTitle' => (string)($row['SOURCE_TITLE'] ?? ''),
				'updatedAt' => $updatedAt !== null ? $updatedAt->format('c') : '',
				'authorId' => $authorId,
				'authorName' => (string)($authors[$authorId]['name'] ?? ''),
				'authorPhotoUrl' => $authors[$authorId]['photoUrl'] ?? null,
				'authorColor' => (string)($authors[$authorId]['color'] ?? ''),
				'isPublic' => (bool)$row['IS_PUBLIC'],
				'canManage' => $isAdmin || $authorId === $userId,
			];
		}

		return $templates;
	}

	/**
	 * The address of the first picture of the excerpt by the id of its file: the small page of a card has
	 * room for one, the rest stay plates rather than whole files loaded for a few pixels. The address checks
	 * the reader's access itself, as it does in the article.
	 *
	 * @return array<int, string>
	 */
	private function imageUrls(string $excerpt): array
	{
		if (!preg_match('/^image (\d+)$/mu', $excerpt, $match))
		{
			return [];
		}

		return [(int)$match[1] => NoteFileUrlService::createShowUrl((int)$match[1], preview: true, thumbnail: true)];
	}
}
