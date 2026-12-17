<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

/**
 * @var array $arParams
 * @var array $arResult
 * @var \CBitrixComponentTemplate $this
 * @global \CMain $APPLICATION
 * @global \CUser $USER
 * @global \CDatabase $DB
 */
$APPLICATION->RestartBuffer();
// hack. any '.default' customized template should contain 'excel' page
Header('Content-Type: application/vnd.ms-excel');
Header('Content-Disposition: attachment;filename=crm_items.xls');
Header('Content-Type: application/octet-stream');
Header('Content-Transfer-Encoding: binary');

use Bitrix\Crm\Export;
use Bitrix\Crm\Service\Container;

$exportMetadata = $arResult['EXPORT_CELL_METADATA'] ?? Export\ListCellMetadata::forItem(
	Container::getInstance()->getFactory((int)($arParams['entityTypeId'] ?? 0)),
);
$isDynamicTypeExport = \CCrmOwnerType::isPossibleDynamicTypeId((int)($arParams['entityTypeId'] ?? 0));
$exportHtmlCell = static function (
	$value,
	string $fieldName = '',
	bool $isHeader = false,
	?Export\FormattedMoneyContext $money = null,
	string $className = '',
) use ($exportMetadata, $isDynamicTypeExport): string {
	$formatAsText = $isDynamicTypeExport && $exportMetadata->isTextColumn($fieldName);
	$cell = Export\CellPolicy::prepareHtmlCell(
		(string)$value,
		$exportMetadata->getKind($fieldName),
		$money,
		$isHeader,
		$formatAsText,
		$isDynamicTypeExport,
	);
	$tag = $isHeader ? 'th' : 'td';
	$style = $cell['textStyle'] ? ' style="mso-number-format:\@"' : '';
	$classes = array_filter([$className, $cell['textStyle'] ? 'crm-export-text' : '']);
	$class = $classes !== [] ? ' class="' . implode(' ', $classes) . '"' : '';

	return '<' . $tag . $class . $style . '>' . $cell['value'] . '</' . $tag . '>';
};

$showProductRows = !empty($arResult['EXPORT_PRODUCT_FIELDS']);
$productColumnId = \Bitrix\Crm\Item::FIELD_NAME_PRODUCTS . '.PRODUCT_ID';
$opportunityField = \Bitrix\Crm\Item::FIELD_NAME_OPPORTUNITY;
$opportunityWithCurrencyField = 'OPPORTUNITY_WITH_CURRENCY';

if ($arResult['FIRST_EXPORT_PAGE'])
{
?><html>
<head>
	<meta http-equiv="Content-Type" content="text/html; charset=<?=LANG_CHARSET;?>">
	<style>
		.number2 {mso-number-format:Fixed;}
		.crm-export-text { mso-number-format:"\@"; }
	</style>
	<title></title>
</head>
<body>
<table border="1">
	<thead>
		<tr>
			<?php
	foreach ($arResult['HEADERS'] as $header)
	{
		if ($showProductRows && $header['id'] === $productColumnId)
		{
			continue;
		}
		?>
			<?= $exportHtmlCell(htmlspecialcharsbx($header['name']), '', true) ?>
		<?php
	}
	if ($showProductRows)
	{
		?>
			<?= $exportHtmlCell(htmlspecialcharsbx(GetMessage('CRM_COLUMN_PRODUCT_NAME')), '', true) ?>
			<?= $exportHtmlCell(htmlspecialcharsbx(GetMessage('CRM_COLUMN_PRODUCT_PRICE')), '', true) ?>
			<?= $exportHtmlCell(htmlspecialcharsbx(GetMessage('CRM_COLUMN_PRODUCT_QUANTITY')), '', true) ?>
		<?php
	}
	?></tr>
	</thead>
	<tbody><?php
}

foreach ($arResult['ITEMS'] as $itemIndex => $item)
{
	$hasProducts = $showProductRows && !empty($item['EXPORT_PRODUCT_ROWS']);
	$productRows = $hasProducts ? $item['EXPORT_PRODUCT_ROWS'] : [[]];

	foreach ($productRows as $productRow)
	{
		$moneyContexts = $arResult['EXPORT_MONEY_CONTEXTS'][$itemIndex] ?? [];
		$exportMoney = !empty($productRow)
			? $exportMetadata->getMoneyContext(
				CCrmProductRow::GetRowSum($productRow),
				(string)($item['EXPORT_CURRENCY_ID'] ?? ''),
			)
			: ($moneyContexts[$opportunityWithCurrencyField] ?? null);

		?>
		<tr><?php
		foreach ($arResult['HEADERS'] as $header)
		{
			if ($showProductRows && $header['id'] === $productColumnId)
			{
				continue;
			}
			if ($showProductRows && $header['id'] === $opportunityField)
			{
				?>
			<?= $exportHtmlCell(
				CCrmProductRow::ResolveExportRowSum($productRow, $item[$header['id']] ?? ''),
				$opportunityField,
				false,
				null,
				'number2',
			) ?>
			<?php
				continue;
			}
			if ($showProductRows && $header['id'] === $opportunityWithCurrencyField)
			{
				?>
			<?= $exportHtmlCell(
				CCrmProductRow::ResolveExportRowSumWithCurrency(
					$productRow,
					(string)($item['EXPORT_CURRENCY_ID'] ?? ''),
					$item[$header['id']] ?? '',
				),
				$opportunityWithCurrencyField,
				false,
				$exportMoney,
			) ?>
			<?php
				continue;
			}
			?>
			<?= $exportHtmlCell(
				($item[$header['id']] ?? ''),
				$header['id'],
				false,
				$moneyContexts[$header['id']] ?? null,
			) ?>
		<?php
		}
		if ($showProductRows)
		{
			$name = isset($productRow['PRODUCT_NAME'])
				? htmlspecialcharsbx($productRow['PRODUCT_NAME'])
				: '';
			?>
			<?= $exportHtmlCell($name) ?>
			<?= $exportHtmlCell(CCrmProductRow::GetPrice($productRow, ''), 'PRODUCT_PRICE', false, null, 'number2') ?>
			<?= $exportHtmlCell(CCrmProductRow::GetQuantity($productRow, ''), 'PRODUCT_QUANTITY') ?>
		<?php
		}
		?></tr>
	<?php
	}
}

if ($arResult['LAST_EXPORT_PAGE'])
{
?>
	</tbody>
</table>
</body>
</html><?php
}
