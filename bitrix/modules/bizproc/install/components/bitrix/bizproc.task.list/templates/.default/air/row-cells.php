<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

use Bitrix\Main\Loader;
use Bitrix\Ui\Public\Enum\IconSet\Outline;
use Bitrix\UI\Typography\Text;

Loader::includeModule('ui');

/**
 * The cells «Описание» and «Комментарии» of the Air view: the content and the handlers of the legacy cells in the
 * typography and the icon of ui.
 */
return [
	/** $description is the HTML the legacy cell printed, it is kept whole: the cell does not fold. */
	'description' => static function (string $description): string {
		if ($description === '')
		{
			return '';
		}

		return '<div class="bp-task-list__desc ui-text --sm">' . $description . '</div>';
	},

	/** $attrs are the attributes of the legacy link to the task, $label is the legacy name of the link for a reader. */
	'comments' => static function (string $attrs, int $count, string $label): string {
		return '<div class="bp-comments --air"><a ' . $attrs . ' aria-label="' . htmlspecialcharsbx($label) . '">'
			. '<span class="ui-icon-set --' . Outline::MESSAGE->value . '" aria-hidden="true"></span>'
			. Text::render(size: 'sm', content: (string)$count)
			. '</a></div>'
		;
	},
];
