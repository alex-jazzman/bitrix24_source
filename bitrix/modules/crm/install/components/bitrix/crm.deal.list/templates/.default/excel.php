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

$exportMetadata = Export\ListCellMetadata::forLegacy(CCrmOwnerType::Deal);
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

if ((!is_array($arResult['DEAL']) || count($arResult['DEAL']) <= 0) && (!$isStExport || $isStExportFirstPage))
{
	echo(GetMessage('ERROR_DEAL_IS_EMPTY_2'));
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

	foreach ($arResult['DEAL'] as $i => &$arDeal)
	{
		$moneyContexts = $exportMetadata->getMoneyContexts($arDeal, $arResult['SELECTED_HEADERS']);
		// Serialize each product row as deal with single product
		$productRows = $showProductRows && isset($arDeal['PRODUCT_ROWS']) ? $arDeal['PRODUCT_ROWS'] : array();
		$hasProducts = !empty($productRows);
		if(!$hasProducts)
		{
			// Deal has no product rows (or they are not displayed) - we have to create dummy for next loop by product rows only
			$productRows[] = array();
		}

		$dealData = array();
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
				if ($headerID === 'PRODUCT_ID')
				{
					// Special logic for PRODUCT_ROWS: expand product in 3 columns
					echo $exportHtmlCell(
						isset($productRow['PRODUCT_NAME']) ? htmlspecialcharsbx($productRow['PRODUCT_NAME']) : '',
					);
					echo $exportHtmlCell(CCrmProductRow::GetPrice($productRow, ''), 'PRODUCT_PRICE');
					echo $exportHtmlCell(CCrmProductRow::GetQuantity($productRow, ''), 'PRODUCT_QUANTITY');

					continue;
				}
				if ($headerID === 'OPPORTUNITY')
				{
					// Special logic for OPPORTUNITY: replace it by product row sum if it specified
					echo $exportHtmlCell(
						CCrmProductRow::ResolveExportRowSum($productRow, $arDeal['OPPORTUNITY'] ?? ''),
						'PRODUCT_PRICE',
					);

					continue;
				}


				if(!isset($dealData[$headerID]))
				{
					switch($arHead['id'])
					{
						case 'CATEGORY_ID':
							$categoryID = !empty($arDeal['CATEGORY_ID']) ? $arDeal['CATEGORY_ID'] : 0;
							$dealData['CATEGORY_ID'] = isset($arDeal['DEAL_CATEGORY_NAME']) ? $arDeal['DEAL_CATEGORY_NAME'] : $categoryID;
							break;
						case 'STAGE_ID':
							$stageID = !empty($arDeal['STAGE_ID']) ? $arDeal['STAGE_ID'] : '';
							$dealData['STAGE_ID'] = isset($arDeal['DEAL_STAGE_NAME']) ? $arDeal['DEAL_STAGE_NAME'] : $stageID;
							break;
						case 'PREVIOUS_STAGE_ID':
							$previousStageId = !empty($arDeal['PREVIOUS_STAGE_ID']) ? $arDeal['PREVIOUS_STAGE_ID'] : '';
							$dealData['PREVIOUS_STAGE_ID'] = $arDeal['DEAL_PREVIOUS_STAGE_NAME'] ?? $previousStageId;
							break;
						case 'STATE_ID':
							$stateID = !empty($arDeal['STATE_ID']) ? $arDeal['STATE_ID'] : '';
							$dealData['STATE_ID'] = isset($arResult['STATE_LIST'][$stateID]) ? $arResult['STATE_LIST'][$stateID] : $stateID;
							break;
						case 'TYPE_ID':
							$typeID = !empty($arDeal['TYPE_ID']) ? $arDeal['TYPE_ID'] : '';
							$dealData['TYPE_ID'] = isset($arResult['TYPE_LIST'][$typeID]) ? $arResult['TYPE_LIST'][$typeID] : $typeID;
							break;
						case 'CURRENCY_ID':
							$dealData['CURRENCY_ID'] = CCrmCurrency::GetEncodedCurrencyName($arDeal['CURRENCY_ID']);
							break ;
						case 'SOURCE_ID':
							$sourceID = !empty($arDeal['SOURCE_ID']) ? $arDeal['SOURCE_ID'] : '';
							$dealData['SOURCE_ID'] = isset($arResult['SOURCE_LIST'][$sourceID]) ? $arResult['SOURCE_LIST'][$sourceID] : $sourceID;
							break;
						case 'EVENT_ID':
							$eventID = !empty($arDeal['EVENT_ID']) ? $arDeal['EVENT_ID'] : '';
							$dealData['EVENT_ID'] = isset($arResult['EVENT_LIST'][$eventID]) ? $arResult['EVENT_LIST'][$eventID] : $eventID;
							break;
						case 'COMPANY_ID':
							$dealData['COMPANY_ID'] = isset($arDeal['COMPANY_TITLE']) ? $arDeal['COMPANY_TITLE'] : '';
							break;
						case 'CONTACT_ID':
							$dealData['CONTACT_ID'] = isset($arDeal['CONTACT_FORMATTED_NAME']) ? $arDeal['CONTACT_FORMATTED_NAME'] : '';
							break;
						case 'MYCOMPANY_ID':
							$dealData['MYCOMPANY_ID'] = $arDeal['MYCOMPANY_TITLE'] ?? '';
							break;
						case 'CREATED_BY':
							$dealData['CREATED_BY'] = isset($arDeal['CREATED_BY_FORMATTED_NAME']) ? $arDeal['CREATED_BY_FORMATTED_NAME'] : '';
							break;
						case 'MODIFY_BY':
							$dealData['MODIFY_BY'] = isset($arDeal['MODIFY_BY_FORMATTED_NAME']) ? $arDeal['MODIFY_BY_FORMATTED_NAME'] : '';
							break;
						case 'CLOSED':
							$closed = !empty($arDeal['CLOSED']) ? $arDeal['CLOSED'] : 'N';
							$dealData['CLOSED'] = isset($arResult['CLOSED_LIST'][$closed]) ? $arResult['CLOSED_LIST'][$closed] : $closed;
							break;
						case 'OPENED':
							$dealData['OPENED'] = ($arDeal['OPENED'] ?? null) === 'Y' ? GetMessage('MAIN_YES') : GetMessage('MAIN_NO');
							break;
						case 'COMMENTS':
							$dealData['COMMENTS'] = isset($arDeal['COMMENTS']) ? htmlspecialcharsback($arDeal['COMMENTS']) : '';
							break;
						case 'CONTACT_CREATED_BY_ID':
						case 'CONTACT_MODIFY_BY_ID':
						case 'CONTACT_ASSIGNED_BY_ID':
						case 'COMPANY_CREATED_BY_ID':
						case 'COMPANY_MODIFY_BY_ID':
						case 'COMPANY_ASSIGNED_BY_ID':
							$dealData[$headerID] = ($arDeal[$headerID . '_FORMATTED_NAME'] ?? '');
							break;
						default:
							if(isset($arResult['DEAL_UF'][$i]) && isset($arResult['DEAL_UF'][$i][$headerID]))
								$dealData[$headerID] = $arResult['DEAL_UF'][$i][$headerID];
							elseif (is_array($arDeal[$headerID]))
								$dealData[$headerID] = implode(', ', $arDeal[$headerID]);
							else
								$dealData[$headerID] = strval($arDeal[$headerID]);
					}
				}
				if(isset($dealData[$headerID]))
				{
					echo $exportHtmlCell($dealData[$headerID], $headerID, false, $moneyContexts[$headerID] ?? null);
				}
			}
			?></tr><?
		}
	}
	if (!$isStExport || $isStExportLastPage)
	{
		?></tbody>
		</table><?
	}
}
