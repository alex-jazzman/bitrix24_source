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
define('NO_KEEP_STATISTIC', 'Y');
define('NO_AGENT_STATISTIC', 'Y');
define('NO_AGENT_CHECK', true);
define('DisableEventsCheck', true);

Header('Content-Type: text/csv');
Header('Content-Disposition: attachment;filename=crm_items.csv');
Header('Content-Type: application/octet-stream');
Header('Content-Transfer-Encoding: binary');

use Bitrix\Crm\Export;
use Bitrix\Crm\Service\Container;

$exportMetadata = $arResult['EXPORT_CELL_METADATA'] ?? Export\ListCellMetadata::forItem(
	Container::getInstance()->getFactory((int)($arParams['entityTypeId'] ?? 0)),
);
$exportCsvCell = static function (
	$value,
	string $fieldName = '',
	?Export\FormattedMoneyContext $money = null,
) use ($exportMetadata): string {
	return str_replace(
		'"',
		'""',
		Export\CellPolicy::protectCsvCell((string)$value, $exportMetadata->getKind($fieldName), $money),
	);
};

$showProductRows = !empty($arResult['EXPORT_PRODUCT_FIELDS']);
$productColumnId = \Bitrix\Crm\Item::FIELD_NAME_PRODUCTS . '.PRODUCT_ID';
$opportunityField = \Bitrix\Crm\Item::FIELD_NAME_OPPORTUNITY;
$opportunityWithCurrencyField = 'OPPORTUNITY_WITH_CURRENCY';

if ($arResult['FIRST_EXPORT_PAGE'])
{
	foreach ($arResult['HEADERS'] as $header)
	{
		if ($showProductRows && $header['id'] === $productColumnId)
		{
			continue;
		}
		echo '"', $exportCsvCell($header['name']), '";';
	}
	if ($showProductRows)
	{
		echo '"', $exportCsvCell(GetMessage('CRM_COLUMN_PRODUCT_NAME')), '";';
		echo '"', $exportCsvCell(GetMessage('CRM_COLUMN_PRODUCT_PRICE')), '";';
		echo '"', $exportCsvCell(GetMessage('CRM_COLUMN_PRODUCT_QUANTITY')), '";';
	}
	echo "\n";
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

		foreach ($arResult['HEADERS'] as $header)
		{
			if ($showProductRows && $header['id'] === $productColumnId)
			{
				continue;
			}
			if ($showProductRows && $header['id'] === $opportunityField)
			{
				echo '"', $exportCsvCell(
					CCrmProductRow::ResolveExportRowSum($productRow, $item[$header['id']] ?? ''),
					$opportunityField,
				), '";';

				continue;
			}
			if ($showProductRows && $header['id'] === $opportunityWithCurrencyField)
			{
				$opportunityWithCurrency = CCrmProductRow::ResolveExportRowSumWithCurrency(
					$productRow,
					(string)($item['EXPORT_CURRENCY_ID'] ?? ''),
					$item[$header['id']] ?? ''
				);
				// Money::format returns HTML (`&nbsp;`, `&#8381;` for the currency symbol);
				// CSV is plain text, so decode entities to get the real characters.
				$opportunityWithCurrency = html_entity_decode($opportunityWithCurrency, ENT_QUOTES | ENT_HTML5, 'UTF-8');
				echo '"', $exportCsvCell($opportunityWithCurrency, $opportunityWithCurrencyField, $exportMoney), '";';

				continue;
			}
			$value = htmlspecialcharsback($item[$header['id']] ?? '');
			if (
				!empty($header['isMultifield'])
				&& preg_match('/^(?:[\x00-\x20]*(?:[=+\-@]|＝|＋|－|＠)|[\x00-\x1f])/', $value) === 1
				&& !(
					str_starts_with($header['id'], 'PHONE_')
					&& preg_match('/^\+[0-9]+(?:, \+?[0-9]+)*$/D', $value) === 1
				)
			)
			{
				$value = "'" . $value;
			}
			echo '"', $exportCsvCell($value, $header['id'], $moneyContexts[$header['id']] ?? null), '";';
		}
		if ($showProductRows)
		{
			$name = isset($productRow['PRODUCT_NAME'])
				? $exportCsvCell($productRow['PRODUCT_NAME'])
				: '';
			echo '"', $name, '";';
			echo '"', $exportCsvCell(CCrmProductRow::GetPrice($productRow, ''), 'PRODUCT_PRICE'), '";';
			echo '"', $exportCsvCell(CCrmProductRow::GetQuantity($productRow, ''), 'PRODUCT_QUANTITY'), '";';
		}
		echo "\n";
	}
}
