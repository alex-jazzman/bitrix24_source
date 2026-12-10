<?php

/**
 * @global CUser $USER
 * @var $arParams
 * @var $arResult
 */

use Bitrix\Main\Grid;
use Bitrix\Main\Localization\Loc;
use Bitrix\Main\Text;
use Bitrix\Main\UI\Extension;
use Bitrix\Main\Web\Json;

if (!defined("B_PROLOG_INCLUDED") || B_PROLOG_INCLUDED !== true)
{
	die();
}

Extension::load([
	'ui.design-tokens',
	'ui.fonts.opensans',
	'popup',
	'ui.a11y',
	'ui',
	'loader',
	'ui.actionpanel',
	'ui.dialogs.checkbox-list',
	'ui.buttons',
	'ui.buttons.icons',
	'dnd',
	'ui.hint',
	'ui.cnt',
	'ui.label',
	'ui.layout-form',
]);

global $APPLICATION;
$bodyClass = $APPLICATION->GetPageProperty("BodyClass");
$APPLICATION->SetPageProperty("BodyClass", ($bodyClass ? $bodyClass." " : "")."grid-mode");

if (isset($arParams['FLEXIBLE_LAYOUT']) && $arParams['FLEXIBLE_LAYOUT'])
{
	$bodyClass = $APPLICATION->getPageProperty('BodyClass', false);
	$APPLICATION->setPageProperty('BodyClass', trim(sprintf('%s %s', $bodyClass, 'flexible-layout')));
}

$additionalColumnsCount = 1;

if ($arParams["SHOW_ROW_CHECKBOXES"])
{
	$additionalColumnsCount += 1;
}

if ($arParams["SHOW_GRID_SETTINGS_MENU"] || $arParams["SHOW_ROW_ACTIONS_MENU"])
{
	$additionalColumnsCount += 1;
}

if ($arParams["ALLOW_ROWS_SORT"])
{
	$additionalColumnsCount += 1;
}

$stickedColumnsCount = 0;

foreach ($arResult["COLUMNS"] as $header)
{
	if ($header["sticked"] === true)
	{
		$stickedColumnsCount += 1;
	}
}

// Columns a full-width cell spans on top of the printed ones. Pinning splits a cell in two:
// the cell goes `position: absolute` and a placeholder clone takes its place in the flow, so
// a pinned cell stands for two columns of the laid out table. Every head cell carrying
// `main-grid-sticked-column` is pinned, the service ones - drag, checkbox, actions - included;
// they are exactly the ones `$additionalColumnsCount` counts besides the trailing empty cell.
$pinnedColumnsCount = 0;

if ($arParams["ALLOW_STICKED_COLUMNS"] && $arResult["HAS_STICKED_COLUMNS"])
{
	$pinnedColumnsCount = $stickedColumnsCount + $additionalColumnsCount - 1;
}

$displayedCount = count(
	array_filter(
		$arParams["ROWS"],
		function($val)
		{
			return !isset($val["not_count"]) || $val["not_count"] !== true;
		}
	)
);

$adjustColumnItem = static function(array $column, array $arParams, array $arResult): string
{
	$columnId = Text\HtmlFilter::encode($column['id']);
	$stickedClass = (
		$arParams['ALLOW_STICKED_COLUMNS']
		&& $column['sticked']
		&& array_key_exists($column['id'], $arResult['COLUMNS'])
			? 'main-grid-settings-window-list-item-sticked' : ''
	);

	$result = '<div 
		data-name="'. $columnId .'" 
		class="main-grid-settings-window-list-item ' . $stickedClass . '" 
		data-sticked-default="' . $column['sticked_default'] .'"
	>';

	$checked = (array_key_exists($column['id'], $arResult['COLUMNS']) ? ' checked' : '');
	$result .= '<input 
		id="' . $columnId . '-checkbox" 
		type="checkbox" 
		class="main-grid-settings-window-list-item-checkbox"'
		. $checked
		. '>';

	$result .= '<label 
		for="' . $columnId . '-checkbox" 
		class="main-grid-settings-window-list-item-label">'
		. htmlspecialcharsbx(htmlspecialcharsback($column['name']))
		.'</label>';

	$spanStickedClass = (!$arParams['ALLOW_STICKED_COLUMNS'] ? ' main-grid-reset-right' : '');
	$result .= '<button type="button" class="main-grid-settings-window-list-item-edit-button' . $spanStickedClass . '"'
		. ' aria-label="' . Text\HtmlFilter::encode(Loc::getMessage('interface_grid_column_rename')) . '"></button>';

	if ($arParams['ALLOW_STICKED_COLUMNS'])
	{
		$result .= '<button type="button" class="main-grid-settings-window-list-item-sticky-button"'
			. ' aria-label="' . Text\HtmlFilter::encode(Loc::getMessage('interface_grid_column_stick')) . '"></button>';
	}

	$result .= '</div>';

	return $result;
};

$gridClasses = ['main-grid'];
if ($arResult["IS_AJAX"])
{
	$gridClasses[] = 'main-grid-load-animation';
}

if (!$arParams["ALLOW_HORIZONTAL_SCROLL"])
{
	$gridClasses[] = 'main-grid-full';
}

if ($arParams["HIDE_TOP_BORDER_RADIUS"])
{
	$gridClasses[] = '--hide-top-border-radius';
}

if ($arParams["HIDE_BOTTOM_BORDER_RADIUS"])
{
	$gridClasses[] = '--hide-bottom-border-radius';
}

$emptyFooter =
	(!$arResult["SHOW_MORE_BUTTON"] || !$arParams["SHOW_MORE_BUTTON"])
	&& ($arParams["SHOW_NAVIGATION_PANEL"] === false && $arParams["SHOW_ACTION_PANEL"] === false)
;

if ($emptyFooter)
{
	$gridClasses[] = 'main-grid-empty-footer';
}

$hasHeaderHints = false;
foreach ($arResult['COLUMNS'] as $header)
{
	if (isset($header['hint']))
	{
		$hasHeaderHints = true;
		break;
	}
}

$settingsWindowPrinted = empty($arResult['USE_CHECKBOX_LIST_FOR_SETTINGS_POPUP']);
$sectionsPrinted =
	$settingsWindowPrinted
	&& !empty($arResult['HEADERS_SECTIONS'])
	&& is_array($arParams['HEADERS_SECTIONS'])
;

$hasSectionHints = false;
if ($sectionsPrinted)
{
	foreach ($arResult['HEADERS_SECTIONS'] as $headerSection)
	{
		if (isset($headerSection['hint']))
		{
			$hasSectionHints = true;
			break;
		}
	}
}

$printHintInit = $hasHeaderHints || $hasSectionHints;

?>

<div class="<?=join(' ', $gridClasses)?>" id="<?=$arParams["GRID_ID"]?>" data-ajaxid="<?=$arParams["AJAX_ID"]?>"<?=$arResult['IS_AJAX'] ? " style=\"display: none;\"" : ""?>><?php
	?><form name="form_<?=$arParams["GRID_ID"]?>" action="<?=POST_FORM_ACTION_URI; ?>" method="POST"><?php
		?><?=bitrix_sessid_post() ?><?php
		if ($settingsWindowPrinted)
		{
			?><div class="main-grid-settings-window" inert><?php
				$headersSectionsEnabled = $sectionsPrinted;
				if ($headersSectionsEnabled || !empty($arResult['ENABLE_FIELDS_SEARCH']))
				{
				?><div class="main-grid-settings-window-search-wrapper"><?php
					?><div class="main-grid-settings-window-search-entities"><?php
						?><div class="ui-form-row-inline"><?php
							if ($headersSectionsEnabled)
							{
							?><div class="ui-form-row"><?php
								?><div class="ui-form-content main-grid-settings-window-search-section-wrapper"><?php
									foreach ($arResult['HEADERS_SECTIONS'] as $headerSection)
									{
										$activeClass = (
											$headerSection['selected']
												? ' main-grid-settings-window-search-section-item-icon-active'
												: ''
										);
										?><button type="button" class="main-grid-settings-window-search-section-item" data-ui-grid-filter-section-button="<?= Text\HtmlFilter::encode($headerSection['id']) ?>" aria-pressed="<?= $headerSection['selected'] ? 'true' : 'false' ?>"><?php
										?><span class="main-grid-settings-window-search-section-item-icon <?= $activeClass ?>"><?php
											?><span><?php
												print Text\HtmlFilter::encode($headerSection['name']);
											?></span><?php
										?></span><?php
										?></button><?php
									}
								?></div><?php
							?></div><?php
							}
							if ($arResult["ENABLE_FIELDS_SEARCH"]):
							?><div class="ui-form-row"><?php
								?><div class="ui-form-content main-grid-settings-window-search-input-wrapper"><?php
									?><div class="ui-ctl ui-ctl-textbox ui-ctl-before-icon ui-ctl-after-icon"><?php
										?><div class="ui-ctl-before ui-ctl-icon-search"></div><?php
										?><button type="button" class="ui-ctl-after ui-ctl-icon-clear" aria-label="<?=getMessage('interface_grid_columns_search_clear')?>"></button><?php
										?><input type="text" class="ui-ctl-element main-grid-settings-window-search-section-input" data-autofocus aria-label="<?=getMessage('interface_grid_field_search_placeholder')?>"><?php
									?></div><?php
								?></div><?php
							?></div><?php
							endif;
						?></div><?php

					?></div><?php //main-grid-settings-window-search-entities
				?></div><?php // grid-search-wrapper
					if ($headersSectionsEnabled)
					{
						foreach ($arResult["HEADERS_SECTIONS"] as $headerSection)
						{
							$sectionId = $headerSection['id'];
							$isHiddenSection = empty($headerSection['selected']);
							?><div <?= $isHiddenSection ? 'hidden' : '' ?> data-ui-grid-filter-section="<?= $sectionId ?>">
							<h3 class="main-grid-settings-window-section-title">
								<?= Text\HtmlFilter::encode($headerSection['name']) ?>
								<?php if (isset($headerSection["hint"])): ?>
									<span id="hint_section_<?= Text\HtmlFilter::encode($headerSection['id']) ?>" class="main-grid-head-title-tooltip" title="">
										<span <?= empty($headerSection['hintInteractivity']) ? '' : 'data-hint-interactivity'?> <?= empty($headerSection['hintHtml']) ? '' : 'data-hint-html' ?> data-hint="<?= Text\HtmlFilter::encode($headerSection["hint"]) ?>"></span>
									</span>
								<?php endif; ?>
							</h3>
							<div class="main-grid-settings-window-list"><?php
									if (!empty($arResult['COLUMNS_ALL_WITH_SECTIONS'][$sectionId]))
									{
										foreach ($arResult['COLUMNS_ALL_WITH_SECTIONS'][$sectionId] as $column)
										{
											print $adjustColumnItem($column, $arParams, $arResult);
										}
									}
								?></div><?php
							//main-grid-settings-window-list
							?></div><?php
						}
					}
				}
				if (!$headersSectionsEnabled)
				{
					?><div class="main-grid-settings-window-list"><?php
					foreach ($arResult["COLUMNS_ALL"] as $column)
					{
						print $adjustColumnItem($column, $arParams, $arResult);
					}
					?></div><?php
				}
				?><div class="popup-window-buttons"><?php
					?><span class="main-grid-settings-window-buttons-wrapper"><?php
						?><button type="button" class="main-grid-settings-window-actions-item-button main-grid-settings-window-actions-item-reset" id="<?=$arParams["GRID_ID"]?>-grid-settings-reset-button"><?=Loc::getMessage("interface_grid_restore_to_default")?></button><?php
						if ($USER->CanDoOperation("edit_other_settings")) :
						?><span class="main-grid-settings-window-actions-item-button main-grid-settings-window-for-all">
							<input name="grid-settings-window-for-all" type="checkbox" id="<?=$arParams["GRID_ID"]?>-main-grid-settings-window-for-all-checkbox" class="main-grid-settings-window-for-all-checkbox">
							<label for="<?=$arParams["GRID_ID"]?>-main-grid-settings-window-for-all-checkbox" class="main-grid-settings-window-for-all-label"><?=Loc::getMessage("interface_grid_settings_for_all_label")?></label><?php
						?></span><?php
						endif;
					?></span><?php
					?><button type="button" class="ui-btn ui-btn-success main-grid-settings-window-actions-item-button" id="<?=$arParams["GRID_ID"]?>-grid-settings-apply-button"><?=Loc::getMessage("interface_grid_apply_settings")?></button><?php
					?><button type="button" class="ui-btn ui-btn-link main-grid-settings-window-actions-item-button" id="<?=$arParams["GRID_ID"]?>-grid-settings-cancel-button"><?=Loc::getMessage("interface_grid_cancel_settings")?></button><?php
					?><div class="main-grid-settings-window-select-links"><?php
						?><button type="button" class="main-grid-settings-window-select-link main-grid-settings-window-select-all"><?=Loc::getMessage("interface_grid_settings_select_all_columns")?></button><?php
						?><button type="button" class="main-grid-settings-window-select-link main-grid-settings-window-unselect-all"><?=Loc::getMessage("interface_grid_settings_unselect_all_columns")?></button><?php
					?></div><?php
				?></div><?php
			?></div><?php
		}
		?><div class="main-grid-wrapper<?=!$arParams["ALLOW_HORIZONTAL_SCROLL"] ? " main-grid-full" : "" ?>"><?php
			?><div class="<?=$arParams["ALLOW_HORIZONTAL_SCROLL"] ? "main-grid-fade" : "" ?>"><?php
				if ($arParams["ALLOW_HORIZONTAL_SCROLL"]) : ?><?php
					?><div class="main-grid-fade-shadow-left"></div><?php
					?><div class="main-grid-fade-shadow-right"></div><?php
					?><div class="main-grid-ear main-grid-ear-left"></div><?php
					?><div class="main-grid-ear main-grid-ear-right"></div><?php
				endif; ?><?php
				?><div class="main-grid-loader-container"></div><?php
				if ($arParams["SHOW_ACTION_PANEL"] && $arParams["SHOW_ROW_CHECKBOXES"]) : ?><?php
					?><a class="main-grid-skip-to-actions" href="#<?=$arParams["GRID_ID"]?>_action_panel" hidden><?=
						Text\HtmlFilter::encode(getMessage("interface_grid_skip_to_actions"))
					?></a><?php
				endif; ?><?php
				?><div class="main-grid-container<?=$arParams["ALLOW_STICKED_COLUMNS"] && $arResult["HAS_STICKED_COLUMNS"] ? " main-grid-with-sticked" : ""?>"><?php
					?><table class="main-grid-table" id="<?=$arParams["GRID_ID"]?>_table" aria-label="<?=getMessage('interface_grid_table_label')?>">
						<thead class="main-grid-header" data-relative="<?=$arParams["GRID_ID"]?>"><?php
								?><tr class="main-grid-row-head"><?php
									if ($arParams["ALLOW_ROWS_SORT"]) :
									?><th scope="col" class="main-grid-cell-head main-grid-cell-static main-grid-cell-drag<?=$arParams["ALLOW_STICKED_COLUMNS"] && $arResult["HAS_STICKED_COLUMNS"] ? " main-grid-sticked-column" : ""?>"><?php
										?><span class="main-grid-cell-head-container">&nbsp;</span><?php
									?></th><?php
									endif;
									if ($arParams["SHOW_ROW_CHECKBOXES"]): ?><?php
										?><th scope="col" class="main-grid-cell-head main-grid-cell-static main-grid-cell-checkbox<?=$arParams["ALLOW_STICKED_COLUMNS"] && $arResult["HAS_STICKED_COLUMNS"] ? " main-grid-sticked-column" : ""?>"><?php
											if ($arParams["SHOW_CHECK_ALL_CHECKBOXES"]): ?><?php
												?><span class="main-grid-cell-head-container"><?php
													?><span class="main-grid-checkbox-container main-grid-head-checkbox-container"><?php
														?><input class="main-grid-checkbox main-grid-row-checkbox main-grid-check-all" id="<?=$arParams["GRID_ID"]?>_check_all" type="checkbox" title="<?=getMessage('interface_grid_check_all') ?>" aria-label="<?=getMessage('interface_grid_check_all_rows') ?>"<?php if (!$arResult['ALLOW_EDIT']): ?> disabled<?php endif ?>><?php
														?><label class="main-grid-checkbox" for="<?=$arParams["GRID_ID"]?>_check_all"></label><?php
												?></span><?php
											?></span><?php
										endif; ?><?php
										?></th><?php
									endif ?><?php
									if ($arParams["SHOW_GRID_SETTINGS_MENU"] || $arParams["SHOW_ROW_ACTIONS_MENU"]) : ?><?php
										?><th scope="col" class="main-grid-cell-head main-grid-cell-static main-grid-cell-action<?=$arParams["ALLOW_STICKED_COLUMNS"] && $arResult["HAS_STICKED_COLUMNS"] ? " main-grid-sticked-column" : ""?>"><?php
											if ($arParams["SHOW_GRID_SETTINGS_MENU"]) : ?><?php
												?><button type="button" class="main-grid-interface-settings-icon" aria-label="<?=Text\HtmlFilter::encode(getMessage("interface_grid_settings"))?>" aria-haspopup="dialog" aria-expanded="false"></button><?php
											endif; ?><?php
										?></th><?php
									endif; ?><?php
									foreach ($arResult['COLUMNS'] as $id => $header) :
										?><th class="main-grid-cell-head<?=$header["layout"]["cell"]["class"]?>"<?=$header["layout"]["cell"]["attributes"]?>><?php
											?><div class="main-grid-cell-inner"<?=$header["layout"]["container"]["attributes"]?>><?php
												if (isset($header["layout"]["hasLeftAlignedCounter"]) && $header["layout"]["hasLeftAlignedCounter"]) :
													?><span class="main-grid-cell-counter main-grid-cell-counter-left-aligned"></span><?php
												endif;
												?><span class="main-grid-cell-head-container"><?php
												$isSortableColumn = $header["sort"] && $arParams["ALLOW_SORT"];
												if ($isSortableColumn) :
													// A visible title names the button by itself; otherwise the hidden one is spelled out.
													$sortButtonLabel = $header["showname"] && $header["name"] !== ''
														? ''
														: (string)$header["name"];
													if ($sortButtonLabel === '' && !($header["showname"] && $header["name"] !== ''))
													{
														$sortButtonLabel = getMessage("interface_grid_sort_column");
													}
													?><button type="button" class="main-grid-head-sort-button"<?=$sortButtonLabel === '' ? '' : ' aria-label="' . Text\HtmlFilter::encode($sortButtonLabel) . '"'?>><?php
												endif;
												if (!empty($header['iconUrl'])) :
													$iconTitle = Text\HtmlFilter::encode($header['iconTitle'] ?? '');
													?><span class="main-grid-head-icon"><img src="<?= Text\HtmlFilter::encode($header['iconUrl']) ?>" title="<?= $iconTitle ?>" alt="<?= $iconTitle ?>"></span><?php
												endif;
												?><span class="main-grid-head-title<?=$arParams['DISABLE_HEADERS_TRANSFORM'] ? " main-grid-head-title-without-transform" : ""?>"><?php
												echo Text\HtmlFilter::encode($header["showname"] ? $header["name"] : "");
												if (isset($header["hint"])) :
													?><span id="hint_<?=$header["id"]?>" class="main-grid-head-title-tooltip" title=""><?php
														?><span <?=empty($header['hintInteractivity']) ? '' : 'data-hint-interactivity'?> <?=empty($header['hintHtml']) ? '' : 'data-hint-html'?> data-hint="<?= Text\HtmlFilter::encode($header["hint"]) ?>"></span><?php
													?></span><?php
												endif;
												?></span><?php
												if ($isSortableColumn) : ?><?php
													?></button><?php
												endif;
												if ($arParams["ALLOW_COLUMNS_RESIZE"] && $header["resizeable"] !== false) : ?><?php
													?><button type="button" class="main-grid-resize-button" onclick="event.stopPropagation(); " tabindex="-1" aria-hidden="true"></button><?php
												endif; ?><?php
												if ($isSortableColumn) : ?><?php
													?><span class="main-grid-control-sort main-grid-control-sort-<?=$header["sort_state"] ? $header["sort_state"] : "hover-".$header["order"]?>"></span><?php
												endif;
												?></span><?php
											?></div><?php
										?></th><?php
									endforeach ?><?php
									?><th aria-hidden="true" class="main-grid-cell-head main-grid-cell-static main-grid-special-empty"></th><?php
								?></tr><?php
							?></thead><?php
							?><tbody><?php
							if (
								empty($arParams['ROWS'])
								|| (count($arParams['ROWS']) === 1 && $arParams['ROWS'][0]['id'] === 'template_0')
								|| isset($arParams['STUB'])
							): ?><?php
								?><tr class="main-grid-row main-grid-row-empty main-grid-row-body"><?php
									?><td class="main-grid-cell main-grid-cell-center" colspan="<?=count($arParams['COLUMNS']) + $additionalColumnsCount + $stickedColumnsCount?>"><?php
										?><div class="main-grid-empty-block"><?php
											?><div class="main-grid-empty-inner"><?php
												if (isset($arParams['STUB']) && is_array($arParams['STUB'])) :
													if (isset($arParams['STUB']['title'])) :
														?><div class="main-grid-empty-block-title"><?=$arParams['STUB']['title']?></div><?php
													endif;
													if (isset($arParams['STUB']['description'])) :
														?><div class="main-grid-empty-block-description"><?=$arParams['STUB']['description']?></div><?php
													endif;
												elseif (isset($arParams['STUB']) && is_string($arParams['STUB'])) :
													echo htmlspecialcharsback($arParams['STUB']);
												else :
													?><div class="main-grid-empty-image"></div><?php
													?><div class="main-grid-empty-text"><?php
														if (isset($_REQUEST["apply_filter"])) :
															echo getMessage('interface_grid_filter_no_data');
														else :
															echo getMessage('interface_grid_no_data');
														endif;
													?></div><?php
												endif;
											?></div><?php
										?></div><?php
									?></td><?php
								?></tr><?php
							endif;
							if (!empty($arResult['ROWS']) || (count($arParams['ROWS']) === 1 && $arParams['ROWS'][0]['id'] === 'template_0')) :
								foreach($arParams['ROWS'] as $key => $arRow):
									$rowClasses = isset($arRow['columnClasses']) && is_array($arRow['columnClasses'])
										? $arRow['columnClasses'] : array();
									$expandLabel = Text\HtmlFilter::encode(getMessage('interface_grid_expand_row'));
									$isRowExpanded = !empty($arRow["expand"]) ? 'true' : 'false';
									$labelRemoveLabel = Text\HtmlFilter::encode(getMessage('interface_grid_label_remove'));
									$tagRemoveLabel = Text\HtmlFilter::encode(getMessage('interface_grid_tag_remove'));
									$tagAddLabel = Text\HtmlFilter::encode(getMessage('interface_grid_tag_add'));
								if (!empty($arRow["custom"])) :
									$lastCollapseGroup = isset($arRow["expand"]) && $arRow["expand"] === false ? $arRow["group_id"] : null;
									?><tr class="main-grid-row main-grid-row-body main-grid-row-custom<?=$arRow["layout"]["row"]["class"]?>"<?=$arRow["layout"]["row"]["attributes"]?>><?php
										?><td colspan="<?=count($arResult["COLUMNS"]) + $additionalColumnsCount + $pinnedColumnsCount?>" class="main-grid-cell main-grid-cell-center"><?php
											if ($arParams["ENABLE_COLLAPSIBLE_ROWS"] && $arRow["has_child"] == true) :
												?><button type="button" class="main-grid-plus-button" aria-label="<?=$expandLabel?>" aria-expanded="<?=$isRowExpanded?>"></button><?php
											endif;
											?><div class="main-grid-cell-content"><?=$arRow["custom"]?></div><?php
										?></td><?php
									?></tr><?php
								elseif (!empty($arParams["ROW_LAYOUT"])) :
									$actions = Text\HtmlFilter::encode(Json::encode($arRow["actions"] ?? null));
									$depth = $arRow["depth"] > 0 ? 20*$arRow["depth"] : 0;
									$checkboxLabel = Text\HtmlFilter::encode(
										getMessage(
											'interface_grid_check_row',
											['#ROW#' => $arRow['default_action']['title'] ?? $arRow['id']],
										)
									);
									$rowActionsLabel = Text\HtmlFilter::encode(
										getMessage(
											'interface_grid_row_actions',
											['#ROW#' => $arRow['default_action']['title'] ?? $arRow['id']],
										)
									);
									?><tr class="main-grid-row main-grid-row-body<?=$arRow["layout"]["row"]["class"]?>"<?=$arRow["layout"]["row"]["attributes"]?>>
										<?php /* the cell goes in wherever the head has one: a row one cell short
											would shift its contents a column to the left. A row that cannot be
											dragged carries the `main-grid-row-drag-disabled` class instead. */ ?>
										<?php if ($arParams["ALLOW_ROWS_SORT"]) : ?>
											<td class="main-grid-cell main-grid-cell-drag" rowspan="<?=count($arParams["ROW_LAYOUT"])?>">
												<span class="main-grid-cell-content">&nbsp;</span>
											</td>
										<?php endif; ?>
										<?php if ($arParams["SHOW_ROW_CHECKBOXES"]): ?>
											<td class="main-grid-cell main-grid-cell-checkbox" rowspan="<?=count($arParams["ROW_LAYOUT"])?>">
												<span class="main-grid-cell-content">
													<input type="checkbox" class="main-grid-row-checkbox main-grid-checkbox" name="ID[]" value="<?=$arRow["id"] ?>" aria-label="<?=$checkboxLabel?>"<?php if ($arParams["SHOW_ACTION_PANEL"]): ?> aria-keyshortcuts="Alt+ArrowDown"<?php endif ?> <?php if (!isset($arRow['editable']) || $arRow['editable'] !== false): ?> title="<?=getMessage('interface_grid_check') ?>" id="checkbox_<?=$arParams["GRID_ID"]?>_<?=$arRow["id"] ?>"<?php endif ?> <?php if (!$arResult['ALLOW_EDIT'] || $arRow['editable'] === false): ?> data-disabled="1" disabled<?php endif ?>>
													<label class="main-grid-checkbox" for="checkbox_<?=$arParams["GRID_ID"]?>_<?=$arRow["id"] ?>"></label>
												</span>
											</td>
										<?php endif ?>
										<?php if ($arParams["SHOW_ROW_ACTIONS_MENU"] || $arParams["SHOW_GRID_SETTINGS_MENU"]) : ?>
											<td class="main-grid-cell main-grid-cell-action" rowspan="<?=count($arParams["ROW_LAYOUT"])?>">
												<span class="main-grid-cell-content">
													<?php if (!empty($arRow["actions"]) && $arParams["SHOW_ROW_ACTIONS_MENU"]) : ?>
														<button type="button" class="main-grid-row-action-button" data-actions="<?=$actions?>" aria-label="<?=$rowActionsLabel?>" aria-haspopup="menu" aria-expanded="false"></button>
													<?php endif; ?>
												</span>
											</td>
										<?php endif; ?>

									<?php
									foreach ($arParams["ROW_LAYOUT"] as $rowIndex => $rowLayout) :
										foreach ($rowLayout as $rowLayoutCellIndex => $rowLayoutCell) :
											$showedColumns[] = $rowLayoutCell["column"];
										endforeach;
									endforeach;

									$showedColumns = array_unique($showedColumns);

									$showedColumnsFromLayout = array();

									foreach ($arParams["ROW_LAYOUT"] as $rowIndex => $rowLayout) :
										foreach ($rowLayout as $rowLayoutCellIndex => $rowLayoutCell) :
											if (array_key_exists($rowLayoutCell["column"], $arResult["COLUMNS"]) && !isset($rowLayoutCell["rowspan"]))
											{
												$showedColumnsFromLayout[] = $rowLayoutCell["column"];
											}
										endforeach;
									endforeach;

								?>

								<?php foreach ($arParams["ROW_LAYOUT"] as $rowIndex => $rowLayout) : ?>
									<?php if ($rowIndex > 0) : ?>
										<tr class="main-grid-row main-grid-row-body<?=$arRow["layout"]["row"]["class"]?>" data-bind="<?=$arRow["id"]?>"<?=$arRow["layout"]["row"]["attributes"]?>>
									<?php endif; ?>
										<?php foreach ($rowLayout as $rowLayoutCellIndex => $rowLayoutCell) :
											$colLayout = $arRow["layout"]["columns"][$rowLayoutCell["column"]] ?? null;
											if (!$colLayout)
											{
												$colLayout = [
													"cell" => [
														"class" => "main-grid-cell",
														"attributes" => "",
													],
													"container" => [
														"attributes" => "",
													],
													"plusButton" => [
														"enabled" => false,
													],
												];
											}
											$header = $arResult["COLUMNS"][$rowLayoutCell["column"]] ?? null;

											$className = "";
											if (count($arParams["ROW_LAYOUT"]) > 1 && $rowIndex < (count($arParams["ROW_LAYOUT"])-1) && !isset($rowLayoutCell["rowspan"]))
											{
												$className .= " main-grid-cell-no-border";
											}

											$colspan = 0;
											if (isset($rowLayoutCell["colspan"]))
											{
												$colspan = min($rowLayoutCell["colspan"], count($showedColumnsFromLayout));
											}
										?>
											<?php if (isset($rowLayoutCell["data"]) || array_key_exists($rowLayoutCell["column"], $arResult["COLUMNS"])) : ?>
												<td class="<?=$colLayout["cell"]["class"]?><?=$className?>"<?=$colLayout["cell"]["attributes"]?><?=(!empty($rowLayoutCell["rowspan"]) ? " rowspan=\"".$rowLayoutCell["rowspan"]."\"" : "")?><?=(!empty($rowLayoutCell["colspan"]) ? " colspan=\"".$colspan."\"" : "")?>>
													<span class="main-grid-cell-content"<?=$colLayout["container"]["attributes"]?>>
														<?php if ($colLayout["plusButton"]["enabled"]) : ?>
															<button type="button" class="main-grid-plus-button" aria-label="<?=$expandLabel?>" aria-expanded="<?=$isRowExpanded?>"></button>
														<?php endif; ?>
														<?php
															if (isset($rowLayoutCell["column"]) && isset($arRow["columns"][$rowLayoutCell["column"]]))
															{
																echo $arRow["columns"][$rowLayoutCell["column"]];
															}
															else if (isset($rowLayoutCell["data"]) && isset($arRow["data"][$rowLayoutCell["data"]]))
															{
																echo $arRow["data"][$rowLayoutCell["data"]];
															}
														?>
													</span>
												</td>
											<?php endif; ?>
										<?php endforeach; ?>

										<?php if ($rowIndex === 0) : ?>
											<?php foreach ($arResult['COLUMNS'] as $id => $header) : ?>
												<?php if (!in_array($header["id"], $showedColumns)) :
													$colLayout = $arRow["layout"]["columns"][$header["id"]];
													$preventDefault = $header["prevent_default"] ? "true" : "false";
													$showedColumns[] = $rowLayoutCell["column"];

													$className = "";
													if (count($arParams["ROW_LAYOUT"]) > 1 && $rowIndex < (count($arParams["ROW_LAYOUT"])-1) && !isset($rowLayoutCell["rowspan"]))
													{
														$className .= " main-grid-cell-no-border";
													}

													$isShift = $arParams["ENABLE_COLLAPSIBLE_ROWS"] && $arResult["HEADERS"][$header["id"]]["shift"] == true;
													$isWithButton = $arParams["ENABLE_COLLAPSIBLE_ROWS"] && $arRow["has_child"] == true && $isShift;
													?>
													<td class="<?=$colLayout["cell"]["class"]?><?=$className?>"<?=$colLayout["cell"]["attributes"]?> rowspan="<?=count($arParams["ROW_LAYOUT"])?>">
														<span class="main-grid-cell-content"<?=$colLayout["container"]["attributes"]?>>
															<?php if ($colLayout["plusButton"]["enabled"]) : ?>
																<button type="button" class="main-grid-plus-button" aria-label="<?=$expandLabel?>" aria-expanded="<?=$isRowExpanded?>"></button>
															<?php endif; ?>
															<?php
																if (isset($arRow["columns"][$header["id"]]))
																{
																	echo $arRow["columns"][$header["id"]];
																}
																else if (isset($arRow["data"][$header["id"]]))
																{
																	echo $arRow["data"][$header["id"]];
																}
															?>
														</span>
													</td>

												<?php endif; ?>
											<?php endforeach; ?>
											<td class="main-grid-cell" rowspan="<?=count($arParams["ROW_LAYOUT"])?>"></td>
										<?php endif; ?>
									</tr>
								<?php endforeach; ?>

								<?php
								else :
								?><tr class="main-grid-row main-grid-row-body<?=$arRow["layout"]["row"]["class"]?>"<?=$arRow["layout"]["row"]["attributes"]?>><?php
									if ($arRow["layout"]["columns"]["drag"]["cell"]["enabled"]) :
										?><td class="main-grid-cell main-grid-cell-drag"><?php
											?><span class="main-grid-cell-content">&nbsp;</span><?php
										?></td><?php
									endif;
									if ($arRow["layout"]["columns"]["checkbox"]["cell"]["enabled"]): ?><?php
										?><td class="main-grid-cell main-grid-cell-checkbox"><?php
											?><span class="main-grid-cell-content"><?php
												?><input type="checkbox" class="main-grid-row-checkbox main-grid-checkbox"<?php if ($arParams["SHOW_ACTION_PANEL"]): ?> aria-keyshortcuts="Alt+ArrowDown"<?php endif ?><?=$arRow["layout"]["columns"]["checkbox"]["input"]["attributes"]?>><?php
												?><label class="main-grid-checkbox" for="checkbox_<?=$arParams["GRID_ID"]?>_<?=$arRow["id"] ?>"></label><?php
											?></span><?php
										?></td><?php
									endif ?><?php
										if ($arRow["layout"]["columns"]["actions"]["cell"]["enabled"]) :
											?><td class="main-grid-cell main-grid-cell-action"><?php
												?><span class="main-grid-cell-content"><?php
													if ($arRow["layout"]["columns"]["actions"]["button"]["enabled"]) : ?><?php
														?><button type="button" class="main-grid-row-action-button"<?=$arRow["layout"]["columns"]["actions"]["button"]["attributes"]?> aria-haspopup="menu" aria-expanded="false"></button><?php
													endif;
												?></span><?php
											?></td><?php
										endif; ?><?php
										foreach ($arResult['COLUMNS'] as $id => $header):
											$colLayout = $arRow["layout"]["columns"][$id];
											?><td class="<?=$colLayout["cell"]["class"]?>"<?=$colLayout["cell"]["attributes"]?>><?php
												?><div class="main-grid-cell-inner"><?php
													if ($colLayout["counter"]["enabled"] && $colLayout["counter"]["align"] === "left") :
														?><span class="main-grid-cell-counter<?=$colLayout["counter"]["class"]?>"><?php
															if ($colLayout["counter"]["inner"]["enabled"]) :
																?><span class="ui-counter<?=$colLayout["counter"]["counter"]["class"]?>"<?=$colLayout["counter"]["counter"]["attributes"]?>><?php
																	?><span class="ui-counter-inner"><?=$arRow["counters"][$id]["value"]?></span>
																<?php
																if (!empty($colLayout["counter"]["counter"]["isDouble"])) :
																	?><span class="ui-counter-secondary<?=$colLayout["counter"]["counter"]["secondaryClass"]?>"></span><?php
																endif;
																?></span><?php
															endif;
														?></span><?php
													endif;
													?><span class="main-grid-cell-content"<?=$colLayout["container"]["attributes"]?>><?php
														if ($colLayout["plusButton"]["enabled"]) :
															?><button type="button" class="main-grid-plus-button" aria-label="<?=$expandLabel?>" aria-expanded="<?=$isRowExpanded?>"></button><?php
														endif;

														if (
															isset($header["type"])
															&& is_string($header["type"])
															&& isset($arRow["columns"][$header["id"]])
														)
														{
															if (
																$header["type"] === Grid\Column\Type::CHECKBOX
																&& in_array($arRow["columns"][$header["id"]], ["Y", "N"])
															)
															{
																if ($arRow["columns"][$header["id"]] === "Y")
																{
																	echo Loc::getMessage("interface_grid_yes");
																}
																else
																{
																	echo Loc::getMessage("interface_grid_no");
																}
															}
															else if (
																$header["type"] === Grid\Column\Type::LABELS
																&& is_array($arRow["columns"][$header["id"]])
															)
															{
																?><div class="main-grid-labels"><?php
																	foreach ($arRow["columns"][$header["id"]] as $labelKey => $label) :
																		$labelLayout = $colLayout["content"][$labelKey];
																		?><span class="ui-label<?=$labelLayout["class"]?>"<?=$labelLayout["attributes"]?>><?php
																			if (isset($label["html"]) && is_string($label["html"])) :
																				?><span class="ui-label-inner"><?=$label["html"]?></span><?php
																			else :
																				?><span class="ui-label-inner"><?=htmlspecialcharsbx($label["text"])?></span><?php
																			endif;
																			if ($labelLayout["removeButton"]["enabled"]) :
																				if ($labelLayout["removeButton"]["type"] === Grid\Cell\Label\RemoveButtonType::INSIDE) :
																					?><button type="button" class="ui-label-icon"<?=$labelLayout["removeButton"]["attributes"]?> aria-label="<?=$labelRemoveLabel?>"></button><?php
																				else :
																					?><button type="button" class="main-grid-labels-remove-button<?=$labelLayout["removeButton"]["class"]?>"<?=$labelLayout["removeButton"]["attributes"]?> aria-label="<?=$labelRemoveLabel?>"></button><?php
																				endif;
																			endif;
																		?></span><?php
																	endforeach;
																?></div><?php
															}
															else if (
																$header["type"] === Grid\Column\Type::TAGS
																&& is_array($arRow["columns"][$header["id"]])
															)
															{
																?><div class="main-grid-tags"><?php
																	foreach ($arRow["columns"][$header["id"]]["items"] as $tagKey => $tag) :
																		$tagLayout = $colLayout["content"]["items"][$tagKey];
																		?><span class="main-grid-tag<?=$tagLayout["class"]?>"<?=$tagLayout["attributes"]?>><?php
																			if (isset($tag["html"]) && is_string($tag["html"])) :
																				?><span class="main-grid-tag-inner"><?=$tag["html"]?></span><?php
																			else :
																				?><span class="main-grid-tag-inner"><?=htmlspecialcharsbx($tag["text"])?></span><?php
																			endif;
																			if ($tagLayout["active"]) :
																				?><button type="button" class="main-grid-tag-remove"<?=$tagLayout["removeButton"]["attributes"]?> aria-label="<?=$tagRemoveLabel?>"></button><?php
																			endif;
																		?></span><?php
																	endforeach;
																	if ($colLayout["content"]["addButton"]["enabled"]) :
																		?><button type="button" class="main-grid-tag-add"<?=$colLayout["content"]["addButton"]["attributes"]?> aria-label="<?=$tagAddLabel?>"></button><?php
																	endif;
																?></div><?php
															}
															else
															{
																echo $arRow["columns"][$header["id"]] ?? '';
															}
														}
														else
														{
															echo $arRow["columns"][$header["id"]] ?? '';
														}
													?></span><?php
													if ($colLayout["cellActions"]["enabled"]) :
														?><span class="main-grid-cell-content-actions"><?php
															foreach ($colLayout["cellActions"]["items"] as $item) :
																?><button type="button" class="main-grid-cell-content-action<?=$item["class"]?>"<?=$item["attributes"]?>></button><?php
															endforeach;
														?></span><?php
													endif;
													if ($colLayout["counter"]["enabled"] && $colLayout["counter"]["align"] === "right") :
														?><span class="main-grid-cell-counter<?=$colLayout["counter"]["class"]?>"><?php
															if ($colLayout["counter"]["inner"]["enabled"]) :
																?><span class="ui-counter<?=$colLayout["counter"]["counter"]["class"]?>"<?=$colLayout["counter"]["counter"]["attributes"]?>><?php
																	?><span class="ui-counter-inner"><?=$arRow["counters"][$id]["value"]?></span>
																<?php
																if (!empty($colLayout["counter"]["counter"]["isDouble"])) :
																	?><span class="ui-counter-secondary<?=$colLayout["counter"]["counter"]["secondaryClass"]?>"></span><?php
																endif;
																?></span><?php
															endif;
														?></span><?php
													endif;
												?></div><?php
											?></td><?php
										endforeach ?><?php
									?><td class="main-grid-cell"></td><?php
								?></tr><?php
							endif; ?>
						<?php endforeach ?><?php
						if (!empty($arResult['AGGREGATE'])): ?><?php
						?><tr class="main-grid-row-foot main-grid-aggr-row" id="datarow_<?=$arParams["GRID_ID"]?>_bxaggr"><?php
							if ($arParams['ALLOW_GROUP_ACTIONS']): ?><td class="main-grid-cell-foot"></td><?php endif ?><?php
								if ($arParams['ALLOW_ROW_ACTIONS']): ?><td class="main-grid-cell-foot"></td><?php endif ?><?php
									foreach ($arResult['COLUMNS'] as $id => $header): ?><?php
											?><td class="main-grid-cell-foot <?php if ($header['align']) echo 'main-grid-cell-', $header['align']; ?>"><?php
													?><span class="main-grid-cell-content main-grid-cell-text-line"><?php
														if (!empty($arResult['AGGREGATE'][$id])): ?><?php
															foreach ($arResult['AGGREGATE'][$id] as $item): ?><?php
																?><?=$item; ?><br><?php
															endforeach; ?><?php
														endif; ?><?php
													?></span><?php
											?></td><?php
									endforeach; ?><?php
								?><td class="main-grid-cell-foot"></td><?php
							?></tr><?php
						endif ?><?php
					endif ?><?php
				?></tbody><?php
			?></table><?php
			if ($printHintInit) :
				// Printed outside the table: a node between </thead> and <tbody> breaks the section adjacency
				// the grid row lookup relies on. On reload the core runs the script from the response text.
				?><script>
					BX.ready(function() {
						<?php if ($hasHeaderHints) : ?>
						var table = BX('<?=\CUtil::JSEscape($arParams["GRID_ID"])?>_table');
						var head = table ? table.tHead : null;
						if (head)
						{
							BX.UI.Hint.init(head);
						}
						<?php endif; ?>
						<?php if ($hasSectionHints) : ?>
						var grid = BX('<?=\CUtil::JSEscape($arParams["GRID_ID"])?>');
						var settings = grid ? grid.querySelector('.main-grid-settings-window') : null;
						if (settings)
						{
							BX.UI.Hint.init(settings);
						}
						<?php endif; ?>
					});
				</script><?php
			endif;
		?></div><?php
	?></div><?php
?></div><?php
	?><div class="main-grid-bottom-panels" id="<?=$arParams["GRID_ID"]?>_bottom_panels"><?php
		?><div class="main-grid-nav-panel"><?php
			?><div class="main-grid-more" id="<?=$arParams["GRID_ID"]?>_nav_more"><?php
				?><a href="<?=$arResult["NEXT_PAGE_URL"]?>" class="main-grid-more-btn" data-slider-ignore-autobinding="true" <?php if (!$arResult["SHOW_MORE_BUTTON"] || !$arParams["SHOW_MORE_BUTTON"] || !count($arResult["ROWS"])): ?>style="display: none; "<?php endif ?>><?php
					?><span class="main-grid-more-text"><?=getMessage('interface_grid_nav_more') ?></span><?php
					?><span class="main-grid-more-load-text"><?=getMessage('interface_grid_load') ?></span><?php
					?><span class="main-grid-more-icon"></span><?php
				?></a><?php
			?></div><?php
		if ($arParams["SHOW_NAVIGATION_PANEL"]) : ?><?php
			?><div class="main-grid-panel-wrap"><?php
				?><table class="main-grid-panel-table"><?php
					?><tr><?php
						if ($arParams["SHOW_SELECTED_COUNTER"]) : ?><?php
							?><td class="main-grid-panel-cell main-grid-panel-counter main-grid-cell-left"><?php
								?><div class="main-grid-panel-content main-grid-panel-counter-for-selected"><?php
									?><span class="main-grid-panel-content-title"><?=getMessage('interface_grid_checked') ?></span>&nbsp;<?php
									?><span class="main-grid-panel-content-text"><?php
										?><span class="main-grid-counter-selected">0</span><?php
										?>&nbsp;/&nbsp;<?php
										?><span class="main-grid-counter-displayed"><?=$displayedCount?></span><?php
									?></span><?php
								?></div><?php
								?><div class="main-grid-panel-content main-grid-panel-counter-for-all"><?php
									?><span class="main-grid-panel-content-text"><?=Loc::getMessage("interface_grid_all_selected")?></span><?php
								?></div><?php
							?></td><?php
							endif; ?><?php
							if ($arParams["SHOW_TOTAL_COUNTER"] && (isset($arResult["TOTAL_ROWS_COUNT"]) || !empty($arParams["TOTAL_ROWS_COUNT_HTML"]))) : ?><?php
							?><td class="main-grid-panel-total main-grid-panel-cell main-grid-cell-left"><?php
								?><div class="main-grid-panel-content"><?php
									if (empty($arParams["TOTAL_ROWS_COUNT_HTML"])) : ?><?php
										?><span class="main-grid-panel-content-title"><?=GetMessage("interface_grid_total")?>:</span><?php
										?>&nbsp;<span class="main-grid-panel-content-text"><?=count($arResult["ROWS"]) ? $arResult["TOTAL_ROWS_COUNT"] : 0?></span><?php
									else : ?><?php
										?><?=Text\HtmlConverter::getHtmlConverter()->decode($arParams["TOTAL_ROWS_COUNT_HTML"])?><?php
									endif; ?><?php
								?></div><?php
							?></td><?php
						endif; ?><?php
						?><td class="main-grid-panel-cell main-grid-panel-cell-pagination main-grid-cell-left"><?php
							if ($arParams["SHOW_PAGINATION"]) : ?><?php
								?><?=Bitrix\Main\Text\Converter::getHtmlConverter()->decode($arResult["NAV_STRING"]);?><?php
							endif; ?><?php
						?></td><?php
						?><td class="main-grid-panel-cell main-grid-panel-limit main-grid-cell-right"><?php
							if ($arParams["SHOW_PAGESIZE"] && is_array($arParams["PAGE_SIZES"]) && !empty($arParams["PAGE_SIZES"])) :
									$pageSize = $arResult['OPTIONS']['views'][$arResult['OPTIONS']['current_view']]['page_size'] ?? $arParams["DEFAULT_PAGE_SIZE"]; ?><?php
								?><span class="main-grid-panel-content"><?php
									?><span class="main-grid-panel-content-title"><?=getMessage('interface_grid_page_size') ?></span> <?php
										?><span class="main-dropdown main-grid-popup-control main-grid-panel-select-pagesize" id="<?=$arParams["GRID_ID"]?>_grid_page_size" data-value="<?=$pageSize;?>" data-items="<?=$arResult["PAGE_SIZES_JSON"]?>" role="button" tabindex="0" aria-haspopup="menu" aria-expanded="false">
											<span class="main-dropdown-inner"> <?=$pageSize; ?></span><?php
										?></span><?php
									?></span><?php
								endif; ?><?php
							?></td><?php
						?></tr><?php
					?></table><?php
				?></div><?php
			endif; ?><?php
		?></div>
		<?php if ($arParams["SHOW_ACTION_PANEL"] && isset($arParams["ACTION_PANEL"]) && !empty($arParams["ACTION_PANEL"]) && is_array($arParams["ACTION_PANEL"]["GROUPS"])) : ?><?php
			?><div class="main-grid-action-panel main-grid-disable" id="<?=$arParams["GRID_ID"]?>_action_panel" tabindex="-1" role="region" aria-label="<?=Text\HtmlFilter::encode(getMessage("interface_grid_action_panel_region"))?>"><?php
				?><div class="main-grid-control-panel-wrap"><?php
					?><table class="main-grid-control-panel-table"><?php
						?><tr class="main-grid-control-panel-row"><?php
							foreach ($arParams["ACTION_PANEL"]["GROUPS"] as $groupKey => $group) : ?><?php
								?><td class="main-grid-control-panel-cell<?= isset($group["CLASS"]) && $group["CLASS"] ? " ".$group["CLASS"] : "" ?>"><?php
									$itemsCounter = 0;
									foreach ($group["ITEMS"] as $itemKey => $item) : ?><?php
										if (!isset($item["ID"]))
										{
											$item["ID"] = "group-{$groupKey}-item-{$itemsCounter}";
											$itemsCounter++;
										}

										$item["CLASS"] = $item["CLASS"] ?? '';

										if ($item["TYPE"] === "CHECKBOX") :
											?><span class="main-grid-panel-control-container<?= (isset($item["DISABLED"]) && $item["DISABLED"] ? " main-grid-disable" : "")?>" id="<?=Text\HtmlFilter::encode($item["ID"])?>"><?php
												if ($item["NAME"] === Grid\Panel\DefaultValue::FOR_ALL_CHECKBOX_NAME) : ?><?php
													?><span class="main-grid-checkbox-container main-grid-control-panel-checkbox-container"><?php
															?><input class="main-grid-panel-checkbox main-grid-checkbox main-grid-panel-control <?=$item["CLASS"]?>" id="<?=Text\HtmlFilter::encode($item["ID"])?><?=$arParams["GRID_ID"]?>" name="<?=Text\HtmlFilter::encode($item["NAME"])?><?=$arParams["GRID_ID"]?>" type="checkbox" value="<?=Text\HtmlFilter::encode($item["VALUE"])?>" title="<?=Text\HtmlFilter::encode($item["TITLE"] ?? '')?>" data-onchange="<?=Text\HtmlFilter::encode(Json::encode($item["ONCHANGE"]))?>"<?= (isset($item["CHECKED"]) && $item["CHECKED"] ? " checked" : "")?>> <?php
															?> <label class="main-grid-checkbox" for="<?=Text\HtmlFilter::encode($item["ID"])?><?=$arParams["GRID_ID"]?>"></label><?php
													?></span><?php
													?><span class="main-grid-control-panel-content-title"><?php
														?> <label for="<?=Text\HtmlFilter::encode($item["ID"])?><?=$arParams["GRID_ID"]?>" title="<?=Loc::getMessage("interface_grid_for_all")?>"><?=Loc::getMessage("interface_grid_for_all_box")?></label><?php
													?></span><?php
												else : ?><?php
													?><span class="main-grid-checkbox-container main-grid-control-panel-checkbox-container"><?php
														?><input class="main-grid-panel-checkbox main-grid-checkbox main-grid-panel-control" id="<?=Text\HtmlFilter::encode($item["ID"])?>_control" name="<?=Text\HtmlFilter::encode($item["NAME"])?>" type="checkbox" value="<?=Text\HtmlFilter::encode($item["VALUE"])?>" title="<?=Text\HtmlFilter::encode($item["TITLE"])?>" data-onchange="<?=Text\HtmlFilter::encode(Json::encode($item["ONCHANGE"]))?>"<?=$item["CHECKED"] ? " checked" : ""?>><?php
														?> <label class="main-grid-checkbox" for="<?=Text\HtmlFilter::encode($item["ID"])?>_control"></label><?php
													?></span><?php
													?><span class="main-grid-control-panel-content-title"><?php
														?> <label for="<?=Text\HtmlFilter::encode($item["ID"])?>_control" title="<?=Text\HtmlFilter::encode($item["TITLE"])?>"><?=Text\HtmlFilter::encode($item["LABEL"])?></label><?php
													?></span><?php
												endif;
											?></span><?php
										endif; ?><?php
										if ($item["TYPE"] === "DROPDOWN") :
											?><span class="main-grid-panel-control-container<?= isset($item["DISABLED"]) && $item["DISABLED"] ? " main-grid-disable" : "";?>" id="<?=Text\HtmlFilter::encode($item["ID"])?>"><?php
												?><span class="main-dropdown main-grid-panel-control" data-popup-position="fixed" id="<?=Text\HtmlFilter::encode($item["ID"])?>_control" data-name="<?=Text\HtmlFilter::encode($item["NAME"])?>" data-value="<?=Text\HtmlFilter::encode(Json::encode($item["ITEMS"][0]["VALUE"]))?>" data-items="<?=Text\HtmlFilter::encode(Json::encode($item["ITEMS"]))?>" role="button" tabindex="0" aria-haspopup="menu" aria-expanded="false"><?php
													?><span class="main-dropdown-inner"><?=$item["ITEMS"][0]["NAME"]?></span><?php
												?></span><?php
											?></span><?php
										endif; ?><?php
										if ($item["TYPE"] === "CUSTOM") : ?><?php
											?><span class="main-grid-panel-control-container<?= isset($item["DISABLED"]) && $item["DISABLED"] ? " main-grid-disable" : "";?>" id="<?=Text\HtmlFilter::encode($item["ID"])?>">
												<div class="main-grid-panel-custom">
													<?=$item["VALUE"]?>
												</div>
											</span><?php
										endif; ?><?php
										if ($item["TYPE"] === "TEXT") : ?><?php
										?><span class="main-grid-panel-control-container<?= isset($item["DISABLED"]) && $item["DISABLED"] ? " main-grid-disable" : "";?>" id="<?=Text\HtmlFilter::encode($item["ID"])?>"><?php
											if ($item["LABEL"]) : ?><?php
												?><label for="<?=Text\HtmlFilter::encode($item["ID"])?>_control"><?=Text\HtmlFilter::encode($item["LABEL"])?></label><?php
											endif;
											?> <input type="text" class="main-grid-control-panel-input-text main-grid-panel-control" name="<?=Text\HtmlFilter::encode($item["NAME"])?>" id="<?=Text\HtmlFilter::encode($item["ID"])?>_control" placeholder="<?=Text\HtmlFilter::encode($item["PLACEHOLDER"])?>" value="<?=Text\HtmlFilter::encode($item["VALUE"])?>" title="<?=Text\HtmlFilter::encode($item["TITLE"])?>"><?php
										?></span><?php
										endif; ?><?php
										if ($item["TYPE"] === "BUTTON") : ?><?php
                                            $buttonModifier = "ui-btn-light-border";
                                            if (is_string($item["CLASS"]) && !empty($item["CLASS"]))
                                            {
                                                $buttonModifier = $item["CLASS"];
                                            }
										?><span class="main-grid-panel-control-container<?= isset($item["DISABLED"]) && $item["DISABLED"] ? " main-grid-disable" : "";?>" id="<?=Text\HtmlFilter::encode($item["ID"])?>"><?php
											?><button type="button" class="ui-btn <?=Text\HtmlFilter::encode($buttonModifier)?>" data-name="<?=Text\HtmlFilter::encode($item["NAME"] ?? '')?>" data-value="<?=Text\HtmlFilter::encode($item["VALUE"] ?? '')?>" id="<?=Text\HtmlFilter::encode($item["ID"])?>_control" data-onchange="<?=Text\HtmlFilter::encode(Json::encode($item["ONCHANGE"]))?>" title="<?=Text\HtmlFilter::encode($item["TITLE"] ?? '')?>"><?php
												?><?=$item["TEXT"]
											?></button><?php
										?></span><?php
										endif; ?><?php
										if ($item["TYPE"] === "LINK") :
											?><span class="main-grid-panel-control-container<?=$item["DISABLED"] ? " main-grid-disable" : "";?>" id="<?=Text\HtmlFilter::encode($item["ID"])?>" data-onchange="<?=Text\HtmlFilter::encode(Json::encode($item["ONCHANGE"]))?>" title="<?=Text\HtmlFilter::encode($item["TITLE"])?>"><?php
												?><a href="<?=Text\HtmlFilter::encode($item["HREF"])?>" class="main-grid-link<?=$item["CLASS"] ? " ".Text\HtmlFilter::encode($item["CLASS"]) : ""?>" id="<?=Text\HtmlFilter::encode($item["ID"])?>_control"><?=$item["TEXT"]?></a><?php
											?></span><?php
										endif; ?><?php
										if ($item["TYPE"] === "DATE") :
										?><span class="main-grid-panel-control-container<?=$item["DISABLED"] ? " main-grid-disable" : "";?>" id="<?=Text\HtmlFilter::encode($item["ID"])?>" data-onchange="<?=Text\HtmlFilter::encode(Json::encode($item["ONCHANGE"]))?>" title="<?=Text\HtmlFilter::encode($item["TITLE"])?>"><?php
											?><span class="main-ui-control main-ui-date main-grid-panel-date"><?php
												?><span class="main-ui-date-button"></span><?php
												?><input type="text" name="<?=$item["TYPE"]?>" autocomplete="off" data-time="<?=$item["TIME"] ? "true" : "false"?>" class="main-ui-control-input main-ui-date-input" value="<?=$item["VALUE"]?>" placeholder="<?=$item["PLACEHOLDER"]?>"><?php
												?><div class="main-ui-control-value-delete<?=empty($item["VALUE"]) ? " main-ui-hide" : ""?>"><?php
													?><span class="main-ui-control-value-delete-item"></span><?php
												?></div><?php
											?></span><?php
										?></span><?php
										endif; ?><?php
									endforeach; ?><?php
								?></td><?php
							endforeach; ?><?php
							if ($arParams["SHOW_SELECTED_COUNTER"]) : ?><?php
								?><td class="main-grid-panel-cell main-grid-panel-counter main-grid-cell-left"><?php
									?><div class="main-grid-panel-content main-grid-panel-counter-for-selected"><?php
										?><span class="main-grid-panel-content-title"><?=getMessage('interface_grid_checked') ?></span>&nbsp;<?php
										?><span class="main-grid-panel-content-text"><?php
											?><span class="main-grid-counter-selected">0</span><?php
											?>&nbsp;/&nbsp;<?php
											?><span class="main-grid-counter-displayed"><?=$displayedCount?></span><?php
										?></span><?php
									?></div><?php
									?><div class="main-grid-panel-content main-grid-panel-counter-for-all"><?php
										?><span class="main-grid-panel-content-text"><?=Loc::getMessage("interface_grid_all_selected")?></span><?php
									?></div><?php
								?></td><?php
							endif; ?><?php
						?></tr><?php
					?></table><?php
				?></div><?php
			?></div><?php
		endif; ?><?php
	?></div><?php
?></form><?php
?><iframe height="0" width="100%" id="main-grid-tmp-frame-<?=$arParams["GRID_ID"]?>" name="main-grid-tmp-frame-<?=$arParams["GRID_ID"]?>" title="<?=getMessage('interface_grid_service_frame')?>" style="position: absolute; z-index: -1; opacity: 0; border: 0;"></iframe><?php
?></div>

<?php
$request = \Bitrix\Main\Context::getCurrent()->getRequest();
if (\Bitrix\Main\Grid\Context::isInternalRequest()) :
?><script>
	(function() {
		var action = '<?=\CUtil::JSEscape($request->get("grid_action"))?>';
		var editableData = <?= Json::encode($arResult["DATA_FOR_EDIT"]) ?>;
		var defaultColumns = <?= Json::encode($arResult["DEFAULT_COLUMNS"]) ?>;
		var Grid = BX.Main.gridManager.getById('<?=\CUtil::JSEscape($arParams["GRID_ID"])?>');
		var messages = <?= Json::encode($arResult["MESSAGES"]) ?>;
		var currentPage = '<?=\CUtil::JSEscape($arParams["CURRENT_PAGE"] ?? '')?>';
		<?php
			$columnsAllWithSections = $arResult['COLUMNS_ALL_WITH_SECTIONS'] ?? [];
			$columnsAll = $arResult['COLUMNS_ALL'] ?? [];
		?>
		var columnsAll = <?= Json::encode($columnsAll) ?>;
		var columnsAllWithSections = <?= Json::encode($columnsAllWithSections) ?>;
		var checkboxListOptions = <?= Json::encode([
			'sections' => array_values($arResult['HEADERS_SECTIONS'] ?? []),
			'categories' => array_values($arResult['HEADERS_CATEGORIES'] ?? []),
			'columnsWithSections' => $columnsAllWithSections,
			'columns' => array_values($columnsAll),
			'checked' => array_keys($arResult['COLUMNS']),
		]) ?>;

		Grid = Grid ? Grid.instance : null;

		if (Grid)
		{
			Grid.arParams.DEFAULT_COLUMNS = defaultColumns;
			Grid.arParams.MESSAGES = messages;
			Grid.arParams.CURRENT_PAGE = currentPage;

			// The settings window is built from these once and then kept: without refreshing
			// them it would keep showing the columns the page was first drawn with.
			Grid.arParams.COLUMNS_ALL = columnsAll;
			Grid.arParams.COLUMNS_ALL_WITH_SECTIONS = columnsAllWithSections;
			Grid.arParams.CHECKBOX_LIST_OPTIONS = checkboxListOptions;

			Object.keys(editableData).forEach(function(key) {
				Grid.arParams.EDITABLE_DATA[key] = editableData[key];
			});

			// The grid is passed on so that a page carrying several grids can tell whose
			// params these are; the event itself stays where its listeners expect it.
			BX.onCustomEvent(window, 'BX.Main.grid:paramsUpdated', [Grid]);
		}
	})();
</script><?php
endif; ?>

<?php if (!$arResult['IS_AJAX'] || !$arResult['IS_INTERNAL']) : ?><?php
?><script>
		BX.message(<?= Json::encode([
			'interface_grid_actions_panel_available' => Loc::getMessage('interface_grid_actions_panel_available'),
			'interface_grid_selected_announce' => Loc::getMessage('interface_grid_selected_announce'),
			'interface_grid_rows_loaded_announce' => Loc::getMessage('interface_grid_rows_loaded_announce'),
			'interface_grid_updated_announce' => Loc::getMessage('interface_grid_updated_announce'),
			'interface_grid_edit_mode_announce' => Loc::getMessage('interface_grid_edit_mode_announce'),
			'interface_grid_row_actions' => Loc::getMessage('interface_grid_row_actions'),
			'interface_grid_column_rename' => Loc::getMessage('interface_grid_column_rename'),
			'interface_grid_columns_load_error' => Loc::getMessage('interface_grid_columns_load_error'),
			'interface_grid_label_remove' => Loc::getMessage('interface_grid_label_remove'),
		]) ?>);
		BX(function() { BX.Main.dropdownManager.init(); });
		BX(function() {

			<?php if(isset($arParams['TOP_ACTION_PANEL_RENDER_TO'])): ?>
				var actionPanel = new BX.UI.ActionPanel({
					params: {
						gridId: '<?=\CUtil::jsEscape($arParams['GRID_ID']) ?>'
					},
					pinnedMode: <?= Json::encode($arParams['TOP_ACTION_PANEL_PINNED_MODE']) ?>,
					renderTo: document.querySelector('<?=\CUtil::jsEscape($arParams['TOP_ACTION_PANEL_RENDER_TO']) ?>'),
					className: '<?=\CUtil::jsEscape($arParams['TOP_ACTION_PANEL_CLASS'] ?? '') ?>',
					groupActions: <?= Json::encode($arParams['ACTION_PANEL']) ?>,
					maxHeight: <?= (int)($arParams['ACTION_PANEL_OPTIONS']['MAX_HEIGHT'] ?? null)?>
				});
				actionPanel.draw();
			<?php endif; ?>
			<?php
				$columnsAllWithSections = $arResult['COLUMNS_ALL_WITH_SECTIONS'] ?? [];
				$columnsAll = $arResult['COLUMNS_ALL'] ?? [];
			?>
			BX.Main.gridManager.push(
				'<?=\CUtil::jSEscape($arParams["GRID_ID"])?>',
				new BX.Main.grid(
					'<?=\CUtil::jSEscape($arParams["GRID_ID"])?>',
					<?= Json::encode(
						array(
							"ALLOW_COLUMNS_SORT" => $arParams["ALLOW_COLUMNS_SORT"],
							"ALLOW_ROWS_SORT" => $arParams["ALLOW_ROWS_SORT"],
							"ALLOW_ROWS_SORT_IN_EDIT_MODE" => $arParams["ALLOW_ROWS_SORT_IN_EDIT_MODE"],
							"ALLOW_ROWS_SORT_INSTANT_SAVE" => $arParams["ALLOW_ROWS_SORT_INSTANT_SAVE"],
							"ALLOW_COLUMNS_RESIZE" => $arParams["ALLOW_COLUMNS_RESIZE"],
							"SHOW_ROW_CHECKBOXES" => $arParams["SHOW_ROW_CHECKBOXES"],
							"ALLOW_HORIZONTAL_SCROLL" => $arParams["ALLOW_HORIZONTAL_SCROLL"],
							"ALLOW_PIN_HEADER" => $arParams["ALLOW_PIN_HEADER"],
							"SHOW_ACTION_PANEL" => $arParams["SHOW_ACTION_PANEL"],
							"PRESERVE_HISTORY" => $arParams["PRESERVE_HISTORY"] ?? '',
							"ALLOW_CONTEXT_MENU" => $arResult["ALLOW_CONTEXT_MENU"],
							"COLUMNS_ALL" => $columnsAll,
							"DEFAULT_COLUMNS" => $arResult["DEFAULT_COLUMNS"],
							"ENABLE_COLLAPSIBLE_ROWS" => $arParams["ENABLE_COLLAPSIBLE_ROWS"],
							"EDITABLE_DATA" => $arResult["DATA_FOR_EDIT"],
							"SETTINGS_TITLE" => Loc::getMessage("interface_grid_settings_title"),
							"APPLY_SETTINGS" => Loc::getMessage("interface_grid_apply_settings"),
							"CANCEL_SETTINGS" => Loc::getMessage("interface_grid_cancel_settings"),
							"CONFIRM_APPLY" => Loc::getMessage("interface_grid_confirm_apply"),
							"CONFIRM_CANCEL" => Loc::getMessage("interface_grid_confirm_cancel"),
							"CONFIRM_MESSAGE" => Loc::getMessage("interface_grid_confirm_message"),
							"CONFIRM_FOR_ALL_MESSAGE" => Loc::getMessage("interface_grid_confirm_for_all_message_v2"),
							"CONFIRM_RESET_MESSAGE" => Loc::getMessage("interface_grid_settings_confirm_message"),
							"RESET_DEFAULT" => Loc::getMessage("interface_grid_restore_to_default"),
							"SETTINGS_FOR_ALL_LABEL" => Loc::getMessage("interface_grid_settings_for_all_label"),
							"SETTINGS_FOR_LABEL" => Loc::getMessage("interface_grid_settings_for_label"),
							"SETTINGS_FOR_FOR_ALL_LABEL" => Loc::getMessage("interface_grid_settings_for_for_all_label"),
							"SETTINGS_FOR_FOR_ME_LABEL" => Loc::getMessage("interface_grid_settings_for_for_me_label"),
							"SETTINGS_FOR_ALL_CONFIRM_MESSAGE" => Loc::getMessage("interface_grid_settings_for_all_confirm_message"),
							"SETTINGS_FOR_ALL_CONFIRM_APPLY" => Loc::getMessage("interface_grid_settings_for_all_apply"),
							"SETTINGS_FOR_ALL_CONFIRM_CANCEL" => Loc::getMessage("interface_grid_settings_for_all_cancel"),
							"SETTINGS_FIELD_SEARCH_PLACEHOLDER" => Loc::getMessage("interface_grid_field_search_placeholder"),
							"SETTINGS_FIELD_SEARCH_EMPTY_STATE_TITLE" => Loc::getMessage("interface_grid_field_empty_state_title"),
							"SETTINGS_FIELD_SEARCH_EMPTY_STATE_DESCRIPTION" => Loc::getMessage("interface_grid_field_empty_state_description"),
							"SETTINGS_FIELD_SEARCH_ALL_SECTIONS_DISABLED" => Loc::getMessage("interface_grid_field_all_sections_disabled"),
							"MAIN_UI_GRID_IMAGE_EDITOR_BUTTON_EDIT" => Loc::getMessage("interface_grid_image_editor_button_edit"),
							"MAIN_UI_GRID_IMAGE_EDITOR_BUTTON_REMOVE" => Loc::getMessage("interface_grid_image_editor_button_remove"),
							"SAVE_BUTTON_LABEL" => Loc::getMessage("interface_grid_save"),
							"CANCEL_BUTTON_LABEL" => Loc::getMessage("interface_grid_cancel"),
							"CLOSE" => Loc::getMessage("interface_grid_settings_close"),
							"EMPTY_STUB_TEXT" => Loc::getMessage("interface_grid_no_data"),
							"IS_ADMIN" => $USER->CanDoOperation("edit_other_settings"),
							"MESSAGES" => $arResult["MESSAGES"],
							"LAZY_LOAD" => $arResult["LAZY_LOAD"],
							"ALLOW_VALIDATE" => $arParams["ALLOW_VALIDATE"] ?? false,
							"HANDLE_RESPONSE_ERRORS" => $arResult["HANDLE_RESPONSE_ERRORS"],
							"ALLOW_STICKED_COLUMNS" => $arParams["ALLOW_STICKED_COLUMNS"],
							"CHECKBOX_COLUMN_ENABLED" => $arParams["SHOW_ROW_CHECKBOXES"],
							"ACTION_COLUMN_ENABLED" => ($arParams["SHOW_ROW_ACTIONS_MENU"] || $arParams["SHOW_GRID_SETTINGS_MENU"]),
							"ADVANCED_EDIT_MODE" => $arParams["ADVANCED_EDIT_MODE"],
							"ALLOW_EDIT_SELECTION" => $arParams["ALLOW_EDIT_SELECTION"],
							"SETTINGS_WINDOW_TITLE" => $arParams["SETTINGS_WINDOW_TITLE"],
							"COLUMNS_ALL_WITH_SECTIONS" => $columnsAllWithSections,
							"ENABLE_FIELDS_SEARCH" => ($arResult["ENABLE_FIELDS_SEARCH"] ?? false),
							"CURRENT_PAGE" => $arParams["CURRENT_PAGE"],
							'USE_CHECKBOX_LIST_FOR_SETTINGS_POPUP' => $arResult['USE_CHECKBOX_LIST_FOR_SETTINGS_POPUP'],
							'CHECKBOX_LIST_OPTIONS' => [
								'sections' => array_values($arResult['HEADERS_SECTIONS'] ?? []),
								'categories' => array_values($arResult['HEADERS_CATEGORIES'] ?? []),
								'columnsWithSections' => $columnsAllWithSections,
								'columns' => array_values($columnsAll),
								'checked' => array_keys($arResult['COLUMNS']),
							],
						)
					) ?>,
					<?= Json::encode($arResult["OPTIONS"]) ?>,
					<?= Json::encode($arResult["OPTIONS_ACTIONS"]) ?>,
					'<?=$arResult["OPTIONS_HANDLER_URL"]?>',
					<?= Json::encode($arResult["PANEL_ACTIONS"]) ?>,
					<?= Json::encode($arResult["PANEL_TYPES"]) ?>,
					<?= Json::encode($arResult["EDITOR_TYPES"]) ?>,
					<?= Json::encode($arResult["MESSAGE_TYPES"] ?? []) ?>
				)
			);
		});
	</script>
<?php endif; ?>
