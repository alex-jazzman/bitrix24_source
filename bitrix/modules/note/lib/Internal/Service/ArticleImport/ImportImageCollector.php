<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\ArticleImport;

use Bitrix\Note\Internal\Service\Import\Transformer\Landing\HtmlImportPolicy;

/**
 * Collects the pictures of a file imported into an article and puts a numbered marker in their place. The
 * pictures are saved afterwards ({@see ArticleImageSaver}) and the markers turned into the tokens of the
 * saved files ({@see ArticleImportMdTransformer}).
 *
 * A picture the file embeds (`data:image/*;base64`, a DOCX media part) or links over `http(s)` is collected;
 * any other source points into a page or a disk the portal cannot reach and is dropped silently. A picture
 * over the caps is dropped too, but counted, so the user can be told some were lost.
 *
 * A DOCX picture whose size the archive declares is checked by that size and read only when it is saved
 * (`load`): the pictures of one file may take 100 MB together, and none of them is held while the others are.
 */
final class ImportImageCollector implements HtmlImportPolicy
{
	public const MARKER_SCHEME = 'note-import-image://';
	public const MAX_IMAGES = 100;
	public const MAX_IMAGE_BYTES = 25 * 1024 * 1024;

	private const DATA_IMAGE_PATTERN = '~^data:image/[a-z0-9.+-]+;base64,~i';
	private const REMOTE_PATTERN = '~^https?://~i';
	private const DOCX_MEDIA_PREFIX = 'docx-media:';

	/** @var array<int, array{kind: 'inline'|'remote', bytes: ?string, url: ?string, name: string, load?: \Closure}> */
	private array $images = [];
	/** @var array<string, int> marker number by the hash of the source */
	private array $markers = [];
	private int $skipped = 0;

	/**
	 * @param \Closure(string): ?string|null $mediaResolver The bytes of a `docx-media:<path>` source.
	 * @param int $maxImages How many pictures are collected at most.
	 * @param int $maxImageBytes How large a picture of the file itself may be.
	 * @param \Closure(string): ?int|null $mediaSize The declared size of a `docx-media:<path>` source; with it the
	 * bytes are read only when the picture is saved.
	 */
	public function __construct(
		private readonly ?\Closure $mediaResolver = null,
		private readonly bool $allowRemote = true,
		private readonly int $maxImages = self::MAX_IMAGES,
		private readonly int $maxImageBytes = self::MAX_IMAGE_BYTES,
		private readonly ?\Closure $mediaSize = null,
	)
	{
	}

	public function image(string $src, string $alt): string
	{
		$key = md5($src);
		if (isset($this->markers[$key]))
		{
			return $this->marker($this->markers[$key], $alt);
		}

		$kind = $this->kind($src);
		if ($kind === null)
		{
			return '';
		}

		if (count($this->images) >= $this->maxImages)
		{
			$this->skipped++;

			return '';
		}

		$number = count($this->images) + 1;
		if ($kind === 'remote')
		{
			$image = ['kind' => 'remote', 'bytes' => null, 'url' => $src, 'name' => $this->nameOf($src, $number)];
		}
		elseif ($kind === 'media' && $this->mediaSize !== null)
		{
			$size = (int)($this->mediaSize)($src);
			if ($size <= 0 || $size > $this->maxImageBytes)
			{
				$this->skipped++;

				return '';
			}

			$resolver = $this->mediaResolver;
			$image = [
				'kind' => 'inline',
				'bytes' => null,
				'url' => null,
				'name' => $this->nameOf($src, $number),
				'load' => static fn(): ?string => $resolver($src),
				'size' => $size,
			];
		}
		else
		{
			$bytes = $kind === 'data' ? $this->decodeData($src) : ($this->mediaResolver)($src);
			if ($bytes === null || $bytes === '' || strlen($bytes) > $this->maxImageBytes)
			{
				$this->skipped++;

				return '';
			}

			$name = $kind === 'data' ? 'image-' . $number : $this->nameOf($src, $number);
			$image = ['kind' => 'inline', 'bytes' => $bytes, 'url' => null, 'name' => $name];
		}

		$this->images[$number] = $image;
		$this->markers[$key] = $number;

		return $this->marker($number, $alt);
	}

	/**
	 * @return array<int, array{kind: 'inline'|'remote', bytes: ?string, url: ?string, name: string, load?: \Closure,
	 *     size?: int}> An inline picture with `load` has no bytes yet: they are what `load` returns, null if
	 *     unreadable; `size` is what the archive declares them to be.
	 */
	public function images(): array
	{
		return $this->images;
	}

	public function skipped(): int
	{
		return $this->skipped;
	}

	/** @return 'data'|'remote'|'media'|null */
	private function kind(string $src): ?string
	{
		if (preg_match(self::DATA_IMAGE_PATTERN, $src))
		{
			return 'data';
		}

		if (preg_match(self::REMOTE_PATTERN, $src))
		{
			return $this->allowRemote ? 'remote' : null;
		}

		if ($this->mediaResolver !== null && str_starts_with($src, self::DOCX_MEDIA_PREFIX))
		{
			return 'media';
		}

		return null;
	}

	private function decodeData(string $src): ?string
	{
		$payload = substr($src, (int)strpos($src, ',') + 1);
		// Checked before decoding, so an oversized picture is never held in memory twice.
		if (intdiv(strlen($payload), 4) * 3 > $this->maxImageBytes + 2)
		{
			return null;
		}

		$bytes = base64_decode(preg_replace('/\s+/', '', $payload) ?? '', true);

		return $bytes === false ? null : $bytes;
	}

	private function nameOf(string $src, int $number): string
	{
		$path = (string)(parse_url($src, PHP_URL_PATH) ?? '');
		if (str_starts_with($src, self::DOCX_MEDIA_PREFIX))
		{
			$path = substr($src, strlen(self::DOCX_MEDIA_PREFIX));
		}

		$name = basename(rawurldecode($path));

		return preg_match('/^[\p{L}\p{N}][\p{L}\p{N} ._-]{0,99}$/u', $name) ? $name : 'image-' . $number;
	}

	private function marker(int $number, string $alt): string
	{
		return '![' . $alt . '](' . self::MARKER_SCHEME . $number . ')';
	}
}
