<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

use Bitrix\Bizproc\UI\Helpers\TaskTextDecoder;
use Bitrix\Main\Loader;
use Bitrix\Main\Localization\Loc;
use Bitrix\Main\Web\Json;
use Bitrix\UI\Public\System\Label\Label;
use Bitrix\UI\Public\System\Label\Size;
use Bitrix\UI\Public\System\Label\Style;
use Bitrix\UI\Typography\Text;

Loader::includeModule('ui');

/**
 * The cell «Задание» of the Air view: the name keeps the link of the legacy cell, the own decided task shows its
 * result as a label, a foreign task shows the state of its process, the own running task gets a container of its
 * buttons the script of the list mounts.
 *
 * $record is a row of $arResult['RECORDS'], $attrs are the attributes of the legacy link to the task (its window
 * or its page). The fields of the row come escaped from the component, the cell prints them as the legacy one did.
 */
return static function (array $record, string $attrs, array $arResult): string {
	$data = $record['data'];
	$plain = static fn($html): string => html_entity_decode((string)$html, ENT_QUOTES | ENT_HTML5, 'UTF-8');

	$cell = '<span class="bp-task --air"><span class="ui-text --sm --accent"><a ' . $attrs
		. ' title="' . $data['NAME'] . '">' . $data['NAME'] . '</a></span></span>'
	;

	if (!$data['IS_MY'])
	{
		return $cell . Text::render(
			size: 'sm',
			tag: 'div',
			className: 'bp-task-list__state',
			content: $plain($data['WORKFLOW_STATE'] ?? ''),
		);
	}

	$userStatus = (int)$data['USER_STATUS'];
	if ($userStatus > CBPTaskUserStatus::Waiting)
	{
		[$code, $style] = match ($userStatus)
		{
			CBPTaskUserStatus::Yes => ['BPATL_USER_STATUS_YES', Style::TINTED_SUCCESS],
			CBPTaskUserStatus::No, CBPTaskUserStatus::Cancel => ['BPATL_USER_STATUS_NO', Style::FILLED_ALERT],
			default => ['BPATL_USER_STATUS_OK', Style::TINTED_SUCCESS],
		};

		return $cell . Label::create([
			'value' => (string)Loc::getMessage($code),
			'style' => $style,
			'size' => Size::SM,
			'className' => 'bp-task-list__result',
		])->render();
	}

	$isInline = $data['IS_INLINE'] === 'Y';
	$opensPage = (
		$data['ACTIVITY'] === 'RequestInformationActivity'
		|| $data['ACTIVITY'] === 'RequestInformationOptionalActivity'
		|| $data['MODULE_ID'] === 'rpa'
	);

	$buttons = [];
	$controls = $isInline ? CBPDocument::getTaskControls($data) : null;
	foreach ($controls['BUTTONS'] ?? [] as $control)
	{
		$button = [
			'NAME' => (string)$control['NAME'],
			'VALUE' => $control['VALUE'],
			'TEXT' => TaskTextDecoder::decode($control['TEXT'] ?? ''),
			'TARGET_USER_STATUS' => (int)$control['TARGET_USER_STATUS'],
		];
		if (!empty($control['STYLE']))
		{
			$button['STYLE'] = (string)$control['STYLE'];
		}

		$buttons[] = $button;
	}

	$task = [
		'id' => (int)$data['ID'],
		'name' => $plain($data['NAME']),
		// the script sets the address to href itself: the escaped one would keep &amp; in it
		'url' => isset($data['URL']['~TASK']) ? (string)$data['URL']['~TASK'] : $plain($data['URL']['TASK'] ?? ''),
		'isInline' => $isInline,
		'defaultAction' => $opensPage ? 'link' : 'popup',
		'targetUserId' => (int)$arResult['TARGET_USER_ID'],
		'buttons' => $buttons,
	];

	return $cell
		. '<div class="bp-btn-panel --air" data-role="bp-air-task-buttons" data-task="'
		. htmlspecialcharsbx(Json::encode($task))
		. '"></div>'
	;
};
