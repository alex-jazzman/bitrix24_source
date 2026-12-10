<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\File;

use Bitrix\Main\Error;
use Bitrix\Main\Localization\Loc;
use Bitrix\Main\Result;
use Bitrix\Main\Web\HttpClient;
use Bitrix\Main\Web\MimeType;

final class RemoteImageImportService
{
	public const MAX_IMAGE_SIZE_BYTES = 25 * 1024 * 1024;

	private const CONNECTION_TIMEOUT_SECONDS = 5;
	private const STREAM_TIMEOUT_SECONDS = 5;
	private const TOTAL_TIMEOUT_SECONDS = 15;
	private const REDIRECT_MAX = 3;
	private const ERROR_CODE = 'REMOTE_IMAGE_IMPORT_FAILED';
	/**
	 * The custom data key of the error when no connection to the host was made
	 * ({@see RemoteImageHttpClient::CONNECTION_ERROR}): its other pictures would fail the same way.
	 */
	private const NO_CONNECTION = 'noConnection';

	public function __construct(
		private readonly ?HttpClient $httpClient = null,
		private readonly ?int $maxFileSize = null,
		private readonly ?\Closure $tempFileFactory = null,
	)
	{
	}

	/**
	 * @param int|null $timeoutSeconds A ceiling of its own for this download: the whole download then takes
	 * no longer than the smaller of it and the usual total, and neither the connection nor a stall of the
	 * stream waits longer than it. Without it the usual timeouts apply.
	 * @param bool $followRedirects Without it an answer of 3xx is a failure and its Location is never requested.
	 */
	public function import(string $url, ?int $timeoutSeconds = null, bool $followRedirects = true): Result
	{
		$result = new Result();
		if (preg_match('#^https?://#i', $url) !== 1)
		{
			return $result->addError($this->createError());
		}

		$maxFileSize = max(1, $this->maxFileSize ?? self::MAX_IMAGE_SIZE_BYTES);
		$tempPath = $this->tempFileFactory !== null
			? ($this->tempFileFactory)()
			: \CTempFile::GetFileName('clipboard-image');
		$ceiling = $timeoutSeconds === null ? null : max(1, $timeoutSeconds);
		$cap = static fn(int $seconds): int => $ceiling === null ? $seconds : min($seconds, $ceiling);
		$httpClient = ($this->httpClient ?? new RemoteImageHttpClient($cap(self::TOTAL_TIMEOUT_SECONDS)))
			->setPrivateIp(false)
			->setTimeout($cap(self::CONNECTION_TIMEOUT_SECONDS))
			->setStreamTimeout($cap(self::STREAM_TIMEOUT_SECONDS))
			->setRedirect($followRedirects, self::REDIRECT_MAX)
			->setBodyLengthMax($maxFileSize)
		;

		try
		{
			$downloaded = $httpClient->download($url, $tempPath);
		}
		catch (\Throwable)
		{
			$downloaded = false;
		}

		if (!$downloaded || $httpClient->getStatus() !== 200 || !is_file($tempPath))
		{
			$this->deleteTempFile($tempPath);
			$noConnection = isset($httpClient->getError()[RemoteImageHttpClient::CONNECTION_ERROR]);

			return $result->addError($this->createError($noConnection ? [self::NO_CONNECTION => true] : null));
		}

		$fileSize = (int)filesize($tempPath);
		$mimeType = MimeType::normalize((string)\CFile::GetContentType($tempPath, true));
		$extension = MimeType::getExtensionByMimeType($mimeType);
		if (
			$fileSize <= 0
			|| ($maxFileSize > 0 && $fileSize > $maxFileSize)
			|| !MimeType::isImage($mimeType)
			|| $mimeType === 'image/svg+xml'
			|| $extension === null
			|| $extension === 'svg'
		)
		{
			$this->deleteTempFile($tempPath);

			return $result->addError($this->createError());
		}

		$result->setData([
			'file' => [
				'name' => "clipboard-image.{$extension}",
				'size' => $fileSize,
				'type' => $mimeType,
				'tmp_name' => $tempPath,
			],
		]);

		return $result;
	}

	/** True when the import failed with no connection to the host made, see {@see NO_CONNECTION}. */
	public static function failedToConnect(Result $result): bool
	{
		foreach ($result->getErrors() as $error)
		{
			if (($error->getCustomData()[self::NO_CONNECTION] ?? false) === true)
			{
				return true;
			}
		}

		return false;
	}

	private function createError(?array $customData = null): Error
	{
		return new Error((string)Loc::getMessage('NOTE_REMOTE_IMAGE_IMPORT_FAILED'), self::ERROR_CODE, $customData);
	}

	private function deleteTempFile(string $tempPath): void
	{
		if (is_file($tempPath))
		{
			unlink($tempPath);
		}
	}
}
