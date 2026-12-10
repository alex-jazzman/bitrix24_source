<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content\Markdown\Writer;

use Bitrix\Note\Internal\Collaboration\Content\DocumentSchema;
use Bitrix\Note\Internal\Collaboration\Content\Markdown\JsCompat;
use Bitrix\Note\Internal\Collaboration\Content\Markdown\LossReason;
use Bitrix\Note\Internal\Collaboration\Content\Markdown\LossyAttributes;
use Bitrix\Note\Internal\Collaboration\Content\Markdown\Parser\AssetMarker;

/**
 * Nodes without children that have a form of their own: attachments, a video embed, a mention, a date,
 * an inline image, a hard break. Each writes its markdown and reports what the markdown cannot carry.
 */
final class LeafWriter
{
	private const ATTACHMENT_KIND = [
		'fileAttachment' => 'file',
		'imageAttachment' => 'image',
		'video' => 'video',
	];

	public function __construct(
		private readonly DocumentSchema $schema,
		private readonly LossLog $losses,
	)
	{
	}

	/**
	 * Reports what can be seen in the node itself: a type outside the core, an attribute the markdown drops.
	 *
	 * @param array<string, mixed> $node
	 */
	public function audit(array $node): void
	{
		$type = (string)$node['type'];
		if (!$this->schema->isCoreNode($type))
		{
			$this->losses->add(LossReason::of(LossReason::NODE_OUTSIDE_CORE, $type));
		}
		$attrs = $node['attrs'] ?? null;
		if (is_array($attrs))
		{
			$this->losses->addAll(LossyAttributes::reasons($this->schema, $type, $attrs));
		}
	}

	/**
	 * Markdown of a block that is a leaf, `null` when the type is not one of them.
	 *
	 * @param array<string, mixed> $node
	 */
	public function block(array $node): ?string
	{
		$type = (string)$node['type'];
		if (isset(self::ATTACHMENT_KIND[$type]))
		{
			return $this->attachment($node, $type);
		}

		return match ($type)
		{
			'videoEmbed' => $this->videoEmbed($node),
			'horizontalRule' => '---',
			default => null,
		};
	}

	/**
	 * Markdown of an inline node that is not text: what stands in the run. Unknown nodes write nothing.
	 *
	 * @param array<string, mixed> $node
	 */
	public function inline(array $node): string
	{
		return match ((string)$node['type'])
		{
			'hardBreak' => "  \n",
			'noteMention' => $this->mention($node),
			'noteDate' => $this->date($node),
			'image' => $this->image($node),
			default => '',
		};
	}

	/**
	 * @param array<string, mixed> $node
	 */
	private function attachment(array $node, string $type): string
	{
		$attrs = $node['attrs'] ?? [];
		$kind = self::ATTACHMENT_KIND[$type];

		$diskId = self::positiveInteger($attrs['diskObjectId'] ?? null);
		$fileId = self::positiveInteger($attrs['fileId'] ?? null);
		if ($diskId !== null)
		{
			$reference = "disk {$kind} objectId={$diskId}";
		}
		elseif ($fileId !== null)
		{
			if ($type === 'fileAttachment')
			{
				return $this->ownFile($attrs, $fileId);
			}
			$reference = "{$kind} fileId={$fileId}";
		}
		else
		{
			$this->losses->add(LossReason::ATTACHMENT_WITHOUT_FILE);

			return '';
		}

		$this->dropViewMode($attrs, $type);

		return '[[' . $reference . $this->width($attrs, $type) . $this->align($attrs, $type) . ']]';
	}

	/**
	 * An own file: the fixed order view, width, height, align.
	 *
	 * @param array<string, mixed> $attrs
	 */
	private function ownFile(array $attrs, string $fileId): string
	{
		$text = '[[file fileId=' . $fileId;

		$view = $attrs['view'] ?? null;
		if ($view === 'full')
		{
			$text .= ' view=full';
		}
		elseif ($view !== null)
		{
			$this->losses->add(LossyAttributes::reason('fileAttachment', 'view'));
		}

		$text .= $this->width($attrs, 'fileAttachment');

		$height = $attrs['height'] ?? null;
		$number = JsCompat::toNumber($height);
		if (
			is_finite($number)
			&& $number == floor($number)
			&& $number >= AssetMarker::HEIGHT_MIN
			&& $number <= AssetMarker::HEIGHT_MAX
		)
		{
			$text .= ' height=' . JsCompat::numberToString($number);
		}
		elseif ($height !== null)
		{
			$this->losses->add(LossyAttributes::reason('fileAttachment', 'height'));
		}

		return $text . $this->align($attrs, 'fileAttachment') . ']]';
	}

	/**
	 * Only left and right are written: center is where an attachment stands anyway.
	 *
	 * @param array<string, mixed> $attrs
	 */
	private function align(array $attrs, string $type): string
	{
		$align = $attrs['align'] ?? null;
		if ($align === 'left' || $align === 'right')
		{
			return ' align=' . $align;
		}
		if ($align !== null)
		{
			$this->losses->add(LossyAttributes::reason($type, 'align'));
		}

		return '';
	}

	/**
	 * @param array<string, mixed> $attrs
	 */
	private function width(array $attrs, string $type): string
	{
		$width = $attrs['width'] ?? null;
		$number = JsCompat::toNumber($width);
		if (is_finite($number) && $number > 0 && $number <= 100)
		{
			return ' width=' . JsCompat::numberToString($number);
		}
		if ($width !== null)
		{
			$this->losses->add(LossyAttributes::reason($type, 'width'));
		}

		return '';
	}

	/**
	 * The display mode belongs to an own file only: a file of Disk does not write it.
	 *
	 * @param array<string, mixed> $attrs
	 */
	private function dropViewMode(array $attrs, string $type): void
	{
		foreach (['view', 'height'] as $name)
		{
			if (($attrs[$name] ?? null) !== null)
			{
				$this->losses->add(LossyAttributes::reason($type, $name));
			}
		}
	}

	/**
	 * @param array<string, mixed> $node
	 */
	private function videoEmbed(array $node): string
	{
		$attrs = $node['attrs'] ?? [];
		$source = $attrs['source'] ?? null;
		if (!is_string($source) || $source === '')
		{
			$this->losses->add(LossReason::VIDEO_EMBED_WITHOUT_SOURCE);

			return '';
		}

		$options = '';
		$width = JsCompat::toNumber($attrs['width'] ?? null);
		if (is_finite($width) && $width > 0)
		{
			$options .= ' width=' . JsCompat::numberToString(min($width, 100.0));
		}
		$align = $attrs['align'] ?? null;
		if ($align === 'left' || $align === 'right')
		{
			$options .= ' align=' . $align;
		}

		return $options === '' ? $source : '[[video-embed url=' . $source . $options . ']]';
	}

	/**
	 * @param array<string, mixed> $node
	 */
	private function mention(array $node): string
	{
		$attrs = $node['attrs'] ?? [];
		$entityType = $attrs['entityType'] ?? null;
		$entityId = $attrs['entityId'] ?? null;
		if (!JsCompat::isTruthy($entityType) || self::positiveInteger($entityId) === null)
		{
			$this->losses->add(LossReason::MENTION_WITHOUT_ENTITY);

			return '';
		}

		return '@{' . JsCompat::toString($entityType) . ':' . JsCompat::toString($entityId) . '}';
	}

	/**
	 * @param array<string, mixed> $node
	 */
	private function date(array $node): string
	{
		$value = ($node['attrs'] ?? [])['value'] ?? null;
		if (
			is_string($value)
			&& preg_match('/^([0-9]{4})-([0-9]{2})-([0-9]{2})\z/', $value, $m) === 1
			&& (int)$m[1] >= 100
			&& checkdate((int)$m[2], (int)$m[3], (int)$m[1])
		)
		{
			return '[[date ' . $value . ']]';
		}

		$this->losses->add(LossReason::DATE_INVALID);

		return '';
	}

	/**
	 * @param array<string, mixed> $node
	 */
	private function image(array $node): string
	{
		$attrs = $node['attrs'] ?? [];
		$alt = $attrs['alt'] ?? null;
		$src = $attrs['src'] ?? null;
		$title = $attrs['title'] ?? null;

		return '!['
			. ($alt === null ? '' : JsCompat::toString($alt))
			. ']('
			. ($src === null ? '' : JsCompat::toString($src))
			. (JsCompat::isTruthy($title) ? ' "' . JsCompat::toString($title) . '"' : '')
			. ')';
	}

	/**
	 * An id the way the editor writes it: any integer above zero a double holds, past 2^53 too.
	 */
	private static function positiveInteger(mixed $value): ?string
	{
		$number = JsCompat::toNumber($value);

		return is_finite($number) && $number > 0 && floor($number) === $number
			? JsCompat::numberToString($number)
			: null;
	}
}
