<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content;

use Bitrix\Note\Internal\Collaboration\Crdt\MemoryGuard;

/**
 * Server-side description of the schema of the editor (TipTap 3.30.5 plus the extensions of
 * `note.editor`): which nodes and marks exist, which attributes they carry, what may contain what.
 *
 * Nodes and marks are split into the core, the part the server reads, writes and renders with the
 * client's exact rules, and everything else: known to the editor but not covered by the server
 * (inline image, video embed, upload placeholder, sub/superscript, diff mark) or unknown at all.
 * Content outside the core is never rejected on read, only reported by the renderer as not lossless.
 */
final class DocumentSchema
{
	private static ?self $instance = null;

	/** @var array<string, NodeSpec> */
	private array $nodes = [];

	/** @var array<string, MarkSpec> */
	private array $marks = [];

	/** @var array<string, list<array{names: list<string>, min: int, max: int}>> */
	private array $contentTerms = [];

	public function __construct()
	{
		$this->defineNodes();
		$this->defineMarks();
	}

	public static function instance(): self
	{
		return self::$instance ??= new self();
	}

	public function isKnownNode(string $name): bool
	{
		return isset($this->nodes[$name]);
	}

	public function isKnownMark(string $name): bool
	{
		return isset($this->marks[$name]);
	}

	public function isCoreNode(string $name): bool
	{
		return isset($this->nodes[$name]) && $this->nodes[$name]->core;
	}

	public function isCoreMark(string $name): bool
	{
		return isset($this->marks[$name]) && $this->marks[$name]->core;
	}

	public function getNodeSpec(string $name): ?NodeSpec
	{
		return $this->nodes[$name] ?? null;
	}

	public function getMarkSpec(string $name): ?MarkSpec
	{
		return $this->marks[$name] ?? null;
	}

	/**
	 * @return array<string, NodeSpec>
	 */
	public function getNodeSpecs(): array
	{
		return $this->nodes;
	}

	/**
	 * @return array<string, MarkSpec>
	 */
	public function getMarkSpecs(): array
	{
		return $this->marks;
	}

	/**
	 * Names of the nodes and marks that carry `code: true`: their text is never escaped.
	 *
	 * @return list<string>
	 */
	public function getCodeTypes(): array
	{
		$names = [];
		foreach ($this->marks as $mark)
		{
			if ($mark->code)
			{
				$names[] = $mark->name;
			}
		}
		foreach ($this->nodes as $node)
		{
			if ($node->code)
			{
				$names[] = $node->name;
			}
		}
		sort($names);

		return $names;
	}

	/**
	 * Position of the mark in the schema, the order the editor keeps the marks of a text in.
	 * Unknown marks go after all known ones.
	 */
	public function getMarkRank(string $name): int
	{
		return isset($this->marks[$name]) ? $this->marks[$name]->rank : PHP_INT_MAX;
	}

	/**
	 * Fills the attributes of a node or a mark the way ProseMirror does it on load: a missing
	 * attribute gets its default, an explicit null stays, attributes the schema does not declare
	 * are dropped. A name the schema does not know leaves the attributes untouched.
	 *
	 * @return array<string, mixed>
	 */
	public function normalizeAttrs(string $name, array $attrs): array
	{
		if (isset($this->nodes[$name]))
		{
			return $this->fillAttrs($this->nodes[$name]->attrs, $attrs);
		}

		if (isset($this->marks[$name]))
		{
			return $this->fillAttrs($this->marks[$name]->attrs, $attrs);
		}

		return $attrs;
	}

	/**
	 * Checks the direct children of a node the way ProseMirror does when the node is created (`createChecked`):
	 * the content expression and the marks the node lets its inline content carry. Attributes are not checked,
	 * ProseMirror fills the missing ones and ignores the unknown ones.
	 *
	 * @param list<array<string, mixed>> $children nodes with a known `type`, texts with their `marks`
	 * @return string|null what is wrong, null when the children are valid
	 */
	public function checkChildren(string $type, array $children): ?string
	{
		$spec = $this->nodes[$type] ?? null;
		if ($spec === null)
		{
			return "Unknown node \"{$type}\"";
		}

		$types = [];
		foreach ($children as $child)
		{
			$childType = (string)($child['type'] ?? '');
			if (!isset($this->nodes[$childType]))
			{
				return "Unknown node \"{$childType}\"";
			}
			if ($spec->marks === '' && !empty($child['marks']))
			{
				return "Marks are not allowed in \"{$type}\"";
			}
			$types[] = $childType;
		}

		return $this->matchContent($spec, $types);
	}

	/**
	 * Brings a document tree to the canonical shape the editor produces with `node.toJSON()`:
	 * attributes filled with defaults, the marks of a text ordered by rank, empty text nodes dropped,
	 * neighbouring text nodes with equal marks merged, empty `content`, `marks` and `attrs` omitted.
	 * Nothing is validated: unknown nodes and marks pass through.
	 *
	 * @param array<string, mixed> $node
	 * @return array<string, mixed>
	 */
	public function normalizeTree(array $node): array
	{
		$type = is_string($node['type'] ?? null) ? $node['type'] : '';
		$out = ['type' => $type];

		if ($type === 'text')
		{
			$out['text'] = is_string($node['text'] ?? null) ? $node['text'] : '';
			$marks = $this->normalizeMarks($node['marks'] ?? null);
			if ($marks !== [])
			{
				$out['marks'] = $marks;
			}

			return $out;
		}

		$attrs = $this->normalizeAttrs($type, is_array($node['attrs'] ?? null) ? $node['attrs'] : []);
		if ($attrs !== [])
		{
			$out['attrs'] = $attrs;
		}

		$children = $this->normalizeChildren($node['content'] ?? null);
		if ($children !== [])
		{
			$out['content'] = $children;
		}

		$marks = $this->normalizeMarks($node['marks'] ?? null);
		if ($marks !== [])
		{
			$out['marks'] = $marks;
		}

		return $out;
	}

	/**
	 * Checks a tree against the schema: known nodes and marks, declared attributes with acceptable
	 * values, content rules, marks allowed in their parent and not excluding each other.
	 * Does not change the tree; a violation does not stop the check of the rest.
	 *
	 * @param array<string, mixed> $pmNode
	 * @param bool $coreOnly also report nodes and marks that are known but outside the core
	 * @return list<Violation>
	 */
	public function validateTree(array $pmNode, bool $coreOnly = false): array
	{
		$violations = [];
		$this->validateNode($pmNode, null, '', $coreOnly, $violations);

		return $violations;
	}

	private function defineNodes(): void
	{
		$fileAttrs = $this->fileAttrs();
		$cellAttrs = [
			new AttrSpec('colspan', 1, type: AttrSpec::TYPE_INT, nullable: false, min: 1),
			new AttrSpec('rowspan', 1, type: AttrSpec::TYPE_INT, nullable: false, min: 1),
			new AttrSpec('colwidth'),
			new AttrSpec('align', null, type: AttrSpec::TYPE_STRING, enum: ['left', 'center', 'right']),
			new AttrSpec('backgroundColor', null, type: AttrSpec::TYPE_STRING),
		];
		$textAlign = new AttrSpec('textAlign', null, type: AttrSpec::TYPE_STRING);

		$this->addNode('doc', false, '', 'block+', true);
		$this->addNode('text', true, 'inline', '', true);
		$this->addNode('paragraph', false, 'block', 'inline*', true, [$textAlign]);
		$this->addNode('heading', false, 'block', 'inline*', true, [
			$textAlign,
			new AttrSpec('level', 1, type: AttrSpec::TYPE_INT, nullable: false, min: 1, max: 6),
			new AttrSpec('collapsed', false, true, AttrSpec::TYPE_BOOL, false),
		]);
		$this->addNode('hardBreak', true, 'inline', '', true, [], true);
		$this->addNode('blockquote', false, 'block', 'block+', true);
		$this->addNode('callout', false, 'block', 'block+', true, [
			new AttrSpec('type', 'info', type: AttrSpec::TYPE_STRING, nullable: false),
		]);
		$this->addNode('bulletList', false, 'block list', 'listItem+', true);
		$this->addNode('orderedList', false, 'block list', 'listItem+', true, [
			new AttrSpec('start', 1, type: AttrSpec::TYPE_INT, nullable: false),
			new AttrSpec('type', null, type: AttrSpec::TYPE_STRING, enum: ['1', 'a', 'A', 'i', 'I']),
		]);
		$this->addNode('listItem', false, '', 'paragraph block*', true);
		$this->addNode('taskList', false, 'block list', 'taskItem+', true);
		$this->addNode('taskItem', false, '', 'paragraph block*', true, [
			new AttrSpec('checked', false, type: AttrSpec::TYPE_BOOL, nullable: false),
		]);
		$this->addNode('codeBlock', false, 'block', 'text*', true, [
			new AttrSpec('language', 'plaintext', type: AttrSpec::TYPE_STRING),
		], false, true, '');
		$this->addNode('horizontalRule', false, 'block', '', true, [], true);
		$this->addNode('table', false, 'block', 'tableRow+', true, [
			new AttrSpec(
				'alignment',
				'left',
				type: AttrSpec::TYPE_STRING,
				nullable: false,
				enum: ['left', 'center', 'right'],
			),
		]);
		$this->addNode('tableRow', false, '', '(tableCell | tableHeader)*', true);
		$this->addNode('tableCell', false, '', 'block+', true, $cellAttrs);
		$this->addNode('tableHeader', false, '', 'block+', true, $cellAttrs);
		$this->addNode('fileAttachment', false, 'block', '', true, array_merge($fileAttrs, [
			new AttrSpec('view'),
			new AttrSpec('height'),
		]), true);
		$this->addNode('imageAttachment', false, 'block', '', true, $fileAttrs, true);
		$this->addNode('video', false, 'block', '', true, array_merge($fileAttrs, [
			new AttrSpec('src', null, true),
			new AttrSpec('controls', true, true, AttrSpec::TYPE_BOOL),
			new AttrSpec('naturalWidth', null, true),
			new AttrSpec('naturalHeight', null, true),
		]), true);
		$this->addNode('noteMention', true, 'inline', '', true, [
			new AttrSpec('entityType'),
			new AttrSpec('entityId'),
			new AttrSpec('label', null, true),
			new AttrSpec('avatar', null, true),
			new AttrSpec('url', null, true),
			new AttrSpec('available', null, true),
			new AttrSpec('isCurrentUser', false, true),
			new AttrSpec('unavailable', false, true),
			new AttrSpec('diffState', null, true),
		], true);
		$this->addNode('noteDate', true, 'inline', '', true, [
			new AttrSpec('value'),
			new AttrSpec('diffState', null, true),
		], true);

		// Outside the core.
		$this->addNode('image', true, 'inline', '', false, [
			new AttrSpec('src'),
			new AttrSpec('alt'),
			new AttrSpec('title'),
			new AttrSpec('width'),
			new AttrSpec('height'),
		], true);
		$this->addNode('videoEmbed', false, 'block', '', false, [
			new AttrSpec('source'),
			new AttrSpec('src', null, true),
			new AttrSpec('width'),
			new AttrSpec('align'),
		], true);
		$this->addNode('videoEmbedForm', false, 'block', '', false, [
			new AttrSpec('ownerToken', null, true),
		], true);
		$this->addNode('uploadAsset', false, 'block', '', false, [
			new AttrSpec('assetKind', 'file', true),
			new AttrSpec('documentId', null, true),
			new AttrSpec('collectionId', null, true),
			new AttrSpec('status', 'pending', true),
			new AttrSpec('errorMessage', '', true),
			new AttrSpec('uploadToken', null, true),
			new AttrSpec('uploadMode', 'web', true),
			new AttrSpec('uploadId', null, true),
			new AttrSpec('fileName', '', true),
			new AttrSpec('fileSize', 0, true),
			new AttrSpec('progress', 0, true),
		], true);
		// Leaf carriers of markdown tokenizers: part of the editor schema, never found in documents.
		foreach (['noteAsset', 'enrichedAsset', 'videoEmbedAsset'] as $name)
		{
			$this->addNode($name, false, '', '', false, [], true);
		}
	}

	private function defineMarks(): void
	{
		$color = [new AttrSpec('color')];
		$this->addMark('link', true, [
			new AttrSpec('href'),
			new AttrSpec('target', '_blank'),
			new AttrSpec('rel', 'noopener noreferrer nofollow'),
			new AttrSpec('class'),
			new AttrSpec('title'),
		]);
		$this->addMark('textStyle', true, $color);
		$this->addMark('bold', true);
		$this->addMark('italic', true);
		$this->addMark('strike', true);
		$this->addMark('underline', true);
		$this->addMark('code', true, [], 'code link', true);
		$this->addMark('highlight', true, $color);
		$this->addMark('subscript', false);
		$this->addMark('superscript', false);
		$this->addMark('diffChange', false, [
			new AttrSpec('state', null, true),
			new AttrSpec('hint', null, true),
		], '');
	}

	/**
	 * @return list<AttrSpec>
	 */
	private function fileAttrs(): array
	{
		return [
			new AttrSpec('name', 'untitled', true),
			new AttrSpec('size', 0, true),
			new AttrSpec('mimeType', '', true),
			new AttrSpec('fileId'),
			new AttrSpec('diskObjectId'),
			new AttrSpec('documentId', null, true),
			new AttrSpec('downloadUrl', null, true),
			new AttrSpec('showUrl', null, true),
			new AttrSpec('viewerAttrs', null, true),
			new AttrSpec('unavailable', false, true),
			new AttrSpec('uploadToken', null, true),
			new AttrSpec('uploadStatus', null, true),
			new AttrSpec('uploadError', '', true),
			new AttrSpec('width'),
			new AttrSpec('align'),
			new AttrSpec('diffState', null, true),
		];
	}

	/**
	 * @param list<AttrSpec> $attrs
	 */
	private function addNode(
		string $name,
		bool $inline,
		string $group,
		string $content,
		bool $core,
		array $attrs = [],
		bool $atom = false,
		bool $code = false,
		?string $marks = null,
	): void
	{
		$this->nodes[$name] = new NodeSpec(
			$name,
			$inline,
			$group,
			$content,
			$core,
			$this->byName($attrs),
			$atom || $content === '',
			$code,
			$marks,
		);
	}

	/**
	 * @param list<AttrSpec> $attrs
	 */
	private function addMark(
		string $name,
		bool $core,
		array $attrs = [],
		?string $excludes = null,
		bool $code = false,
	): void
	{
		$this->marks[$name] = new MarkSpec($name, count($this->marks), $core, $this->byName($attrs), $excludes, $code);
	}

	/**
	 * @param list<AttrSpec> $attrs
	 * @return array<string, AttrSpec>
	 */
	private function byName(array $attrs): array
	{
		$byName = [];
		foreach ($attrs as $attr)
		{
			$byName[$attr->name] = $attr;
		}

		return $byName;
	}

	/**
	 * @param array<string, AttrSpec> $specs
	 * @param array<string, mixed> $given
	 * @return array<string, mixed>
	 */
	private function fillAttrs(array $specs, array $given): array
	{
		$attrs = [];
		foreach ($specs as $name => $spec)
		{
			$attrs[$name] = array_key_exists($name, $given) ? $this->canonicalNumber($given[$name]) : $spec->default;
		}

		return $attrs;
	}

	/**
	 * JSON may spell the same number as 1 and 1.0; both are the same JS number.
	 */
	private function canonicalNumber(mixed $value): mixed
	{
		if (is_float($value) && is_finite($value) && floor($value) === $value && abs($value) < 1e15)
		{
			return (int)$value;
		}

		return $value;
	}

	/**
	 * @return list<array<string, mixed>>
	 */
	private function normalizeChildren(mixed $content): array
	{
		if (!is_array($content))
		{
			return [];
		}

		$children = [];
		foreach ($content as $child)
		{
			if (!is_array($child) || !is_string($child['type'] ?? null) || $child['type'] === '')
			{
				continue;
			}

			MemoryGuard::beforeAppend(count($children));
			$normalized = $this->normalizeTree($child);
			if ($normalized['type'] === 'text')
			{
				if ($normalized['text'] === '')
				{
					continue;
				}

				$last = count($children) - 1;
				if (
					$last >= 0
					&& $children[$last]['type'] === 'text'
					&& $this->sameMarks($children[$last], $normalized)
				)
				{
					$children[$last]['text'] .= $normalized['text'];

					continue;
				}
			}

			$children[] = $normalized;
		}

		return $children;
	}

	/**
	 * @return list<array{type: string, attrs?: array<string, mixed>}>
	 */
	private function normalizeMarks(mixed $marks): array
	{
		if (!is_array($marks))
		{
			return [];
		}

		$normalized = [];
		foreach ($marks as $mark)
		{
			if (!is_array($mark) || !is_string($mark['type'] ?? null) || $mark['type'] === '')
			{
				continue;
			}

			$out = ['type' => $mark['type']];
			$attrs = $this->normalizeAttrs(
				$mark['type'],
				is_array($mark['attrs'] ?? null) ? $mark['attrs'] : [],
			);
			if ($attrs !== [])
			{
				$out['attrs'] = $attrs;
			}
			$normalized[] = $out;
		}

		// usort is stable since PHP 8.0, equal ranks (unknown marks) keep their order.
		usort(
			$normalized,
			fn (array $a, array $b): int => $this->getMarkRank($a['type']) <=> $this->getMarkRank($b['type']),
		);

		return $normalized;
	}

	/**
	 * @param array<string, mixed> $a
	 * @param array<string, mixed> $b
	 */
	private function sameMarks(array $a, array $b): bool
	{
		return CanonicalJson::normalize($a['marks'] ?? []) === CanonicalJson::normalize($b['marks'] ?? []);
	}

	/**
	 * @param array<string, mixed> $node
	 * @param list<Violation> $violations
	 */
	private function validateNode(
		array $node,
		?NodeSpec $parent,
		string $path,
		bool $coreOnly,
		array &$violations,
	): void
	{
		$type = $node['type'] ?? null;
		if (!is_string($type) || $type === '')
		{
			$violations[] = new Violation(Violation::INVALID_NODE, 'Node has no type', $path);

			return;
		}

		$spec = $this->nodes[$type] ?? null;
		if ($spec === null)
		{
			$violations[] = new Violation(Violation::UNKNOWN_NODE, "Unknown node \"{$type}\"", $path);

			return;
		}

		if ($coreOnly && !$spec->core)
		{
			$violations[] = new Violation(Violation::NON_CORE_NODE, "Node \"{$type}\" is outside the core", $path);
		}

		$this->validateAttrs($spec->attrs, $node['attrs'] ?? [], "node \"{$type}\"", $path, $violations);
		$this->validateMarks($node['marks'] ?? [], $spec, $parent, $path, $coreOnly, $violations);

		if ($type === 'text')
		{
			$text = $node['text'] ?? null;
			if (!is_string($text) || $text === '')
			{
				$violations[] = new Violation(Violation::INVALID_TEXT, 'Text node must hold a non-empty string', $path);
			}
			if (!empty($node['content']))
			{
				$violations[] = new Violation(Violation::INVALID_CONTENT, 'Text node cannot have content', $path);
			}

			return;
		}

		$children = $node['content'] ?? [];
		if (!is_array($children))
		{
			$violations[] = new Violation(Violation::INVALID_CONTENT, 'Content must be a list of nodes', $path);

			return;
		}

		$this->validateContent($spec, array_values($children), $path, $violations);

		foreach (array_values($children) as $i => $child)
		{
			if (!is_array($child))
			{
				$violations[] = new Violation(
					Violation::INVALID_NODE,
					'Node must be an object',
					"{$path}/content/{$i}",
				);

				continue;
			}

			$this->validateNode($child, $spec, "{$path}/content/{$i}", $coreOnly, $violations);
		}
	}

	/**
	 * @param array<string, AttrSpec> $specs
	 * @param list<Violation> $violations
	 */
	private function validateAttrs(array $specs, mixed $attrs, string $owner, string $path, array &$violations): void
	{
		if (!is_array($attrs) || ($attrs !== [] && array_is_list($attrs)))
		{
			$violations[] = new Violation(Violation::INVALID_ATTR, "Attributes of {$owner} must be an object", $path);

			return;
		}

		foreach ($attrs as $name => $value)
		{
			$spec = $specs[$name] ?? null;
			if ($spec === null)
			{
				$violations[] = new Violation(
					Violation::UNKNOWN_ATTR,
					"Unknown attribute \"{$name}\" of {$owner}",
					$path,
				);
			}
			elseif (!$spec->accepts($value))
			{
				$violations[] = new Violation(
					Violation::INVALID_ATTR,
					"Invalid value of attribute \"{$name}\" of {$owner}",
					$path,
				);
			}
		}
	}

	/**
	 * @param list<Violation> $violations
	 */
	private function validateMarks(
		mixed $marks,
		NodeSpec $spec,
		?NodeSpec $parent,
		string $path,
		bool $coreOnly,
		array &$violations,
	): void
	{
		if ($marks === [] || $marks === null)
		{
			return;
		}

		if (!is_array($marks) || !array_is_list($marks))
		{
			$violations[] = new Violation(Violation::INVALID_NODE, 'Marks must be a list', $path);

			return;
		}

		// A text is the only place the marks of an inline node are restricted by its parent.
		$allowedByParent = $parent === null ? null : $parent->marks;
		$present = [];
		foreach ($marks as $i => $mark)
		{
			$markPath = "{$path}/marks/{$i}";
			$markType = is_array($mark) ? ($mark['type'] ?? null) : null;
			if (!is_string($markType) || $markType === '')
			{
				$violations[] = new Violation(Violation::INVALID_NODE, 'Mark has no type', $markPath);

				continue;
			}

			$markSpec = $this->marks[$markType] ?? null;
			if ($markSpec === null)
			{
				$violations[] = new Violation(Violation::UNKNOWN_MARK, "Unknown mark \"{$markType}\"", $markPath);

				continue;
			}

			if ($coreOnly && !$markSpec->core)
			{
				$violations[] = new Violation(
					Violation::NON_CORE_MARK,
					"Mark \"{$markType}\" is outside the core",
					$markPath,
				);
			}

			if (!$spec->inline && $spec->name !== 'text')
			{
				$violations[] = new Violation(
					Violation::MARK_NOT_ALLOWED,
					"Node \"{$spec->name}\" cannot carry marks",
					$markPath,
				);
			}
			elseif ($allowedByParent === '')
			{
				$violations[] = new Violation(
					Violation::MARK_NOT_ALLOWED,
					"Marks are not allowed in \"{$parent->name}\"",
					$markPath,
				);
			}

			$this->validateAttrs(
				$markSpec->attrs,
				$mark['attrs'] ?? [],
				"mark \"{$markType}\"",
				$markPath,
				$violations,
			);

			foreach ($present as $other)
			{
				if (
					in_array($other, $markSpec->excludedNames(), true)
					|| in_array($markType, $this->marks[$other]->excludedNames(), true)
				)
				{
					$violations[] = new Violation(
						Violation::MARK_CONFLICT,
						"Marks \"{$other}\" and \"{$markType}\" cannot be on the same text",
						$markPath,
					);
				}
			}
			$present[] = $markType;
		}
	}

	/**
	 * @param list<mixed> $children
	 * @param list<Violation> $violations
	 */
	private function validateContent(NodeSpec $spec, array $children, string $path, array &$violations): void
	{
		$types = [];
		foreach ($children as $child)
		{
			$childType = is_array($child) ? ($child['type'] ?? null) : null;
			if (!is_string($childType) || !isset($this->nodes[$childType]))
			{
				// Reported on its own, and it would only make the content rule noise.
				return;
			}
			$types[] = $childType;
		}

		$error = $this->matchContent($spec, $types);
		if ($error !== null)
		{
			$violations[] = new Violation(
				Violation::INVALID_CONTENT,
				"Invalid content of \"{$spec->name}\": {$error}",
				$path,
			);
		}
	}

	/**
	 * Greedy match of the child types against the content expression. The expressions of this
	 * schema are sequences of terms (`name`, `group`, `(a | b)` with `*`, `+`, `?`), for which
	 * greedy matching is exact.
	 *
	 * @param list<string> $types
	 */
	private function matchContent(NodeSpec $spec, array $types): ?string
	{
		$terms = $this->contentTerms[$spec->name] ??= $this->parseContent($spec->content);
		$position = 0;
		$count = count($types);

		foreach ($terms as $term)
		{
			$matched = 0;
			while (
				$position < $count
				&& $matched < $term['max']
				&& $this->termAccepts($term['names'], $types[$position])
			)
			{
				$position++;
				$matched++;
			}

			if ($matched < $term['min'])
			{
				$found = $position < $count ? "\"{$types[$position]}\" at {$position}" : 'end of content';

				return 'expected ' . implode(' or ', $term['names']) . ", found {$found}";
			}
		}

		if ($position < $count)
		{
			return "\"{$types[$position]}\" is not allowed at {$position}";
		}

		return null;
	}

	/**
	 * @param list<string> $names
	 */
	private function termAccepts(array $names, string $type): bool
	{
		foreach ($names as $name)
		{
			if ($this->nodes[$type]->inGroup($name))
			{
				return true;
			}
		}

		return false;
	}

	/**
	 * @return list<array{names: list<string>, min: int, max: int}>
	 */
	private function parseContent(string $expression): array
	{
		$terms = [];
		if (preg_match_all('/(\([^)]*\)|\w+)([*+?]?)/', $expression, $matches, PREG_SET_ORDER) === false)
		{
			return $terms;
		}

		foreach ($matches as $match)
		{
			$names = preg_split('/[\s|()]+/', $match[1], -1, PREG_SPLIT_NO_EMPTY) ?: [];
			$quantifier = $match[2];
			$terms[] = [
				'names' => array_values($names),
				'min' => $quantifier === '+' || $quantifier === '' ? 1 : 0,
				'max' => $quantifier === '*' || $quantifier === '+' ? PHP_INT_MAX : 1,
			];
		}

		return $terms;
	}
}
