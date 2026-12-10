<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\InteractiveBlock;

use Bitrix\Main\Localization\Loc;

/**
 * Presets of the interactive block prompt: a click puts the preset prompt into the field, nothing more.
 * The registry holds no assembly rules of a format - only the prompt hint (ADR Q1).
 *
 * A new preset is one entry below and three phrases (title, hint, prompt); the order of the entries is
 * the order of the prompt field, which holds from one to six of them.
 */
final class PresetRegistry
{
	public const FORMAT_OTHER = 'other';

	/** Code => [Outline icon of ui.icon-set, icon color]. */
	private const PRESETS = [
		'infographic' => ['o-apps', 'orange'],
		'prototype' => ['o-cursor-click', 'blue'],
		'calculator' => ['o-sigma-summ', 'green'],
	];

	/**
	 * @return array<array{code: string, icon: string, color: string, title: string, hint: string, prompt: string}>
	 */
	public function list(): array
	{
		$result = [];
		foreach (self::PRESETS as $code => [$icon, $color])
		{
			$prefix = 'NOTE_INTERACTIVE_BLOCK_PRESET_' . strtoupper($code);
			$result[] = [
				'code' => $code,
				'icon' => $icon,
				'color' => $color,
				'title' => (string)Loc::getMessage($prefix . '_TITLE'),
				'hint' => (string)Loc::getMessage($prefix . '_HINT'),
				'prompt' => (string)Loc::getMessage($prefix . '_PROMPT'),
			];
		}

		return $result;
	}

	public function isKnown(string $code): bool
	{
		return $code === self::FORMAT_OTHER || isset(self::PRESETS[$code]);
	}
}
