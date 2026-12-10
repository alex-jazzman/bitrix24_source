<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Template;

use Bitrix\Main\Type\DateTime;
use Bitrix\Note\Internal\Access\Service\DocumentAccessService;
use Bitrix\Note\Internal\Model\DocumentTable;
use Bitrix\Note\Internal\Model\TemplateTable;
use Bitrix\Note\Internal\Service\Document\DocumentExcerptBuilder;
use Bitrix\Note\Internal\Service\Search\MarkdownStripper;
use Bitrix\Note\Internal\Service\Template\TemplatesCollection;

/**
 * Keeps the template's own row in step with edits of its text. A template writes no history and
 * publishes no domain events; where an article would record a content change, the template gets
 * EDITED_AT instead (so "update from the article" can tell it was edited since), and where an article
 * announces settled content or stores a fresh markdown, the template rebuilds its DESCRIPTION from the
 * headings of the text and its EXCERPT from the opening blocks.
 */
class TemplateChangeTracker
{
	private const DESCRIPTION_SEPARATOR = ' · ';

	public function __construct(
		private readonly MarkdownStripper $stripper = new MarkdownStripper(),
	)
	{
	}

	public function markEdited(int $templateId): void
	{
		if ($templateId <= 0)
		{
			return;
		}

		// An edit in the editor never reaches the document row's save(), so the time the window of templates
		// orders by is moved here as well.
		$now = new DateTime();
		TemplateTable::update($templateId, ['EDITED_AT' => $now, 'UPDATED_AT' => $now]);
	}

	/**
	 * For the write paths that know only that some document's text changed. Best-effort: the mark must not
	 * undo the edit it describes.
	 */
	public function markEditedIfTemplate(int $documentId): void
	{
		try
		{
			if (DocumentAccessService::resolveKind($documentId) === DocumentAccessService::KIND_TEMPLATE)
			{
				$this->markEdited($documentId);
			}
		}
		catch (\Throwable)
		{
		}
	}

	public function refreshDescription(int $templateId): void
	{
		if ($templateId <= 0)
		{
			return;
		}

		$row = DocumentTable::query()
			->setSelect(['MARKDOWN', 'CONTENT_FORMAT'])
			->where('ID', $templateId)
			->where('COLLECTION_ID', TemplatesCollection::id())
			->fetch()
		;
		// Legacy json keeps an encoded editor tree in MARKDOWN: there are no headings to read in it.
		if ($row === false || $row['CONTENT_FORMAT'] === DocumentTable::CONTENT_FORMAT_JSON)
		{
			return;
		}

		TemplateTable::update($templateId, $this->summarize((string)$row['MARKDOWN']));
	}

	/**
	 * For the write of a fresh markdown of some document: the card of a template follows its text as soon
	 * as the text is stored, not at the compaction minutes later. Best-effort: the text is already saved.
	 */
	public function refreshSummaryIfTemplate(int $documentId, string $markdown): void
	{
		try
		{
			if (DocumentAccessService::resolveKind($documentId) === DocumentAccessService::KIND_TEMPLATE)
			{
				TemplateTable::update($documentId, $this->summarize($markdown));
			}
		}
		catch (\Throwable)
		{
		}
	}

	/**
	 * What the row of a template keeps about its text, ready to be written.
	 *
	 * @return array{DESCRIPTION: string, EXCERPT: string}
	 */
	public function summarize(string $markdown): array
	{
		return [
			'DESCRIPTION' => $this->describe($markdown),
			'EXCERPT' => $this->excerpt($markdown),
		];
	}

	/**
	 * The opening blocks of the text for the small page of a card, in the format of DocumentExcerptBuilder.
	 */
	public function excerpt(string $markdown): string
	{
		return $this->fit(
			DocumentExcerptBuilder::forTemplateCard()->build($markdown),
			TemplateTable::MAX_EXCERPT_LENGTH,
		);
	}

	/**
	 * Headings of the markdown as plain text, joined by « · » and cut to the column. Headings inside
	 * fenced code are code, not headings.
	 */
	public function describe(string $markdown): string
	{
		$headings = [];
		$fence = null;
		foreach (preg_split('/\R/u', $markdown) ?: [] as $line)
		{
			if (preg_match('/^ {0,3}(`{3,}|~{3,})/u', $line, $match))
			{
				$marker = $match[1][0];
				if ($fence === null)
				{
					$fence = $marker;
				}
				elseif ($fence === $marker)
				{
					$fence = null;
				}

				continue;
			}

			if ($fence !== null || !preg_match('/^ {0,3}#{1,6}[ \t]+(.+?)(?:[ \t]+#+)?[ \t]*$/u', $line, $match))
			{
				continue;
			}

			$text = trim((string)preg_replace('/\s+/u', ' ', $this->stripper->strip($match[1])));
			if ($text !== '')
			{
				$headings[] = $text;
			}
		}

		return $this->fit(implode(self::DESCRIPTION_SEPARATOR, $headings), TemplateTable::MAX_DESCRIPTION_LENGTH);
	}

	/**
	 * The column is counted in stored characters, and a 4-byte character is stored as a ten-character
	 * emoji code, so the cut is measured in that form.
	 */
	private function fit(string $text, int $budget): string
	{
		$kept = '';
		foreach (mb_str_split($text) as $char)
		{
			$budget -= strlen($char) === 4 ? 10 : 1;
			if ($budget < 0)
			{
				return (string)preg_replace('/[ ·]+$/u', '', $kept);
			}

			$kept .= $char;
		}

		return $kept;
	}
}
