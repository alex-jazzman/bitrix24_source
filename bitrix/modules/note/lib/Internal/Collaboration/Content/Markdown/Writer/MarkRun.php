<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content\Markdown\Writer;

use Bitrix\Note\Internal\Collaboration\Content\Markdown\MarkSyntax;

/**
 * Writes the marks of one run of inline nodes the way the editor does: delimiters are placed by looking at the
 * node, the next node and the marks that are open at the moment, not by building a proper nesting. Marks that
 * overlap, marks left open by an atom and marks of an atom are therefore written the odd way the editor writes them.
 *
 * Nodes are fed in order, {@see text()} for a text node and {@see atom()} for anything else; {@see result()}
 * gives the markdown of the run.
 */
final class MarkRun
{
	/**
	 * Marks that are open: their opening delimiter is written, the closing one is not yet.
	 *
	 * @var list<array{type: string, key: string, attrs: array<string, mixed>, html: bool}>
	 */
	private array $open = [];

	/** @var array<string, true> types of bold and italic whose next opening is written as an HTML tag */
	private array $htmlPending = [];

	/** @var list<string> */
	private array $out = [];

	/**
	 * @param list<array{type: string, attrs?: array<string, mixed>}> $marks marks of the node in schema order
	 * @param list<string> $keys identity of every mark, equal marks have equal keys
	 * @param string $text the text as it is written, escaped unless it is code
	 * @param array<string, true> $nextKeys identities of the marks of the next node, empty without one
	 * @param array<string, true> $nextTypes types of the marks of the next node
	 */
	public function text(array $marks, array $keys, string $text, array $nextKeys, array $nextTypes): void
	{
		$count = count($marks);

		$openIndexByKey = [];
		$openEntryByType = [];
		foreach ($this->open as $i => $entry)
		{
			$openIndexByKey[$entry['key']] = $i;
			$openEntryByType[$entry['type']] = $entry;
		}

		$newContinuing = [];
		$newEnding = [];
		$endingKeys = [];
		$endsOpenType = false;
		for ($i = 0; $i < $count; $i++)
		{
			$continuing = isset($nextKeys[$keys[$i]]);
			if (!$continuing)
			{
				$endingKeys[$keys[$i]] = $i;
				$endsOpenType = $endsOpenType || isset($openEntryByType[$marks[$i]['type']]);
			}
			if (!isset($openIndexByKey[$keys[$i]]))
			{
				if ($continuing)
				{
					$newContinuing[] = $i;
				}
				else
				{
					$newEnding[] = $i;
				}
			}
		}
		$newIndexes = array_merge($newContinuing, $newEnding);
		$crossing = $endsOpenType && $newIndexes !== [];

		$opened = [];
		$opening = '';
		$hasDelimiter = false;
		foreach ($newIndexes as $i)
		{
			$type = $marks[$i]['type'];
			$html = isset($this->htmlPending[$type]);
			unset($this->htmlPending[$type]);
			$entry = ['type' => $type, 'key' => $keys[$i], 'attrs' => $marks[$i]['attrs'] ?? [], 'html' => $html];
			$delimiter = self::opening($entry);
			$opening .= $delimiter;
			$hasDelimiter = $hasDelimiter || $delimiter !== '';
			$opened[] = $entry;
		}

		if ($crossing)
		{
			$closed = $this->closeCrossing($opened, $endingKeys, $marks, $openEntryByType);
			foreach ($opened as $entry)
			{
				if (isset($nextTypes[$entry['type']]) && MarkSyntax::hasOverlapTags($entry['type']))
				{
					$this->htmlPending[$entry['type']] = true;
				}
			}
		}
		else
		{
			foreach ($opened as $entry)
			{
				$this->push($entry);
			}
			$closed = $this->closeOrdinary($marks, $keys, $nextKeys, $openIndexByKey);
		}

		$closing = '';
		foreach ($closed as $delimiter)
		{
			$closing .= $delimiter;
		}

		$this->place(
			$text,
			$opening,
			$closing,
			$newIndexes !== [],
			$closed !== [],
			$hasDelimiter,
			!$crossing && $endingKeys !== [],
		);
	}

	/**
	 * @param array<string, true> $atomTypes types of the marks of the atom
	 */
	public function atom(string $text, array $atomTypes, bool $isHardBreak): void
	{
		foreach ($this->open as $entry)
		{
			$this->out[] = self::closing($entry);
		}
		$this->out[] = $text;

		if ($isHardBreak)
		{
			$this->open = [];

			return;
		}

		$kept = [];
		foreach ($this->open as $entry)
		{
			if (isset($atomTypes[$entry['type']]))
			{
				$kept[] = $entry;
				$this->out[] = self::opening($entry);
			}
		}
		$this->open = $kept;
	}

	public function result(): string
	{
		return implode('', $this->out);
	}

	/**
	 * Closing of a node that is not crossing: first the ending marks that were open when the node began, from the
	 * highest rank down, then everything else that has to close, the innermost first.
	 *
	 * @param list<array{type: string, attrs?: array<string, mixed>}> $marks
	 * @param list<string> $keys
	 * @param array<string, true> $nextKeys
	 * @param array<string, int> $onEntry keys of the marks that were open when the node began
	 * @return list<string> closing delimiters in the order they are written
	 */
	private function closeOrdinary(array $marks, array $keys, array $nextKeys, array $onEntry): array
	{
		$count = count($marks);
		if ($count > 0 && $this->sameMarks($keys, $nextKeys))
		{
			return [];
		}

		$byKey = [];
		foreach ($this->open as $entry)
		{
			$byKey[$entry['key']] = $entry;
		}

		$toClose = [];
		for ($i = $count - 1; $i >= 0; $i--)
		{
			$key = $keys[$i];
			if (!isset($nextKeys[$key]) && isset($onEntry[$key], $byKey[$key]) && !isset($toClose[$key]))
			{
				$toClose[$key] = $byKey[$key];
			}
		}
		for ($i = count($this->open) - 1; $i >= 0; $i--)
		{
			$entry = $this->open[$i];
			if (!isset($nextKeys[$entry['key']]) && !isset($toClose[$entry['key']]))
			{
				$toClose[$entry['key']] = $entry;
			}
		}

		$closing = [];
		foreach ($toClose as $entry)
		{
			$closing[] = self::closing($entry);
		}
		$this->open = array_values(array_filter(
			$this->open,
			static fn (array $entry): bool => !isset($toClose[$entry['key']]),
		));

		return $closing;
	}

	/**
	 * Closing of a crossing node: the marks it opened itself come first, the innermost first, then the open marks
	 * that end on it, the innermost first. The new marks are not left open.
	 *
	 * @param list<array{type: string, key: string, attrs: array<string, mixed>, html: bool}> $opened
	 * @param array<string, int> $endingKeys key => index in `$marks` of the marks that end on the node
	 * @param list<array{type: string, attrs?: array<string, mixed>}> $marks
	 * @param array<string, array{type: string, key: string, attrs: array<string, mixed>, html: bool}> $openByType
	 * @return list<string>
	 */
	private function closeCrossing(array $opened, array $endingKeys, array $marks, array $openByType): array
	{
		$newKeys = [];
		foreach ($opened as $entry)
		{
			$newKeys[$entry['key']] = true;
		}

		// An open mark of the same type with other attributes (left by an atom) is closed along with the new one.
		$replacing = [];
		foreach ($opened as $entry)
		{
			$old = $openByType[$entry['type']] ?? null;
			if ($old !== null && $old['key'] !== $entry['key'] && isset($endingKeys[$entry['key']]))
			{
				$replacing[$old['key']] = $entry;
			}
		}

		$closing = [];
		for ($i = count($opened) - 1; $i >= 0; $i--)
		{
			$entry = $opened[$i];
			$old = $openByType[$entry['type']] ?? null;
			$closing[] = self::closing(isset($replacing[$old['key'] ?? '']) ? $old : $entry);
		}

		$gone = [];
		for ($i = count($this->open) - 1; $i >= 0; $i--)
		{
			$entry = $this->open[$i];
			if (isset($replacing[$entry['key']]))
			{
				$closing[] = self::closing($replacing[$entry['key']]);
				$gone[$entry['key']] = true;
			}
			elseif (isset($endingKeys[$entry['key']]))
			{
				$closing[] = self::closing($entry);
				$gone[$entry['key']] = true;
			}
		}
		$this->open = array_values(array_filter(
			$this->open,
			static fn (array $entry): bool => !isset($gone[$entry['key']]),
		));

		return $closing;
	}

	/**
	 * Writes the text with its delimiters. Whitespace at the edge of the text does not stay between a delimiter and
	 * the text: it goes outside whatever opens or closes on the node.
	 */
	private function place(
		string $text,
		string $opening,
		string $closing,
		bool $opens,
		bool $closes,
		bool $hasOpeningDelimiter,
		bool $ordinaryWithEnding,
	): void
	{
		$length = strlen($text);
		$leading = Whitespace::leading($text);
		if ($leading === $length)
		{
			if ($ordinaryWithEnding)
			{
				$this->out[] = $opening . $closing . $text;
			}
			elseif ($hasOpeningDelimiter)
			{
				$this->out[] = $text . $opening . $closing;
			}
			elseif ($closes)
			{
				$this->out[] = $opening . $closing . $text;
			}
			else
			{
				$this->out[] = $text;
			}

			return;
		}

		$trailing = Whitespace::trailing($text);
		$core = substr($text, $leading, $length - $leading - $trailing);
		$head = substr($text, 0, $leading);
		$tail = substr($text, $length - $trailing);

		$this->out[] = $opens
			? $head . $opening . ($closes ? $core . $closing . $tail : $core . $tail)
			: $opening . $head . ($closes ? $core . $closing . $tail : $core . $tail);
	}

	/**
	 * @param array{type: string, key: string, attrs: array<string, mixed>, html: bool} $entry
	 */
	private function push(array $entry): void
	{
		foreach ($this->open as $i => $open)
		{
			if ($open['type'] === $entry['type'])
			{
				$this->open[$i] = $entry;

				return;
			}
		}
		$this->open[] = $entry;
	}

	/**
	 * @param list<string> $keys
	 * @param array<string, true> $nextKeys
	 */
	private function sameMarks(array $keys, array $nextKeys): bool
	{
		$unique = [];
		foreach ($keys as $key)
		{
			if (!isset($nextKeys[$key]))
			{
				return false;
			}
			$unique[$key] = true;
		}

		return count($unique) === count($nextKeys);
	}

	/**
	 * @param array{type: string, key: string, attrs: array<string, mixed>, html: bool} $entry
	 */
	private static function opening(array $entry): string
	{
		return MarkSyntax::opening(
			$entry['type'],
			$entry['attrs'],
			$entry['html'] ? MarkSyntax::MODE_HTML : MarkSyntax::MODE_MARKDOWN,
		);
	}

	/**
	 * @param array{type: string, key: string, attrs: array<string, mixed>, html: bool} $entry
	 */
	private static function closing(array $entry): string
	{
		return MarkSyntax::closing(
			$entry['type'],
			$entry['attrs'],
			$entry['html'] ? MarkSyntax::MODE_HTML : MarkSyntax::MODE_MARKDOWN,
		);
	}
}
