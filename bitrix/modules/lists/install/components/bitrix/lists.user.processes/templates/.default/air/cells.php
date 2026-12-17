<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

use Bitrix\Main\Loader;
use Bitrix\Ui\Public\Enum\IconSet\Outline;
use Bitrix\UI\Public\System\Label\Label;
use Bitrix\UI\Public\System\Label\Size;
use Bitrix\UI\Public\System\Label\Style;
use Bitrix\UI\Typography\Text;

Loader::includeModule('ui');

/**
 * The cells of a row of the Air view: the content and the handlers of the legacy cells in the typography, the label
 * and the icon of ui.
 */
return [
	/** $link is the HTML of the legacy link to the document, it is kept whole. */
	'document' => static function (string $link): string {
		return '<span class="ui-text --sm --accent">' . $link . '</span>';
	},

	/** The legacy link opens the window of the process, the icon of ui and the number replace the sprite. */
	'comments' => static function (string $workflowId, int $count): string {
		$onclick = 'if (BX.Bizproc.showWorkflowInfoPopup) return BX.Bizproc.showWorkflowInfoPopup(\''
			. CUtil::JSEscape($workflowId)
			. '\')'
		;

		return '<div class="bp-comments --air"><a href="#" onclick="' . htmlspecialcharsbx($onclick) . '">'
			. '<span class="ui-icon-set --' . Outline::MESSAGE->value . '" aria-hidden="true"></span>'
			. Text::render(size: 'sm', content: (string)$count)
			. '</a></div>'
		;
	},

	/**
	 * $state is the escaped title of the state the component gives: a running process shows it as a text,
	 * a finished one as a label; both escape it themselves.
	 */
	'state' => static function (string $state, bool $isRunning): string {
		$title = htmlspecialchars_decode($state, ENT_QUOTES);
		if ($title === '')
		{
			return '';
		}

		if ($isRunning)
		{
			return Text::render(size: 'sm', className: 'lists-user-processes__state', content: $title);
		}

		return Label::create([
			'value' => $title,
			'style' => Style::TINTED_SUCCESS,
			'size' => Size::SM,
			'className' => 'lists-user-processes__result',
		])->render();
	},
];
