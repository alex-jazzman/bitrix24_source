<?php

declare(strict_types=1);

namespace Bitrix\Note\Infrastructure\Controller;

use Bitrix\Main\Application;
use Bitrix\Main\Command\AbstractCommand;
use Bitrix\Main\Command\Exception\CommandException;
use Bitrix\Main\Config\Ini;
use Bitrix\Main\Engine\ActionFilter\CloseSession;
use Bitrix\Main\Engine\ActionFilter\HttpMethod;
use Bitrix\Main\Engine\Controller;
use Bitrix\Main\Engine\Response\BFile;
use Bitrix\Main\Error;
use Bitrix\Main\Localization\Loc;
use Bitrix\Note\Internal\Access\Service\DocumentAccessService;
use Bitrix\Note\Internal\Configuration;
use Bitrix\Note\Internal\Integration\Disk\DiskGateway;
use Bitrix\Note\Internal\Repository\DocumentRepository;
use Bitrix\Note\Infrastructure\Controller\ActionFilter\RemoteImageImportRateLimiter;
use Bitrix\Note\Internal\Service\ArticleImport\ArticleFileConverter;
use Bitrix\Note\Internal\Service\ArticleImport\ArticleImageSaver;
use Bitrix\Note\Internal\Service\ArticleImport\ArticleImportException;
use Bitrix\Note\Public\Command\ArticleImport\ConvertArticleFileCommand;

/**
 * Import of a file into an article: the server reads what the browser cannot (HTML, DOCX) and hands back
 * the markdown, with the pictures of the file already saved as files of the article.
 */
class ArticleImportController extends Controller
{
	private const ERROR_CODES = [
		ArticleImportException::UNSUPPORTED => ErrorCodeDictionary::ARTICLE_IMPORT_UNSUPPORTED,
		ArticleImportException::TOO_LARGE => ErrorCodeDictionary::ARTICLE_IMPORT_TOO_LARGE,
		ArticleImportException::RESULT_TOO_LARGE => ErrorCodeDictionary::ARTICLE_IMPORT_RESULT_TOO_LARGE,
		ArticleImportException::DAMAGED => ErrorCodeDictionary::ARTICLE_IMPORT_DAMAGED,
		ArticleImportException::PASSWORD => ErrorCodeDictionary::ARTICLE_IMPORT_PASSWORD,
		ArticleImportException::EMPTY => ErrorCodeDictionary::ARTICLE_IMPORT_EMPTY,
		ArticleImportException::BUSY => ErrorCodeDictionary::ARTICLE_IMPORT_BUSY,
		ArticleImportException::UNAVAILABLE => ErrorCodeDictionary::ARTICLE_IMPORT_UNAVAILABLE,
		ArticleImportException::FAILED => ErrorCodeDictionary::ARTICLE_IMPORT_FAILED,
	];

	/**
	 * Formats of a Disk file the browser reads itself, by extension, with the limits of the import table of the
	 * client (`note.core` article-import-formats); HTML and DOCX are read here and keep the limits of the converter.
	 */
	public const DISK_BROWSER_FORMAT_MAX_BYTES = [
		'md' => 1_048_576,
		'txt' => 1_048_576,
		'csv' => 1_048_576,
		'pdf' => 20 * 1_048_576,
	];

	protected function getDefaultPreFilters(): array
	{
		return array_merge(
			parent::getDefaultPreFilters(),
			[
				new ActionFilter\NoteAccess(),
			],
		);
	}

	public function configureActions(): array
	{
		return [
			'convert' => [
				'+prefilters' => [
					new HttpMethod([HttpMethod::METHOD_POST]),
					new CloseSession(),
					new ActionFilter\ArticleImportRateLimiter(),
				],
			],
			'getDiskPickerConfig' => [
				'+prefilters' => [
					new HttpMethod([HttpMethod::METHOD_POST]),
				],
			],
			// The quota is spent inside the action, and only by the formats converted here.
			'importDiskFile' => [
				'+prefilters' => [
					new HttpMethod([HttpMethod::METHOD_POST]),
					new CloseSession(),
				],
			],
		];
	}

	/**
	 * A request past `post_max_size` comes with no fields at all, the id of the document included: it is told as too
	 * large before anything else, which needs neither.
	 *
	 * @return array{markdown: string, skippedImages: int}|null
	 */
	public function convertAction(int $documentId = 0): ?array
	{
		$file = $this->getRequest()->getFile('file');
		if (!is_array($file) && $this->isPostTooLarge())
		{
			$this->addImportError(ArticleImportException::TOO_LARGE);

			return null;
		}

		// The right is checked before the file is looked at: a refused request downloads and saves nothing.
		if (!$this->assertEditable($documentId))
		{
			return null;
		}

		$uploadError = $this->uploadError($file);
		if ($uploadError !== null)
		{
			$this->addImportError($uploadError, (string)($file['name'] ?? ''));

			return null;
		}

		return $this->convertLocalFile($documentId, (string)$file['tmp_name'], (string)($file['name'] ?? ''));
	}

	/**
	 * Turns a file lying on the server into markdown for the article, its pictures saved as files of the article.
	 *
	 * @return array{markdown: string, skippedImages: int}|null
	 */
	private function convertLocalFile(int $documentId, string $path, string $fileName): ?array
	{
		try
		{
			$result = $this->createCommand(
				$documentId,
				(int)$this->getCurrentUser()?->getId(),
				$path,
				$fileName,
			)->run();
		}
		catch (CommandException $exception)
		{
			Application::getInstance()->getExceptionHandler()->writeToLog($exception->getPrevious() ?? $exception);
			$this->addImportError(ArticleImportException::FAILED);

			return null;
		}

		if (!$result->isSuccess())
		{
			$this->addImportError((string)$result->getError()?->getCode(), $fileName);

			return null;
		}

		$data = $result->getData();

		return [
			'markdown' => (string)$data['markdown'],
			'skippedImages' => (int)$data['skippedImages'],
		];
	}

	/**
	 * Signed config of the Disk picker for exactly one file: the import takes one file at a time.
	 *
	 * @return array{signedConfig: array<string, mixed>}|null
	 */
	public function getDiskPickerConfigAction(int $documentId = 0): ?array
	{
		if (!$this->assertDiskImportAllowed($documentId))
		{
			return null;
		}

		$signedConfig = (new DiskGateway())->buildPickerConfig(
			(int)$this->getCurrentUser()?->getId(),
			1,
			single: true,
		);
		if ($signedConfig === null)
		{
			$this->addImportError(ArticleImportException::FAILED);

			return null;
		}

		return ['signedConfig' => $signedConfig];
	}

	/**
	 * Import of a file picked on Disk. What the server reads (HTML, DOCX) comes back as markdown, the same as from
	 * `convert`, and spends the same quota; any other format the browser reads itself, so the file is handed back as
	 * it is and the quota is not touched. The file does not become an attachment of the article.
	 *
	 * @return array{markdown: string, skippedImages: int}|BFile|null
	 */
	public function importDiskFileAction(int $documentId = 0, int $objectId = 0): array|BFile|null
	{
		if (!$this->assertDiskImportAllowed($documentId))
		{
			return null;
		}

		$userId = (int)$this->getCurrentUser()?->getId();
		$file = (new DiskGateway())->findImportFile($userId, $objectId);
		if ($file === null)
		{
			$this->addError(new Error(
				(string)Loc::getMessage(ErrorCodeDictionary::ARTICLE_IMPORT_DISK_ACCESS_DENIED),
				ErrorCodeDictionary::ARTICLE_IMPORT_DISK_ACCESS_DENIED,
			));

			return null;
		}

		$extension = strtolower(pathinfo($file->name, PATHINFO_EXTENSION));
		$serverMaxBytes = ArticleFileConverter::maxFileBytes($file->name);
		$maxBytes = $serverMaxBytes ?? self::DISK_BROWSER_FORMAT_MAX_BYTES[$extension] ?? null;
		if ($maxBytes === null)
		{
			$this->addImportError(ArticleImportException::UNSUPPORTED);

			return null;
		}

		// The size Disk keeps can lag behind the version its file id already points to; the b_file record is the
		// one whose bytes go out, so the limit is checked against it and the same record is handed back.
		$bytes = \CFile::GetFileArray($file->fileId);
		if (!$bytes)
		{
			$this->addImportError(ArticleImportException::DAMAGED);

			return null;
		}
		if ((int)$bytes['FILE_SIZE'] > $maxBytes)
		{
			$this->addImportError(ArticleImportException::TOO_LARGE, maxBytes: $maxBytes);

			return null;
		}

		if ($serverMaxBytes === null)
		{
			return BFile::createByFileData($bytes, $file->name);
		}

		$limiter = new ActionFilter\ArticleImportRateLimiter();
		if (!$limiter->consume($userId))
		{
			$this->addError($limiter->refuse());

			return null;
		}

		$path = \CFile::MakeFileArray((int)$bytes['ID'])['tmp_name'] ?? null;
		if (!is_string($path) || !is_readable($path))
		{
			$this->addImportError(ArticleImportException::DAMAGED);

			return null;
		}

		return $this->convertLocalFile($documentId, $path, $file->name);
	}

	protected function createCommand(
		int $documentId,
		int $userId,
		string $tmpPath,
		string $fileName,
	): AbstractCommand
	{
		return new ConvertArticleFileCommand($documentId, $userId, $tmpPath, $fileName, $this->createConverter());
	}

	/**
	 * The pictures a file links to are downloads of pictures like any other: they count against the same limit.
	 */
	protected function createConverter(): ArticleFileConverter
	{
		$userId = (int)$this->getCurrentUser()?->getId();
		$limiter = new RemoteImageImportRateLimiter();

		return new ArticleFileConverter(
			new ArticleImageSaver(mayDownload: static fn(): bool => $limiter->consume($userId)),
		);
	}

	private function uploadError(mixed $file): ?string
	{
		if (!is_array($file))
		{
			return ArticleImportException::DAMAGED;
		}

		$error = (int)($file['error'] ?? UPLOAD_ERR_OK);
		if ($error === UPLOAD_ERR_INI_SIZE || $error === UPLOAD_ERR_FORM_SIZE)
		{
			return ArticleImportException::TOO_LARGE;
		}
		if ($error !== UPLOAD_ERR_OK || empty($file['tmp_name']))
		{
			return ArticleImportException::DAMAGED;
		}

		return null;
	}

	/**
	 * Whether the current user may edit the article; a refusal is put on the controller.
	 */
	private function assertEditable(int $documentId): bool
	{
		$document = $documentId > 0 ? (new DocumentRepository())->getById($documentId) : null;
		if (
			$document === null
			|| !DocumentAccessService::currentUserHasLevel(
				$documentId,
				(int)$document->getCollectionId(),
				DocumentAccessService::LEVEL_EDIT,
			)
		)
		{
			$this->addError(new Error(
				(string)Loc::getMessage('NOTE_ARTICLE_IMPORT_ACCESS_DENIED'),
				ErrorCodeDictionary::ACCESS_DENIED,
			));

			return false;
		}

		return true;
	}

	/**
	 * Files may be taken from Disk here, under the same switch as the editor's own Disk source, and into an article
	 * the current user may edit; a refusal is put on the controller.
	 */
	private function assertDiskImportAllowed(int $documentId): bool
	{
		if (!Configuration::isDiskAttachmentsEnabled())
		{
			$this->addImportError(ArticleImportException::UNAVAILABLE);

			return false;
		}

		return $this->assertEditable($documentId);
	}

	/**
	 * A file too large is told with the size the portal takes: `customData.maxBytes`.
	 */
	private function addImportError(string $importCode, string $fileName = '', ?int $maxBytes = null): void
	{
		$code = self::ERROR_CODES[$importCode] ?? ErrorCodeDictionary::ARTICLE_IMPORT_DAMAGED;
		$customData = $importCode === ArticleImportException::TOO_LARGE
			? ['maxBytes' => $maxBytes ?? $this->maxFileBytes($fileName)]
			: null;
		$this->addError(new Error((string)Loc::getMessage($code), $code, $customData));
	}

	/**
	 * The size a file may be here: the limit of its format, of all the formats when it has none, and the limits PHP
	 * puts on an upload. A limit of 0 is none.
	 */
	private function maxFileBytes(string $fileName): int
	{
		$limits = [
			ArticleFileConverter::maxFileBytes($fileName)
				?? max(ArticleFileConverter::MAX_HTML_BYTES, ArticleFileConverter::MAX_DOCX_BYTES),
			Ini::getInt('upload_max_filesize'),
			Ini::getInt('post_max_size'),
		];

		return min(array_filter($limits, static fn(int $limit): bool => $limit > 0));
	}

	private function isPostTooLarge(): bool
	{
		$maxPost = Ini::getInt('post_max_size');
		$length = (int)$this->getRequest()->getServer()->get('CONTENT_LENGTH');

		return $maxPost > 0 && $length > $maxPost;
	}
}
