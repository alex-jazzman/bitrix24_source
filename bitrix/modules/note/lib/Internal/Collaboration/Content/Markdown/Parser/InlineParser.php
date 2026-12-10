<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content\Markdown\Parser;

use Bitrix\Note\Internal\Collaboration\Content\Markdown\JsCompat;

/**
 * Reads the text of a paragraph, a heading or a table cell into inline nodes.
 *
 * The text is cut into items (pieces of text, code spans, breaks, atoms) in one pass. What can pair up
 * (emphasis, strikethrough, underline, highlight, colour markers) is kept as a list of delimiters and
 * paired up in one pass over that list; brackets are resolved as soon as they close. A pair is
 * recorded as a group over a range of items, the marks are put on the items in one sweep at the end, so
 * the work stays linear and the nesting of the marks is capped.
 */
final class InlineParser
{
	use InlinePairing;

	private const K_TEXT = 0;
	private const K_CODE = 1;
	private const K_BREAK = 2;
	private const K_ATOM = 3;

	private const MAX_DEPTH = 16;
	private const MAX_REPARSES = 6;
	private const MAX_COLORS = 14;
	private const MAX_COLOR_MARKER = 90;

	private const SPECIAL = '/[\\\\`*_~+=\[\]!<&@{\n]|(?i:(?:https?|ftp):\/\/)|www\./';
	private const EMAIL_LOCAL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789._+-';
	private const EMAIL_LABEL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-';
	private const ENTITIES = ['&amp;' => '&', '&lt;' => '<', '&gt;' => '>', '&quot;' => '"'];

	private const CLASS_OTHER = 0;
	private const CLASS_SPACE = 1;
	private const CLASS_PUNCT = 2;
	private const NOT_IN_ADDRESS = " \t\n\r\x00\x01\x02\x03\x04\x05\x06\x07\x08\x0B\x0C\x0E\x0F\x10\x11\x12\x13"
		. "\x14\x15\x16\x17\x18\x19\x1A\x1B\x1C\x1D\x1E\x1F\x7F";
	private const ANGLE_START = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789.!#$%&'*+/=?^_`{|}~-";

	/** @var array<int, int> */
	private static array $asciiClass = [];

	private string $text = '';
	private int $length = 0;
	private string $buffer = '';

	/** @var list<int> */
	private array $kind = [];
	/** @var list<mixed> */
	private array $str = [];
	/** @var array<int, list<array<string, mixed>>> */
	private array $marks = [];
	private int $count = 0;

	/** @var list<int> */
	private array $dItem = [];
	/** @var list<string> */
	private array $dChar = [];
	/** @var list<int> */
	private array $dCount = [];
	/** @var list<int> */
	private array $dOrig = [];
	/** @var list<bool> */
	private array $dZone = [];
	/** @var array<int, int> */
	private array $dZoneFrom = [];
	/** @var array<int, int> */
	private array $dZoneTo = [];
	/** @var list<bool> */
	private array $dOpen = [];
	/** @var list<bool> */
	private array $dClose = [];
	/** @var list<int> */
	private array $dPrev = [];
	/** @var list<int> */
	private array $dNext = [];
	/** @var list<int> */
	private array $dPos = [];
	/** @var array<int, string|null> */
	private array $dColor = [];
	private int $dTotal = 0;
	private int $dHead = -1;
	private int $dTail = -1;
	private int $colorsOpen = 0;

	/**
	 * Image, item, text start, delimiter, groups, depth.
	 *
	 * @var list<array{0: bool, 1: int, 2: int, 3: int, 4: int, 5: int}>
	 */
	private array $brackets = [];

	/** @var list<int> */
	private array $gFrom = [];
	/** @var list<int> */
	private array $gTo = [];
	/** @var list<array<string, mixed>> */
	private array $gMark = [];

	/** @var list<int>|null */
	private ?array $runPos = null;
	/** @var list<int> */
	private array $runLen = [];
	/** @var list<int> */
	private array $runNext = [];
	/** @var array<int, list<int>>|null */
	private ?array $runByLength = null;
	private int $runPointer = 0;
	private int $plainFrom = 0;
	private int $angleEnd = 0;
	private int $zoneFrom = 0;
	/** @var array<int, int> */
	private array $forbidden = [];
	/** @var array<int, int> */
	private array $mixEnd = [];
	/** @var list<array{0: int, 1: int, 2: list<int>}> */
	private array $tickMixes = [];
	/** @var array<int, true> */
	private array $dMix = [];
	/** @var array<int, true> */
	private array $unitEnds = [];
	/**
	 * Links (`l` and the start of the label) and code spans (`s` and the position) that are not made in this round,
	 * with the place a pair must not cross: [an opener before, a closer from, a closer before].
	 *
	 * @var array<string, array{0: int, 1: int, 2: int}>
	 */
	private array $suppressed = [];
	/** @var array<string, true> */
	private array $checked = [];
	/** @var array<int, int> bare addresses that a pair cuts, by the start, with the closer they end at */
	private array $urlCut = [];
	/** @var array<int, bool> whether the label that starts there is the label of a link, by the start */
	private array $linkLabels = [];
	/** @var array{0: int, 1: int} the run of the characters of an address found last: from, to */
	private array $addressRun = [0, 0];
	/** @var array{0: int, 1: int} the first `]` found last: looked for from, found at or the length */
	private array $nextClose = [0, -1];
	/** @var array<string, array{0: int, 1: int, 2: int}> */
	private array $suspects = [];
	/** @var list<array{0: int, 1: int}> */
	private array $pairLog = [];
	/** @var array<int, int> the pairs of backticks that are zones, from the start to the end */
	private array $tickZones = [];
	/** @var list<int> the zones of every form, in order */
	private array $zoneStart = [];
	/** @var list<int> */
	private array $zoneEnd = [];
	private int $zonePointer = 0;
	private ?ParenIndex $parens = null;
	private int $blankFrom = -1;
	private int $blankAt = -1;
	/** @var list<int> */
	private array $emailStart = [];
	/** @var list<int> */
	private array $emailEnd = [];
	private int $emailNext = 0;
	/** @var list<array{0: int, 1: int, 2: int}> */
	private array $tildeRuns = [];
	/** @var array<string, int> */
	private array $unclosedTitle = [];
	/** @var array{0: int, 1: int} an address in `<>` opened past the first and before the second fails as well */
	private array $angleDead = [-1, -1];
	private int $inertEnd = 0;

	public function __construct(private readonly ParseContext $context)
	{
		if (self::$asciiClass === [])
		{
			for ($i = 0; $i < 128; $i++)
			{
				$char = chr($i);
				if ($char === ' ' || $char === "\t" || $char === "\n" || $char === "\r" || $char === "\f")
				{
					self::$asciiClass[$i] = self::CLASS_SPACE;
				}
				elseif (isset(LinkSyntax::PUNCTUATION[$char]))
				{
					self::$asciiClass[$i] = self::CLASS_PUNCT;
				}
				else
				{
					self::$asciiClass[$i] = self::CLASS_OTHER;
				}
			}
		}
	}

	/**
	 * @return list<array<string, mixed>>
	 */
	public function parse(string $text): array
	{
		$this->forbidden = [];
		$this->mixEnd = [];
		$this->suppressed = [];
		$this->checked = [];
		$this->urlCut = [];
		$this->linkLabels = [];
		for ($round = 0;; $round++)
		{
			$result = $this->parseText($text);
			if ($round >= self::MAX_REPARSES)
			{
				return $result;
			}
			// the constructs that may give way to a pair come first: the mixes are judged on what is left then;
			// `&` rather than `&&`, so that both kinds of mixes are looked for in every round
			if (!$this->checkSuppressed() && (!$this->forbidTildeMixes() & !$this->cutTickMixes()))
			{
				return $result;
			}
		}
	}

	/**
	 * @return list<array<string, mixed>>
	 */
	private function parseText(string $text): array
	{
		$this->reset($text);
		$context = $this->context;
		$context->inlineWork($this->length);

		$pos = 0;
		$length = $this->length;
		while ($pos < $length)
		{
			if (preg_match(self::SPECIAL, $text, $found, PREG_OFFSET_CAPTURE, $pos) !== 1)
			{
				$this->buffer .= $pos === 0 ? $text : substr($text, $pos);

				break;
			}

			$at = $found[0][1];
			$email = $this->emailStart === [] ? -1 : $this->nextEmail($pos);
			// at the same place an address wins over an e-mail
			if ($email >= 0 && ($email < $at || ($email === $at && strlen($found[0][0]) === 1)))
			{
				$at = $email;
				$found[0][0] = '@';
			}
			if ($at > $pos)
			{
				$this->buffer .= substr($text, $pos, $at - $pos);
			}
			$context->inlineWork(1);
			if ($at === $email && $found[0][0] === '@')
			{
				$pos = $this->unit($at, $this->emailEnd[$this->emailNext++], null);

				continue;
			}

			$char = $text[$at];
			switch ($char)
			{
				case '\\':
					$next = $text[$at + 1] ?? '';
					if ($next === "\n" && $at + 2 < $length && strspn($text, " \t\n", $at + 2) < $length - $at - 2)
					{
						$this->flush();
						$this->push(self::K_BREAK, null);
						$pos = $at + 2;
						$this->plainFrom = $pos;
					}
					elseif ($next !== '' && isset(LinkSyntax::PUNCTUATION[$next]))
					{
						$this->buffer .= $next;
						$pos = $at + 2;
						$this->plainFrom = $pos;
					}
					else
					{
						$this->buffer .= '\\';
						$pos = $at + 1;
					}

					break;

				case "\n":
					$trailing = $this->trailingSpaces();
					if ($trailing >= 2 && strspn($text, " \t\n", $at + 1) < $length - $at - 1)
					{
						$this->buffer = substr($this->buffer, 0, -$trailing);
						$this->flush();
						$this->push(self::K_BREAK, null);
					}
					else
					{
						$this->buffer .= "\n";
					}
					$pos = $at + 1;

					break;

				case '`':
					$pos = $this->backticks($at);

					break;

				case '*':
				case '_':
					$pos = $this->emphasisRun($at, $char);

					break;

				case '~':
					$pos = $this->strikeRun($at);

					break;

				case '+':
				case '=':
					if (($text[$at + 1] ?? '') === $char)
					{
						$this->flush();
						$item = $this->push(self::K_TEXT, $char . $char);
						$this->addDelimiter($item, $char, 2, true, true, $at);
						$pos = $at + 2;
					}
					else
					{
						$this->buffer .= $char;
						$pos = $at + 1;
					}

					break;

				case '[':
					$pos = $this->openBracket($at);

					break;

				case '!':
					if (($text[$at + 1] ?? '') === '[')
					{
						$this->flush();
						$item = $this->push(self::K_TEXT, '![');
						$this->brackets[] = [true, $item, $at + 2, $this->dTail, count($this->gFrom), 0];
						$pos = $at + 2;
					}
					else
					{
						$this->buffer .= '!';
						$pos = $at + 1;
					}

					break;

				case ']':
					$pos = $this->closeBracket($at);

					break;

				case '<':
					$pos = $this->angle($at);

					break;

				case '&':
					$pos = $this->entity($at);

					break;

				case '@':
					$pos = $this->mention($at);

					break;

				case '{':
					$pos = $this->brace($at);

					break;

				default:
					$pos = $this->bareUrl($at, $found[0][0]);

					break;
			}
		}

		$this->flush();
		$context->checkMemory();
		$this->pair(-1, 0, $this->length);
		$context->checkMemory();
		$this->cutRuns();
		$this->sweepGroups();
		$context->checkMemory();

		return $this->output();
	}

	private function reset(string $text): void
	{
		$this->text = $text;
		$this->length = strlen($text);
		$this->buffer = '';
		$this->kind = [];
		$this->str = [];
		$this->marks = [];
		$this->count = 0;
		$this->dItem = [];
		$this->dChar = [];
		$this->dCount = [];
		$this->dOrig = [];
		$this->dZone = [];
		$this->dZoneFrom = [];
		$this->dZoneTo = [];
		$this->angleEnd = 0;
		$this->zoneFrom = 0;
		$this->dOpen = [];
		$this->dClose = [];
		$this->dPrev = [];
		$this->dNext = [];
		$this->dPos = [];
		$this->dColor = [];
		$this->dTotal = 0;
		$this->dHead = -1;
		$this->dTail = -1;
		$this->colorsOpen = 0;
		$this->brackets = [];
		$this->gFrom = [];
		$this->gTo = [];
		$this->gMark = [];
		$this->runPos = null;
		$this->runLen = [];
		$this->runNext = [];
		$this->runByLength = null;
		$this->runPointer = 0;
		$this->plainFrom = 0;
		$this->tildeRuns = [];
		$this->tickMixes = [];
		$this->dMix = [];
		$this->unitEnds = [];
		$this->suspects = [];
		$this->addressRun = [0, 0];
		$this->nextClose = [0, -1];
		$this->pairLog = [];
		$this->parens = null;
		$this->blankFrom = -1;
		$this->blankAt = -1;
		$this->findEmails();
		$this->findZones();
		$this->unclosedTitle = [];
		$this->angleDead = [-1, -1];
		$this->inertEnd = 0;
		$this->resetEmphasis();
	}

	private function flush(): void
	{
		if ($this->buffer !== '')
		{
			$this->push(self::K_TEXT, $this->buffer);
			$this->buffer = '';
		}
	}

	/**
	 * @param list<array<string, mixed>>|null $marks
	 */
	private function push(int $kind, mixed $value, ?array $marks = null): int
	{
		$item = $this->count++;
		$this->context->inlinePieces($this->count);
		$this->kind[$item] = $kind;
		$this->str[$item] = $value;
		if ($marks !== null)
		{
			$this->marks[$item] = $marks;
		}

		return $item;
	}

	private function backticks(int $at): int
	{
		$text = $this->text;
		$run = strspn($text, '`', $at);
		$mix = isset($this->forbidden[$at]);
		$close = $mix || isset($this->suppressed['s' . $at]) ? -1 : $this->closingRun($at);
		if ($close < 0)
		{
			if ($mix)
			{
				return $this->swallow($at, $this->forbidden[$at]);
			}

			return $this->tickMix($at, $this->mixEnd[$at] ?? $at + strspn($text, '~`', $at));
		}

		$content = str_replace("\n", ' ', substr($text, $at + $run, $close - $at - $run));
		$size = strlen($content);
		if (
			$size >= 2
			&& $content[0] === ' '
			&& $content[$size - 1] === ' '
			&& strspn($content, ' ') !== $size
		)
		{
			$content = substr($content, 1, -1);
		}

		$end = $close + $run;
		if (
			$this->dTotal > 0
			&& !isset($this->checked['s' . $at])
			&& strpbrk(substr($text, $at + $run, $close - $at - $run), '*_~') !== false
			&& ($this->tickZones[$at] ?? -1) !== $end
		)
		{
			// a code span that is not a pair of backticks to the emphasis before it does not hide its runs
			$this->suspects['s' . $at] = [$at, $at, $end];
		}

		$zone = $this->tickZones[$at] ?? -1;
		if ($zone > $end)
		{
			// the zone goes on over an escaped backtick that ends the code span
			$this->hide($at, $zone);
		}

		$this->flush();
		$this->push(self::K_CODE, $content, [['type' => 'code']]);
		$this->plainFrom = $end;

		return $close + $run;
	}

	/**
	 * The start of the run of backticks that closes the code span the run at $at opens, -1 when there is none.
	 */
	private function closingRun(int $at): int
	{
		if ($this->runPos === null)
		{
			$this->runPos = [];
			$this->runLen = [];
			$text = $this->text;
			$length = $this->length;
			for ($position = strcspn($text, '`'); $position < $length; $position += strcspn($text, '`', $position))
			{
				$run = strspn($text, '`', $position);
				$this->runPos[] = $position;
				$this->runLen[] = $run;
				$position += $run;
			}
			$total = count($this->runPos);
			$this->runNext = array_fill(0, $total, -1);
			$last = [];
			for ($i = $total - 1; $i >= 0; $i--)
			{
				$this->runNext[$i] = $last[$this->runLen[$i]] ?? -1;
				$last[$this->runLen[$i]] = $i;
			}
		}

		$total = count($this->runPos);
		while ($this->runPointer < $total && $this->runPos[$this->runPointer] < $at)
		{
			$this->runPointer++;
		}
		if (($this->runPos[$this->runPointer] ?? -1) !== $at)
		{
			return $this->closingAfterEscape($at, $this->runPointer - 1);
		}

		$next = $this->runNext[$this->runPointer];

		return $next < 0 ? -1 : $this->runPos[$next];
	}

	/**
	 * The run at $at is the rest of the run number $index after its first backtick was escaped.
	 */
	private function closingAfterEscape(int $at, int $index): int
	{
		if ($index < 0 || $this->runPos[$index] + $this->runLen[$index] <= $at)
		{
			return -1;
		}
		$length = $this->runPos[$index] + $this->runLen[$index] - $at;
		if ($this->runByLength === null)
		{
			$this->runByLength = [];
			foreach ($this->runLen as $i => $size)
			{
				$this->runByLength[$size][] = $i;
			}
		}
		$list = $this->runByLength[$length] ?? [];
		$low = 0;
		$high = count($list);
		while ($low < $high)
		{
			$middle = ($low + $high) >> 1;
			if ($list[$middle] > $index)
			{
				$high = $middle;
			}
			else
			{
				$low = $middle + 1;
			}
		}

		return isset($list[$low]) ? $this->runPos[$list[$low]] : -1;
	}

	private function emphasisRun(int $at, string $char): int
	{
		$run = strspn($this->text, $char, $at);
		if ($at < $this->inertEnd)
		{
			$this->buffer .= str_repeat($char, $run);

			return $at + $run;
		}

		$end = $at + $run;
		$tildeBefore = $at > 0 && $this->text[$at - 1] === '~' && $this->slashesBefore($at - 1) % 2 === 0;
		$tildeAfter = ($this->text[$end] ?? '') === '~';
		$beforeStd = isset($this->unitEnds[$at]) ? self::CLASS_PUNCT : $this->classBefore($at);
		$afterStd = $this->classAfter($end);
		$prevOk = $this->mayFollowPrevious($at);
		if ($char === '*')
		{
			// A tilde next to an asterisk run counts as an ordinary letter, not as punctuation
			$before = $tildeBefore ? self::CLASS_OTHER : $beforeStd;
			$after = $tildeAfter ? self::CLASS_OTHER : $afterStd;
			$open = $after !== self::CLASS_SPACE && ($after !== self::CLASS_PUNCT || $prevOk);
			$close = $before !== self::CLASS_SPACE
				&& ($before !== self::CLASS_PUNCT || $after === self::CLASS_SPACE || $after === self::CLASS_PUNCT);
		}
		else
		{
			$after = $tildeAfter ? self::CLASS_OTHER : $afterStd;
			$leftOpen = $after !== self::CLASS_SPACE && ($after !== self::CLASS_PUNCT || $prevOk);
			$leftStd = $afterStd !== self::CLASS_SPACE && ($afterStd !== self::CLASS_PUNCT || $prevOk);
			$right = $beforeStd !== self::CLASS_SPACE
				&& ($beforeStd !== self::CLASS_PUNCT
					|| $afterStd === self::CLASS_SPACE
					|| $afterStd === self::CLASS_PUNCT);
			$open = $leftOpen && (!$right || $beforeStd === self::CLASS_PUNCT);
			$close = $right && (!$leftStd || $afterStd === self::CLASS_PUNCT);
		}
		$this->flush();
		$item = $this->push(self::K_TEXT, str_repeat($char, $run));
		if ($open || $close)
		{
			$this->addDelimiter(
				$item,
				$char,
				$run,
				$open,
				$close,
				$at,
			);
			$this->dPlain[$this->dTotal - 1] = $this->plainFrom;
		}

		return $end;
	}

	private function strikeRun(int $at): int
	{
		$run = strspn($this->text, '~', $at);
		if ($at < $this->inertEnd)
		{
			$this->buffer .= str_repeat('~', $run);

			return $at + $run;
		}
		if (isset($this->forbidden[$at]))
		{
			return $this->swallow($at, $this->forbidden[$at]);
		}
		if ($run > 2)
		{
			$this->tildeRuns[] = [$at, $run, -1];
			$this->buffer .= str_repeat('~', $run);

			return $at + $run;
		}

		$this->tildeRuns[] = [$at, $run, $this->strikeDelimiter($at, $run)];

		return $at + $run;
	}

	/**
	 * Puts the run of one or two tildes as an item; the delimiter of it when it can open or close, -1 otherwise.
	 */
	private function strikeDelimiter(int $at, int $run): int
	{
		$before = $this->runBefore($at);
		$after = $this->classAfter($at + $run);
		$left = $after !== self::CLASS_SPACE
			&& ($after !== self::CLASS_PUNCT || $this->mayFollowPrevious($at));
		$right = $before !== self::CLASS_SPACE
			&& ($before !== self::CLASS_PUNCT || $after === self::CLASS_SPACE || $after === self::CLASS_PUNCT);

		$this->flush();
		$item = $this->push(self::K_TEXT, str_repeat('~', $run));
		$id = -1;
		if ($left || $right)
		{
			$id = $this->dTotal;
			$this->addDelimiter($item, '~', $run, $left, $right, $at);
			$this->dPlain[$id] = $this->plainFrom;
		}

		return $id;
	}

	/**
	 * Takes the mix of backticks and tildes as a text. The backticks of it still make a code span for the eye of the
	 * emphasis: what is inside of such a span closes nothing.
	 */
	private function swallow(int $from, int $to): int
	{
		$this->buffer .= substr($this->text, $from, $to - $from);
		$position = $from;
		while ($position < $to)
		{
			$position += strcspn($this->text, '`', $position);
			if ($position >= $to)
			{
				break;
			}
			$run = strspn($this->text, '`', $position);
			$zone = $this->tickZones[$position] ?? -1;
			if ($zone >= 0)
			{
				$this->hide($position, $zone);
			}
			$position += $run;
		}

		return $to;
	}

	/**
	 * A mix of backticks and tildes that starts with a run of no code span is a text: nothing opens in it. Its tildes
	 * can still close a strikethrough opened before it, then the mix ends there (see {@see cutTickMixes()}).
	 */
	private function tickMix(int $from, int $to): int
	{
		$tildes = [];
		$position = $from;
		while ($position < $to)
		{
			$ticks = strspn($this->text, '`', $position);
			if ($ticks > 0)
			{
				$this->swallow($position, $position + $ticks);
				$position += $ticks;

				continue;
			}

			$run = min(strspn($this->text, '~', $position), $to - $position);
			if ($run > 2)
			{
				$this->buffer .= str_repeat('~', $run);
			}
			else
			{
				$id = $this->strikeDelimiter($position, $run);
				if ($id >= 0)
				{
					$this->dMix[$id] = true;
					$tildes[] = $id;
				}
			}
			$position += $run;
		}
		if ($tildes !== [])
		{
			$this->tickMixes[] = [$from, $to, $tildes];
		}

		return $to;
	}

	/**
	 * A tilde of a mix that closed a strikethrough ends the mix: what follows it is read anew. Reports whether
	 * such a mix is found that was not known.
	 */
	private function cutTickMixes(): bool
	{
		$found = false;
		foreach ($this->tickMixes as [$from, $to, $tildes])
		{
			foreach ($tildes as $id)
			{
				if ($this->dCount[$id] === 0)
				{
					$end = $this->dPos[$id];
					if ($end < $to && ($this->mixEnd[$from] ?? PHP_INT_MAX) > $end)
					{
						$this->mixEnd[$from] = $end;
						$found = true;
					}

					break;
				}
			}
		}

		return $found;
	}

	/**
	 * What is opened before a link, a code span or a bare address and closes in it comes first: a construct that
	 * does not hide the runs in it is tried once without it; if a pair is made across its start then, it is not made,
	 * and an address ends before the closer.
	 */
	private function checkSuppressed(): bool
	{
		// the constructs not tried yet are the same through the whole check: the checked ones are all suppressed
		$untried = [];
		foreach ($this->suspects as $key => [, $start])
		{
			if (!isset($this->checked[$key]) && !isset($this->suppressed[$key]))
			{
				$untried[] = $start;
			}
		}
		sort($untried);

		$ranges = [];
		foreach ($this->suppressed as $key => $range)
		{
			if (!isset($this->checked[$key]) && !self::anyWithin($untried, $range[1], $range[2]))
			{
				$this->checked[$key] = true;
				$ranges[$key] = $range;
			}
		}

		$found = false;
		foreach ($this->firstClosers($ranges) as $key => $cut)
		{
			if ($key[0] === 'u' && $cut >= 0)
			{
				// a bare address ends where the pair closes
				$this->urlCut[$ranges[$key][1]] = $cut;
				unset($this->suppressed[$key]);
				$found = true;
			}
			elseif ($cut < 0)
			{
				unset($this->suppressed[$key]);
				$found = true;
			}
		}
		foreach ($this->suspects as $key => $range)
		{
			if (!isset($this->suppressed[$key]) && !isset($this->checked[$key]))
			{
				$this->suppressed[$key] = $range;
				$found = true;
			}
		}

		return $found;
	}

	/**
	 * @param list<int> $sorted
	 */
	private static function anyWithin(array $sorted, int $from, int $to): bool
	{
		$low = 0;
		$high = count($sorted);
		while ($low < $high)
		{
			$middle = ($low + $high) >> 1;
			if ($sorted[$middle] < $from)
			{
				$low = $middle + 1;
			}
			else
			{
				$high = $middle;
			}
		}

		return isset($sorted[$low]) && $sorted[$low] < $to;
	}

	/**
	 * The first closer of a pair opened before each range that closes within it, -1 when there is none. The ranges
	 * are taken from the latest opener down and the pairs opened at or after it are dropped on the way, so each pair
	 * and each range costs a logarithm, not a pass over all the pairs.
	 *
	 * @param array<string, array{0: int, 1: int, 2: int}> $ranges
	 * @return array<string, int> in the order of the ranges
	 */
	private function firstClosers(array $ranges): array
	{
		$cuts = array_fill_keys(array_keys($ranges), -1);
		if ($ranges === [] || $this->pairLog === [])
		{
			return $cuts;
		}

		$closers = array_values(array_unique(array_column($this->pairLog, 1)));
		sort($closers);
		$slotOf = array_flip($closers);
		$size = count($closers);
		$alive = array_fill(0, $size, 0);
		$pairs = $this->pairLog;
		foreach ($pairs as [, $closer])
		{
			$alive[$slotOf[$closer]]++;
		}
		usort($pairs, static fn (array $a, array $b): int => $b[0] <=> $a[0]);
		$order = array_keys($ranges);
		usort($order, static fn (string $a, string $b): int => $ranges[$b][0] <=> $ranges[$a][0]);

		// the next slot that still has a pair, with the path compressed as it is walked
		$next = range(0, $size);
		$pair = 0;
		$total = count($pairs);
		foreach ($order as $key)
		{
			[$before, $from, $to] = $ranges[$key];
			for (; $pair < $total && $pairs[$pair][0] >= $before; $pair++)
			{
				$slot = $slotOf[$pairs[$pair][1]];
				if (--$alive[$slot] === 0)
				{
					$next[$slot] = $slot + 1;
				}
			}

			$low = 0;
			$high = $size;
			while ($low < $high)
			{
				$middle = ($low + $high) >> 1;
				if ($closers[$middle] < $from)
				{
					$low = $middle + 1;
				}
				else
				{
					$high = $middle;
				}
			}
			$root = $low;
			while ($next[$root] !== $root)
			{
				$root = $next[$root];
			}
			while ($low !== $root)
			{
				$parent = $next[$low];
				$next[$low] = $root;
				$low = $parent;
			}
			if ($root < $size && $closers[$root] < $to)
			{
				$cuts[$key] = $closers[$root];
			}
		}

		return $cuts;
	}

	private function forbidTildeMixes(): bool
	{
		$found = false;
		foreach ($this->tildeRuns as [$at, $run, $id])
		{
			if (($id >= 0 && $this->dCount[$id] === 0) || isset($this->forbidden[$at]))
			{
				continue;
			}

			$end = $at + strspn($this->text, '~`', $at);
			if ($end > $at + $run)
			{
				$this->forbidden[$at] = $end;
				$found = true;
			}
		}

		return $found;
	}

	/**
	 * Whether a run that is followed by punctuation may open: the last character of the plain text before it
	 * is missing, a space or punctuation other than an asterisk. Underscores of the plain text are skipped.
	 * An asterisk that ends a run able to open is no obstacle if that run is spent on an emphasis: the run is
	 * remembered, the pairing checks it afterwards.
	 */
	private function mayFollowPrevious(int $at): bool
	{
		$index = $at - 1;
		while ($index >= $this->plainFrom && $this->text[$index] === '_')
		{
			$index--;
		}
		if ($index < $this->plainFrom)
		{
			return true;
		}

		if ($this->text[$index] === '*')
		{
			$tail = $this->dTail;
			if (
				$index === $at - 1
				&& $tail >= 0
				&& $this->dChar[$tail] === '*'
				&& $this->dOpen[$tail]
				&& $this->dPos[$tail] + $this->dOrig[$tail] === $at
			)
			{
				return true;
			}

			return false;
		}

		$class = $this->classBefore($index + 1);

		return $class === self::CLASS_SPACE || $class === self::CLASS_PUNCT;
	}

	/**
	 * What a run at the position sees before it: an address, an e-mail or an autolink that ends there is a unit, it
	 * looks like punctuation to the run.
	 */
	private function runBefore(int $position): int
	{
		return isset($this->unitEnds[$position]) ? self::CLASS_PUNCT : $this->classBefore($position);
	}

	private function classBefore(int $position): int
	{
		if ($position <= 0)
		{
			return self::CLASS_SPACE;
		}

		$byte = ord($this->text[$position - 1]);
		if ($byte < 0x80)
		{
			return self::$asciiClass[$byte];
		}

		$start = $position - 1;
		while ($start > 0 && (ord($this->text[$start]) & 0xC0) === 0x80)
		{
			$start--;
		}

		return self::unicodeClass(substr($this->text, $start, $position - $start));
	}

	private function classAfter(int $position): int
	{
		if ($position >= $this->length)
		{
			return self::CLASS_SPACE;
		}

		$byte = ord($this->text[$position]);
		if ($byte < 0x80)
		{
			return self::$asciiClass[$byte];
		}

		$size = $byte >= 0xF0 ? 4 : ($byte >= 0xE0 ? 3 : 2);

		return self::unicodeClass(substr($this->text, $position, $size));
	}

	private static function unicodeClass(string $char): int
	{
		if (preg_match('/^\p{Zs}$/u', $char) === 1)
		{
			return self::CLASS_SPACE;
		}

		return preg_match('/^[\p{P}\p{S}]$/u', $char) === 1 ? self::CLASS_PUNCT : self::CLASS_OTHER;
	}

	private function addDelimiter(
		int $item,
		string $char,
		int $count,
		bool $open,
		bool $close,
		int $position,
		?string $color = null,
	): void
	{
		$id = $this->dTotal++;
		$this->dZone[$id] = $position < $this->angleEnd;
		if ($this->dZone[$id])
		{
			$this->dZoneFrom[$id] = $this->zoneFrom;
			$this->dZoneTo[$id] = $this->angleEnd;
		}
		elseif ($this->zoneStart !== [] && ($char === '*' || $char === '_' || $char === '~'))
		{
			$zone = $this->zoneAt($position);
			if ($zone >= 0)
			{
				$this->dZone[$id] = true;
				$this->dZoneFrom[$id] = $this->zoneStart[$zone];
				$this->dZoneTo[$id] = $this->zoneEnd[$zone];
			}
		}
		$this->dItem[$id] = $item;
		$this->dChar[$id] = $char;
		$this->dCount[$id] = $count;
		$this->dOrig[$id] = $count;
		$this->dOpen[$id] = $open;
		$this->dClose[$id] = $close;
		$this->dPos[$id] = $position;
		$this->dColor[$id] = $color;
		$this->dPrev[$id] = $this->dTail;
		$this->dNext[$id] = -1;
		if ($this->dTail >= 0)
		{
			$this->dNext[$this->dTail] = $id;
		}
		else
		{
			$this->dHead = $id;
		}
		$this->dTail = $id;
		if ($char === 'c' && $open)
		{
			$this->colorsOpen++;
		}
	}

	private function unlink(int $id): void
	{
		$previous = $this->dPrev[$id];
		$next = $this->dNext[$id];
		if ($previous >= 0)
		{
			$this->dNext[$previous] = $next;
		}
		else
		{
			$this->dHead = $next;
		}
		if ($next >= 0)
		{
			$this->dPrev[$next] = $previous;
		}
		else
		{
			$this->dTail = $previous;
		}
		if ($this->dChar[$id] === 'c' && $this->dOpen[$id])
		{
			$this->colorsOpen--;
		}
	}

	/**
	 * Pairs the delimiters that come after $bottom: every closer takes the nearest opener of its kind.
	 */
	private function pair(int $bottom, int $from, int $to): void
	{
		$this->planPairs($bottom, $from, $to);
	}

	private function trimItems(int $from, int $to): void
	{
		for ($i = $from; $i <= $to; $i++)
		{
			if ($this->kind[$i] !== self::K_TEXT)
			{
				break;
			}
			$trimmed = ltrim($this->str[$i], " \t\n");
			$this->str[$i] = $trimmed;
			if ($trimmed !== '')
			{
				break;
			}
		}

		for ($i = $to; $i >= $from; $i--)
		{
			if ($this->kind[$i] !== self::K_TEXT)
			{
				break;
			}
			$trimmed = rtrim($this->str[$i], " \t\n");
			$this->str[$i] = $trimmed;
			if ($trimmed !== '')
			{
				break;
			}
		}
	}

	private function openBracket(int $at): int
	{
		$text = $this->text;
		if (substr($text, $at, 7) === '[[date ')
		{
			if (preg_match('/\G\[\[date ([0-9]{4})-([0-9]{2})-([0-9]{2})\]\]/', $text, $date, 0, $at) === 1)
			{
				$year = (int)$date[1];
				if ($year > 0 && checkdate((int)$date[2], (int)$date[3], $year))
				{
					$this->flush();
					$this->push(self::K_ATOM, [
						'type' => 'noteDate',
						'attrs' => ['value' => $date[1] . '-' . $date[2] . '-' . $date[3]],
					]);

					$this->plainFrom = $at + 19;

					return $at + 19;
				}
			}
		}

		$this->flush();
		$item = $this->push(self::K_TEXT, '[');
		$this->brackets[] = [false, $item, $at + 1, $this->dTail, count($this->gFrom), 0];

		return $at + 1;
	}

	private function closeBracket(int $at): int
	{
		if ($this->brackets === [])
		{
			$this->buffer .= ']';

			return $at + 1;
		}

		[$image, $item, $start, $delimiter, $groups, $depth] = array_pop($this->brackets);
		$this->flush();

		if ($this->brackets !== [])
		{
			$top = count($this->brackets) - 1;
			$this->brackets[$top][5] = max($this->brackets[$top][5], $depth + 1);
		}

		// A label holds brackets that hold no brackets of their own.
		$target = $depth > 1 || isset($this->suppressed['l' . $start]) ? null : $this->linkTarget($at, $start);
		if ($target !== null && $this->brackets !== [] && $this->outerLabelEnds($at, $target[2]))
		{
			$target = null;
		}
		if ($target === null)
		{
			$this->buffer .= ']';
			$zone = $depth === 0 && !isset($this->suppressed['l' . $start]) ? $this->zoneEnd($start, $at) : -1;
			if ($zone >= 0)
			{
				$this->hideZone($delimiter, $start - 1, $zone);
			}

			return $at + 1;
		}

		[$href, $title, $end, $defined] = $target;
		if ($defined)
		{
			// the address is not in the text of the use, and the use reads it as an inline link reads its own
			$this->context->inlineWork(strlen($href) + strlen($title ?? ''));
		}
		if (
			$delimiter >= 0
			&& !isset($this->checked['l' . $start])
			&& $this->text[$end - 1] === ')'
			&& strpbrk(substr($this->text, $start, $end - $start), '*_~') !== false
			&& ($depth > 0 || $this->zoneEnd($start, $at) !== $end)
		)
		{
			// an inline link that is not a zone does not hide its runs from the emphasis before it
			$this->suspects['l' . $start] = [$start - 1, $start, $end];
		}
		if ($image)
		{
			$alt = strtr(substr($this->text, $start, $at - $start), ['\\[' => '[', '\\]' => ']']);
			$this->truncate($item, $groups);
			$source = LinkPolicy::imageSource($href);
			if ($source === null)
			{
				if ($alt !== '')
				{
					$this->push(self::K_ATOM, ['type' => 'text', 'text' => $alt]);
				}
			}
			else
			{
				$this->push(self::K_ATOM, [
					'type' => 'image',
					'attrs' => ['src' => $source, 'alt' => $alt, 'title' => $title],
				]);
			}
			$this->plainFrom = $end;

			return $end;
		}

		$this->pair($delimiter, $start, $at);
		while ($this->dTail !== $delimiter)
		{
			$this->unlink($this->dTail);
		}

		$this->str[$item] = '';
		if (!LinkPolicy::accepts($href))
		{
			// the editor makes no link of it: the label stays
			$this->context->linkRefused = true;
		}
		elseif ($item + 1 <= $this->count - 1)
		{
			$this->gFrom[] = $item + 1;
			$this->gTo[] = $this->count - 1;
			$this->gMark[] = $this->context->linkMark($href, $title);
		}
		$this->plainFrom = $end;

		return $end;
	}

	/**
	 * Makes the text from $from to $to a zone for the runs that come in it.
	 */
	private function hide(int $from, int $to): void
	{
		if ($to > $this->angleEnd)
		{
			if ($this->angleEnd <= $from)
			{
				$this->zoneFrom = $from;
			}
			$this->angleEnd = $to;
		}
	}

	/**
	 * Whether the open bracket around the link that has `]` at $at and ends at $end has a label of its own that ends
	 * in the address of the link and is followed by a link target: what starts first is made first.
	 */
	private function outerLabelEnds(int $at, int $end): bool
	{
		$outer = $this->brackets[count($this->brackets) - 1];
		$text = $this->text;
		for ($close = $at + 1; $close < $end; $close++)
		{
			$close += strcspn($text, ']\\', $close);
			if ($close >= $end)
			{
				break;
			}
			if ($text[$close] === '\\')
			{
				$close++;

				continue;
			}
			if ($this->isLabel($outer[2], $close) && $this->linkTarget($close, $outer[2]) !== null)
			{
				return true;
			}
		}

		return false;
	}

	/**
	 * A `[label](...)` that is not a link is still hidden from the emphasis around it, as far as it has the shape of a
	 * link: nothing in it closes, and what opens outside does not see it.
	 */
	private function hideZone(int $delimiter, int $start, int $end): void
	{
		$this->hide($start, $end);
		$colors = 0;
		for ($id = $delimiter >= 0 ? $this->dNext[$delimiter] : $this->dHead; $id >= 0; $id = $this->dNext[$id])
		{
			$char = $this->dChar[$id];
			if ($char === 'c')
			{
				$colors += $this->dOpen[$id] ? 1 : ($colors > 0 ? -1 : 0);
			}
			elseif ($colors === 0 && ($char === '*' || $char === '_' || $char === '~'))
			{
				$this->dZone[$id] = true;
				$this->dZoneFrom[$id] = $start;
				$this->dZoneTo[$id] = $end;
			}
		}
	}

	/**
	 * The end of the `[label](address)` that starts at the label $start and has `]` at $at, taken by its shape alone:
	 * a label with no backticks but whole pairs of runs of one length, an address up to the first `)` that is not in
	 * parentheses of one level; -1 when it has no such shape.
	 */
	private function zoneEnd(int $start, int $at): int
	{
		$text = $this->text;
		if (($text[$at + 1] ?? '') !== '(')
		{
			return -1;
		}

		for ($index = $start; $index < $at;)
		{
			$char = $text[$index];
			if ($char === '\\')
			{
				$index += isset(LinkSyntax::PUNCTUATION[$text[$index + 1] ?? '']) ? 2 : 1;
			}
			elseif ($char === '`')
			{
				$run = strspn($text, '`', $index);
				$close = $this->zoneTicks($index + $run, $at);
				if ($close < 0 || strspn($text, '`', $close) !== $run)
				{
					return -1;
				}
				$index = $close + $run;
			}
			else
			{
				$index++;
			}
		}

		return ($this->parens ??= new ParenIndex($text))->shallowEnd($at + 2);
	}

	/**
	 * Where the chain of characters that an address may hold ends, from $at on. The answers come in growing order
	 * along a line: the last one is kept.
	 */
	private function blankAfter(int $at): int
	{
		if ($at < $this->blankFrom || $at > $this->blankAt)
		{
			$this->blankFrom = $at;
			$this->blankAt = $at + strcspn($this->text, self::NOT_IN_ADDRESS, $at);
		}

		return $this->blankAt;
	}

	/**
	 * Finds the zones from left to right as far as they decide which pairs of backticks are zones: a pair that
	 * lies in an earlier zone of another form is not one.
	 */
	private function findZones(): void
	{
		$this->tickZones = [];
		$this->zoneStart = [];
		$this->zoneEnd = [];
		$this->zonePointer = 0;
		$text = $this->text;
		if (strpbrk($text, '`<[') === false)
		{
			return;
		}

		$length = $this->length;
		$lastAngle = strrpos($text, '>');
		$lastAngle = $lastAngle === false ? -1 : $lastAngle;
		$at = 0;
		while (true)
		{
			$at += strcspn($text, '\\`<[', $at);
			if ($at >= $length)
			{
				break;
			}

			$char = $text[$at];
			if ($char === '\\')
			{
				$at += isset(LinkSyntax::PUNCTUATION[$text[$at + 1] ?? '']) ? 2 : 1;
			}
			elseif ($char === '`')
			{
				$run = strspn($text, '`', $at);
				$close = $this->zoneTicks($at + $run, $length);
				if ($close >= 0 && strspn($text, '`', $close) === $run)
				{
					$this->tickZones[$at] = $close + $run;
					$this->zoneStart[] = $at;
					$this->zoneEnd[] = $close + $run;
					$at = $close + $run;
				}
				else
				{
					$at += $run;
				}
			}
			elseif ($char === '<' && $at > $lastAngle)
			{
				$at += strspn($text, '<', $at);
			}
			else
			{
				$end = $char === '<' ? $this->angleZoneEnd($at) : $this->formZoneEnd($at);
				if ($end > 0)
				{
					$this->zoneStart[] = $at;
					$this->zoneEnd[] = $end;
				}
				$at = $end > 0 ? $end : $at + 1;
			}
		}
	}

	/**
	 * The zone of the scan in advance that holds the position, or -1.
	 */
	private function zoneAt(int $position): int
	{
		$count = count($this->zoneStart);
		if ($this->zonePointer > 0 && $this->zoneStart[$this->zonePointer - 1] > $position)
		{
			$this->zonePointer = 0;
		}
		while ($this->zonePointer < $count && $this->zoneEnd[$this->zonePointer] <= $position)
		{
			$this->zonePointer++;
		}

		return $this->zonePointer < $count && $this->zoneStart[$this->zonePointer] <= $position
			? $this->zonePointer
			: -1;
	}

	/**
	 * The end of `<`, a character that is not blank, anything but `<` and `>`, then `>`; -1 if there is none.
	 */
	private function angleZoneEnd(int $at): int
	{
		$text = $this->text;
		if (strpos(" \t\n", $text[$at + 1] ?? ' ') !== false)
		{
			return -1;
		}

		$index = $at + 1;
		while (true)
		{
			$index += strcspn($text, '<>\\', $index);
			$char = $text[$index] ?? '';
			if ($char !== '\\')
			{
				break;
			}
			$index += isset(LinkSyntax::PUNCTUATION[$text[$index + 1] ?? '']) ? 2 : 1;
		}
		$this->context->inlineWork($index - $at);

		return $char === '>' ? $index + 1 : -1;
	}

	/**
	 * The end of the shape of a link `[label](address)` that starts at $at, or -1.
	 */
	private function formZoneEnd(int $at): int
	{
		$text = $this->text;
		$index = $at + 1;
		while ($index < $this->length)
		{
			$char = $text[$index];
			if ($char === '\\')
			{
				$index += isset(LinkSyntax::PUNCTUATION[$text[$index + 1] ?? '']) ? 2 : 1;
			}
			elseif ($char === '`')
			{
				$run = strspn($text, '`', $index);
				$close = $this->zoneTicks($index + $run, $this->length);
				if ($close < 0 || strspn($text, '`', $close) !== $run)
				{
					return -1;
				}
				$index = $close + $run;
			}
			elseif ($char === '[')
			{
				return -1;
			}
			elseif ($char === ']')
			{
				return $this->zoneEnd($at + 1, $index);
			}
			else
			{
				$index++;
			}
		}

		return -1;
	}

	/**
	 * Where the backticks that close a pair opened before $from stand, when the content is not empty and has no
	 * backticks of its own and the pair ends before $to; -1 otherwise.
	 */
	private function zoneTicks(int $from, int $to): int
	{
		$text = $this->text;
		for ($index = $from; $index < $to; $index++)
		{
			$char = $text[$index];
			if ($char === '`')
			{
				return $index > $from ? $index : -1;
			}
			if ($char === '\\' && isset(LinkSyntax::PUNCTUATION[$text[$index + 1] ?? '']))
			{
				$index++;
			}
		}

		return -1;
	}

	private function truncate(int $item, int $groups): void
	{
		while ($this->dTail >= 0 && $this->dItem[$this->dTail] >= $item)
		{
			$this->unlink($this->dTail);
		}
		$first = $this->dTotal;
		while ($first > 0 && $this->dItem[$first - 1] >= $item)
		{
			$first--;
		}
		for ($id = $first; $id < $this->dTotal; $id++)
		{
			unset($this->runCut[$id], $this->runMark[$id]);
		}

		for ($i = $this->count - 1; $i >= $item; $i--)
		{
			unset($this->kind[$i], $this->str[$i], $this->marks[$i]);
		}
		$this->count = $item;
		array_splice($this->gFrom, $groups);
		array_splice($this->gTo, $groups);
		array_splice($this->gMark, $groups);
	}

	/**
	 * What follows the closing bracket at $at: `(destination "title")` or a reference.
	 *
	 * @return array{0: string, 1: ?string, 2: int, 3: bool}|null address, title, the position after the whole link
	 *         and whether the address is the one of a definition
	 */
	private function linkTarget(int $at, int $start): ?array
	{
		$text = $this->text;
		$next = $text[$at + 1] ?? '';
		if (!$this->isLabel($start, $at))
		{
			return null;
		}
		if ($next === '(')
		{
			$inline = $this->inlineTarget($at + 1);
			if ($inline !== null)
			{
				return [...$inline, false];
			}
		}

		if ($this->context->definitions === [])
		{
			return null;
		}

		$end = $at + 1;
		$label = substr($text, $start, $at - $start);
		if ($next === '[')
		{
			$stop = $at + 2;
			while (true)
			{
				$stop += strcspn($text, '[]\\', $stop);
				$char = $text[$stop] ?? '';
				if ($char === '\\')
				{
					$stop += 2;

					continue;
				}

				break;
			}
			if (($text[$stop] ?? '') === ']')
			{
				$reference = substr($text, $at + 2, $stop - $at - 2);
				$label = $reference === '' ? $label : $reference;
				$end = $stop + 1;
			}
		}

		if (!LinkSyntax::isLabelLength(strlen($label)))
		{
			return null;
		}

		$definition = $this->context->definitions[LinkSyntax::normalizeLabel($label)] ?? null;

		return $definition === null ? null : [$definition['href'], $definition['title'], $end, true];
	}

	/**
	 * `(address "title")` after the closing bracket: the address in `<...>`, or the longest run without spaces after
	 * which the rest of the form is read. A parenthesis of the address that has no pair closes the link on itself.
	 *
	 * @return array{0: string, 1: ?string, 2: int}|null
	 */
	private function inlineTarget(int $open): ?array
	{
		$text = $this->text;
		$start = LinkSyntax::skipSpace($text, $open + 1);
		if (($text[$start] ?? '') === '<')
		{
			$angle = $this->angleDestination($start);
			$tail = $angle === null ? null : $this->linkTail($angle[1]);

			return $tail === null ? null : [LinkSyntax::unescape($angle[0], false), $tail[0], $tail[1]];
		}

		$end = $this->blankAfter($start);
		$tail = $this->linkTail($end);
		$parens = $this->parens ??= new ParenIndex($text);
		if ($tail === null)
		{
			$last = $end > $start ? $parens->lastClose($start, $end) : -1;
			if ($last < 0)
			{
				return null;
			}
			$end = $last;
			$tail = [null, $last + 1];
		}

		if ($parens->lastClose($start, $end) >= 0)
		{
			$extra = $parens->firstExtraClose($start, $end);
			if ($extra >= 0)
			{
				// The end is counted from the bracket as if no space stood before the address.
				$stop = max($open + 1, $open + 2 + $extra - $start - ($start - $open - 1));
				$this->context->inlineWork($extra - $start + 1);

				return [LinkSyntax::unescape(substr($text, $start, $extra - $start), false), null, $stop];
			}
			if ($parens->balance($start, $end) < 0)
			{
				return null;
			}
		}

		$this->context->inlineWork($end - $start + 1);

		return [LinkSyntax::unescape(substr($text, $start, $end - $start), false), $tail[0], $tail[1]];
	}

	/**
	 * What may follow the address: spaces, a title and the closing parenthesis.
	 *
	 * @return array{0: ?string, 1: int}|null the title and the position after the parenthesis
	 */
	private function linkTail(int $at): ?array
	{
		$text = $this->text;
		$next = LinkSyntax::skipSpace($text, $at);
		$title = null;
		if ($next > $at && in_array($text[$next] ?? '', ['"', "'", '('], true))
		{
			$parsed = LinkSyntax::title($text, $next, $this->unclosedTitle);
			if ($parsed === null)
			{
				return null;
			}
			$title = LinkSyntax::unescape($parsed[0], false);
			$next = LinkSyntax::skipSpace($text, $parsed[1]);
		}

		return ($text[$next] ?? '') === ')' ? [$title === '' ? null : $title, $next + 1] : null;
	}

	/**
	 * Spaces at the end of the buffer, counted from its end: a trim would copy the whole buffer on every line.
	 */
	private function trailingSpaces(): int
	{
		$last = strlen($this->buffer) - 1;
		$position = $last;
		while ($position >= 0 && $this->buffer[$position] === ' ')
		{
			$position--;
		}

		return $last - $position;
	}

	/**
	 * `<address>`: no line break, a backslash escapes the next character, a `<` inside only when there is no space.
	 *
	 * @return array{0: string, 1: int}|null the address as written and the position after `>`
	 */
	private function angleDestination(int $at): ?array
	{
		if ($at > $this->angleDead[0] && $at < $this->angleDead[1])
		{
			return null;
		}

		$text = $this->text;
		$position = $at + 1;
		$space = false;
		$less = false;
		while (true)
		{
			$position += strcspn($text, "<>\n\\ \t", $position);
			$char = $text[$position] ?? '';
			if ($char === '\\')
			{
				$position += ($text[$position + 1] ?? "\n") === "\n" ? 1 : 2;
			}
			elseif ($char === ' ' || $char === "\t")
			{
				$space = true;
				$position++;
			}
			elseif ($char === '<')
			{
				$less = true;
				$position++;
			}
			elseif ($char === '>' && !($less && $space))
			{
				$this->context->inlineWork($position - $at);

				return [substr($text, $at + 1, $position - $at - 1), $position + 1];
			}
			else
			{
				$this->context->inlineWork($position - $at);
				// No `>` up to the end of the line: an address opened later in it scans the same rest and ends here
				// too, whatever it meets before.
				if ($char !== '>')
				{
					$this->angleDead = [$at, $position];
				}

				return null;
			}
		}
	}

	/**
	 * A label: no brackets but a pair of them with none inside, escapes, pairs of backtick runs of any lengths around
	 * a text without backticks, a run of two or more backticks just before the closing bracket.
	 */
	private function isLabel(int $from, int $to): bool
	{
		$text = $this->text;
		$position = $from;
		while ($position < $to)
		{
			$position += strcspn($text, '\\[]`', $position, $to - $position);
			if ($position >= $to)
			{
				return true;
			}

			$char = $text[$position];
			if ($char === '\\')
			{
				$position += 2;
			}
			elseif ($char === '[')
			{
				$inner = $position + 1;
				while (true)
				{
					$inner += strcspn($text, '\\[]', $inner, max(0, $to - $inner));
					$found = $inner < $to ? $text[$inner] : '';
					if ($found !== '\\')
					{
						break;
					}
					$inner += 2;
				}
				if ($found !== ']')
				{
					return false;
				}
				$position = $inner + 1;
			}
			elseif ($char === ']')
			{
				return false;
			}
			else
			{
				$run = strspn($text, '`', $position, $to - $position);
				$content = strcspn($text, '`', $position + $run, max(0, $to - $position - $run));
				$close = $position + $run + $content;
				if ($close < $to && $content > 0)
				{
					$position = $close + strspn($text, '`', $close, $to - $close);
				}
				elseif ($run >= 2 && $position + $run === $to)
				{
					return true;
				}
				else
				{
					return false;
				}
			}
		}

		return true;
	}

	private function angle(int $at): int
	{
		$text = $this->text;
		$next = $text[$at + 1] ?? '';
		if ($next === '' || strspn($next, self::ANGLE_START) === 0)
		{
			return $this->angleText($at);
		}

		// The candidate is cut out first: a pattern with a required `>` would look for it over the whole rest.
		$length = strcspn($text, " \t\n\r\x0B\x0C<>", $at + 1);
		if (($text[$at + 1 + $length] ?? '') === '>')
		{
			$inner = substr($text, $at + 1, $length);
			if (preg_match('/^[A-Za-z][A-Za-z0-9+.\-]{1,31}:[^\x00-\x20\x7F<>]*$/D', $inner) === 1)
			{
				$marks = LinkPolicy::accepts($inner)
					? [['type' => 'link', 'attrs' => ['href' => $inner, 'title' => null]]]
					: null;

				return $this->unit($at, $at + $length + 2, $marks, $inner);
			}

			if (
				preg_match(
					'/^([A-Za-z0-9.!#$%&\'*+\/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?'
					. '(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+)$/D',
					$inner,
				) === 1
			)
			{
				return $this->unit($at, $at + $length + 2, null, $inner);
			}
		}

		return $this->angleText($at);
	}

	private function angleText(int $at): int
	{
		$close = $at + 1;
		while (true)
		{
			$close += strcspn($this->text, '<>\\', $close);
			if (($this->text[$close] ?? '') !== '\\')
			{
				break;
			}
			$close += 2;
		}
		if (($this->text[$close] ?? '') === '>' && strpos(" \t\n", $this->text[$at + 1]) === false)
		{
			// What is written in `<...>` closes no emphasis.
			$this->hide($at, $close + 1);
		}

		$this->buffer .= '<';

		return $at + 1;
	}

	private function entity(int $at): int
	{
		$candidate = substr($this->text, $at, 6);
		foreach (self::ENTITIES as $source => $replacement)
		{
			if (str_starts_with($candidate, $source))
			{
				$this->buffer .= $replacement;

				return $at + strlen($source);
			}
		}

		$this->buffer .= '&';

		return $at + 1;
	}

	private function mention(int $at): int
	{
		$text = $this->text;
		if (
			($text[$at + 1] ?? '') === '{'
			&& preg_match(
				'/\G@\{(user|document|collection|task|diskfolder):([0-9]+)\}/',
				$text,
				$found,
				0,
				$at,
			) === 1
		)
		{
			$id = AssetMarker::positiveInteger($found[2]);
			if ($id !== null)
			{
				$this->flush();
				$this->push(self::K_ATOM, [
					'type' => 'noteMention',
					'attrs' => ['entityType' => $found[1], 'entityId' => $id],
				]);

				$this->plainFrom = $at + strlen($found[0]);

				return $at + strlen($found[0]);
			}
		}

		$this->buffer .= '@';

		return $at + 1;
	}

	private function brace(int $at): int
	{
		$text = $this->text;
		if (substr($text, $at, 8) === '{/color}')
		{
			$this->flush();
			$item = $this->push(self::K_TEXT, '{/color}');
			$this->addDelimiter($item, 'c', 1, false, true, $at);
			$this->plainFrom = $at + 8;

			return $at + 8;
		}

		if (substr($text, $at, 7) === '{color:')
		{
			$span = strcspn($text, "}{\n", $at + 7, self::MAX_COLOR_MARKER);
			if (($text[$at + 7 + $span] ?? '') === '}')
			{
				$value = JsCompat::trim(substr($text, $at + 7, $span));
				$end = $at + 8 + $span;
				if ($value !== '' && JsCompat::length($value) <= 32)
				{
					if ($this->colorsOpen >= self::MAX_COLORS)
					{
						$this->buffer .= substr($text, $at, $end - $at);

						return $end;
					}

					$this->flush();
					$item = $this->push(self::K_TEXT, substr($text, $at, $end - $at));
					$color = LinkPolicy::isSafeColor($value) && !self::isEmptyFunction($value) ? $value : null;
					$this->addDelimiter($item, 'c', 1, true, false, $at, $color);
					$this->plainFrom = $end;

					return $end;
				}
			}
		}

		$this->buffer .= '{';

		return $at + 1;
	}

	private static function isEmptyFunction(string $value): bool
	{
		return preg_match('/^(?:rgb|hsl)a?\([\s]*\)\z/i', $value) === 1;
	}

	/**
	 * Finds the e-mail addresses of the text in advance: the local part of one is the whole chain of its characters
	 * before `@`, so it is known only looking back.
	 */
	private function findEmails(): void
	{
		$this->emailStart = [];
		$this->emailEnd = [];
		$this->emailNext = 0;
		$text = $this->text;
		$floor = 0;
		$at = strpos($text, '@');
		while ($at !== false)
		{
			$local = 0;
			while ($at - $local - 1 >= $floor && strpos(self::EMAIL_LOCAL, $text[$at - $local - 1]) !== false)
			{
				$local++;
			}
			$end = $local > 0 ? $this->emailDomainEnd($at + 1) : -1;
			if ($end > 0)
			{
				$this->emailStart[] = $at - $local;
				$this->emailEnd[] = $end;
				$floor = $end;
			}
			$at = strpos($text, '@', max($at + 1, $floor));
		}
	}

	/**
	 * The end of the longest domain that starts at the position and is not followed by `-` or `_`, or -1.
	 */
	private function emailDomainEnd(int $at): int
	{
		$text = $this->text;
		$position = $at + strspn($text, self::EMAIL_LABEL, $at);
		if ($position === $at)
		{
			return -1;
		}

		$best = -1;
		while (($text[$position] ?? '') === '.')
		{
			$label = $position + 1;
			$length = strspn($text, self::EMAIL_LABEL, $label);
			if ($length === 0)
			{
				break;
			}
			for ($index = $label; $index < $label + $length; $index++)
			{
				$next = $text[$index + 1] ?? '';
				if ($next !== '-' && $next !== '_' && self::isAlnum($text[$index]))
				{
					$best = $index + 1;
				}
			}
			$position = $label + $length;
			if (!self::isAlnum($text[$position - 1]))
			{
				break;
			}
		}

		return $best;
	}

	private static function isAlnum(string $char): bool
	{
		return strpos(self::EMAIL_LABEL, $char) !== false && $char !== '_' && $char !== '-';
	}

	/**
	 * The start of the first e-mail that starts at the position or later, or -1.
	 */
	private function nextEmail(int $pos): int
	{
		$count = count($this->emailStart);
		while ($this->emailNext < $count && $this->emailStart[$this->emailNext] < $pos)
		{
			$this->emailNext++;
		}

		return $this->emailNext < $count ? $this->emailStart[$this->emailNext] : -1;
	}

	/**
	 * Puts an address, an e-mail or an autolink as one piece of text: its characters delimit nothing and a run after
	 * it sees no character before.
	 *
	 * @param list<array<string, mixed>>|null $marks
	 */
	private function unit(int $from, int $to, ?array $marks, ?string $value = null): int
	{
		$value ??= substr($this->text, $from, $to - $from);
		$this->context->inlineWork(strlen($value));
		$this->flush();
		$this->push(self::K_TEXT, strtr($value, self::ENTITIES), $marks);
		$this->plainFrom = $to;
		$this->unitEnds[$to] = true;

		return $to;
	}

	/**
	 * Whether the innermost open bracket before $at is the label of a link that holds $at.
	 */
	private function inLinkLabel(int $at): bool
	{
		[$image, , $start] = $this->brackets[count($this->brackets) - 1];
		if ($image || isset($this->suppressed['l' . $start]))
		{
			return false;
		}
		if (!isset($this->linkLabels[$start]))
		{
			$close = -1;
			for ($index = $start; $index < $this->length; $index++)
			{
				$char = $this->text[$index];
				if ($char === '\\')
				{
					$index++;
				}
				elseif ($char === '[')
				{
					break;
				}
				elseif ($char === ']')
				{
					$close = $index;

					break;
				}
			}
			$this->linkLabels[$start] = $close >= 0 && $this->linkTarget($close, $start) !== null;
		}

		return $this->linkLabels[$start];
	}

	private function bareUrl(int $at, string $token): int
	{
		$text = $this->text;
		$domain = $at + strlen($token);
		if (
			strspn($text, self::EMAIL_LABEL, $domain, 1) === 0
			|| ($text[$domain] ?? '') === '_'
			// the label of a link is read with no bare addresses in it
			|| ($this->brackets !== [] && $this->inLinkLabel($at))
			|| isset($this->suppressed['u' . $at])
		)
		{
			$this->buffer .= $token;

			return $domain;
		}

		$end = $this->addressRunEnd($domain);
		if (isset($this->urlCut[$at]))
		{
			$end = min($end, max($domain, $this->urlCut[$at]));
		}
		if ($this->brackets !== [])
		{
			// the label of a link is not a part of the address that begins in it
			$end = min($end, $this->nextClose($domain));
		}
		$matched = substr($text, $domain, $end - $domain);
		$closes = substr_count($matched, ')') - substr_count($matched, '(');
		while ($end > $domain)
		{
			$last = $text[$end - 1];
			if ($last === ')' && $closes > 0)
			{
				$closes--;
				$end--;
			}
			elseif ($last === ';')
			{
				$from = max($domain, $end - 33);
				if (preg_match('/&[A-Za-z0-9]+;\z/', substr($text, $from, $end - $from), $entity) === 1)
				{
					$end -= strlen($entity[0]);
				}
				else
				{
					$end--;
				}
			}
			elseif (strpos('?!.,:*_~\'"', $last) !== false)
			{
				$end--;
			}
			else
			{
				break;
			}
		}

		if ($end <= $domain)
		{
			$this->buffer .= $token;

			return $domain;
		}

		$url = substr($text, $at, $end - $at);
		if (
			$this->dTotal > 0
			&& !isset($this->checked['u' . $at])
			&& strpbrk(substr($text, $domain, $end - $domain), '*_~') !== false
		)
		{
			// a bare address is no zone: the emphasis before it may close in it
			$this->suspects['u' . $at] = [$at, $at, $end];
		}
		$href = $token === 'www.' ? 'http://' . $url : $url;
		$marks = LinkPolicy::accepts($href)
			? [['type' => 'link', 'attrs' => ['href' => $href, 'title' => null]]]
			: null;
		$this->unit($at, $end, $marks);
		if ($end === ($this->urlCut[$at] ?? -1))
		{
			// the closer that ends the address sees the character before it, as when the pair was found
			unset($this->unitEnds[$end]);
		}

		return $end;
	}

	/**
	 * The end of the run of the characters an address may take that holds the position. An address that starts
	 * anywhere in a run ends where the run does, so a run is looked through once for all the addresses in it.
	 */
	private function addressRunEnd(int $at): int
	{
		[$from, $to] = $this->addressRun;
		if ($at < $from || $at >= $to)
		{
			$to = preg_match('/\G(?:\([^ \t\n<()]*+\)|[^ \t\n<(])++/', $this->text, $found, 0, $at) === 1
				? $at + strlen($found[0])
				: $at;
			$this->addressRun = [$at, $to];
		}

		return $to;
	}

	/**
	 * The position of the first `]` at the position or later, or the length.
	 */
	private function nextClose(int $at): int
	{
		[$from, $close] = $this->nextClose;
		if ($at < $from || $at > $close)
		{
			$close = strpos($this->text, ']', $at);
			$close = $close === false ? $this->length : $close;
			$this->nextClose = [$at, $close];
		}

		return $close;
	}

	/**
	 * Puts the marks of the groups on the items: a group covers its range, the group that closes earlier is
	 * the inner one. Groups that would nest deeper than the limit are not applied.
	 */
	private function sweepGroups(): void
	{
		$groups = count($this->gFrom);
		if ($groups === 0)
		{
			return;
		}

		$starts = [];
		for ($i = 0; $i < $groups; $i++)
		{
			$starts[$this->gFrom[$i]][] = $i;
		}

		$active = [];
		$top = -1;
		for ($item = 0; $item < $this->count; $item++)
		{
			while ($top >= 0 && $this->gTo[$active[$top]] < $item)
			{
				unset($active[$top--]);
			}

			if (isset($starts[$item]))
			{
				$ids = $starts[$item];
				if (count($ids) > 1)
				{
					usort($ids, fn(int $a, int $b): int => $this->gTo[$b] <=> $this->gTo[$a] ?: $b <=> $a);
				}
				foreach ($ids as $id)
				{
					if ($top + 1 < self::MAX_DEPTH)
					{
						$active[++$top] = $id;
					}
				}
			}

			if ($top < 0 || $this->kind[$item] === self::K_BREAK || $this->kind[$item] === self::K_ATOM)
			{
				continue;
			}

			// The mark that is put later wins: the outer link and the inner colour.
			for ($level = $top; $level >= 0; $level--)
			{
				$id = $active[$level];
				if ($this->gTo[$id] >= $item && $this->gMark[$id]['type'] !== 'textStyle')
				{
					$this->marks[$item][] = $this->gMark[$id];
				}
			}
			for ($level = 0; $level <= $top; $level++)
			{
				$id = $active[$level];
				if ($this->gTo[$id] >= $item && $this->gMark[$id]['type'] === 'textStyle')
				{
					$this->marks[$item][] = $this->gMark[$id];
				}
			}
		}
	}

	/**
	 * @return list<array<string, mixed>>
	 */
	private function output(): array
	{
		$nodes = [];
		$lastMarks = null;
		$lastIndex = -1;
		for ($item = 0; $item < $this->count; $item++)
		{
			$this->context->madeNode();
			$kind = $this->kind[$item];
			if ($kind === self::K_BREAK)
			{
				$nodes[] = ['type' => 'hardBreak'];
				$lastIndex = -1;

				continue;
			}
			if ($kind === self::K_ATOM)
			{
				$atom = $this->str[$item];
				if ($atom['type'] === 'text' && $lastIndex >= 0 && $lastMarks === null)
				{
					$nodes[$lastIndex]['text'] .= $atom['text'];

					continue;
				}
				$nodes[] = $atom;
				$lastIndex = $atom['type'] === 'text' ? count($nodes) - 1 : -1;
				$lastMarks = null;

				continue;
			}

			if (isset($this->pieces[$item]))
			{
				foreach ($this->pieces[$item] as [$piece, $own])
				{
					$marks = array_merge($this->marks[$item] ?? [], $own);
					$marks = $marks === [] ? null : $marks;
					if ($lastIndex >= 0 && $lastMarks === $marks)
					{
						$nodes[$lastIndex]['text'] .= $piece;

						continue;
					}

					$node = ['type' => 'text', 'text' => $piece];
					if ($marks !== null)
					{
						$node['marks'] = $this->context->shareLinkMarks($marks);
					}
					$nodes[] = $node;
					$lastIndex = count($nodes) - 1;
					$lastMarks = $marks;
				}

				continue;
			}

			$value = $this->str[$item];
			if ($value === '')
			{
				continue;
			}

			$marks = $this->marks[$item] ?? null;
			if ($lastIndex >= 0 && $lastMarks === $marks)
			{
				$nodes[$lastIndex]['text'] .= $value;

				continue;
			}

			$node = ['type' => 'text', 'text' => $value];
			if ($marks !== null)
			{
				$marks = $this->context->shareLinkMarks($marks);
				$node['marks'] = $marks;
			}
			$nodes[] = $node;
			$lastIndex = count($nodes) - 1;
			$lastMarks = $marks;
		}

		return $nodes;
	}
}
