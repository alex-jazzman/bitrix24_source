<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\File;

use Bitrix\Main\Engine\Response\BFile;
use Bitrix\Main\Engine\Response\ResizedImage;

/**
 * One reduced copy of a large picture, built lazily into resize_cache the way im does it: no row in
 * b_file, removed together with the original by CFile::Delete.
 */
final class ImagePreviewService
{
	public const MAX_SIDE = 2000;
	// A picture on a small page of a text (the card of a template, the preview of the search window) is
	// at most a few hundred pixels wide; this side keeps it sharp on a dense screen.
	public const THUMBNAIL_SIDE = 640;

	// Above this side the resize may exhaust the memory and leave the original in resize_cache as the
	// copy, so the original is served as is - the threshold Disk treats such a picture as a file by.
	public const MAX_SOURCE_SIDE = 7000;

	// The heaviest original a small page is given in place of a copy it cannot get.
	public const THUMBNAIL_MAX_BYTES = 1048576;

	// A file of the module never changes under its id, so the browser may keep it for a day and
	// revalidate by ETag afterwards.
	public const CACHE_TIME = 86400;

	// A copy keeps only the first frame.
	private const ANIMATED_EXTENSIONS = ['gif', 'webp'];

	/**
	 * Decided by the row of b_file as it is, EXIF is not read: the largest side does not depend on
	 * the orientation anyway.
	 *
	 * @param array<string, mixed> $fileData
	 */
	public function needsPreview(array $fileData): bool
	{
		return $this->isLargerThan($fileData, self::MAX_SIDE);
	}

	/**
	 * @param array<string, mixed> $fileData
	 */
	public function needsThumbnail(array $fileData): bool
	{
		return $this->isLargerThan($fileData, self::THUMBNAIL_SIDE);
	}

	/**
	 * @param array<string, mixed> $fileData
	 */
	private function isLargerThan(array $fileData, int $maxSide): bool
	{
		$name = (string)($fileData['ORIGINAL_NAME'] ?? '');
		if ($name === '')
		{
			$name = (string)($fileData['FILE_NAME'] ?? '');
		}

		if (!\CFile::IsImage($name, (string)($fileData['CONTENT_TYPE'] ?? '')))
		{
			return false;
		}

		if (in_array(mb_strtolower(GetFileExtension($name)), self::ANIMATED_EXTENSIONS, true))
		{
			return false;
		}

		$side = max((int)($fileData['WIDTH'] ?? 0), (int)($fileData['HEIGHT'] ?? 0));

		return $side > $maxSide && $side <= self::MAX_SOURCE_SIDE;
	}

	/**
	 * @param array<string, mixed> $fileData
	 */
	public function createResponse(array $fileData, bool $inline): BFile
	{
		return $this->respond($fileData, $inline, $this->needsPreview($fileData) ? self::MAX_SIDE : 0);
	}

	/**
	 * The small copy for a small page; a picture no larger than it or animated is served as
	 * {@see createResponse()} serves it. A file that cannot be reduced and would be heavy for a small page,
	 * larger than {@see THUMBNAIL_MAX_BYTES} or than {@see MAX_SOURCE_SIDE}, is not served: the page keeps the
	 * plate in its place.
	 *
	 * @param array<string, mixed> $fileData
	 */
	public function createThumbnailResponse(array $fileData, bool $inline): ?BFile
	{
		if (!$this->needsThumbnail($fileData))
		{
			$side = max((int)($fileData['WIDTH'] ?? 0), (int)($fileData['HEIGHT'] ?? 0));
			if ((int)($fileData['FILE_SIZE'] ?? 0) > self::THUMBNAIL_MAX_BYTES || $side > self::MAX_SOURCE_SIDE)
			{
				return null;
			}

			return $this->createResponse($fileData, $inline);
		}

		$response = $this->respond($fileData, $inline, self::THUMBNAIL_SIDE);
		// The core gives the original itself in place of a copy it could not write: its weight is checked as
		// that of a picture it cannot reduce. The copy is kept for the request, the response does not build it again.
		$copy = \CFile::ResizeImageGet(
			$fileData,
			['width' => self::THUMBNAIL_SIDE, 'height' => self::THUMBNAIL_SIDE],
			BX_RESIZE_IMAGE_PROPORTIONAL,
			true,
			$response instanceof ResizedImage ? $response->getFilters() : false,
			true,
		);
		// A cloud gives the address of its copy without a weight: an unknown weight is not served either.
		$size = is_array($copy) ? (int)($copy['size'] ?? 0) : 0;
		if ($size <= 0 || $size > self::THUMBNAIL_MAX_BYTES)
		{
			return null;
		}

		return $response;
	}

	/**
	 * @param array<string, mixed> $fileData
	 */
	private function respond(array $fileData, bool $inline, int $side): BFile
	{
		$response = $side > 0
			? ResizedImage::createByImageData($fileData, $side, $side)->setResizeType(BX_RESIZE_IMAGE_PROPORTIONAL)
			: BFile::createByFileData($fileData)
		;

		$response->showInline($inline);
		$response->setCacheTime(self::CACHE_TIME);

		return $response;
	}
}
