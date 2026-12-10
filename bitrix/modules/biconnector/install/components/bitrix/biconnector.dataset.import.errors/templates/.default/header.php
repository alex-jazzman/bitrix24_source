<?php

if (!defined("B_PROLOG_INCLUDED") || B_PROLOG_INCLUDED !== true)
{
	die();
}

use Bitrix\Main\Context;
use Bitrix\Main\Localization\Loc;

$lang = Context::getCurrent()->getLanguageObject()?->getCode();
if (empty($lang))
{
	$lang = LANGUAGE_ID;
}

$title = Loc::getMessage(
	'BICONNECTOR_DATASET_IMPORT_ERRORS_FILE_HEADER_MSGVER_1',
	['#DATASET_TITLE#' => htmlspecialcharsbx($arParams['~datasetTitle'] ?? '')],
);

?>
<!doctype html>
<html lang="<?= htmlspecialcharsbx($lang) ?>">
<head>
	<meta charset="UTF-8">
	<meta name="viewport" content="width=device-width, initial-scale=1.0">
	<meta http-equiv="X-UA-Compatible" content="ie=edge">
	<title><?= $title ?></title>
	<style>
		body {
			font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Ubuntu, 'Helvetica Neue', Arial, sans-serif, 'Apple Color Emoji', 'Segoe UI Emoji', 'Segoe UI Symbol';
		}
		h1 {
			margin: 0 0 16px;
			font-size: 20px;
			font-weight: 500;
			color: #525c69;
		}
		.biconnector-dataset-import-errors__visually-hidden {
			position: absolute;
			width: 1px;
			height: 1px;
			margin: -1px;
			padding: 0;
			overflow: hidden;
			clip: rect(0 0 0 0);
			white-space: nowrap;
			border: 0;
		}
		.biconnector-dataset-import-errors__table-wrapper {
			overflow-x: auto;
		}
		table {
			width: 60%;
			min-width: 600px;
			background-color: #f5f7f8;
			border-collapse: collapse;
			border-radius: 10px;
		}
		td, th {
			padding: 14px;
			text-align: left;
			font-weight: 400;
			min-height: 46px;
			color: #525c69;
		}
		th {
			color: #828b95;
		}
		td {
			border-top: 1px solid #dfe0e3;
		}
		td:nth-child(1) {
			width: 5%;
			color: #828b95;
		}
		td:nth-child(2) {
			width: 60%;
		}
		td:nth-child(3) {
			width: 15%;
		}
		td:nth-child(4) {
			width: 20%;
		}
	</style>
</head>
<body>
<h1 id="biconnector-dataset-import-errors-title"><?= $title ?></h1>
<div
	class="biconnector-dataset-import-errors__table-wrapper"
	tabindex="0"
	role="region"
	aria-label="<?= htmlspecialcharsbx((string)Loc::getMessage('BICONNECTOR_DATASET_IMPORT_ERRORS_REGION_ARIA')) ?>"
>
<table aria-labelledby="biconnector-dataset-import-errors-title">
	<thead>
	<tr>
		<th>
			<span aria-hidden="true"><?= Loc::getMessage('BICONNECTOR_DATASET_IMPORT_ERRORS_TABLE_HEADER_NUMBER') ?></span>
			<span class="biconnector-dataset-import-errors__visually-hidden">
				<?= Loc::getMessage('BICONNECTOR_DATASET_IMPORT_ERRORS_TABLE_HEADER_NUMBER_ARIA') ?>
			</span>
		</th>
		<th><?= Loc::getMessage('BICONNECTOR_DATASET_IMPORT_ERRORS_TABLE_HEADER_ERROR_MESSAGE') ?></th>
		<th><?= Loc::getMessage('BICONNECTOR_DATASET_IMPORT_ERRORS_TABLE_HEADER_ROW_NUMBER') ?></th>
		<th><?= Loc::getMessage('BICONNECTOR_DATASET_IMPORT_ERRORS_TABLE_HEADER_FIELD_TITLE') ?></th>
	</tr>
	</thead>
	<tbody>