<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\ArticleImport;

use Bitrix\Main\Result;
use Bitrix\Main\Web\MimeType;
use Bitrix\Note\Internal\Repository\DocumentFileLinkRepository;
use Bitrix\Note\Internal\Service\DocumentFileService;
use Bitrix\Note\Internal\Service\File\RemoteImageImportService;

/**
 * Saves the pictures collected from an imported file ({@see ImportImageCollector}) as files of the article,
 * the same way the editor saves an uploaded picture. A picture that cannot be saved is skipped and counted:
 * the text of the file is what the import is for, so a lost picture never fails it.
 *
 * External pictures are downloaded within one request, so their number and the time they may take together
 * are capped; each download is given what is left of that time and of the deadline of the request. A host no
 * connection was made to is not asked for its other pictures: each of them would only wait out the same timeout.
 * Only the ports of the web are asked, and every download counts against the limit of downloads of the user.
 *
 * The pictures of one import may take {@see MAX_TOTAL_BYTES} together, and a picture is saved only when its header
 * reads as one of no more than {@see MAX_PIXELS}: a few zipped bytes may unpack into megabytes of zeros behind a
 * header. What does not fit or comes after the deadline is skipped.
 */
final class ArticleImageSaver
{
	public const MAX_REMOTE = 20;
	public const REMOTE_BUDGET_SECONDS = 20;
	public const MIN_REMOTE_SECONDS = 2;
	public const MAX_TOTAL_BYTES = 30 * 1024 * 1024;
	/** About 8000 by 6000: more than a photo of a phone, far less than a bomb of pixels. */
	public const MAX_PIXELS = 50000000;
	public const MAX_SIDE = 20000;
	private const WEB_PORTS = [80, 443];

	private const ALLOWED_MIME_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'];
	private const FILE_DIRECTORY = 'note/editor';

	private readonly RemoteImageImportService $remote;
	private readonly DocumentFileLinkRepository $links;
	private readonly \Closure $now;
	private readonly \Closure $mayDownload;

	/**
	 * @param \Closure|null $mayDownload `fn(): bool`, asked before every download: false once the user is over the
	 *     limit of downloads of pictures. The limit lives at the controllers.
	 */
	public function __construct(
		?RemoteImageImportService $remote = null,
		?DocumentFileLinkRepository $links = null,
		?\Closure $now = null,
		?\Closure $mayDownload = null,
		private readonly int $maxTotalBytes = self::MAX_TOTAL_BYTES,
	)
	{
		$this->remote = $remote ?? new RemoteImageImportService();
		$this->links = $links ?? new DocumentFileLinkRepository();
		$this->now = $now ?? static fn(): float => microtime(true);
		$this->mayDownload = $mayDownload ?? static fn(): bool => true;
	}

	/**
	 * @param array<int, array{kind: 'inline'|'remote', bytes: ?string, url: ?string, name: string, load?: \Closure,
	 *     size?: int}> $images A picture with `load` is read only when its turn comes, so one picture at a time is
	 *     held; `size` is what the file declares it to be.
	 * @param float|null $deadline The time of {@see now} the pictures are to be saved by.
	 * @return array{map: array<string, array{fileId: int, name: string, size: int, mimeType: string}>, skipped: int}
	 */
	public function save(int $documentId, int $userId, array $images, ?float $deadline = null): array
	{
		$map = [];
		$skipped = 0;
		$remoteStarted = 0;
		$isDownloadAllowed = true;
		$savedBytes = 0;
		$startedAt = ($this->now)();
		$deadline ??= INF;
		// No connection was made to these hosts: their other pictures are not requested.
		/** @var array<string, true> $deadHosts */
		$deadHosts = [];

		foreach ($images as $number => $image)
		{
			$tempPath = null;
			try
			{
				$now = ($this->now)();
				if ($now >= $deadline || $savedBytes + (int)($image['size'] ?? 0) > $this->maxTotalBytes)
				{
					$skipped++;
					continue;
				}

				if ($image['kind'] === 'remote')
				{
					$url = (string)$image['url'];
					$host = self::hostOf($url);
					$remaining = min(self::REMOTE_BUDGET_SECONDS - ($now - $startedAt), $deadline - $now);
					if (
						isset($deadHosts[$host])
						|| !self::isWebPort($url)
						|| $remoteStarted >= self::MAX_REMOTE
						|| $remaining < self::MIN_REMOTE_SECONDS
					)
					{
						$skipped++;
						continue;
					}
					// Once over the limit, the rest is not asked for: each would only be refused again.
					$isDownloadAllowed = $isDownloadAllowed && ($this->mayDownload)();
					if (!$isDownloadAllowed)
					{
						$skipped++;
						continue;
					}

					$remoteStarted++;
					$download = $this->remote->import($url, (int)floor($remaining), false);
					if (RemoteImageImportService::failedToConnect($download))
					{
						$deadHosts[$host] = true;
					}
					$tempPath = $this->downloadedPath($download);
				}
				else
				{
					$tempPath = $this->writeTemp($this->inlineBytes($image));
				}

				$size = $tempPath === null ? 0 : (int)filesize($tempPath);
				$file = $size <= 0 || $savedBytes + $size > $this->maxTotalBytes
					? null
					: $this->saveFile($documentId, $userId, $tempPath, $image['name']);
				if ($file === null)
				{
					$skipped++;
					continue;
				}

				$savedBytes += $file['size'];
				$map[(string)$number] = $file;
			}
			catch (\Throwable)
			{
				$skipped++;
			}
			finally
			{
				if ($tempPath !== null && is_file($tempPath))
				{
					unlink($tempPath);
				}
			}
		}

		return ['map' => $map, 'skipped' => $skipped];
	}

	/**
	 * The file a download left. Only the address written in the page is requested ({@see save()} turns redirects
	 * off): an answer of 3xx leaves the picture behind.
	 */
	private function downloadedPath(Result $download): ?string
	{
		if (!$download->isSuccess())
		{
			return null;
		}

		return (string)($download->getData()['file']['tmp_name'] ?? '') ?: null;
	}

	/** The host of an address with its port, as a connection is made to it; lowercase, as names compare. */
	private static function hostOf(string $url): string
	{
		$host = strtolower((string)parse_url($url, PHP_URL_HOST));
		$port = parse_url($url, PHP_URL_PORT);

		return is_int($port) ? $host . ':' . $port : $host;
	}

	/** No port or a port of the web: a picture on any other port is a service of the host, not a page of it. */
	private static function isWebPort(string $url): bool
	{
		$port = parse_url($url, PHP_URL_PORT);

		return $port === null || in_array($port, self::WEB_PORTS, true);
	}

	/**
	 * @param array{bytes: ?string, load?: \Closure} $image
	 */
	private function inlineBytes(array $image): string
	{
		if ($image['bytes'] !== null || !isset($image['load']))
		{
			return (string)$image['bytes'];
		}

		return (string)($image['load'])();
	}

	private function writeTemp(string $bytes): ?string
	{
		if ($bytes === '')
		{
			return null;
		}

		$path = \CTempFile::GetFileName('note-article-import');
		\CheckDirPath($path);

		return file_put_contents($path, $bytes) === strlen($bytes) ? $path : null;
	}

	/**
	 * @return array{fileId: int, name: string, size: int, mimeType: string}|null
	 */
	private function saveFile(int $documentId, int $userId, string $tempPath, string $name): ?array
	{
		// The type is read from the bytes: a name or a declared type says nothing about what was sent.
		$mimeType = MimeType::normalize((string)\CFile::GetContentType($tempPath, true));
		$size = (int)filesize($tempPath);
		if ($size <= 0 || !in_array($mimeType, self::ALLOWED_MIME_TYPES, true) || !$this->isImage($tempPath, $mimeType))
		{
			return null;
		}

		$name = $this->fileName($name, $mimeType);
		$fileId = (int)\CFile::SaveFile([
			'name' => $name,
			'size' => $size,
			'type' => $mimeType,
			'tmp_name' => $tempPath,
			'MODULE_ID' => 'note',
		], self::FILE_DIRECTORY);
		if ($fileId <= 0)
		{
			return null;
		}

		if (
			(new DocumentFileService())->getValidatedNoteFile($fileId) === null
			|| !$this->links->link($documentId, $fileId, $userId)->isSuccess()
		)
		{
			\CFile::Delete($fileId);

			return null;
		}

		return ['fileId' => $fileId, 'name' => $name, 'size' => $size, 'mimeType' => $mimeType];
	}

	/**
	 * The header of the picture is read, of the type its first bytes name, and its size in pixels is sane. Only the
	 * header is read: nothing is unpacked.
	 */
	private function isImage(string $path, string $mimeType): bool
	{
		$info = @getimagesize($path);
		if (!is_array($info) || MimeType::normalize((string)($info['mime'] ?? '')) !== $mimeType)
		{
			return false;
		}

		[$width, $height] = [(int)$info[0], (int)$info[1]];

		return $width > 0
			&& $height > 0
			&& $width <= self::MAX_SIDE
			&& $height <= self::MAX_SIDE
			&& $width * $height <= self::MAX_PIXELS;
	}

	/** The name of the picture with the extension of what it really is. */
	private function fileName(string $name, string $mimeType): string
	{
		$extension = (string)MimeType::getExtensionByMimeType($mimeType);
		$base = (string)preg_replace('/\.[a-z0-9]{1,5}$/i', '', $name);

		return ($base === '' ? 'image' : $base) . '.' . $extension;
	}
}
