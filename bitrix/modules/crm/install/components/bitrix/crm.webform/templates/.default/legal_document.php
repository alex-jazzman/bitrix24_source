<?php

declare(strict_types=1);

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	return;
}

$positiveId = static function (mixed $value): ?int {
	if (!is_string($value) && !is_int($value)) { return null; }
	$id = filter_var($value, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1, 'max_range' => 2147483647]]);

	return $id === false ? null : $id;
};

$page = $arResult['LEGAL_DOCUMENT_PAGE'] ?? null;
$documentId = $positiveId($_GET['documentId'] ?? null);
if (array_key_exists('documentId', $_GET) && $documentId === null)
{
	return;
}
if (($_GET['IFRAME'] ?? null) === 'Y')
{
	\Bitrix\Main\UI\Extension::load('crm.legal-document');
	$APPLICATION->ShowHead();
}
if ($page === 'catalog')
{
	$APPLICATION->IncludeComponent('bitrix:crm.legal.document.catalog', '.default', [], $component);
}
elseif ($page === 'registry')
{
	$APPLICATION->IncludeComponent('bitrix:crm.legal.document.registry', '.default', ['MODE' => 'list'], $component);
}
elseif ($page === 'fact')
{
	$factId = $positiveId($_GET['factId'] ?? null);
	$APPLICATION->IncludeComponent('bitrix:crm.legal.document.registry', '.default', [
		'MODE' => 'fact',
		'FACT_ID' => $factId,
	], $component);
}
elseif ($page === 'card')
{
	$formId = $positiveId($_GET['formId'] ?? null);
	$versionId = $positiveId($_GET['versionId'] ?? null);
	if ((array_key_exists('formId', $_GET) && $formId === null)
		|| (array_key_exists('versionId', $_GET) && $versionId === null))
	{
		return;
	}
	$APPLICATION->IncludeComponent('bitrix:crm.legal.document.edit', '.default', [
		'DOCUMENT_ID' => $documentId,
		'VERSION_ID' => $versionId,
		'FORM_ID' => $formId,
		'CONTEXT' => $formId === null ? 'catalog' : 'form',
	], $component);
}
elseif ($page === 'usage' && $documentId !== null)
{
	$cursor = $positiveId($_GET['cursor'] ?? null);
	if (array_key_exists('cursor', $_GET) && $cursor === null) { return; }
	$APPLICATION->IncludeComponent('bitrix:crm.legal.document.usage', '.default',
		['DOCUMENT_ID' => $documentId, 'CURSOR' => $cursor], $component);
}
