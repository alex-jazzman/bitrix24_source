<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED!==true)die();

/**
 * @var array $arParams
 * @var array $arResult
 * @var \CBitrixComponentTemplate $this
 * @global \CMain $APPLICATION
 * @global \CUser $USER
 * @global \CDatabase $DB
 */

use Bitrix\Crm\Export;

$exportMetadata = Export\ListCellMetadata::forLegacy(CCrmOwnerType::Company);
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
$isRequisiteMultiline = ($isStExport && isset($arResult['STEXPORT_REQUISITE_MULTILINE'])
	&& $arResult['STEXPORT_REQUISITE_MULTILINE'] === 'Y');
$isStExportFirstPage = (isset($arResult['STEXPORT_IS_FIRST_PAGE']) && $arResult['STEXPORT_IS_FIRST_PAGE'] === 'Y');
$isStExportLastPage = (isset($arResult['STEXPORT_IS_LAST_PAGE']) && $arResult['STEXPORT_IS_LAST_PAGE'] === 'Y');

if ((!is_array($arResult['COMPANY']) || count($arResult['COMPANY']) <= 0) && (!$isStExport || $isStExportFirstPage))
{
	echo(GetMessage('ERROR_COMPANY_IS_EMPTY'));
}
else
{
	// Build up associative array of headers
	$arHeaders = array();
	foreach ($arResult['HEADERS'] as $arHead)
	{
		$arHeaders[$arHead['id']] = $arHead;
	}
	$rqHeaders = array();
	if ($isRequisiteMultiline)
	{
		foreach ($arResult['STEXPORT_RQ_HEADERS'] as $rqHead)
		{
			$rqHeaders[$rqHead['id']] = $rqHead;
		}
	}

	if (!$isStExport || $isStExportFirstPage)
	{
		?><meta http-equiv="Content-type" content="text/html;charset=<?= LANG_CHARSET?>" />
		<style>.crm-export-text { mso-number-format:"\@"; }</style>
		<table border="1">
		<thead>
			<tr><?
			// Display headers
			foreach($arResult['SELECTED_HEADERS'] as $headerID):
				$arHead = isset($arHeaders[$headerID]) ? $arHeaders[$headerID] : null;
				if($arHead):
					echo $exportHtmlCell(htmlspecialcharsbx($arHead['name']), '', true);
				endif;
			endforeach;
			if ($isRequisiteMultiline)
			{
				foreach (array_keys($rqHeaders) as $rqHeaderId)
				{
					if (isset($rqHeaders[$rqHeaderId]))
					{
						echo $exportHtmlCell(htmlspecialcharsbx($rqHeaders[$rqHeaderId]['name']), '', true);
					}
				}
			}
			?></tr>
		</thead>
		<tbody><?
	}

	foreach ($arResult['COMPANY'] as $i => &$arCompany)
	{
		$moneyContexts = $exportMetadata->getMoneyContexts($arCompany, $arResult['SELECTED_HEADERS']);
		?><tr><?
		foreach($arResult['SELECTED_HEADERS'] as $headerID)
		{
			$arHead = isset($arHeaders[$headerID]) ? $arHeaders[$headerID] : null;
			if(!$arHead)
			{
				continue;
			}

			$headerID = $arHead['id'];
			$result = '';

			switch($headerID)
			{
				case 'COMPANY_TYPE':
					$result = $arResult['COMPANY_TYPE_LIST'][$arCompany['COMPANY_TYPE']] ?? '';
					break;
				case 'EMPLOYEES':
					$result = $arResult['EMPLOYEES_LIST'][$arCompany['EMPLOYEES']] ?? '';
					break;
				case 'INDUSTRY':
					$result = $arResult['INDUSTRY_LIST'][$arCompany['INDUSTRY']] ?? '';
					break;
				case 'CURRENCY_ID':
					$result = isset($arCompany['CURRENCY_ID']) ? CCrmCurrency::GetEncodedCurrencyName($arCompany['CURRENCY_ID']) : '';
					break;
				case 'CREATED_BY':
					$result = isset($arCompany['CREATED_BY_FORMATTED_NAME']) ? $arCompany['CREATED_BY_FORMATTED_NAME'] : '';
					break;
				case 'MODIFY_BY':
					$result = isset($arCompany['MODIFY_BY_FORMATTED_NAME']) ? $arCompany['MODIFY_BY_FORMATTED_NAME'] : '';
					break;
				case 'COMMENTS':
					$result = isset($arCompany['COMMENTS']) ? htmlspecialcharsback($arCompany['COMMENTS']) : '';
					break;
				case 'IS_MY_COMPANY':
					$result = $arCompany['IS_MY_COMPANY'] === 'Y' ? GetMessage('MAIN_YES') : GetMessage('MAIN_NO');
					break;
				case 'OPENED':
					$result = ($arCompany['OPENED'] ?? null) === 'Y' ? GetMessage('MAIN_YES') : GetMessage('MAIN_NO');
					break;
				default:
					if(isset($arResult['COMPANY_UF'][$i]) && isset($arResult['COMPANY_UF'][$i][$headerID])):
						$result = $arResult['COMPANY_UF'][$i][$headerID];
					elseif (is_array($arResult['COMPANY'][$i][$headerID])):
						$result = implode(', ', $arCompany[$headerID]);
					else:
						$result = $arCompany[$headerID];
					endif;
			}
			echo $exportHtmlCell($result, $headerID, false, $moneyContexts[$headerID] ?? null);
		}
		if ($isRequisiteMultiline)
		{
			$rqCount = 0;
			if (is_array($arResult['STEXPORT_RQ_DATA'][$i]))
			{
				$rqCount = count($arResult['STEXPORT_RQ_DATA'][$i]);
			}
			if ($rqCount > 0)
			{
				$rqRows = $arResult['STEXPORT_RQ_DATA'][$i];
			}
			else
			{
				// fill empty row
				$rqRows = array();
				$colCount = count($rqHeaders);
				if ($colCount > 0)
				{
					$rqRow = array();
					while ($colCount--)
					{
						$rqRow[] = '';
					}
					$rqRows[] = $rqRow;
				}
				$rqCount = 1;
			}

			$rowIndex = 0;
			while ($rqCount--)
			{
				if ($rowIndex > 0)
				{
					?></tr><tr><?
					foreach ($arResult['SELECTED_HEADERS'] as $headerId)
					{
						if(isset($arHeaders[$headerId]))
						{
							?><td></td><?
						}
					}
				}

				if (is_array($rqRows[$rowIndex]))
				{
					foreach ($rqRows[$rowIndex] as $rqValue)
					{
						echo $exportHtmlCell(htmlspecialcharsbx($rqValue), '', false, null, true);
					}
				}

				$rowIndex++;
			}
		}
		?></tr><?
	}
	if (!$isStExport || $isStExportLastPage)
	{
		?></tbody></table><?
	}
}
