<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\ArticleImport\Docx;

/**
 * What the styles and the numbering of a DOCX say about a paragraph: whether it is a heading and of which
 * level, whether it is a line of a table of contents, and of which list it is an item.
 *
 * A heading is a style named `heading N` or a style with an outline level, inherited through `basedOn` -
 * Word, Google Docs and LibreOffice name their headings so, a custom heading style is based on one of them.
 */
final class DocxStyles
{
	public const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';

	private const MAX_BASED_ON_STEPS = 10;
	private const HEADING_NAME_PATTERN = '/^heading ?([1-9])$/';
	private const TOC_NAME_PATTERN = '/^(toc|contents) ?[1-9]$/';
	private const NO_OUTLINE_LEVEL = 9;
	private const MAX_HEADING_LEVEL = 6;
	/** Word numbers levels 0-8; a level past them is no level of a list. */
	private const MAX_LIST_LEVEL = 8;

	/** @var array<string, array{name: string, basedOn: ?string, outline: ?int, numId: ?int, ilvl: ?int}> */
	private array $styles = [];
	/** @var array<int, array<int, array{format: string, start: int, restart: ?int}>> levels by abstract id */
	private array $abstractLevels = [];
	/**
	 * @var array<int, array<int, array{format: string, start: int, restart: ?int}>> levels by numbering id,
	 *     overrides applied
	 */
	private array $levels = [];
	/** @var array<int, string> the counter a numbering's items count in, see {@see listLevel()} */
	private array $counters = [];

	/**
	 * @return int|null 1-6; a deeper outline level is the sixth.
	 */
	public function headingLevel(?string $styleId, ?int $paragraphOutline = null): ?int
	{
		$level = $paragraphOutline;
		$styleId ??= '';
		for ($step = 0; $level === null && $styleId !== '' && $step < self::MAX_BASED_ON_STEPS; $step++)
		{
			$style = $this->styles[$styleId] ?? null;
			$name = $style['name'] ?? strtolower($styleId);
			if (preg_match(self::HEADING_NAME_PATTERN, $name, $matches))
			{
				$level = (int)$matches[1] - 1;
			}
			else
			{
				$level = $style['outline'] ?? null;
			}
			$styleId = $style['basedOn'] ?? '';
		}

		if ($level === null || $level < 0 || $level >= self::NO_OUTLINE_LEVEL)
		{
			return null;
		}

		return min($level + 1, self::MAX_HEADING_LEVEL);
	}

	public function isToc(?string $styleId): bool
	{
		if ($styleId === null || $styleId === '')
		{
			return false;
		}

		$name = $this->styles[$styleId]['name'] ?? strtolower($styleId);

		return (bool)preg_match(self::TOC_NAME_PATTERN, $name);
	}

	/**
	 * The numbering a paragraph of this style gets when it states none of its own.
	 *
	 * @return array{numId: ?int, ilvl: ?int}
	 */
	public function styleNumbering(?string $styleId): array
	{
		$styleId ??= '';
		for ($step = 0; $styleId !== '' && $step < self::MAX_BASED_ON_STEPS; $step++)
		{
			$style = $this->styles[$styleId] ?? null;
			if ($style === null)
			{
				break;
			}
			if ($style['numId'] !== null)
			{
				return ['numId' => $style['numId'], 'ilvl' => $style['ilvl']];
			}
			$styleId = $style['basedOn'] ?? '';
		}

		return ['numId' => null, 'ilvl' => null];
	}

	/**
	 * @return array{tag: 'ul'|'ol', start: int, counter: string}|null Null when the numbering is unknown or
	 *     shows no marker. The items of every numbering of one abstract count on together, as Word counts them;
	 *     a numbering that overrides a start is a list of its own and counts alone.
	 */
	public function listLevel(int $numId, int $ilvl): ?array
	{
		$level = $this->levels[$numId][$ilvl] ?? null;
		if ($level === null || $level['format'] === 'none')
		{
			return null;
		}

		return [
			'tag' => $level['format'] === 'bullet' ? 'ul' : 'ol',
			'start' => $level['start'],
			'counter' => $this->counters[$numId],
		];
	}

	/**
	 * Whether an item of a higher level restarts the numbers of a deeper one: by default any higher level does,
	 * `lvlRestart` names the lowest level that does (one-based), 0 - none.
	 */
	public function restartsAfter(int $numId, int $ilvl, int $higherIlvl): bool
	{
		$restart = $this->levels[$numId][$ilvl]['restart'] ?? null;

		return $restart === null || ($restart > 0 && $higherIlvl < $restart);
	}

	/**
	 * Takes what the styles part says and keeps nothing of its DOM, nor does {@see readNumbering()}: the parts are
	 * read one after the other, each let go before the next.
	 */
	public function readStyles(\DOMDocument $dom): void
	{
		foreach ($dom->getElementsByTagNameNS(self::W, 'style') as $style)
		{
			$id = $style->getAttributeNS(self::W, 'styleId');
			if ($id === '')
			{
				continue;
			}

			$name = self::value(self::child($style, 'name'));
			$properties = self::child($style, 'pPr');
			$numbering = self::child($properties, 'numPr');
			$this->styles[$id] = [
				'name' => strtolower(trim($name ?? $id)),
				'basedOn' => self::value(self::child($style, 'basedOn')),
				'outline' => self::intValue(self::child($properties, 'outlineLvl')),
				'numId' => self::intValue(self::child($numbering, 'numId')),
				'ilvl' => self::intValue(self::child($numbering, 'ilvl')),
			];
		}
	}

	public function readNumbering(\DOMDocument $dom): void
	{
		foreach ($dom->getElementsByTagNameNS(self::W, 'abstractNum') as $abstract)
		{
			$id = (int)$abstract->getAttributeNS(self::W, 'abstractNumId');
			$this->abstractLevels[$id] = $this->readLevels($abstract, []);
		}

		foreach ($dom->getElementsByTagNameNS(self::W, 'num') as $num)
		{
			$abstractId = self::intValue(self::child($num, 'abstractNumId')) ?? -1;
			$levels = $this->abstractLevels[$abstractId] ?? [];
			$overridesStart = false;
			foreach (self::children($num, 'lvlOverride') as $override)
			{
				$ilvl = (int)$override->getAttributeNS(self::W, 'ilvl');
				if (!self::isListLevel($ilvl))
				{
					continue;
				}

				$levels = $this->readLevels($override, $levels);
				$start = self::intValue(self::child($override, 'startOverride'));
				if ($start !== null && isset($levels[$ilvl]))
				{
					$levels[$ilvl]['start'] = $start;
					$overridesStart = true;
				}
			}
			$numId = (int)$num->getAttributeNS(self::W, 'numId');
			$this->levels[$numId] = $levels;
			$this->counters[$numId] = $overridesStart ? 'num:' . $numId : 'abstract:' . $abstractId;
		}
	}

	/**
	 * @param array<int, array{format: string, start: int, restart: ?int}> $levels
	 * @return array<int, array{format: string, start: int, restart: ?int}>
	 */
	private function readLevels(\DOMElement $parent, array $levels): array
	{
		foreach (self::children($parent, 'lvl') as $level)
		{
			$ilvl = (int)$level->getAttributeNS(self::W, 'ilvl');
			if (!self::isListLevel($ilvl))
			{
				continue;
			}

			$levels[$ilvl] = [
				'format' => self::value(self::child($level, 'numFmt')) ?? 'decimal',
				'start' => self::intValue(self::child($level, 'start')) ?? 1,
				'restart' => self::intValue(self::child($level, 'lvlRestart')),
			];
		}

		return $levels;
	}

	private static function isListLevel(int $ilvl): bool
	{
		return $ilvl >= 0 && $ilvl <= self::MAX_LIST_LEVEL;
	}

	public static function child(?\DOMElement $parent, string $name): ?\DOMElement
	{
		if ($parent === null)
		{
			return null;
		}

		foreach ($parent->childNodes as $node)
		{
			if ($node instanceof \DOMElement && $node->localName === $name && $node->namespaceURI === self::W)
			{
				return $node;
			}
		}

		return null;
	}

	/**
	 * @return list<\DOMElement>
	 */
	public static function children(\DOMElement $parent, string $name): array
	{
		$children = [];
		foreach ($parent->childNodes as $node)
		{
			if ($node instanceof \DOMElement && $node->localName === $name && $node->namespaceURI === self::W)
			{
				$children[] = $node;
			}
		}

		return $children;
	}

	public static function value(?\DOMElement $element): ?string
	{
		if ($element === null || !$element->hasAttributeNS(self::W, 'val'))
		{
			return null;
		}

		return $element->getAttributeNS(self::W, 'val');
	}

	private static function intValue(?\DOMElement $element): ?int
	{
		$value = self::value($element);

		return $value !== null && is_numeric($value) ? (int)$value : null;
	}
}
