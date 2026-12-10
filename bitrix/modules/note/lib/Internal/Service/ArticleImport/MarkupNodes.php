<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\ArticleImport;

/**
 * Bounds the nodes libxml would build of a markup before it is parsed: elements, texts, attributes and the texts of
 * their values. libxml takes the memory of a DOM past `memory_limit`, more than a hundred bytes a node. A tag of many
 * attributes is refused on its own: libxml checks every attribute of a tag against all the ones before it, and a tag
 * of tens of thousands of attributes takes minutes.
 *
 * The count is an upper bound whatever the markup holds: every `<` is taken for a node, nothing is skipped as a
 * comment, a CDATA section, a script or a value, since a markup can make the counter take for one what the parser does
 * not. It is to be taken of the very string handed to the parser.
 */
final class MarkupNodes
{
	/** A real tag has a dozen; the parser spends milliseconds on this many. */
	public const MAX_TAG_ATTRIBUTES = 256;
	/**
	 * Namespace declarations in scope of an element of XML: libxml looks a prefix up through all of them, for every
	 * element and attribute. Word declares a few dozen in the root and a couple more around a picture.
	 */
	public const MAX_XML_NAMESPACES = 256;

	/** Every attribute of XML is a name, an equals sign and a quoted value. */
	private const XML_ATTRIBUTE = '/=[\x20\t\r\n]*["\']/';
	/** An XML attribute takes four bytes at least: a name, an equals sign and two quotes. */
	private const XML_ATTRIBUTE_BYTES = 4;
	/** What XML reads up to its end whatever it holds, a `<` included, and that end. */
	private const XML_SECTIONS = ['<!--' => '-->', '<![CDATA[' => ']]>', '<?' => '?>'];
	/**
	 * Characters XML has none of: libxml ends a comment, a CDATA section or an instruction at one, and what follows
	 * is read as markup.
	 */
	private const XML_NOT_CHARACTER = '/[\x01-\x08\x0B\x0C\x0E-\x1F]|\xEF\xBF[\xBE\xBF]/';
	/** libxml reads an instruction to its end only past a name; at anything else it reads on from past the `<?`. */
	private const XML_INSTRUCTION_NAME_START = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ_:';
	/**
	 * Of HTML: `html`, `head`, `body`, the default doctype, and a text after the last `<` with the paragraph the parser
	 * opens for it.
	 */
	private const HTML_IMPLIED_NODES = 6;

	/** Blanks of the HTML parser of libxml before 2.14. */
	private const LEGACY_BLANKS = " \t\n\r";
	/** Blanks of the HTML5 tokenizer of libxml 2.14 and later. */
	private const SPACES = " \t\n\r\f";
	private const LEGACY_NAME_START = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ_:.';
	private const LEGACY_NAME = self::LEGACY_NAME_START . '0123456789-';
	/** The HTML parser before 2.14 reads a name in pieces of this many bytes, the rest is another name. */
	private const LEGACY_NAME_BYTES = 100;
	private const ASCII_LETTERS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
	private const SEEN_PRUNE_SIZE = 65536;
	/** Runs of characters kept of each kind, the latest ones of this many bytes and longer. */
	private const RUNS_KEPT = 4;
	private const RUN_KEPT_BYTES = 32;
	/**
	 * The work the reading of HTML tags may take: bytes looked at and attributes read, per byte of the markup. Real
	 * pages take one to three.
	 */
	private const HTML_STEPS_PER_BYTE = 16;
	private const HTML_STEPS_BASE = 65536;

	private readonly int $length;
	private readonly int $maxSteps;
	private int $steps = 0;
	/** @var array<int, int> Attributes a reading of libxml before 2.14 had at the start of an attribute. */
	private array $legacySeen = [];
	/** @var array<int, int> Attributes a reading of HTML5 had at the start of an attribute. */
	private array $html5Seen = [];
	/** @var array<string, list<array{int, int}>> The latest long runs of a kind of characters: where from and to. */
	private array $runs = [];

	private function __construct(private readonly string $markup)
	{
		$this->length = strlen($markup);
		$this->maxSteps = self::HTML_STEPS_PER_BYTE * $this->length + self::HTML_STEPS_BASE;
	}

	/**
	 * XML: an element and a text at most for every `<` but a closing tag's, which still may have a text after it;
	 * two nodes for an equals sign followed by a quote - an attribute and the text of its value. A raw `<` is not
	 * allowed in a value of XML, and the parser stops the attributes of a tag at one, so every attribute of a tag is
	 * between its `<` and the next one, whatever a comment or a CDATA section holds.
	 *
	 * @throws ArticleImportException TOO_LARGE past $maxNodes, past {@see MAX_TAG_ATTRIBUTES} in a tag or past
	 * {@see MAX_XML_NAMESPACES} in scope; DAMAGED if a pattern gives up on the markup.
	 */
	public static function xml(string $markup, int $maxNodes): int
	{
		$tags = substr_count($markup, '<');
		$attributes = self::matches(self::XML_ATTRIBUTE, $markup);
		$nodes = $tags - substr_count($markup, '</') + $tags + 1 + 2 * $attributes;
		if ($nodes > $maxNodes)
		{
			throw new ArticleImportException(ArticleImportException::TOO_LARGE, 'Too many nodes');
		}

		self::assertXmlTags($markup);

		return $nodes;
	}

	/**
	 * HTML: a `<` may start a tag anywhere the counter cannot tell a comment, a script or a value from the rest, and a
	 * value of HTML may hold a `<`. So every `<` is an element, a text before it and a paragraph the parser may open
	 * for that text, and a tag is read from every `<` a parser could take for a start tag, the way both parsers of
	 * libxml read it - the one before 2.14 and the HTML5 one - the larger count of attributes standing. The reading of
	 * a tag stops where an earlier reading came with as many attributes: what follows is counted already. A run of
	 * characters is read once: a reading from inside it takes its end.
	 *
	 * @throws ArticleImportException DAMAGED on a NUL byte, TOO_LARGE past $maxNodes, past
	 * {@see MAX_TAG_ATTRIBUTES} in a tag or past the work its tags may take to read.
	 */
	public static function html(string $markup, int $maxNodes): int
	{
		// The parser before 2.14 stops a value and a tag at a NUL; a page has none.
		if (str_contains($markup, "\0"))
		{
			throw new ArticleImportException(ArticleImportException::DAMAGED, 'NUL in the page');
		}

		$elements = 3 * substr_count($markup, '<') + self::HTML_IMPLIED_NODES;
		if ($elements > $maxNodes)
		{
			throw new ArticleImportException(ArticleImportException::TOO_LARGE, 'Too many nodes');
		}

		return $elements + 2 * (new self($markup))->htmlAttributes($maxNodes - $elements);
	}

	/**
	 * Every start tag: past {@see MAX_TAG_ATTRIBUTES} attributes it is refused. Every element: past
	 * {@see MAX_XML_NAMESPACES} namespace declarations in scope it is refused - an element is open from its start tag
	 * to the next closing tag the parser reads, and the parser reads one of every `</` but inside a comment, a CDATA
	 * section or an instruction. A markup those are not clear in is malformed for libxml too and is refused.
	 *
	 * @throws ArticleImportException
	 */
	private static function assertXmlTags(string $markup): void
	{
		$isMalformed = preg_match(self::XML_NOT_CHARACTER, $markup);
		if ($isMalformed !== 0)
		{
			throw new ArticleImportException(ArticleImportException::DAMAGED, 'Not a character of XML');
		}

		$length = strlen($markup);
		/** @var list<int> $declared Declarations of each open element. */
		$declared = [];
		$inScope = 0;
		$offset = 0;
		while (($open = strpos($markup, '<', $offset)) !== false)
		{
			foreach (self::XML_SECTIONS as $start => $end)
			{
				if (substr_compare($markup, $start, $open, strlen($start)) === 0)
				{
					if ($start === '<?' && strspn($markup, self::XML_INSTRUCTION_NAME_START, $open + 2, 1) === 0)
					{
						throw new ArticleImportException(ArticleImportException::DAMAGED, 'Not an instruction');
					}
					$close = strpos($markup, $end, $open + strlen($start));
					if ($close === false)
					{
						return;
					}
					$offset = $close + strlen($end);

					continue 2;
				}
			}

			$next = strpos($markup, '<', $open + 1);
			$offset = $next === false ? $length : $next;
			if (($markup[$open + 1] ?? '') === '/')
			{
				$inScope -= (int)array_pop($declared);

				continue;
			}

			$tag = substr($markup, $open, $offset - $open);
			if (
				strlen($tag) > self::MAX_TAG_ATTRIBUTES * self::XML_ATTRIBUTE_BYTES
				&& self::matches(self::XML_ATTRIBUTE, $tag) > self::MAX_TAG_ATTRIBUTES
			)
			{
				throw new ArticleImportException(ArticleImportException::TOO_LARGE, 'Too many attributes in a tag');
			}
			$declarations = substr_count($tag, 'xmlns');
			if ($inScope + $declarations > self::MAX_XML_NAMESPACES)
			{
				throw new ArticleImportException(ArticleImportException::TOO_LARGE, 'Too many namespaces');
			}
			if (!self::isEmptyXmlTag($tag))
			{
				$declared[] = $declarations;
				$inScope += $declarations;
			}
		}
	}

	/**
	 * A tag closed by `/>` for sure: up to its first `>` out of quotes, the `/` before it. Where the end of the tag
	 * is not clear, it is taken for an open one - its declarations stay in scope.
	 */
	private static function isEmptyXmlTag(string $tag): bool
	{
		$offset = 1;
		while (true)
		{
			$offset += strcspn($tag, '"\'>', $offset);
			$char = $tag[$offset] ?? '';
			if ($char === '>')
			{
				return $tag[$offset - 1] === '/';
			}
			if ($char === '')
			{
				return false;
			}

			$quote = strpos($tag, $char, $offset + 1);
			if ($quote === false)
			{
				return false;
			}
			$offset = $quote + 1;
		}
	}

	/**
	 * @throws ArticleImportException DAMAGED if the pattern gives up on the markup.
	 */
	private static function matches(string $pattern, string $markup): int
	{
		$count = preg_match_all($pattern, $markup);
		if ($count === false)
		{
			throw new ArticleImportException(ArticleImportException::DAMAGED, 'The markup cannot be read');
		}

		return $count;
	}

	/**
	 * @throws ArticleImportException
	 */
	private function htmlAttributes(int $maxAttributes): int
	{
		$markup = $this->markup;
		$legacy = 0;
		$html5 = 0;
		$offset = 0;
		while (($open = strpos($markup, '<', $offset)) !== false)
		{
			$offset = $open + 1;
			$next = $markup[$offset] ?? '';
			if ($next === '' || strspn($next, self::LEGACY_NAME_START) === 0)
			{
				continue;
			}

			$legacy += $this->legacyAttributes($offset);
			if (strspn($next, self::ASCII_LETTERS) === 1)
			{
				$html5 += $this->html5Attributes($offset);
			}
			if (2 * max($legacy, $html5) > $maxAttributes)
			{
				throw new ArticleImportException(ArticleImportException::TOO_LARGE, 'Too many nodes');
			}
			if (count($this->legacySeen) > self::SEEN_PRUNE_SIZE || count($this->html5Seen) > self::SEEN_PRUNE_SIZE)
			{
				$this->step(count($this->legacySeen) + count($this->html5Seen));
				$isAhead = static fn(int $position): bool => $position > $open;
				$this->legacySeen = array_filter($this->legacySeen, $isAhead, ARRAY_FILTER_USE_KEY);
				$this->html5Seen = array_filter($this->html5Seen, $isAhead, ARRAY_FILTER_USE_KEY);
			}
		}

		return max($legacy, $html5);
	}

	/**
	 * The attributes of a start tag as `htmlParseStartTag()` of libxml before 2.14 reads them, from past the `<`; a
	 * bogus one the parser skips counts too, so that the reading never takes more than the limit allows.
	 */
	private function legacyAttributes(int $offset): int
	{
		$markup = $this->markup;
		$offset = $this->legacyName($offset);
		$count = 0;
		while (true)
		{
			$this->step(1);
			$offset = $this->span($offset, self::LEGACY_BLANKS);
			$char = $markup[$offset] ?? '>';
			if ($char === '>' || ($char === '/' && ($markup[$offset + 1] ?? '') === '>'))
			{
				return $count;
			}
			if (($this->legacySeen[$offset] ?? -1) >= $count)
			{
				return $count;
			}
			$this->legacySeen[$offset] = $count;
			self::assertTagAttributes(++$count);

			if (strspn($char, self::LEGACY_NAME_START) === 0)
			{
				// Not a name: skipped up to a blank, a `>` or a `/>`.
				$end = $this->cspan($offset, self::LEGACY_BLANKS . '>');
				$offset = ($markup[$end] ?? '') === '>' && $markup[$end - 1] === '/' && $end - 1 > $offset
					? $end - 1
					: $end;

				continue;
			}

			$offset = $this->legacyName($offset);
			$value = $this->span($offset, self::LEGACY_BLANKS);
			if (($markup[$value] ?? '') === '=')
			{
				$offset = $this->valueEnd($this->span($value + 1, self::LEGACY_BLANKS), self::LEGACY_BLANKS);
			}
		}
	}

	/**
	 * The attributes of a start tag as the HTML5 tokenizer reads them, from past the `<`.
	 */
	private function html5Attributes(int $offset): int
	{
		$markup = $this->markup;
		$offset = $this->cspan($offset, self::SPACES . '/>');
		$count = 0;
		while (true)
		{
			$this->step(1);
			$offset = $this->span($offset, self::SPACES . '/');
			if ($offset >= $this->length || $markup[$offset] === '>')
			{
				return $count;
			}
			if (($this->html5Seen[$offset] ?? -1) >= $count)
			{
				return $count;
			}
			$this->html5Seen[$offset] = $count;
			self::assertTagAttributes(++$count);

			// The first character is a name's, an equals sign too.
			$offset = $this->span($this->cspan($offset + 1, self::SPACES . '/>='), self::SPACES);
			if (($markup[$offset] ?? '') === '=')
			{
				$offset = $this->valueEnd($this->span($offset + 1, self::SPACES), self::SPACES);
			}
		}
	}

	/**
	 * A name of the parser before 2.14: no longer than a piece it reads at a time.
	 */
	private function legacyName(int $offset): int
	{
		return min($this->span($offset, self::LEGACY_NAME), $offset + self::LEGACY_NAME_BYTES);
	}

	/**
	 * The end of a value: a quoted one runs to its quote, whatever it holds, an unquoted one - to a blank or `>`.
	 */
	private function valueEnd(int $offset, string $blanks): int
	{
		$quote = $this->markup[$offset] ?? '';
		if ($quote === '"' || $quote === "'")
		{
			return min($this->cspan($offset + 1, $quote) + 1, $this->length);
		}

		return $this->cspan($offset, $blanks . '>');
	}

	/** Past the characters of $chars from $offset. */
	private function span(int $offset, string $chars): int
	{
		return $this->run($offset, $chars, true);
	}

	/** Up to the first character of $chars from $offset. */
	private function cspan(int $offset, string $chars): int
	{
		return $this->run($offset, $chars, false);
	}

	private function run(int $offset, string $chars, bool $isIn): int
	{
		$kind = ($isIn ? '+' : '-') . $chars;
		foreach ($this->runs[$kind] ?? [] as [$from, $to])
		{
			if ($offset >= $from && $offset <= $to)
			{
				return $to;
			}
		}
		if ($offset >= $this->length)
		{
			return $offset;
		}

		$to = $offset + ($isIn ? strspn($this->markup, $chars, $offset) : strcspn($this->markup, $chars, $offset));
		$this->step($to - $offset);
		if ($to - $offset >= self::RUN_KEPT_BYTES)
		{
			$runs = $this->runs[$kind] ?? [];
			$runs[] = [$offset, $to];
			$this->runs[$kind] = array_slice($runs, -self::RUNS_KEPT);
		}

		return $to;
	}

	/**
	 * Whatever the markup, its tags are read in time linear in its length.
	 *
	 * @throws ArticleImportException
	 */
	private function step(int $steps): void
	{
		$this->steps += $steps;
		if ($this->steps > $this->maxSteps)
		{
			throw new ArticleImportException(ArticleImportException::TOO_LARGE, 'Too tangled tags');
		}
	}

	private static function assertTagAttributes(int $count): void
	{
		if ($count > self::MAX_TAG_ATTRIBUTES)
		{
			throw new ArticleImportException(ArticleImportException::TOO_LARGE, 'Too many attributes in a tag');
		}
	}
}
