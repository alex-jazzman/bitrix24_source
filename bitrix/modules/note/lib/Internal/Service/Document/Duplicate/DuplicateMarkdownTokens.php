<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Document\Duplicate;

use Bitrix\Note\Internal\Service\File\AssetTokenParser;

/**
 * Attachment tokens of a document copy, read the way the editor reads them.
 *
 * One rule decides which `[[image|file|video fileId=N]]` and `[[disk ... objectId=N]]` tokens a copy owns: every
 * unescaped token outside code and outside the attributes the serializer writes raw (link and image targets,
 * image alt, video embeds, a bare video URL line, a fence info string, a callout opening line). The client
 * sends the ids it found by the same rule, and the copy is refused when the two sets differ.
 *
 * Disk is narrower on purpose: only a token that {@see AssetTokenParser::extractDiskObjectIds()} reads on its
 * line links a Disk file, because a link opens the file to every reader of the copy.
 */
final class DuplicateMarkdownTokens
{
	public const KIND_FILE = 'file';
	public const KIND_DISK = 'disk';

	public const CONTEXT_BLOCK = 'block';
	public const CONTEXT_CONTAINER = 'container';
	public const CONTEXT_CELL = 'cell';
	public const CONTEXT_INLINE = 'inline';

	// Tried at every `[` of a line, so nothing here may look past the token: NO_START_OPT keeps PCRE from
	// searching the rest of the line for the closing `]` first, and the patterns read bytes because a UTF-8
	// pattern validates the rest of the line on every attempt ({@see findTokenStart()} does that once).
	private const FILE_TOKEN_PATTERN = '/(*NO_START_OPT)\G\[\[(?:image|file|video) fileId=(\d+)'
		. '((?:[ \t]+[a-z]+=[^\s\]]+)*)\]\]/';
	private const DISK_TOKEN_PATTERN = '/(*NO_START_OPT)\G\[\[disk (?:image|file|video) objectId=(\d+)'
		. '((?:[ \t]+[a-z]+=[^\s\]]+)*)\]\]/';
	private const ATTR_PATTERN = '/([a-z]+)=([^\s\]]+)/';

	/** Indentation, quote markers and list markers (with an optional task box) that open a line. */
	private const PREFIX_PATTERN = '/^(?>(?:[ \t]|>|(?:[-*+]|\d{1,9}[.)])[ \t]+(?:\[[ xX]\][ \t]+)?)*)/';
	private const LIST_MARKER_PATTERN = '/(?:^|[ \t>])(?:[-*+]|\d{1,9}[.)])[ \t]/';
	private const FENCE_OPEN_PATTERN = '/^(`{3,}|~{3,})/';
	private const BARE_URL_PATTERN = '/^(?:https?:)?\/\/\S+[ \t]*$/';
	private const VIDEO_EMBED_OPEN = '[[video-embed ';
	private const BRACKET_CHARS = '\\[](){}';

	private const ENRICHED_ATTRS_PATTERN = '/(\w+)=(?:"([^"]*)"|(\S+))/u';
	private const ENRICHED_TYPES = ['image', 'file', 'video'];

	/**
	 * @return array{
	 *     tokens: list<array{
	 *         kind: 'file'|'disk',
	 *         id: int,
	 *         offset: int,
	 *         length: int,
	 *         context: 'block'|'container'|'cell'|'inline',
	 *         diskLink: bool,
	 *     }>,
	 *     enriched: bool,
	 * }
	 */
	public static function parse(string $markdown): array
	{
		$lineGroups = [];
		$enriched = false;

		$fence = null;
		$calloutDepth = 0;
		$listOpen = false;

		$lineOffset = 0;
		$length = strlen($markdown);
		while ($lineOffset <= $length)
		{
			$lineEnd = strpos($markdown, "\n", $lineOffset);
			$lineEnd = $lineEnd === false ? $length : $lineEnd;
			$line = substr($markdown, $lineOffset, $lineEnd - $lineOffset);

			preg_match(self::PREFIX_PATTERN, $line, $prefixMatch);
			$prefix = $prefixMatch[0] ?? '';
			$content = substr($line, strlen($prefix));
			$trimmedContent = rtrim($content, " \t\r");

			if ($fence !== null)
			{
				if (self::closesFence($trimmedContent, $fence))
				{
					$fence = null;
				}
			}
			elseif (preg_match(self::FENCE_OPEN_PATTERN, $content, $fenceMatch))
			{
				$fence = $fenceMatch[1];
			}
			elseif (str_starts_with($content, ':::'))
			{
				if (rtrim(substr($trimmedContent, 3)) === '')
				{
					$calloutDepth = max(0, $calloutDepth - 1);
				}
				else
				{
					$calloutDepth++;
				}
			}
			elseif (!preg_match(self::BARE_URL_PATTERN, $content))
			{
				$hasListMarker = (bool)preg_match(self::LIST_MARKER_PATTERN, $prefix);
				if ($hasListMarker)
				{
					$listOpen = true;
				}
				elseif ($prefix === '' && $trimmedContent !== '' && $calloutDepth === 0)
				{
					$listOpen = false;
				}

				$lineTokens = self::scanLine($line, strlen($prefix), $enriched);
				if ($lineTokens)
				{
					$isContainer = $calloutDepth > 0
						|| trim($prefix) !== ''
						|| ($listOpen && $prefix !== '')
					;
					$lineGroups[] = self::describeLineTokens($line, $lineOffset, $content, $lineTokens, $isContainer);
				}
			}

			$lineOffset = $lineEnd + 1;
		}

		return [
			'tokens' => array_merge(...$lineGroups),
			'enriched' => $enriched,
		];
	}

	private static function closesFence(string $content, string $fence): bool
	{
		$char = $fence[0];
		$run = strspn($content, $char);

		return $run >= strlen($fence) && $run === strlen($content);
	}

	/**
	 * @return list<array{kind: string, id: int, start: int, length: int}> Positions are within the line.
	 */
	private static function scanLine(string $line, int $start, bool &$enriched): array
	{
		// Every token, link, image and enriched asset opens with `[`.
		if (strpos($line, '[', $start) === false)
		{
			return [];
		}

		$found = [];
		$jumps = [];
		$backtickRuns = null;
		$length = strlen($line);
		$pairs = self::pairBrackets($line, $start);
		$enrichedLimit = self::findEnrichedLimit($line);
		$tokenStart = self::findTokenStart($line, $start);
		$i = $start;

		while ($i < $length)
		{
			if (isset($jumps[$i]))
			{
				$i = $jumps[$i];
				continue;
			}

			$char = $line[$i];

			if ($char === '\\')
			{
				$i += 2;
				continue;
			}

			if ($char === '`')
			{
				$i = self::skipCodeSpan($line, $i, $backtickRuns);
				continue;
			}

			if ($char === '!' && ($line[$i + 1] ?? '') === '[')
			{
				if (!$enriched && self::isEnrichedAsset($line, $i, $pairs, $enrichedLimit))
				{
					$enriched = true;
				}

				$i = self::findImageEnd($line, $pairs, $i + 1) ?? $i + 1;
				continue;
			}

			if ($char !== '[')
			{
				$i++;
				continue;
			}

			if (substr_compare($line, self::VIDEO_EMBED_OPEN, $i, strlen(self::VIDEO_EMBED_OPEN)) === 0)
			{
				$close = strpos($line, ']]', $i);
				$i = $close === false ? $length : $close + 2;
				continue;
			}

			$token = $i >= $tokenStart ? self::matchToken($line, $i) : null;
			if ($token !== null)
			{
				$found[] = $token;
				$i += $token['length'];
				continue;
			}

			$isAfterEscapedBang = $i > 0 && $line[$i - 1] === '!' && self::isEscapedAt($line, $i - 1);
			if (!$enriched && !$isAfterEscapedBang && self::isEnrichedAsset($line, $i, $pairs, $enrichedLimit))
			{
				$enriched = true;
			}

			$labelEnd = self::scanBalanced($line, $pairs, $i, '[');
			$targetEnd = $labelEnd === null ? null : self::scanBalanced($line, $pairs, $labelEnd, '(');
			if ($targetEnd !== null)
			{
				$jumps[$labelEnd] = $targetEnd;
			}

			$i++;
		}

		return $found;
	}

	/**
	 * @return array{kind: string, id: int, start: int, length: int}|null
	 */
	private static function matchToken(string $line, int $offset): ?array
	{
		$patterns = [
			self::KIND_FILE => self::FILE_TOKEN_PATTERN,
			self::KIND_DISK => self::DISK_TOKEN_PATTERN,
		];
		foreach ($patterns as $kind => $pattern)
		{
			if (!preg_match($pattern, $line, $match, 0, $offset))
			{
				continue;
			}

			$id = (int)$match[1];
			if ($id <= 0 || !self::attributesAreKnown($match[2] ?? ''))
			{
				return null;
			}

			return [
				'kind' => $kind,
				'id' => $id,
				'start' => $offset,
				'length' => strlen($match[0]),
			];
		}

		return null;
	}

	/**
	 * The first offset a token may be read from. On valid UTF-8 the byte patterns read what UTF-8 ones would; a
	 * line that is not valid keeps their answer too: a UTF-8 pattern fails wherever the rest of the line after
	 * the offset is invalid. Whether the rest after a `[` is valid only grows along the line, so the first such
	 * bracket is found by halving instead of a check from every bracket.
	 */
	private static function findTokenStart(string $line, int $start): int
	{
		if (preg_match('//u', $line) === 1)
		{
			return $start;
		}

		$low = $start;
		$high = strlen($line);
		while ($low < $high)
		{
			$middle = intdiv($low + $high, 2);
			$bracket = strpos($line, '[', $middle);
			if ($bracket === false || preg_match('//u', substr($line, $bracket)) === 1)
			{
				$high = $middle;
			}
			else
			{
				$low = $middle + 1;
			}
		}

		return $low;
	}

	/**
	 * Mirrors the editor's KNOWN_ASSET_ATTRS: a token with an unknown attribute is text there, not an asset.
	 */
	private static function attributesAreKnown(string $attributes): bool
	{
		if (!preg_match_all(self::ATTR_PATTERN, $attributes, $matches, PREG_SET_ORDER))
		{
			return true;
		}

		foreach ($matches as [, $key, $value])
		{
			$isValid = match ($key)
			{
				'width' => is_numeric($value) && (float)$value > 0,
				'align' => in_array($value, ['left', 'right', 'center'], true),
				'view' => $value === 'full',
				'height' => preg_match('/^[1-9][0-9]{0,4}$/D', $value) === 1,
				default => false,
			};

			if (!$isValid)
			{
				return false;
			}
		}

		return true;
	}

	/**
	 * A backtick run opens an inline code span only when a run of the same length closes it on the line;
	 * otherwise the backticks are text, as marked reads them.
	 *
	 * @param array<int, list<int>>|null $runs {@see findBacktickRuns()} of the line, found on the first call.
	 */
	private static function skipCodeSpan(string $line, int $offset, ?array &$runs): int
	{
		$run = strspn($line, '`', $offset);
		$runs ??= self::findBacktickRuns($line);
		$starts = $runs[$run] ?? [];

		// The first run of this length after the opening one: halving, not a search of the rest of the line,
		// which unclosed runs of every length would repeat once per length.
		$low = 0;
		$high = count($starts);
		while ($low < $high)
		{
			$middle = intdiv($low + $high, 2);
			if ($starts[$middle] < $offset + $run)
			{
				$low = $middle + 1;
			}
			else
			{
				$high = $middle;
			}
		}

		return isset($starts[$low]) ? $starts[$low] + $run : $offset + $run;
	}

	/**
	 * Starts of the backtick runs of a line, by run length, in the order they occur.
	 *
	 * @return array<int, list<int>>
	 */
	private static function findBacktickRuns(string $line): array
	{
		$runs = [];
		$length = strlen($line);
		for ($i = strcspn($line, '`'); $i < $length; $i += strcspn($line, '`', $i))
		{
			$run = strspn($line, '`', $i);
			$runs[$run][] = $i;
			$i += $run;
		}

		return $runs;
	}

	/**
	 * End of an image `[alt](...)` or `[alt][ref]` starting at $altStart, or null when the alt is not followed by
	 * a target or a reference.
	 */
	private static function findImageEnd(string $line, array $pairs, int $altStart): ?int
	{
		$altEnd = self::scanBalanced($line, $pairs, $altStart, '[');
		if ($altEnd === null)
		{
			return null;
		}

		return self::scanBalanced($line, $pairs, $altEnd, '(') ?? self::scanBalanced($line, $pairs, $altEnd, '[');
	}

	/**
	 * Port of scanBalanced (enriched-asset-parser.js): the offset right after the bracket that closes the one at
	 * $offset, honouring nesting and backslash escapes, or null when it is not closed on the line.
	 *
	 * @param array<int, int> $pairs {@see pairBrackets()} of the line.
	 */
	private static function scanBalanced(string $line, array $pairs, int $offset, string $open): ?int
	{
		if (($line[$offset] ?? '') !== $open)
		{
			return null;
		}

		return $pairs[$offset] ?? null;
	}

	/**
	 * Closing offsets of the whole line in one pass: for every unescaped `[`, `(` and `{`, the offset right after
	 * the bracket of its kind that closes it; an opening bracket not closed on the line is absent. Asked from the
	 * bracket itself, the scan of the editor counts the same brackets, and its escapes fall where they fall here.
	 * Scanning from every bracket again would make a line of unclosed brackets cost its length squared.
	 *
	 * @return array<int, int>
	 */
	private static function pairBrackets(string $line, int $start): array
	{
		$openerOf = [']' => '[', ')' => '(', '}' => '{'];
		$stacks = ['[' => [], '(' => [], '{' => []];
		$pairs = [];
		$length = strlen($line);

		for ($i = $start; $i < $length; $i++)
		{
			$i += strcspn($line, self::BRACKET_CHARS, $i);
			if ($i >= $length)
			{
				break;
			}

			$char = $line[$i];
			if ($char === '\\')
			{
				$i++;
				continue;
			}

			if (isset($stacks[$char]))
			{
				$stacks[$char][] = $i;
			}
			elseif ($stacks[$openerOf[$char]] !== [])
			{
				$pairs[array_pop($stacks[$openerOf[$char]])] = $i + 1;
			}
		}

		return $pairs;
	}

	/**
	 * Legacy enriched asset `!?[label](url){attrs}` the editor still renders as an attachment: complete
	 * balanced form, a non-empty url, `type` of an asset and a positive integer `fileId`
	 * (findValidEnrichedAssetMatches in enriched-asset-parser.js).
	 */
	private static function isEnrichedAsset(string $line, int $offset, array $pairs, int $enrichedLimit): bool
	{
		$labelStart = $line[$offset] === '!' ? $offset + 1 : $offset;
		if ($labelStart > $enrichedLimit)
		{
			return false;
		}

		$labelEnd = self::scanBalanced($line, $pairs, $labelStart, '[');
		$urlEnd = $labelEnd === null ? null : self::scanBalanced($line, $pairs, $labelEnd, '(');
		$attrsEnd = $urlEnd === null ? null : self::scanBalanced($line, $pairs, $urlEnd, '{');
		if ($attrsEnd === null || $urlEnd - $labelEnd <= 2)
		{
			return false;
		}

		$attrs = self::parseEnrichedAttrs(substr($line, $urlEnd + 1, $attrsEnd - $urlEnd - 2));
		$fileId = $attrs['fileId'] ?? '';

		return in_array($attrs['type'] ?? null, self::ENRICHED_TYPES, true)
			&& preg_match('/^\d+$/', $fileId)
			&& (int)$fileId > 0
		;
	}

	/**
	 * The last offset an enriched asset may start from: one needs both `](` and `fileId` after its start, and the
	 * line is searched for them once rather than from every bracket.
	 */
	private static function findEnrichedLimit(string $line): int
	{
		$lastTarget = strrpos($line, '](');
		$lastFileId = strrpos($line, 'fileId');

		return $lastTarget === false || $lastFileId === false ? -1 : min($lastTarget, $lastFileId);
	}

	/**
	 * @return array<string, string>
	 */
	private static function parseEnrichedAttrs(string $raw): array
	{
		$attrs = [];
		if (preg_match_all(self::ENRICHED_ATTRS_PATTERN, $raw, $matches, PREG_SET_ORDER | PREG_UNMATCHED_AS_NULL))
		{
			foreach ($matches as $match)
			{
				$attrs[$match[1]] = $match[2] ?? $match[3] ?? '';
			}
		}

		return $attrs;
	}

	private static function isEscapedAt(string $line, int $offset): bool
	{
		$backslashes = 0;
		for ($i = $offset - 1; $i >= 0 && $line[$i] === '\\'; $i--)
		{
			$backslashes++;
		}

		return $backslashes % 2 === 1;
	}

	/**
	 * @param list<array{kind: string, id: int, start: int, length: int}> $lineTokens
	 */
	private static function describeLineTokens(
		string $line,
		int $lineOffset,
		string $content,
		array $lineTokens,
		bool $isContainer,
	): array
	{
		$isCell = str_starts_with($content, '|');
		$isAlone = !$isCell
			&& count($lineTokens) === 1
			&& trim($line) !== ''
			&& rtrim(substr($line, $lineTokens[0]['start'] + $lineTokens[0]['length']), " \t\r") === ''
			&& strlen($line) - strlen($content) === $lineTokens[0]['start']
		;

		$context = match (true)
		{
			$isCell => self::CONTEXT_CELL,
			$isAlone && $isContainer => self::CONTEXT_CONTAINER,
			$isAlone => self::CONTEXT_BLOCK,
			default => self::CONTEXT_INLINE,
		};

		$canLinkDisk = $context === self::CONTEXT_BLOCK || $context === self::CONTEXT_CONTAINER;
		$linkedDiskIds = null;
		$described = [];
		foreach ($lineTokens as $token)
		{
			$diskLink = false;
			if ($canLinkDisk && $token['kind'] === self::KIND_DISK)
			{
				$linkedDiskIds ??= AssetTokenParser::extractDiskObjectIds($line);
				$diskLink = in_array($token['id'], $linkedDiskIds, true);
			}

			$described[] = [
				'kind' => $token['kind'],
				'id' => $token['id'],
				'offset' => $lineOffset + $token['start'],
				'length' => $token['length'],
				'context' => $context,
				'diskLink' => $diskLink,
			];
		}

		return $described;
	}
}
