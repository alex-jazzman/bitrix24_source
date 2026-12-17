<?php

use Bitrix\Crm\Export;
use Bitrix\Main\Localization\Loc;

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

$exportHtmlCell = static function ($value, string $fieldName = '', bool $isHeader = false): string {
	$kind = in_array($fieldName, ['ID', 'ORDER_ID', 'SUM'], true)
		? Export\CellKind::Number
		: Export\CellKind::Text;
	$cell = Export\CellPolicy::prepareHtmlCell((string)$value, $kind, null, $isHeader);
	$tag = $isHeader ? 'th' : 'td';
	$style = $cell['textStyle'] ? ' style="mso-number-format:\@"' : '';

	return '<' . $tag . $style . '>' . $cell['value'] . '</' . $tag . '>';
};

$isStExport = (isset($arResult['STEXPORT_MODE']) && $arResult['STEXPORT_MODE'] === 'Y');
$isFirstPage = $arResult['IS_FIRST_PAGE'] === 'Y';
$isLastPage = $arResult['IS_LAST_PAGE'] === 'Y';

if ($isFirstPage): ?>
<html>
	<head>
	<title></title>
	<meta http-equiv="Content-Type" content="text/html;charset=<?= LANG_CHARSET ?>">
	</head>
	<body>
	<table border="1">
		<thead>
			<tr>
				<?php foreach ($arResult['HEADERS'] as $key => $header): ?>
					<?= $exportHtmlCell(htmlspecialcharsbx($header['content']), '', true) ?>
					<?php if ($key === 'SUM'): ?>
					<?= $exportHtmlCell(htmlspecialcharsbx(Loc::getMessage('CRM_COLUMN_CURRENCY')), '', true) ?>
					<?php endif; ?>
				<?php endforeach; ?>
			</tr>
		</thead>
		<tbody>
<?php endif; ?>

<?php foreach ($arResult['ENTRIES'] as $entry): ?>
			<tr>
				<?php foreach ($arResult['HEADERS'] as $fieldName => $header): ?>
					<?= $exportHtmlCell(htmlspecialcharsbx($entry[$fieldName]), $fieldName) ?>
					<?php if ($fieldName === 'SUM'): ?>
					<?= $exportHtmlCell(htmlspecialcharsbx($entry['CURRENCY'])) ?>
					<?php endif; ?>
				<?php endforeach; ?>
			</tr>
<?php endforeach; ?>

<?php if ($isLastPage): ?>
		</tbody>
	</table>
	</body>
</html>
<?php endif; ?>