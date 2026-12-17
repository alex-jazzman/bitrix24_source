<?php

declare(strict_types=1);

use Bitrix\Main\Loader;
use Bitrix\Main\UI\Extension;
use Bitrix\Main\UI\Filter\Theme;
use Bitrix\Main\Web\Json;
use Bitrix\UI\Toolbar\Facade\Toolbar;

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

/** @var array $arResult */
/** @var CBitrixComponentTemplate $this */
/** @var CMain $APPLICATION */
/** @var CBitrixComponent $component */

if ($arResult['ERROR'] !== null)
{
	ShowError($arResult['ERROR']);

	return;
}

Extension::load([$arResult['EXTENSION']]);

$quotaGrid = $arResult['QUOTA_GRID'];
$isAirDesign = Loader::includeModule('ui') && Toolbar::hasAirDesign();
$quotaGridOptions = $quotaGrid === null ? null : ['id' => $quotaGrid['GRID_ID'], 'hostId' => $quotaGrid['HOST_ID']];

?>
<div id="<?= htmlspecialcharsbx($arResult['CONTAINER_ID']) ?>"></div>
<?php if ($arResult['QUOTA_FILTER'] !== null): ?>
	<div id="<?= htmlspecialcharsbx($arResult['QUOTA_FILTER']['containerId']) ?>" hidden>
		<?php
		$APPLICATION->IncludeComponent(
			'bitrix:main.ui.filter',
			'',
			[
				'FILTER_ID' => $arResult['QUOTA_FILTER']['id'],
				'GRID_ID' => $arResult['QUOTA_FILTER']['id'],
				'FILTER' => $arResult['QUOTA_FILTER_FIELDS'],
				'ENABLE_LIVE_SEARCH' => true,
				'ENABLE_LABEL' => true,
				// The filter stands in the section rather than in the toolbar, so it asks for the look
				// the toolbar would give it: the field of the design system, without margins of its own.
				...($isAirDesign ? ['THEME' => Theme::AIR] : []),
			],
			$component,
			['HIDE_ICONS' => 'Y'],
		);
		?>
	</div>
<?php endif; ?>
<script>
	BX.ready(() => {
		new BX.Disk.RestrictionsSettings({
			container: BX('<?= CUtil::JSEscape($arResult['CONTAINER_ID']) ?>'),
			sections: <?= Json::encode($arResult['SECTIONS']) ?>,
			initialSection: <?= Json::encode($arResult['INITIAL_SECTION']) ?>,
			quotaFilter: <?= Json::encode($arResult['QUOTA_FILTER']) ?>,
			quotaGrid: <?= Json::encode($quotaGridOptions) ?>,
			showRailTitle: <?= Json::encode($arResult['SHOW_RAIL_TITLE']) ?>,
		});
	});
</script>
<?php if ($quotaGrid !== null): ?>
	<div id="<?= htmlspecialcharsbx($quotaGrid['HOST_ID']) ?>" hidden>
		<?php
		$APPLICATION->IncludeComponent(
			'bitrix:main.ui.grid',
			'',
			[
				'GRID_ID' => $quotaGrid['GRID_ID'],
				'HEADERS' => $quotaGrid['HEADERS'],
				'ROWS' => $quotaGrid['ROWS'],
				'NAV_OBJECT' => $quotaGrid['NAV_OBJECT'],
				'NAV_PARAMS' => ['SHOW_ALWAYS' => false],
				'NAV_PARAM_NAME' => $quotaGrid['NAV_OBJECT']->getId(),
				'CURRENT_PAGE' => $quotaGrid['NAV_OBJECT']->getCurrentPage(),
				'TOTAL_ROWS_COUNT' => $quotaGrid['TOTAL'],
				'AJAX_MODE' => 'Y',
				'AJAX_OPTION_JUMP' => 'N',
				'AJAX_OPTION_STYLE' => 'N',
				'AJAX_OPTION_HISTORY' => 'N',
				'DISABLE_HEADERS_TRANSFORM' => true,
				'SHOW_ROW_CHECKBOXES' => true,
				'SHOW_CHECK_ALL_CHECKBOXES' => true,
				'SHOW_SELECT_ALL_RECORDS_CHECKBOX' => false,
				'SHOW_ROW_ACTIONS_MENU' => true,
				'SHOW_GRID_SETTINGS_MENU' => true,
				'USE_CHECKBOX_LIST_FOR_SETTINGS_POPUP' => true,
				'SETTINGS_WINDOW_TITLE' => $quotaGrid['SETTINGS_TITLE'],
				'SHOW_ACTION_PANEL' => false,
				'SHOW_SELECTED_COUNTER' => false,
				'SHOW_TOTAL_COUNTER' => true,
				'SHOW_NAVIGATION_PANEL' => true,
				'SHOW_PAGINATION' => true,
				'SHOW_PAGESIZE' => false,
				'SHOW_MORE_BUTTON' => false,
				'ALLOW_SORT' => true,
				'ALLOW_COLUMNS_SORT' => true,
				'ALLOW_COLUMNS_RESIZE' => true,
				'ALLOW_ROWS_SORT' => false,
				'ALLOW_HORIZONTAL_SCROLL' => true,
				'ALLOW_PIN_HEADER' => false,
				'ALLOW_CONTEXT_MENU' => false,
				'ALLOW_INLINE_EDIT' => false,
				'ALLOW_INLINE_EDIT_ALL' => false,
				...(empty($quotaGrid['STUB']) ? [] : ['STUB' => $quotaGrid['STUB']]),
			],
			$component,
			['HIDE_ICONS' => 'Y'],
		);
		?>
	</div>
<?php endif; ?>
