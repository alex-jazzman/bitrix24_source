<?php

declare(strict_types=1);

namespace Bitrix\Note\Infrastructure\Controller;

use Bitrix\Main\Engine\Controller;
use Bitrix\Main\Error;
use Bitrix\Main\Localization\Loc;
use Bitrix\Note\Infrastructure\Controller\ActionFilter\NoteAccess;
use Bitrix\Note\Public\Provider\Param\Search\SearchWindowFilter;
use Bitrix\Note\Public\Provider\Param\Search\SearchWindowSort;
use Bitrix\Note\Public\Provider\SearchWindowProvider;

final class SearchController extends Controller
{
	private const MIN_QUERY_LENGTH = 3;
	private const MAX_QUERY_LENGTH = 1000;

	public function getDefaultPreFilters(): array
	{
		return array_merge(
			parent::getDefaultPreFilters(),
			[
				new NoteAccess(),
			],
		);
	}

	/**
	 * @param array{offset: int, order?: string}|array{at: string, title: string, id: int, order?: string}|null $cursor
	 * @param array<string, mixed>|null $filter see {@see SearchWindowFilter::fromArray()}
	 * @return array{mode: string, items: list<array>, collections: list<array>, nextCursor: array|null}|null
	 */
	public function windowAction(
		string $query = '',
		?array $cursor = null,
		?array $filter = null,
		string $sort = 'best',
	): ?array
	{
		$userId = (int)$this->getCurrentUser()->getId();
		if ($userId <= 0)
		{
			return null;
		}

		$windowFilter = SearchWindowFilter::fromArray($filter ?? []);
		$windowSort = SearchWindowSort::fromRaw($sort);
		$provider = new SearchWindowProvider();

		$trimmed = mb_substr(trim($query), 0, self::MAX_QUERY_LENGTH);
		if ($trimmed === '')
		{
			return ['mode' => 'recent'] + $provider->recent($userId, $windowFilter, sort: $windowSort)->jsonSerialize();
		}

		if (mb_strlen($trimmed) < self::MIN_QUERY_LENGTH)
		{
			$this->addError(new Error(Loc::getMessage('NOTE_SEARCH_QUERY_TOO_SHORT')));

			return null;
		}

		return ['mode' => 'search'] + $provider->search(
			$userId,
			$trimmed,
			$windowFilter,
			$windowSort === SearchWindowSort::Best ? max(0, (int)($cursor['offset'] ?? 0)) : 0,
			sort: $windowSort,
			after: $cursor,
		)->jsonSerialize();
	}
}
