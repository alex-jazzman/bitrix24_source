<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\ArticleImport;

use Bitrix\Note\Internal\Repository\DocumentFileLinkRepository;
use Bitrix\Note\Internal\Service\ArticleImport\Docx\DocxToHtml;
use Bitrix\Note\Internal\Service\ArticleImport\Docx\SafeZipReader;
use Bitrix\Note\Internal\Service\Import\Transformer\Landing\HtmlImportLimitException;
use Bitrix\Note\Internal\Service\Import\Transformer\Landing\HtmlToMarkdown;

/**
 * Turns a file uploaded into an article into the markdown of that article. The pictures of the file are
 * saved as files of the article on the way, and the markdown refers to them by tokens.
 *
 * The size of the result is checked before any picture is saved: a refused file leaves nothing behind. A file is read
 * by the deadline of its format, and its markdown may not grow past twice the largest article on the way: a file
 * that makes more could never be one. Both deadlines count from the start of the conversion: the file is read by
 * the one of its format, the pictures are saved by {@see DEADLINE_SECONDS}, and those left by then are skipped.
 */
final class ArticleFileConverter
{
	public const MAX_HTML_BYTES = 5 * 1024 * 1024;
	public const MAX_DOCX_BYTES = 20 * 1024 * 1024;
	public const DOCX_DEADLINE_SECONDS = 30;
	public const HTML_DEADLINE_SECONDS = 30;
	/** The whole conversion, its pictures included: well within the minute a proxy waits for an answer. */
	public const DEADLINE_SECONDS = 45;
	/**
	 * Nodes of the markup handed to libxml ({@see MarkupNodes}), counted from above: a real page gets twice its DOM
	 * counted, so a page about as dense as a wiki article passes up to 4 MB. The DOM of this many takes up to 80 MB,
	 * so a page of tiny tags, of texts between them or of piled up attributes is refused unparsed.
	 */
	public const MAX_HTML_NODES = 400000;

	private const HTML_EXTENSIONS = ['html', 'htm'];
	private const DOCX_EXTENSION = 'docx';
	private const DOCX_DOCUMENT_PART = 'word/document.xml';

	private readonly ArticleImageSaver $saver;
	private readonly DocumentFileLinkRepository $links;

	public function __construct(
		?ArticleImageSaver $saver = null,
		?DocumentFileLinkRepository $links = null,
		private readonly int $maxHtmlNodes = self::MAX_HTML_NODES,
	)
	{
		$this->saver = $saver ?? new ArticleImageSaver();
		$this->links = $links ?? new DocumentFileLinkRepository();
	}

	/**
	 * @param int $maxMarkdownBytes The largest article the result may be; the caller knows the limits of a document.
	 * @return array{markdown: string, skippedImages: int}
	 * @throws ArticleImportException
	 */
	public function convert(int $documentId, int $userId, string $path, string $fileName, int $maxMarkdownBytes): array
	{
		$startedAt = time();
		$extension = strtolower(pathinfo($fileName, PATHINFO_EXTENSION));
		if (in_array($extension, self::HTML_EXTENSIONS, true))
		{
			return $this->convertHtml($documentId, $userId, $path, $maxMarkdownBytes, $startedAt);
		}
		if ($extension === self::DOCX_EXTENSION)
		{
			return $this->convertDocx($documentId, $userId, $path, $maxMarkdownBytes, $startedAt);
		}

		throw new ArticleImportException(ArticleImportException::UNSUPPORTED, 'Unsupported file: ' . $extension);
	}

	/**
	 * The size a file of this name may be, by its format; null of a format that is not read.
	 */
	public static function maxFileBytes(string $fileName): ?int
	{
		$extension = strtolower(pathinfo($fileName, PATHINFO_EXTENSION));

		return match (true)
		{
			in_array($extension, self::HTML_EXTENSIONS, true) => self::MAX_HTML_BYTES,
			$extension === self::DOCX_EXTENSION => self::MAX_DOCX_BYTES,
			default => null,
		};
	}

	/**
	 * @return array{markdown: string, skippedImages: int}
	 */
	private function convertHtml(
		int $documentId,
		int $userId,
		string $path,
		int $maxMarkdownBytes,
		int $startedAt,
	): array
	{
		$this->assertFileSize($path, self::MAX_HTML_BYTES);
		if (!extension_loaded('dom'))
		{
			throw new ArticleImportException(ArticleImportException::UNAVAILABLE, 'The dom extension is missing');
		}

		$bytes = file_get_contents($path);
		if ($bytes === false)
		{
			throw new ArticleImportException(ArticleImportException::DAMAGED, 'The uploaded file cannot be read');
		}

		$deadline = $startedAt + self::HTML_DEADLINE_SECONDS;
		$html = HtmlCharset::toUtf8($bytes);
		unset($bytes);

		$collector = new ImportImageCollector();
		$markdown = $this->toMarkdown(
			fn(HtmlToMarkdown $converter): string => $converter->convertPage($html, $collector),
			$collector,
			$deadline,
			$maxMarkdownBytes,
		);
		unset($html);

		return $this->saveImages($documentId, $userId, $markdown, $collector, $maxMarkdownBytes, $startedAt);
	}

	/**
	 * The body of the document is read into HTML and goes the way of an HTML file from there, but as content and
	 * not as a page: there is no site around it to cut away. Only the pictures inside the file are taken - a
	 * picture it links to on the internet is not downloaded.
	 *
	 * @return array{markdown: string, skippedImages: int}
	 */
	private function convertDocx(
		int $documentId,
		int $userId,
		string $path,
		int $maxMarkdownBytes,
		int $startedAt,
	): array
	{
		$this->assertFileSize($path, self::MAX_DOCX_BYTES);
		if (!extension_loaded('dom') || !function_exists('gzinflate'))
		{
			throw new ArticleImportException(
				ArticleImportException::UNAVAILABLE,
				'The dom or zlib extension is missing',
			);
		}

		$zip = SafeZipReader::open($path);
		if (!$zip->has(self::DOCX_DOCUMENT_PART))
		{
			throw new ArticleImportException(ArticleImportException::DAMAGED, 'Not a Word document');
		}

		$deadline = $startedAt + self::DOCX_DEADLINE_SECONDS;
		$docx = new DocxToHtml($zip, $deadline);
		// The cells a merged cell covers are written out: the HTML may have more tags than the document.
		$html = $docx->convert();
		$collector = new ImportImageCollector(
			$docx->mediaBytes(...),
			false,
			ImportImageCollector::MAX_IMAGES,
			ImportImageCollector::MAX_IMAGE_BYTES,
			$docx->mediaSize(...),
		);
		$markdown = $this->toMarkdown(
			fn(HtmlToMarkdown $converter): string => $converter->convert($html),
			$collector,
			$deadline,
			$maxMarkdownBytes,
		);
		unset($html);

		return $this->saveImages($documentId, $userId, $markdown, $collector, $maxMarkdownBytes, $startedAt);
	}

	/**
	 * @param \Closure(HtmlToMarkdown): string $convert
	 * @throws ArticleImportException
	 */
	private function toMarkdown(
		\Closure $convert,
		?ImportImageCollector $collector,
		int $deadline,
		int $maxMarkdownBytes,
	): string
	{
		try
		{
			return trim($convert(new HtmlToMarkdown(
				$collector,
				$deadline,
				2 * $maxMarkdownBytes,
				fn(string $markup) => MarkupNodes::html($markup, $this->maxHtmlNodes),
			)));
		}
		catch (HtmlImportLimitException $exception)
		{
			throw new ArticleImportException(
				match ($exception->getLimit())
				{
					HtmlImportLimitException::SIZE => ArticleImportException::RESULT_TOO_LARGE,
					HtmlImportLimitException::DEPTH, HtmlImportLimitException::PATTERN => ArticleImportException::DAMAGED,
					default => ArticleImportException::TOO_LARGE,
				},
				$exception->getMessage(),
			);
		}
	}

	/**
	 * @return array{markdown: string, skippedImages: int}
	 */
	private function saveImages(
		int $documentId,
		int $userId,
		string $markdown,
		ImportImageCollector $collector,
		int $maxMarkdownBytes,
		int $startedAt,
	): array
	{
		$this->assertResult($markdown, $maxMarkdownBytes);

		$saved = $this->saver->save(
			$documentId,
			$userId,
			$collector->images(),
			(float)($startedAt + self::DEADLINE_SECONDS),
		);
		$transformer = new ArticleImportMdTransformer();
		$markdown = $transformer->transform($markdown, $documentId, $saved['map'])->markdown;
		$markdown = trim($transformer->unwrapUnresolvedAttachments($markdown));

		try
		{
			$this->assertResult($markdown, $maxMarkdownBytes);
		}
		catch (ArticleImportException $exception)
		{
			$this->dropSaved($documentId, $saved['map']);

			throw $exception;
		}

		return ['markdown' => $markdown, 'skippedImages' => $collector->skipped() + $saved['skipped']];
	}

	private function assertFileSize(string $path, int $maxBytes): void
	{
		$size = is_file($path) ? filesize($path) : false;
		if ($size === false)
		{
			throw new ArticleImportException(ArticleImportException::DAMAGED, 'The uploaded file cannot be read');
		}
		if ($size > $maxBytes)
		{
			throw new ArticleImportException(ArticleImportException::TOO_LARGE);
		}
	}

	private function assertResult(string $markdown, int $maxMarkdownBytes): void
	{
		if ($markdown === '')
		{
			throw new ArticleImportException(ArticleImportException::EMPTY);
		}
		if (strlen($markdown) > $maxMarkdownBytes)
		{
			throw new ArticleImportException(ArticleImportException::RESULT_TOO_LARGE);
		}
	}

	/**
	 * @param array<array-key, array{fileId: int}> $map
	 */
	private function dropSaved(int $documentId, array $map): void
	{
		foreach ($map as $file)
		{
			$this->links->unlink($documentId, $file['fileId']);
			\CFile::Delete($file['fileId']);
		}
	}
}
