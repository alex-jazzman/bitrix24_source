<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED!==true)die();

/**
 * @var array $arParams
 * @var array $arResult
 * @var \CBitrixComponentTemplate $this
 * @global CMain $APPLICATION
 * @global CUser $USER
 * @global CDatabase $DB
 */

use Bitrix\Crm\Export;

$exportMetadata = Export\ListCellMetadata::forLegacy(CCrmOwnerType::Lead);
$exportHtmlCell = static function (
	$value,
	string $fieldName = '',
	bool $isHeader = false,
	?Export\FormattedMoneyContext $money = null,
	bool $formatAsText = false,
) use ($exportMetadata): string {
	$formatAsText = $formatAsText || $exportMetadata->isTextColumn($fieldName);
	$cell = Export\CellPolicy::prepareHtmlCell(
		(string)$value,
		$exportMetadata->getKind($fieldName),
		$money,
		$isHeader,
		$formatAsText,
		true,
	);
	$tag = $isHeader ? 'th' : 'td';
	$class = $cell['textStyle'] ? ' class="crm-export-text"' : '';
	$style = $cell['textStyle'] ? ' style="mso-number-format:\@"' : '';

	return '<' . $tag . $class . $style . '>' . $cell['value'] . '</' . $tag . '>';
};

$isStExport = (isset($arResult['STEXPORT_MODE']) && $arResult['STEXPORT_MODE'] === 'Y');
$isStExportFirstPage = (isset($arResult['STEXPORT_IS_FIRST_PAGE']) && $arResult['STEXPORT_IS_FIRST_PAGE'] === 'Y');
$isStExportLastPage = (isset($arResult['STEXPORT_IS_LAST_PAGE']) && $arResult['STEXPORT_IS_LAST_PAGE'] === 'Y');

if ((!is_array($arResult['LEAD']) || count($arResult['LEAD']) <= 0) && (!$isStExport || $isStExportFirstPage))
{
	echo(GetMessage('ERROR_LEAD_IS_EMPTY'));
}
else
{
	// Build up associative array of headers
	$arHeaders = array();
	foreach ($arResult['HEADERS'] as $arHead)
	{
		$arHeaders[$arHead['id']] = $arHead;
	}

	// Special logic for PRODUCT_ROWS headers: expand product in 3 columns
	$showProductRows = false;
	foreach($arResult['SELECTED_HEADERS'] as $headerID)
	{
		if(isset($arHeaders[$headerID]) && $headerID === 'PRODUCT_ID')
		{
			$showProductRows = true;
		}
	}

	if (!$isStExport || $isStExportFirstPage)
	{
		?><meta http-equiv="Content-type" content="text/html;charset=<?=LANG_CHARSET?>" />
		<style>.crm-export-text { mso-number-format:"\@"; }</style>
		<table border="1">
		<thead>
		<tr><?
		// Display headers
		foreach($arResult['SELECTED_HEADERS'] as $headerID)
		{
			$arHead = isset($arHeaders[$headerID]) ? $arHeaders[$headerID] : null;
			if(!$arHead)
			{
				continue;
			}

			// Special logic for PRODUCT_ROWS headers: expand product in 3 columns
			if($headerID === 'PRODUCT_ID'):
				echo $exportHtmlCell(htmlspecialcharsbx(GetMessage('CRM_COLUMN_PRODUCT_NAME')), '', true);
				echo $exportHtmlCell(htmlspecialcharsbx(GetMessage('CRM_COLUMN_PRODUCT_PRICE')), '', true);
				echo $exportHtmlCell(htmlspecialcharsbx(GetMessage('CRM_COLUMN_PRODUCT_QUANTITY')), '', true);
			else:
				echo $exportHtmlCell(htmlspecialcharsbx($arHead['name']), '', true);
			endif;
		}
		?></tr>
		</thead>
		<tbody><?
	}

	foreach ($arResult['LEAD'] as $i => &$arLead)
	{
		$moneyContexts = $exportMetadata->getMoneyContexts($arLead, $arResult['SELECTED_HEADERS']);
		// Serialize each product row as deal with single product
		$productRows = $showProductRows && isset($arLead['PRODUCT_ROWS']) ? $arLead['PRODUCT_ROWS'] : array();
		$hasProducts = !empty($productRows);
		if(!$hasProducts)
		{
			// Deal has no product rows (or they are not displayed) - we have to create dummy for next loop by product rows only
			$productRows[] = array();
		}
		$leadData = array();
		foreach($productRows as $productRow)
		{
			?><tr><?
			foreach($arResult['SELECTED_HEADERS'] as $headerID)
			{
				$arHead = isset($arHeaders[$headerID]) ? $arHeaders[$headerID] : null;
				if(!$arHead)
				{
					continue;
				}

				$headerID = $arHead['id'];
				if($headerID === 'PRODUCT_ID')
				{
					// Special logic for PRODUCT_ROWS: expand product in 3 columns
					echo $exportHtmlCell(
						isset($productRow['PRODUCT_NAME']) ? htmlspecialcharsbx($productRow['PRODUCT_NAME']) : '',
					);
					echo $exportHtmlCell(CCrmProductRow::GetPrice($productRow, ''), 'PRODUCT_PRICE');
					echo $exportHtmlCell(CCrmProductRow::GetQuantity($productRow, ''), 'PRODUCT_QUANTITY');

					continue;
				}
				if($headerID === 'OPPORTUNITY')
				{
					// Special logic for OPPORTUNITY: replace it by product row sum if it specified
					if($hasProducts):
						echo $exportHtmlCell(
							round(CCrmProductRow::GetPrice($productRow) * CCrmProductRow::GetQuantity($productRow), 2),
							'PRODUCT_PRICE',
						);
					else:
						echo $exportHtmlCell(
							isset($arLead['OPPORTUNITY']) ? strval($arLead['OPPORTUNITY']) : '',
							'PRODUCT_PRICE',
						);
					endif;

					continue;
				}

				if(!isset($leadData[$headerID]))
				{
					switch($arHead['id'])
					{
						case 'HONORIFIC':
							$honorificID = !empty($arLead['HONORIFIC']) ? $arLead['HONORIFIC'] : '';
							$leadData['HONORIFIC'] = isset($arResult['HONORIFIC'][$honorificID]) ? $arResult['HONORIFIC'][$honorificID] : '';
							break;
						case 'STATUS_ID':
							$statusID = !empty($arLead['STATUS_ID']) ? $arLead['STATUS_ID'] : '';
							$leadData['STATUS_ID'] = isset($arResult['STATUS_LIST'][$statusID]) ? $arResult['STATUS_LIST'][$statusID] : $statusID;
							break;
						case 'SOURCE_ID':
							$sourceID = !empty($arLead['SOURCE_ID']) ? $arLead['SOURCE_ID'] : '';
							$leadData['SOURCE_ID'] = isset($arResult['SOURCE_LIST'][$sourceID]) ? $arResult['SOURCE_LIST'][$sourceID] : $sourceID;
							break;
						case 'CURRENCY_ID':
							$leadData['CURRENCY_ID'] = CCrmCurrency::GetEncodedCurrencyName($arLead['CURRENCY_ID']);
							break ;
						case 'CREATED_BY':
							$leadData['CREATED_BY'] = isset($arLead['CREATED_BY_FORMATTED_NAME']) ? $arLead['CREATED_BY_FORMATTED_NAME'] : '';
							break;
						case 'MODIFY_BY':
							$leadData['MODIFY_BY'] = isset($arLead['MODIFY_BY_FORMATTED_NAME']) ? $arLead['MODIFY_BY_FORMATTED_NAME'] : '';
							break;
						case 'COMMENTS':
							$leadData['COMMENTS'] = isset($arLead['COMMENTS']) ? htmlspecialcharsback($arLead['COMMENTS']) : '';
							break;
						case 'OPENED':
							$leadData['OPENED'] = ($arLead['OPENED'] ?? null) === 'Y' ? GetMessage('MAIN_YES') : GetMessage('MAIN_NO');
							break;
						default:
							if(isset($arResult['LEAD_UF'][$i]) && isset($arResult['LEAD_UF'][$i][$arHead['id']]))
								$leadData[$headerID] = $arResult['LEAD_UF'][$i][$headerID];
							elseif (is_array($leadData[$headerID]))
								$leadData[$headerID] = implode(', ', $arLead[$headerID]);
							else
								$leadData[$headerID] = strval($arLead[$headerID]);
					}
				}
				if(isset($leadData[$headerID]))
				{
					echo $exportHtmlCell($leadData[$headerID], $headerID, false, $moneyContexts[$headerID] ?? null);
				}
			}
			?></tr><?
		}
	}

	if (!$isStExport || $isStExportLastPage)
	{
		?></tbody></table><?
	}
}
