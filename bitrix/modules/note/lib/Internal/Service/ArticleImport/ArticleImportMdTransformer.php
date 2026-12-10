<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\ArticleImport;

use Bitrix\Note\Internal\Service\Import\Transformer\ImportMdTransformer;

/**
 * Turns the picture markers of a file imported into an article ({@see ImportImageCollector}) into the asset
 * tokens of the files they were saved as.
 */
final class ArticleImportMdTransformer extends ImportMdTransformer
{
	protected function getPattern(): string
	{
		return '/(?P<linkPart>!?\[[^\]\n]*\])\((?P<url>'
			. preg_quote(ImportImageCollector::MARKER_SCHEME, '/')
			. '(?P<attachmentId>\d+))\)/';
	}

	/** A picture that was not saved leaves nothing behind: its marker means nothing to the reader. */
	public function unwrapUnresolvedAttachments(string $markdown): string
	{
		if ($markdown === '')
		{
			return $markdown;
		}

		$pattern = '/[ \t]*' . substr($this->getPattern(), 1);

		return preg_replace($pattern, '', $markdown) ?? $markdown;
	}
}
