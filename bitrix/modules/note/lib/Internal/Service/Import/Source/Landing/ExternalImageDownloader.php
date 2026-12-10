<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Import\Source\Landing;

use Bitrix\Main\IO\File;
use Bitrix\Main\Web\HttpClient;
use Bitrix\Main\Web\Uri;
use Bitrix\Note\Internal\Service\Import\ImportLogger;
use Bitrix\Note\Internal\Service\Import\Source\LandingSource;
use Bitrix\Note\Internal\Service\Import\Source\SourceResult;
use Bitrix\Note\Internal\Settings;

/**
 * Downloads an external image of a landing page - one a page shows by its address rather than as a file
 * of the portal - by the `landing-ext://` placeholder it was converted into
 * ({@see LandingSource::externalAttachmentUrl}).
 */
final class ExternalImageDownloader
{
	private const EXTERNAL_IMAGE_MAX_BYTES = 15 * 1024 * 1024;
	private const EXTERNAL_RETRY_AFTER_DEFAULT = 5;
	private const EXTERNAL_RETRY_AFTER_MAX = 60;

	/**
	 * Fetches an external image over HTTP into a Bitrix tmp file, mirroring OutlineSource's
	 * download contract: on success returns tmpPath/fileName/contentType/size for
	 * ImportFileService::persistAttachment (the DownloadAttachmentsStep "!inLanding" branch).
	 * Only image/* responses within the size cap are accepted; anything else fails so the
	 * original markdown link is preserved rather than turned into a broken attachment.
	 */
	public function downloadExternalImage(string $token): SourceResult
	{
		$url = LandingSource::decodeExternalAttachmentUrl($token);
		if ($url === null)
		{
			return new SourceResult(false, error: 'Invalid external image url');
		}

		$tmpPath = \CFile::GetTempName('', 'note_ext_' . bin2hex(random_bytes(8)) . '.bin');
		$tmpFile = new File($tmpPath);
		$client = $this->createExternalHttpClient();

		try
		{
			$client->download($url, $tmpPath);
			$status = $client->getStatus();

			if ($status === 429)
			{
				$this->deleteTmp($tmpFile);

				return new SourceResult(false, ['retryAfter' => $this->parseRetryAfter($client)]);
			}

			if ($status !== 200 || !$tmpFile->isExists())
			{
				$this->deleteTmp($tmpFile);

				return new SourceResult(false, error: 'External image download failed');
			}

			$size = $tmpFile->getSize();
			if ($size <= 0 || $size > self::EXTERNAL_IMAGE_MAX_BYTES)
			{
				$this->deleteTmp($tmpFile);

				return new SourceResult(false, error: 'External image size out of range');
			}

			$rawContentType = $client->getHeaders()->get('Content-Type') ?? '';
			$contentType = trim(explode(';', (string)$rawContentType)[0]);
			$normalizedType = mb_strtolower($contentType);
			// SVG is an image/* type but can carry inline <script>; persisting one fetched from an
			// arbitrary host would be a stored-XSS vector, so reject it outright. Anything that is
			// not image/* (HTML error page, tracking pixel served as text, ...) is dropped too, so
			// the original markdown link is kept instead of persisting junk.
			if (!str_starts_with($normalizedType, 'image/') || $normalizedType === 'image/svg+xml')
			{
				$this->deleteTmp($tmpFile);

				return new SourceResult(false, error: 'External resource is not a supported image');
			}

			return new SourceResult(true, [
				'tmpPath' => $tmpPath,
				'fileName' => $this->externalImageFileName($url, $contentType),
				'contentType' => $contentType,
				'size' => $size,
			]);
		}
		catch (\Throwable $e)
		{
			$this->deleteTmp($tmpFile);
			ImportLogger::logError('downloadExternalImage failed for ' . self::sanitizeUrlForLog($url) . ': ' . $e->getMessage());

			return new SourceResult(false, error: 'External image download error');
		}
	}

	private function createExternalHttpClient(): HttpClient
	{
		$client = new HttpClient([
			'socketTimeout' => 15,
			'streamTimeout' => 60,
			'redirect' => true,
			'redirectMax' => 5,
			// Hard cap on bytes streamed to disk: both handlers abort mid-download once this is
			// exceeded (Curl\Handler write callback / Socket\Handler throws), so a hostile host
			// cannot fill the tmp partition before the post-download size check runs.
			'bodyLengthMax' => self::EXTERNAL_IMAGE_MAX_BYTES,
		]);

		if (Settings::isDevMode())
		{
			// Dev/local install: relax TLS + SSRF guard so self-signed / private-IP hosts work.
			$client->disableSslVerification();
		}
		else
		{
			// SSRF guard: block private/reserved IPs (re-checked on each redirect).
			$client->setPrivateIp(false);
		}

		return $client;
	}

	private function externalImageFileName(string $url, string $contentType): string
	{
		$path = (new Uri($url))->getPath();
		$name = $path !== '' ? basename($path) : '';
		if ($name === '' || !str_contains($name, '.'))
		{
			// image/svg+xml is intentionally absent - SVG is rejected before this point.
			$ext = match (mb_strtolower($contentType)) {
				'image/jpeg' => 'jpg',
				'image/png' => 'png',
				'image/gif' => 'gif',
				'image/webp' => 'webp',
				'image/bmp' => 'bmp',
				default => 'img',
			};
			$name = 'image-' . substr(md5($url), 0, 8) . '.' . $ext;
		}

		return $name;
	}

	/**
	 * Reads a sane retry delay (seconds) from a 429 `Retry-After` header. A non-numeric value
	 * (HTTP-date form) or a missing header falls back to the default; the result is clamped so a
	 * hostile or misconfigured server cannot stall the import with an arbitrarily large delay.
	 */
	private function parseRetryAfter(HttpClient $client): int
	{
		$raw = trim((string)($client->getHeaders()->get('Retry-After') ?? ''));
		$seconds = self::isDigits($raw) ? (int)$raw : self::EXTERNAL_RETRY_AFTER_DEFAULT;

		return max(1, min($seconds, self::EXTERNAL_RETRY_AFTER_MAX));
	}

	/**
	 * Host + path only - keeps query strings (which may carry signed access tokens) out of logs.
	 */
	private static function sanitizeUrlForLog(string $url): string
	{
		$uri = new Uri($url);
		$host = $uri->getHost();

		return $host !== '' ? $host . $uri->getPath() : '[relative url]';
	}

	private function deleteTmp(File $tmpFile): void
	{
		if ($tmpFile->isExists())
		{
			$tmpFile->delete();
		}
	}

	/**
	 * `ctype_digit()` equivalent: PHP on the cloud infrastructure is built without the `ctype`
	 * extension, so any call to it is a fatal error there. The `D` modifier keeps the semantics
	 * exactly - a trailing newline does not pass - and an empty string stays false.
	 */
	private static function isDigits(string $value): bool
	{
		return preg_match('/^[0-9]+$/D', $value) === 1;
	}
}
