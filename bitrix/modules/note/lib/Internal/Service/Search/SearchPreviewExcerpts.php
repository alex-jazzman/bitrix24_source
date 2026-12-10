<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Search;

use Bitrix\Note\Internal\Repository\DocumentRepository;
use Bitrix\Note\Internal\Service\Document\DocumentExcerptBuilder;
use Bitrix\Note\Internal\Service\NoteFileUrlService;

/**
 * The opening blocks the search window previews a document with.
 */
final class SearchPreviewExcerpts
{
	// Stored characters of the markdown read for the opening blocks of the preview: room for its blocks
	// with the markup of links and pictures around them.
	private const EXCERPT_SOURCE_LENGTH = 8000;

	public function __construct(
		private readonly DocumentRepository $documentRepository = new DocumentRepository(),
	) {}

	/**
	 * The opening blocks of each document of the page, in the format of DocumentExcerptBuilder: one read of
	 * the beginnings of their markdown for the whole page. The preview shows one picture, the first one of
	 * the module among the blocks, by the address of its small copy; that address checks the access of the
	 * reader itself when the picture is loaded.
	 *
	 * @param int[] $documentIds
	 * @return array<int, array{excerpt: string, imageUrls: array<int, string>}>
	 */
	public function build(array $documentIds): array
	{
		$builder = DocumentExcerptBuilder::forSearchPreview();
		$heads = $this->documentRepository->getMarkdownHeads($documentIds, self::EXCERPT_SOURCE_LENGTH);
		$out = [];
		foreach ($heads as $id => $markdown)
		{
			$excerpt = $builder->build($markdown);
			$fileId = preg_match('/^image (\d+)$/mu', $excerpt, $match) ? (int)$match[1] : 0;
			$out[$id] = [
				'excerpt' => $excerpt,
				'imageUrls' => $fileId > 0
					? [$fileId => NoteFileUrlService::createShowUrl($fileId, preview: true, thumbnail: true)]
					: [],
			];
		}

		return $out;
	}
}
