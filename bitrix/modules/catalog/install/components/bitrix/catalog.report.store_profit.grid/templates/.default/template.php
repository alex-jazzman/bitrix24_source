<?php
/**
 * @global \CMain $APPLICATION
 *
 * @var $component \CatalogReportStoreProfitGridComponent
 * @var $this \CBitrixComponentTemplate
 * @var array $arResult
 * @var array $arParams
 */
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

use Bitrix\Main\Localization\Loc;
use Bitrix\Main\Web\Json;

\Bitrix\Main\UI\Extension::load(['ui.design-tokens', 'catalog.store-a11y']);

if (!empty($arResult['ERROR_MESSAGES']) && is_array($arResult['ERROR_MESSAGES'])): ?>
	<?php foreach($arResult['ERROR_MESSAGES'] as $error):?>
		<div class="ui-alert ui-alert-danger" style="margin-bottom: 0px;">
			<span class="ui-alert-message"><?= htmlspecialcharsbx($error) ?></span>
		</div>
	<?php endforeach;?>
	<?php
	return;
endif;

foreach ($arResult['GRID']['ROWS'] as &$row)
{
	if (isset($row['columns']['TITLE']) && $row['id'] !== 'overallTotal')
	{
		$storeId = (int)($row['columns']['STORE_ID'] ?? 0);
		$row['columns']['TITLE'] =
			'<a href="#" class="store-report-link"'
			. ' onclick="BX.Catalog.Report.StoreProfit.StoreGrid.Instance.openStoreProductListGrid('
			. $storeId
			. '); return false;">'
			. $row['columns']['TITLE']
			. '</a>'
		;
	}
}

global $APPLICATION;
$APPLICATION->IncludeComponent(
	'bitrix:main.ui.grid',
	'',
	$arResult['GRID']
);

$storeGridParams = [
	'productListSliderFilter' => $arResult['GRID_FILTER'],
	'productListSliderUrl' => $arResult['PRODUCT_LIST_SLIDER_URL'],
	'gridId' => $arResult['GRID']['GRID_ID'],
];
$sliderTitleCode = 'CATALOG_REPORT_STORE_PROFIT_PRODUCTS_SLIDER_ARIA';
?>

<script>
	BX.message(<?= Json::encode([
		$sliderTitleCode => Loc::getMessage($sliderTitleCode),
	]) ?>);

	function onBeforeDialogSearch(event)
	{
		const dialog = event.target;
		if (dialog)
		{
			dialog.removeEntityItems('product_variation');
		}
	}

	BX.ready(() => {
		BX.Catalog.Report.StoreProfit.StoreGrid.Instance = new BX.Catalog.Report.StoreProfit.StoreGrid(<?= CUtil::PhpToJSObject($storeGridParams) ?>);
	});
</script>
