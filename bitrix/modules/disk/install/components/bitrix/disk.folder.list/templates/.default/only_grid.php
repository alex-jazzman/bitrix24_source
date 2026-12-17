<?php
use Bitrix\Disk\Internals\Grid\FolderListOptions;
use Bitrix\Main\Grid\MessageType;

if(!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED!==true) die();

// A group action answers over ajax with the grid alone, so what went wrong reaches the user
// through the grid itself: the init script of the full template is not part of that answer.
// The same goes for the tag the page listens to for the thumbnails of the folder it went to.
$gridMessages = [];
foreach ($arResult['ERRORS_IN_GRID_ACTIONS'] ?? [] as $error)
{
	/** @var \Bitrix\Main\Error $error */
	$text = $error->getMessage();
	if ($text === '')
	{
		continue;
	}

	$gridMessages[] = [
		'TYPE' => MessageType::ERROR,
		'TEXT' => $text,
	];
}
?>
<div
	class="bx-disk-interface-filelist <?= $arResult['IS_RUNNING_FILTER']? 'disk-running-filter' : '' ?>"
	data-testid="disk-folder-list-grid"
	data-thumbnail-pull-tag="<?= htmlspecialcharsbx((string)($arResult['THUMBNAIL_PULL_TAG'] ?? '')) ?>"
>
	<?
	$generateEmptyBlock = 'function() { return BX.Disk.FolderListClass.buildEmptyBlock("'
		. CUtil::JSEscape($component->getComponentId())
		. '"); }';

	$APPLICATION->IncludeComponent(
		'bitrix:main.ui.grid',
		'',
		array(
			// The action panel belongs to the component itself: it runs on ui.action-panel,
			// while main.ui.grid would create a panel of the legacy ui.actionpanel extension.
			'TILE_GRID_MODE' => $arResult['GRID']['MODE'] === FolderListOptions::VIEW_MODE_TILE,
			'TILE_SIZE' => $arResult['GRID']['VIEW_SIZE'],
			'TILE_GRID_CSS_LAYOUT' => true,
			'TILE_GRID_ITEMS' => $arResult['TILE_ITEMS'] ?? null,
			'JS_CLASS_TILE_GRID_ITEM' => 'BX.Disk.TileGrid.Item',
			'JS_TILE_GRID_GENERATOR_EMPTY_BLOCK' => (empty($arResult['IS_TRASH_MODE']) && !$arResult['STORAGE']['BLOCK_ADD_BUTTONS'])? $generateEmptyBlock : null,
			'MODE' => $arResult['GRID']['MODE'],
			'GRID_ID' => $arResult['GRID']['ID'],
			'MESSAGES' => $gridMessages,
			'HEADERS' => $arResult['GRID']['HEADERS'],
			'SORT' => $arResult['GRID']['SORT'],
			'SORT_VARS' => $arResult['GRID']['SORT_VARS'],
			'ROWS' => $arResult['GRID']['ROWS'],

			'AJAX_MODE' => 'Y',
			'AJAX_OPTION_JUMP' => 'N',
			'AJAX_OPTION_STYLE' => 'Y',
			'AJAX_OPTION_HISTORY' => 'N',

			'SHOW_CHECK_ALL_CHECKBOXES' => true,
			'SHOW_ROW_CHECKBOXES' => true,
			'SHOW_ROW_ACTIONS_MENU' => true,
			'SHOW_GRID_SETTINGS_MENU' => true,
			'SHOW_NAVIGATION_PANEL' => true,
			'SHOW_PAGINATION' => true,
			'SHOW_SELECTED_COUNTER' => true,
			'SHOW_TOTAL_COUNTER' => false,
			'SHOW_PAGESIZE' => true,
			'SHOW_ACTION_PANEL' => false,
			'ALLOW_CONTEXT_MENU' => true,

			'ACTION_PANEL' => $arResult['GRID']['ACTION_PANEL'],
			'NAV_OBJECT' => $arResult['GRID']['NAV_OBJECT'],
			// lets the client ask the grid for the page it shows: without ENABLE_NEXT_PAGE and
			// NAV_PARAM_NAME the parameter does not bring the "show more" button back
			'CURRENT_PAGE' => $arResult['GRID']['NAV_OBJECT']->getCurrentPage(),
			'~NAV_PARAMS' => array(
				'SHOW_COUNT' => 'N',
				'SHOW_ALWAYS' => false,
			),

			'EDITABLE' => !$arResult['GRID']['ONLY_READ_ACTIONS'],
			'ALLOW_EDIT' => true,
		),
		$component
	);
	?>
</div>
