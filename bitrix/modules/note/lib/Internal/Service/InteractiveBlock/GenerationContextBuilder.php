<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\InteractiveBlock;

use Bitrix\Main\Localization\Loc;

/**
 * COPILOT_PAGE_CONTEXT of the author's message that asks BitrixGPT to build an interactive block. The chat shows
 * the text of the prompt field as it is; the rules of the block travel hidden in custom.instructions. The server
 * writes them, not the page, so the rules cannot be swapped from the client. The text of the article is not put
 * into the context at all: the agent always reads it itself by custom.note.document.id, so the size of the article
 * never meets the budget of the context.
 */
final class GenerationContextBuilder
{
	/**
	 * im drops a page context whose JSON (Main\Web\Json::encode, strlen) is this many bytes or more.
	 */
	public const BUDGET_BYTES = 60000;

	/**
	 * Guard of the instructions of any format in JSON. The agent drops the whole page context when the instructions
	 * are large, far below the budget of im, so they are kept short.
	 */
	public const INSTRUCTIONS_MAX_BYTES = 8000;

	private const COMMON_PHRASES = [
		'NOTE_INTERACTIVE_BLOCK_INSTRUCTIONS_BASE',
		'NOTE_INTERACTIVE_BLOCK_INSTRUCTIONS_COMPONENTS',
	];
	private const FORMAT_PHRASES = [
		'infographic' => 'NOTE_INTERACTIVE_BLOCK_INSTRUCTIONS_INFOGRAPHIC',
		'prototype' => 'NOTE_INTERACTIVE_BLOCK_INSTRUCTIONS_PROTOTYPE',
		'calculator' => 'NOTE_INTERACTIVE_BLOCK_INSTRUCTIONS_CALCULATOR',
	];

	/**
	 * @param array{product: string, id: int, title: string, collectionId: int, collectionTitle: string,
	 *     canEdit: bool} $document
	 */
	public function build(array $document, string $format): array
	{
		return [
			'system' => [
				'url' => '/note/document/' . $document['id'] . '/',
				'module' => 'note',
				'scenario' => 'interactive_block',
			],
			'custom' => [
				'note' => ['document' => $document],
				'format' => $format,
				'instructions' => $this->instructions($format),
			],
		];
	}

	/**
	 * The common rules and the components, then the rules of the format; a format outside the preset set gets
	 * only the common part.
	 */
	public function instructions(string $format): string
	{
		$codes = self::COMMON_PHRASES;
		if (isset(self::FORMAT_PHRASES[$format]))
		{
			$codes[] = self::FORMAT_PHRASES[$format];
		}

		$parts = [];
		foreach ($codes as $code)
		{
			$parts[] = trim((string)Loc::getMessage($code));
		}

		return implode("\n\n", $parts);
	}
}
