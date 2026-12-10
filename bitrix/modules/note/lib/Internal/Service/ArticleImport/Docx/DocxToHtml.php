<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\ArticleImport\Docx;

use Bitrix\Note\Internal\Service\ArticleImport\ArticleImportException;
use Bitrix\Note\Internal\Service\ArticleImport\MarkupNodes;

/**
 * Reads the body of a DOCX into plain HTML, which the import then turns into markdown: headings, nested lists,
 * tables, links, pictures of the file, footnotes and the text of text boxes. What a reader of the document does
 * not see as its text is left out: deleted revisions, hidden text, the table of contents, comments, headers and
 * footers, embedded objects and chunks.
 *
 * A picture becomes `<img src="docx-media:word/media/...">`; its bytes are given by {@see mediaBytes()}. A picture
 * the document only links to is dropped: the file must not make the portal fetch anything.
 *
 * Every part is parsed with `LIBXML_NONET` and never with `LIBXML_PARSEHUGE`, and a part that declares a DOCTYPE is
 * refused: a DOCX has no use for one, and entities are how an XML bomb is built. A part is read only in UTF-8, as
 * Word writes it: libxml reads any other encoding too, and in one the markup is not where the checks below look
 * for it. A part over {@see MAX_PART_BYTES} is refused before it is unpacked, and the parts of one document together
 * may have no more than {@see MAX_NODES} nodes, counted before each is parsed ({@see MarkupNodes}): the DOM takes
 * more than a hundred bytes a node, and libxml allocates it past `memory_limit`. The styles and the numbering are
 * read one after the other and let go before the text is parsed; a part is read in one role only.
 */
final class DocxToHtml
{
	public const MEDIA_PREFIX = 'docx-media:';
	public const MAX_DEPTH = 64;
	/** Far more markup than an article of `DocumentLimits::MAX_MARKDOWN_BYTES` is ever written with. */
	public const MAX_PART_BYTES = 10 * 1024 * 1024;
	/**
	 * Nodes of all the parts of a document, counted from above ({@see MarkupNodes::xml()}): Word writes about 20 bytes
	 * a counted node, so a text part passes up to 5 MB. The DOM of this many takes up to 110 MB.
	 */
	public const MAX_NODES = 700000;
	/**
	 * Cells of all the tables, the ones a merged cell covers included: a cell spans up to 64 columns, so a part
	 * of {@see MAX_NODES} could write out far more cells than it has.
	 */
	public const MAX_CELLS = 250000;
	/**
	 * Bytes of text, link targets and picture addresses written into the HTML: a target is written at every link to
	 * it, so a few bytes of the part may stand for megabytes of HTML. An article of
	 * `DocumentLimits::MAX_MARKDOWN_BYTES` is far below this, even with every character of it escaped.
	 */
	public const MAX_TEXT_BYTES = 16 * 1024 * 1024;

	private const W = DocxStyles::W;
	private const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
	private const A = 'http://schemas.openxmlformats.org/drawingml/2006/main';
	private const WP = 'http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing';
	private const V = 'urn:schemas-microsoft-com:vml';
	private const MC = 'http://schemas.openxmlformats.org/markup-compatibility/2006';
	private const DOCUMENT_PART = 'word/document.xml';
	private const MEDIA_DIRECTORY = 'word/media/';
	private const HYPERLINK_FIELD_PATTERN = '/^\s*HYPERLINK\s+(?:"([^"]*)"|(\S+))/i';
	private const LOCAL_LINK_SWITCH_PATTERN = '/\\\\l(?:\s|$)/';
	/** The XML declaration of a part: at its very start, past a byte order mark. */
	private const DECLARATION_PATTERN = '/^(?:\xEF\xBB\xBF)?<\?xml[\x20\t\r\n]/';
	/** Where the XML declaration of a part ends at the latest; Word writes about sixty bytes. */
	private const DECLARATION_BYTES = 256;
	private const ENCODING_PATTERN = '/\bencoding\s*=\s*["\']\s*([^"\']*)/i';
	/** How many pieces of a run are read between two looks at the clock. */
	private const PIECES_PER_TIME_CHECK = 1024;

	private int $depth = 0;
	private int $cells = 0;
	private int $nodes = 0;
	private int $textBytes = 0;
	/** @var array<string, true> the parts read so far, each in one role */
	private array $readParts = [];
	private ?DocxStyles $styles = null;
	/** @var array<string, array{target: string, external: bool}> relationships of the part being read */
	private array $rels = [];
	/** @var array<string, \DOMElement> */
	private array $footnotes = [];
	/** @var array<string, int> footnote number by footnote id, in the order the text refers to them */
	private array $footnoteNumbers = [];
	private bool $readingFootnote = false;
	/** How many links the text being read is inside of. */
	private int $linkDepth = 0;
	/** Footnote marks met inside a link, put right after it: markdown keeps no brackets in a link label. */
	private string $deferredMarks = '';
	/**
	 * @var list<array{tag: string, numId: int, next: int}> lists open around the current paragraph, with the
	 *     number the next item of an ordered one is expected to have
	 */
	private array $lists = [];
	/** @var array<string, array<int, int>> the last number of every level by counter, through the text */
	private array $numbers = [];
	/** @var list<\DOMElement> text boxes met in the current paragraph, put after it */
	private array $textBoxes = [];

	public function __construct(
		private readonly SafeZipReader $zip,
		private readonly int $deadline,
		private readonly int $maxPartBytes = self::MAX_PART_BYTES,
		private readonly int $maxNodes = self::MAX_NODES,
		private readonly int $maxCells = self::MAX_CELLS,
		private readonly int $maxTextBytes = self::MAX_TEXT_BYTES,
	)
	{
	}

	/**
	 * @throws ArticleImportException
	 */
	public function convert(): string
	{
		$this->checkTime();
		if (!$this->zip->has(self::DOCUMENT_PART))
		{
			throw new ArticleImportException(ArticleImportException::DAMAGED, 'The document part is missing');
		}

		$this->readParts[self::DOCUMENT_PART] = true;
		$documentRels = $this->loadRels(self::DOCUMENT_PART);
		$this->styles = new DocxStyles();
		$styles = $this->loadRelated($documentRels, 'styles', 'word/styles.xml');
		if ($styles !== null)
		{
			$this->styles->readStyles($styles);
		}
		unset($styles);
		$numbering = $this->loadRelated($documentRels, 'numbering', 'word/numbering.xml');
		if ($numbering !== null)
		{
			$this->styles->readNumbering($numbering);
		}
		unset($numbering);

		$document = $this->load(self::DOCUMENT_PART);
		$footnotesPart = $this->relatedPart($documentRels, 'footnotes', 'word/footnotes.xml');
		$this->readFootnotes($footnotesPart === null ? null : $this->load($footnotesPart));

		$body = DocxStyles::child($document->documentElement, 'body');
		$this->rels = $documentRels;
		$html = $body === null ? '' : $this->blocks($body) . $this->closeLists();

		return $html . $this->footnoteList($footnotesPart);
	}

	/**
	 * The bytes of a picture {@see convert()} referred to, or null for any other source.
	 */
	public function mediaBytes(string $src): ?string
	{
		$path = $this->mediaPath($src);
		if ($path === null)
		{
			return null;
		}

		try
		{
			return $this->zip->read($path);
		}
		catch (ArticleImportException)
		{
			return null;
		}
	}

	/**
	 * The size of a picture {@see convert()} referred to, as the archive declares it, without unpacking it.
	 */
	public function mediaSize(string $src): ?int
	{
		$path = $this->mediaPath($src);

		return $path === null ? null : $this->zip->size($path);
	}

	private function mediaPath(string $src): ?string
	{
		if (!str_starts_with($src, self::MEDIA_PREFIX))
		{
			return null;
		}

		$path = substr($src, strlen(self::MEDIA_PREFIX));

		return $this->isMediaPath($path) && $this->zip->has($path) ? $path : null;
	}

	private function blocks(\DOMElement $container): string
	{
		$this->enter();
		$html = '';
		foreach ($container->childNodes as $node)
		{
			if (!$node instanceof \DOMElement)
			{
				continue;
			}

			if ($node->namespaceURI !== self::W)
			{
				if ($node->namespaceURI === self::MC && $node->localName === 'AlternateContent')
				{
					$choice = $this->firstChoice($node);
					$html .= $choice === null ? '' : $this->blocks($choice);
				}

				continue;
			}

			$html .= match ($node->localName)
			{
				'p' => $this->paragraph($node),
				'tbl' => $this->closeLists() . $this->table($node),
				'sdt' => $this->isTocBlock($node) ? '' : $this->sdtBlocks($node),
				'customXml', 'smartTag', 'ins', 'moveTo' => $this->blocks($node),
				default => '',
			};
		}
		$this->leave();

		return $html;
	}

	private function sdtBlocks(\DOMElement $sdt): string
	{
		$content = DocxStyles::child($sdt, 'sdtContent');

		return $content === null ? '' : $this->blocks($content);
	}

	private function paragraph(\DOMElement $paragraph): string
	{
		$properties = DocxStyles::child($paragraph, 'pPr');
		$styleId = DocxStyles::value(DocxStyles::child($properties, 'pStyle'));
		if ($this->styles->isToc($styleId))
		{
			return '';
		}

		$this->textBoxes = [];
		$content = $this->inline($paragraph);
		$textBoxes = $this->textBoxes;
		$this->textBoxes = [];

		$html = $content === ''
			? ''
			: $this->paragraphHtml($properties, $styleId, $this->numbering($properties, $styleId), $content);
		foreach ($textBoxes as $textBox)
		{
			$html .= $this->closeLists() . $this->blocks($textBox);
		}

		return $html;
	}

	/**
	 * @param array{numId: int, ilvl: int, tag: 'ul'|'ol', number: int}|null $numbering {@see numbering()}
	 */
	private function paragraphHtml(
		?\DOMElement $properties,
		?string $styleId,
		?array $numbering,
		string $content,
	): string
	{
		$outline = DocxStyles::value(DocxStyles::child($properties, 'outlineLvl'));
		$level = $this->styles->headingLevel($styleId, is_numeric($outline) ? (int)$outline : null);
		if ($level !== null)
		{
			return $this->closeLists() . '<h' . $level . '>' . $content . '</h' . $level . '>';
		}

		if ($numbering !== null)
		{
			return $this->listItem(
				$numbering['numId'],
				max(0, min($numbering['ilvl'], 8)),
				$numbering['tag'],
				$numbering['number'],
				$content,
			);
		}

		return $this->closeLists() . '<p>' . $content . '</p>';
	}

	/**
	 * The list a paragraph is an item of, and its number counted as Word counts it: on through the whole text,
	 * past paragraphs, pictures and tables between the items, and through every numbering of the same abstract
	 * one; a numbering that overrides a start counts alone ({@see DocxStyles::listLevel()}). An item restarts the
	 * deeper levels of its counter, unless `lvlRestart` says otherwise. A bulleted item keeps no number.
	 *
	 * @return array{numId: int, ilvl: int, tag: 'ul'|'ol', number: int}|null
	 */
	private function numbering(?\DOMElement $properties, ?string $styleId): ?array
	{
		$numPr = DocxStyles::child($properties, 'numPr');
		$styleNumbering = $this->styles->styleNumbering($styleId);
		$numId = DocxStyles::value(DocxStyles::child($numPr, 'numId')) ?? $styleNumbering['numId'];
		$ilvl = (int)(DocxStyles::value(DocxStyles::child($numPr, 'ilvl')) ?? $styleNumbering['ilvl'] ?? 0);
		$list = $numId === null ? null : $this->styles->listLevel((int)$numId, $ilvl);
		if ($list === null)
		{
			return null;
		}

		$numId = (int)$numId;
		$numbers = &$this->numbers[$list['counter']];
		foreach (array_keys($numbers ?? []) as $deeper)
		{
			if ($deeper > $ilvl && $this->styles->restartsAfter($numId, $deeper, $ilvl))
			{
				unset($numbers[$deeper]);
			}
		}

		$number = 0;
		if ($list['tag'] === 'ol')
		{
			$number = isset($numbers[$ilvl]) ? $numbers[$ilvl] + 1 : $list['start'];
			$numbers[$ilvl] = $number;
		}
		unset($numbers);

		return ['numId' => $numId, 'ilvl' => $ilvl, 'tag' => $list['tag'], 'number' => $number];
	}

	/**
	 * Opens the lists down to the level of the item and leaves the item open: a deeper level is nested in it.
	 * An ordered list starts from the number of its first item, so a list the text interrupted goes on counting.
	 */
	private function listItem(int $numId, int $level, string $tag, int $number, string $content): string
	{
		$html = '';
		while (count($this->lists) > $level + 1)
		{
			$html .= $this->closeList();
		}

		$top = $this->lists[$level] ?? null;
		if (
			$top !== null
			&& ($top['tag'] !== $tag || $top['numId'] !== $numId || ($tag === 'ol' && $top['next'] !== $number))
		)
		{
			$html .= $this->closeList();
			$top = null;
		}

		if ($top !== null)
		{
			$this->lists[$level]['next'] = $number + 1;

			return $html . '</li><li>' . $content;
		}

		while (count($this->lists) < $level + 1)
		{
			$isItemLevel = count($this->lists) === $level;
			$listTag = $isItemLevel ? $tag : 'ul';
			$html .= '<' . $listTag . ($isItemLevel && $tag === 'ol' && $number !== 1 ? ' start="' . $number . '"' : '')
				. '>' . ($isItemLevel ? '' : '<li>');
			$this->lists[] = ['tag' => $listTag, 'numId' => $isItemLevel ? $numId : 0, 'next' => $number + 1];
		}

		return $html . '<li>' . $content;
	}

	private function closeList(): string
	{
		$list = array_pop($this->lists);

		return '</li></' . $list['tag'] . '>';
	}

	private function closeLists(): string
	{
		$html = '';
		while ($this->lists !== [])
		{
			$html .= $this->closeList();
		}

		return $html;
	}

	/**
	 * A merged cell keeps its text in the first cell; the cells it covers stay empty, so every row has as many
	 * cells as the grid.
	 */
	private function table(\DOMElement $table): string
	{
		$this->enter();
		$outerLists = $this->lists;
		$this->lists = [];
		$html = '<table>';
		foreach ($this->tableParts($table, 'tr') as $row)
		{
			$html .= '<tr>';
			foreach ($this->tableParts($row, 'tc') as $cell)
			{
				$this->checkTime();
				$properties = DocxStyles::child($cell, 'tcPr');
				$merge = DocxStyles::child($properties, 'vMerge');
				$continued = $merge !== null && DocxStyles::value($merge) !== 'restart';
				$span = max(1, min((int)(DocxStyles::value(DocxStyles::child($properties, 'gridSpan')) ?? 1), 64));
				$this->cells += $span;
				if ($this->cells > $this->maxCells)
				{
					throw new ArticleImportException(ArticleImportException::TOO_LARGE, 'Too many tags');
				}
				$html .= '<td>' . ($continued ? '' : $this->cell($cell)) . '</td>';
				$html .= str_repeat('<td></td>', $span - 1);
			}
			$html .= '</tr>';
		}
		$this->lists = $outerLists;
		$this->leave();

		return $html . '</table>';
	}

	/**
	 * The rows of a table or the cells of a row, those a content control or custom XML wraps included.
	 *
	 * @return list<\DOMElement>
	 */
	private function tableParts(\DOMElement $parent, string $name): array
	{
		$this->enter();
		$parts = [];
		foreach ($parent->childNodes as $node)
		{
			if (!$node instanceof \DOMElement || $node->namespaceURI !== self::W)
			{
				continue;
			}

			if ($node->localName === $name)
			{
				$parts[] = $node;
			}
			elseif ($node->localName === 'sdt' || $node->localName === 'customXml')
			{
				$content = $node->localName === 'sdt' ? DocxStyles::child($node, 'sdtContent') : $node;
				array_push($parts, ...($content === null ? [] : $this->tableParts($content, $name)));
			}
		}
		$this->leave();

		return $parts;
	}

	/** The paragraphs of a cell are lines of it: a markdown cell holds no blocks. */
	private function cell(\DOMElement $cell): string
	{
		$lines = [];
		foreach ($this->cellBlocks($cell) as $block)
		{
			$html = $block->localName === 'tbl' ? $this->table($block) : $this->cellParagraph($block);
			if ($html !== '')
			{
				$lines[] = $html;
			}
		}

		return implode('<br>', $lines);
	}

	/**
	 * @return list<\DOMElement>
	 */
	private function cellBlocks(\DOMElement $container): array
	{
		$this->enter();
		$blocks = [];
		foreach ($container->childNodes as $node)
		{
			if (!$node instanceof \DOMElement || $node->namespaceURI !== self::W)
			{
				continue;
			}

			if ($node->localName === 'p' || $node->localName === 'tbl')
			{
				$blocks[] = $node;
			}
			elseif ($node->localName === 'sdt' && !$this->isTocBlock($node))
			{
				$content = DocxStyles::child($node, 'sdtContent');
				array_push($blocks, ...($content === null ? [] : $this->cellBlocks($content)));
			}
			elseif (in_array($node->localName, ['customXml', 'smartTag', 'ins', 'moveTo'], true))
			{
				array_push($blocks, ...$this->cellBlocks($node));
			}
		}
		$this->leave();

		return $blocks;
	}

	private function cellParagraph(\DOMElement $paragraph): string
	{
		$styleId = DocxStyles::value(DocxStyles::child(DocxStyles::child($paragraph, 'pPr'), 'pStyle'));
		if ($this->styles->isToc($styleId))
		{
			return '';
		}

		$this->textBoxes = [];
		$html = $this->inline($paragraph);
		foreach ($this->textBoxes as $textBox)
		{
			$text = $this->cell($textBox);
			$html .= ($html === '' || $text === '' ? '' : '<br>') . $text;
		}
		$this->textBoxes = [];

		return $html;
	}

	/**
	 * The text of a paragraph. Runs of the same look are joined, so that a word split into several runs by
	 * spell checking is not marked up piece by piece. A complex field (`fldChar`) spans several runs: of a
	 * hyperlink field the shown text becomes the link, of any other field the shown text is kept as it is.
	 */
	private function inline(\DOMElement $container): string
	{
		$this->enter();
		$html = '';
		$text = '';
		$format = '';
		/** @var list<array{instruction: string, separated: bool, link: bool}> $fields */
		$fields = [];
		$flush = function () use (&$html, &$text, &$format): void {
			$html .= $this->formatted($text, $format);
			$text = '';
		};

		foreach ($container->childNodes as $node)
		{
			if (!$node instanceof \DOMElement)
			{
				continue;
			}

			if ($node->namespaceURI === self::MC && $node->localName === 'AlternateContent')
			{
				$choice = $this->firstChoice($node);
				$flush();
				$html .= $choice === null ? '' : $this->inline($choice);

				continue;
			}

			if ($node->namespaceURI !== self::W)
			{
				continue;
			}

			if ($node->localName !== 'r')
			{
				$flush();
				$html .= $this->inlineContainer($node);

				continue;
			}

			$this->checkTime();
			if ($this->isHidden($node))
			{
				continue;
			}

			$runFormat = null;
			$pieces = 0;
			foreach ($this->runParts($node) as $part)
			{
				if (++$pieces % self::PIECES_PER_TIME_CHECK === 0)
				{
					$this->checkTime();
				}

				// Only a flag is read: a copy of the field would make every piece of its instruction copy it all.
				$isInstruction = $fields !== [] && !$fields[count($fields) - 1]['separated'];
				if ($part->localName === 'fldChar')
				{
					$flush();
					$html .= $this->fieldChar($part, $fields);

					continue;
				}
				if ($part->localName === 'instrText')
				{
					if ($isInstruction)
					{
						$fields[count($fields) - 1]['instruction'] .= $part->textContent;
					}

					continue;
				}
				if ($isInstruction)
				{
					continue;
				}

				$piece = $this->runPart($part);
				if ($piece === null)
				{
					continue;
				}
				if ($piece[0])
				{
					$runFormat ??= $this->runFormat($node);
					if ($runFormat !== $format)
					{
						$flush();
						$format = $runFormat;
					}
					$text .= $piece[1];
				}
				else
				{
					$flush();
					$html .= $piece[1];
				}
			}
		}
		$flush();
		foreach ($fields as $field)
		{
			$html .= $field['link'] ? $this->closeLink() : '';
		}
		$this->leave();

		return $html;
	}

	/**
	 * The pieces of a run. Of an alternative markup in it, a shape with a text box as Word writes one, the first
	 * choice is read, as of one between runs: the fallback repeats the same text.
	 *
	 * @return \Generator<\DOMElement>
	 */
	private function runParts(\DOMElement $run): \Generator
	{
		foreach ($run->childNodes as $part)
		{
			if (!$part instanceof \DOMElement)
			{
				continue;
			}

			if ($part->namespaceURI === self::W)
			{
				yield $part;
			}
			elseif ($part->namespaceURI === self::MC && $part->localName === 'AlternateContent')
			{
				$choice = $this->firstChoice($part);
				if ($choice !== null)
				{
					$this->enter();
					yield from $this->runParts($choice);
					$this->leave();
				}
			}
		}
	}

	private function inlineContainer(\DOMElement $node): string
	{
		switch ($node->localName)
		{
			case 'hyperlink':
				$relation = $this->rels[$node->getAttributeNS(self::R, 'id')] ?? null;

				return $this->link($relation !== null && $relation['external'] ? $relation['target'] : null, $node);
			case 'fldSimple':
				return $this->link($this->hyperlinkFieldTarget($node->getAttributeNS(self::W, 'instr')), $node);
			case 'sdt':
				$content = DocxStyles::child($node, 'sdtContent');

				return $content === null ? '' : $this->inline($content);
			case 'ins':
			case 'moveTo':
			case 'smartTag':
			case 'customXml':
				return $this->inline($node);
			default:
				return '';
		}
	}

	/**
	 * @param list<array{instruction: string, separated: bool, link: bool}> $fields
	 */
	private function fieldChar(\DOMElement $char, array &$fields): string
	{
		$type = $char->getAttributeNS(self::W, 'fldCharType');
		if ($type === 'begin')
		{
			$fields[] = ['instruction' => '', 'separated' => false, 'link' => false];

			return '';
		}
		if ($fields === [])
		{
			return '';
		}

		$last = count($fields) - 1;
		if ($type === 'separate' && !$fields[$last]['separated'])
		{
			$fields[$last]['separated'] = true;
			$href = $this->hyperlinkFieldTarget($fields[$last]['instruction']);
			if ($href !== null)
			{
				$fields[$last]['link'] = true;
				$this->linkDepth++;

				return '<a href="' . $this->escape($href) . '">';
			}

			return '';
		}
		if ($type === 'end')
		{
			$field = array_pop($fields);

			return $field['link'] ? $this->closeLink() : '';
		}

		return '';
	}

	/**
	 * @return array{bool, string}|null [is text, html]
	 */
	private function runPart(\DOMElement $part): ?array
	{
		switch ($part->localName)
		{
			case 't':
				return [true, $this->escape($part->textContent)];
			case 'tab':
			case 'ptab':
				return [true, ' '];
			case 'noBreakHyphen':
				return [true, '-'];
			case 'br':
				return $part->getAttributeNS(self::W, 'type') === 'page' ? null : [false, '<br>'];
			case 'cr':
				return [false, '<br>'];
			case 'footnoteReference':
				return $this->footnoteMark($part->getAttributeNS(self::W, 'id'));
			case 'drawing':
				return [false, $this->drawing($part)];
			case 'pict':
				return [false, $this->picture($part)];
			default:
				return null;
		}
	}

	private function drawing(\DOMElement $drawing): string
	{
		$this->collectTextBoxes($drawing);
		$blip = $drawing->getElementsByTagNameNS(self::A, 'blip')->item(0);
		if (!$blip instanceof \DOMElement || !$blip->hasAttributeNS(self::R, 'embed'))
		{
			return '';
		}

		$properties = $drawing->getElementsByTagNameNS(self::WP, 'docPr')->item(0);
		$alt = $properties instanceof \DOMElement ? $properties->getAttribute('descr') : '';

		return $this->image($blip->getAttributeNS(self::R, 'embed'), $alt);
	}

	private function picture(\DOMElement $picture): string
	{
		$this->collectTextBoxes($picture);
		$data = $picture->getElementsByTagNameNS(self::V, 'imagedata')->item(0);
		if (!$data instanceof \DOMElement || !$data->hasAttributeNS(self::R, 'id'))
		{
			return '';
		}

		return $this->image($data->getAttributeNS(self::R, 'id'), $data->getAttribute('alt'));
	}

	private function image(string $relationId, string $alt): string
	{
		$relation = $this->rels[$relationId] ?? null;
		if ($relation === null || $relation['external'])
		{
			return '';
		}

		$path = $this->resolve($relation['target']);
		if ($path === null || !$this->isMediaPath($path) || !$this->zip->has($path))
		{
			return '';
		}

		return '<img src="' . $this->escape(self::MEDIA_PREFIX . $path) . '" alt="' . $this->escape($alt) . '">';
	}

	/** The text boxes of a shape; one nested in another is read with the outer one. */
	private function collectTextBoxes(\DOMElement $shape): void
	{
		foreach ($shape->getElementsByTagNameNS(self::W, 'txbxContent') as $textBox)
		{
			$outer = $textBox->parentNode;
			while ($outer !== null && $outer !== $shape)
			{
				if ($outer instanceof \DOMElement && $outer->localName === 'txbxContent')
				{
					continue 2;
				}
				$outer = $outer->parentNode;
			}
			$this->textBoxes[] = $textBox;
		}
	}

	/**
	 * @return array{bool, string}|null
	 */
	private function footnoteMark(string $id): ?array
	{
		if ($this->readingFootnote || !isset($this->footnotes[$id]))
		{
			return null;
		}

		$this->footnoteNumbers[$id] ??= count($this->footnoteNumbers) + 1;
		$mark = '<sup>[' . $this->footnoteNumbers[$id] . ']</sup>';
		if ($this->linkDepth > 0)
		{
			$this->deferredMarks .= $mark;

			return null;
		}

		return [false, $mark];
	}

	private function footnoteList(?string $footnotesPart): string
	{
		if ($footnotesPart === null || $this->footnoteNumbers === [])
		{
			return '';
		}

		$this->rels = $this->loadRels($footnotesPart);
		$this->readingFootnote = true;
		$items = '';
		foreach (array_keys($this->footnoteNumbers) as $id)
		{
			$lines = [];
			foreach ($this->cellBlocks($this->footnotes[(string)$id]) as $block)
			{
				$line = $block->localName === 'p' ? trim($this->cellParagraph($block)) : '';
				if ($line !== '')
				{
					$lines[] = $line;
				}
			}
			$items .= '<li>' . implode('<br>', $lines) . '</li>';
		}
		$this->readingFootnote = false;

		return '<hr><ol>' . $items . '</ol>';
	}

	private function readFootnotes(?\DOMDocument $dom): void
	{
		if ($dom === null)
		{
			return;
		}

		foreach (DocxStyles::children($dom->documentElement, 'footnote') as $footnote)
		{
			$type = $footnote->getAttributeNS(self::W, 'type');
			if ($type === '' || $type === 'normal')
			{
				$this->footnotes[$footnote->getAttributeNS(self::W, 'id')] = $footnote;
			}
		}
	}

	private function runFormat(\DOMElement $run): string
	{
		$properties = DocxStyles::child($run, 'rPr');
		$format = '';
		foreach (['b' => 'b', 'i' => 'i', 'u' => 'u', 'strike' => 's', 'dstrike' => 's'] as $name => $mark)
		{
			$flag = DocxStyles::child($properties, $name);
			if ($flag !== null && !in_array(DocxStyles::value($flag), ['0', 'false', 'none'], true))
			{
				$format .= str_contains($format, $mark) ? '' : $mark;
			}
		}

		return $format;
	}

	private function formatted(string $text, string $format): string
	{
		if ($text === '' || $format === '' || trim($text) === '')
		{
			return $text;
		}

		// The spaces around stay outside the marks: markdown does not close an emphasis after a space.
		$inner = trim($text);
		$before = substr($text, 0, strlen($text) - strlen(ltrim($text)));
		$after = substr($text, strlen(rtrim($text)));
		$tags = ['b' => 'strong', 'i' => 'em', 'u' => 'u', 's' => 's'];
		foreach (str_split($format) as $mark)
		{
			$inner = '<' . $tags[$mark] . '>' . $inner . '</' . $tags[$mark] . '>';
		}

		return $before . $inner . $after;
	}

	private function isHidden(\DOMElement $run): bool
	{
		$vanish = DocxStyles::child(DocxStyles::child($run, 'rPr'), 'vanish');

		return $vanish !== null && !in_array(DocxStyles::value($vanish), ['0', 'false', 'none'], true);
	}

	private function isTocBlock(\DOMElement $sdt): bool
	{
		$gallery = $sdt->getElementsByTagNameNS(self::W, 'docPartGallery')->item(0);
		$properties = DocxStyles::child($sdt, 'sdtPr');

		return $gallery instanceof \DOMElement
			&& $properties !== null
			&& $gallery->parentNode?->parentNode === $properties
			&& stripos((string)DocxStyles::value($gallery), 'table of contents') !== false;
	}

	/** Of the alternatives of a newer markup the first is read, which is the one Word itself shows. */
	private function firstChoice(\DOMElement $alternate): ?\DOMElement
	{
		foreach ($alternate->childNodes as $node)
		{
			if ($node instanceof \DOMElement && $node->namespaceURI === self::MC && $node->localName === 'Choice')
			{
				return $node;
			}
		}

		return null;
	}

	private function hyperlinkFieldTarget(string $instruction): ?string
	{
		if (!preg_match(self::HYPERLINK_FIELD_PATTERN, $instruction, $matches))
		{
			return null;
		}
		if (preg_match(self::LOCAL_LINK_SWITCH_PATTERN, $instruction))
		{
			return null;
		}

		$href = trim($matches[1] !== '' ? $matches[1] : ($matches[2] ?? ''));

		return $href === '' ? null : $href;
	}

	/**
	 * The text of the element, as a link when there is a target: a link without text is no link.
	 */
	private function link(?string $href, \DOMElement $element): string
	{
		if ($href === null)
		{
			return $this->inline($element);
		}

		$this->linkDepth++;
		$content = $this->inline($element);
		$open = $content === '' ? '' : '<a href="' . $this->escape($href) . '">';

		return $open . $content . ($open === '' ? '' : '</a>') . $this->closeLink(false);
	}

	private function closeLink(bool $withTag = true): string
	{
		$this->linkDepth--;
		$html = $withTag ? '</a>' : '';
		if ($this->linkDepth === 0)
		{
			$html .= $this->deferredMarks;
			$this->deferredMarks = '';
		}

		return $html;
	}

	/**
	 * @throws ArticleImportException RESULT_TOO_LARGE past {@see MAX_TEXT_BYTES} written
	 */
	private function escape(string $text): string
	{
		$escaped = htmlspecialcharsbx($text, ENT_QUOTES | ENT_SUBSTITUTE | ENT_HTML5);
		$this->textBytes += strlen($escaped);
		if ($this->textBytes > $this->maxTextBytes)
		{
			throw new ArticleImportException(ArticleImportException::RESULT_TOO_LARGE, 'Too much text');
		}

		return $escaped;
	}

	/**
	 * @param array<string, array{target: string, external: bool, type: string}> $rels
	 */
	private function loadRelated(array $rels, string $type, string $default): ?\DOMDocument
	{
		$part = $this->relatedPart($rels, $type, $default);

		return $part === null ? null : $this->load($part);
	}

	/**
	 * The part of the given role. A part already read in another role, the text itself included, is none: its DOM
	 * would be built once more for nothing.
	 *
	 * @param array<string, array{target: string, external: bool, type: string}> $rels
	 */
	private function relatedPart(array $rels, string $type, string $default): ?string
	{
		$part = $default;
		foreach ($rels as $relation)
		{
			if (!$relation['external'] && str_ends_with($relation['type'], '/' . $type))
			{
				$part = $this->resolve($relation['target']) ?? $default;

				break;
			}
		}

		if (isset($this->readParts[$part]))
		{
			return null;
		}
		$this->readParts[$part] = true;

		return $part;
	}

	/**
	 * @return array<string, array{target: string, external: bool, type: string}>
	 */
	private function loadRels(string $part): array
	{
		$slash = strrpos($part, '/');
		$directory = $slash === false ? '' : substr($part, 0, $slash + 1);
		$dom = $this->load($directory . '_rels/' . substr($part, $slash === false ? 0 : $slash + 1) . '.rels');
		if ($dom === null)
		{
			return [];
		}

		$rels = [];
		foreach ($dom->documentElement->childNodes as $node)
		{
			if ($node instanceof \DOMElement && $node->localName === 'Relationship')
			{
				$rels[$node->getAttribute('Id')] = [
					'target' => $node->getAttribute('Target'),
					'external' => strcasecmp($node->getAttribute('TargetMode'), 'External') === 0,
					'type' => $node->getAttribute('Type'),
				];
			}
		}

		return $rels;
	}

	/**
	 * The path in the archive of a target of the main document, which is relative to `word/` unless it starts
	 * with a slash. A target leaving the archive resolves to nothing.
	 */
	private function resolve(string $target): ?string
	{
		$path = str_starts_with($target, '/') ? substr($target, 1) : 'word/' . $target;
		$segments = [];
		foreach (explode('/', $path) as $segment)
		{
			if ($segment === '..')
			{
				if ($segments === [])
				{
					return null;
				}
				array_pop($segments);
			}
			elseif ($segment !== '' && $segment !== '.')
			{
				$segments[] = $segment;
			}
		}

		return $segments === [] ? null : implode('/', $segments);
	}

	private function isMediaPath(string $path): bool
	{
		return str_starts_with($path, self::MEDIA_DIRECTORY)
			&& !in_array('..', explode('/', $path), true)
			&& !str_contains($path, '\\');
	}

	/**
	 * @throws ArticleImportException
	 */
	private function load(string $part): ?\DOMDocument
	{
		if (!$this->zip->has($part))
		{
			return null;
		}

		if ((int)$this->zip->size($part) > $this->maxPartBytes)
		{
			throw new ArticleImportException(ArticleImportException::TOO_LARGE, 'Too large ' . $part);
		}

		$xml = $this->zip->read($part);
		$this->assertUtf8($xml, $part);
		$this->nodes += MarkupNodes::xml($xml, $this->maxNodes - $this->nodes);
		if (stripos($xml, '<!DOCTYPE') !== false)
		{
			throw new ArticleImportException(ArticleImportException::DAMAGED, 'A DOCTYPE in ' . $part);
		}

		$dom = new \DOMDocument();
		$previous = libxml_use_internal_errors(true);
		try
		{
			$loaded = $dom->loadXML($xml, LIBXML_NONET);
		}
		finally
		{
			libxml_clear_errors();
			libxml_use_internal_errors($previous);
		}
		unset($xml);

		if (!$loaded || $dom->documentElement === null)
		{
			throw new ArticleImportException(ArticleImportException::DAMAGED, 'Malformed ' . $part);
		}
		if ($dom->doctype !== null)
		{
			throw new ArticleImportException(ArticleImportException::DAMAGED, 'A DOCTYPE in ' . $part);
		}

		return $dom;
	}

	/**
	 * A byte order mark of UTF-16 or UTF-32 and any other single-byte encoding are no valid UTF-8; UTF-16 without
	 * a mark is, but has zero bytes, which XML never has.
	 *
	 * @throws ArticleImportException
	 */
	private function assertUtf8(string $xml, string $part): void
	{
		if (str_contains($xml, "\0") || preg_match('//u', $xml) !== 1 || !$this->isDeclaredUtf8($xml))
		{
			throw new ArticleImportException(ArticleImportException::DAMAGED, 'Not UTF-8: ' . $part);
		}
	}

	/**
	 * A part declares no encoding but UTF-8, if it declares any. libxml takes a declaration only at the very start of
	 * a part, so only there it is looked for, and it is to end within {@see DECLARATION_BYTES}: a pattern gives up
	 * on a declaration padded out of reach, and the parser does not.
	 */
	private function isDeclaredUtf8(string $xml): bool
	{
		$head = substr($xml, 0, self::DECLARATION_BYTES);
		$isDeclared = preg_match(self::DECLARATION_PATTERN, $head);
		if ($isDeclared !== 1)
		{
			return $isDeclared === 0;
		}

		$end = strpos($head, '?>');
		$found = $end === false ? false : preg_match_all(self::ENCODING_PATTERN, substr($head, 0, $end), $matches);
		if ($found === false)
		{
			return false;
		}
		foreach ($matches[1] as $encoding)
		{
			if (strcasecmp(trim($encoding), 'UTF-8') !== 0)
			{
				return false;
			}
		}

		return true;
	}

	private function enter(): void
	{
		if (++$this->depth > self::MAX_DEPTH)
		{
			throw new ArticleImportException(ArticleImportException::DAMAGED, 'The document is nested too deep');
		}
		$this->checkTime();
	}

	private function leave(): void
	{
		$this->depth--;
	}

	private function checkTime(): void
	{
		if (time() > $this->deadline)
		{
			throw new ArticleImportException(ArticleImportException::TOO_LARGE, 'The document takes too long');
		}
	}
}
