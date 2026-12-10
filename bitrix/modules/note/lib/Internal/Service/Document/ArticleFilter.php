<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Document;

use Bitrix\Main\ORM\Query\Filter\ConditionTree;
use Bitrix\Main\ORM\Query\Query;
use Bitrix\Note\Internal\Model\DocumentTable;
use Bitrix\Note\Internal\Service\Template\TemplatesCollection;

/**
 * Keeps only articles in a DocumentTable listing/tree/count query: drops the per-collection "main
 * document" (the knowledge base description carrier) and the saved templates - the documents of the
 * hidden system base of templates.
 *
 * Both live on b_note_document itself (IS_MAIN, COLLECTION_ID), so plain column predicates are enough - no
 * join required. This is the single place that knows what is not an article; repositories must not
 * scatter these conditions by hand.
 */
class ArticleFilter
{
	/**
	 * @param string $prefix Path to the document entity inside the query, e.g. 'DOCUMENT.'; empty when
	 * the query itself is on DocumentTable. A bare condition tree takes the same predicate, for filters
	 * built apart from their query.
	 */
	public function applyExclusion(Query|ConditionTree $query, string $prefix = ''): void
	{
		$query->where($prefix . 'IS_MAIN', DocumentTable::IS_MAIN_NO);

		$templatesCollectionId = TemplatesCollection::id();
		if ($templatesCollectionId > 0)
		{
			$query->where($prefix . 'COLLECTION_ID', '!=', $templatesCollectionId);
		}
	}

	/**
	 * The same condition for raw SQL over b_note_document under the given table alias.
	 */
	public function sql(string $alias): string
	{
		$sql = $alias . ".IS_MAIN = '" . DocumentTable::IS_MAIN_NO . "'";

		$templatesCollectionId = TemplatesCollection::id();
		if ($templatesCollectionId > 0)
		{
			$sql .= ' AND ' . $alias . '.COLLECTION_ID <> ' . $templatesCollectionId;
		}

		return $sql;
	}
}
