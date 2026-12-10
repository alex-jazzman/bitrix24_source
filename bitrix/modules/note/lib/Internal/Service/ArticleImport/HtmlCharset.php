<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\ArticleImport;

use Bitrix\Main\Text\Encoding;

/**
 * Brings the bytes of an HTML file to UTF-8. A page saved from a browser keeps the encoding it was served
 * in, and an old Russian page with no declaration at all is nearly always windows-1251. The declarations of the page
 * stay as they are: the parser is told to read the page in UTF-8 whatever they say.
 */
final class HtmlCharset
{
	private const SNIFF_BYTES = 4096;
	private const FALLBACK_CHARSET = 'windows-1251';
	private const BOMS = [
		"\xEF\xBB\xBF" => 'UTF-8',
		"\xFF\xFE" => 'UTF-16LE',
		"\xFE\xFF" => 'UTF-16BE',
	];
	private const META_CHARSET_PATTERN = '~<meta\b[^>]*?\bcharset\s*=\s*["\']?\s*([a-z0-9_.:-]+)~i';

	/**
	 * @throws ArticleImportException DAMAGED if the pattern of a declaration gives up on the page.
	 */
	public static function toUtf8(string $bytes): string
	{
		$charset = null;
		foreach (self::BOMS as $bom => $bomCharset)
		{
			if (str_starts_with($bytes, $bom))
			{
				$charset = $bomCharset;
				$bytes = substr($bytes, strlen($bom));
				break;
			}
		}

		$charset ??= self::declaredCharset($bytes);
		$isUtf8 = Encoding::detectUtf8($bytes, false);
		// A page that says UTF-8 but is not is trusted by its bytes, as one with no declaration.
		if ($charset === null || (self::isUtf8Name($charset) && !$isUtf8))
		{
			$charset = $isUtf8 ? 'UTF-8' : self::FALLBACK_CHARSET;
		}

		if (!self::isUtf8Name($charset))
		{
			$converted = Encoding::convertEncoding($bytes, $charset, 'UTF-8');
			$bytes = is_string($converted) ? $converted : $bytes;
			if (!Encoding::detectUtf8($bytes, false))
			{
				// The declared encoding is unknown to the portal, so the bytes came back as they were.
				$bytes = (string)Encoding::convertEncoding($bytes, self::FALLBACK_CHARSET, 'UTF-8');
			}
		}

		return $bytes;
	}

	private static function declaredCharset(string $bytes): ?string
	{
		$isDeclared = preg_match(self::META_CHARSET_PATTERN, substr($bytes, 0, self::SNIFF_BYTES), $matches);
		if ($isDeclared === false)
		{
			throw new ArticleImportException(ArticleImportException::DAMAGED, 'The charset cannot be read');
		}
		if ($isDeclared === 0)
		{
			return null;
		}

		return $matches[1];
	}

	private static function isUtf8Name(string $charset): bool
	{
		return in_array(strtolower($charset), ['utf-8', 'utf8'], true);
	}
}
