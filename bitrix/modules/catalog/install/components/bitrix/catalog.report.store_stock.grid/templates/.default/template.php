<?php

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
	if (isset($row['columns']['TITLE'], $row['columns']['STORE_ID']))
	{
		$row['columns']['TITLE'] =
			'<a href="#" class="store-report-link"'
			. ' onclick="BX.Catalog.Report.StoreStock.StoreGrid.Instance.openStoreProductListGrid('
			. $row['columns']['STORE_ID']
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
$sliderTitleCode = 'CATALOG_REPORT_STORE_STOCK_PRODUCTS_SLIDER_ARIA';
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
		BX.Catalog.Report.StoreStock.StoreGrid.Instance = new BX.Catalog.Report.StoreStock.StoreGrid({
			productListSliderFilter: <?=Cutil::PhpToJSObject($arResult['GRID_FILTER'])?>,
			productListSliderUrl: '<?=CUtil::JSEscape($arResult['PRODUCT_LIST_SLIDER_URL'])?>',
			gridId: '<?=CUtil::JSEscape($arResult['GRID']['GRID_ID'])?>'
		});
	});
</script>
