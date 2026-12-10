<?php

define('STOP_STATISTICS', true);

require($_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/main/include/prolog_before.php');

use Bitrix\Bizproc\Internal\Diagnostics\TemplateJournal\TemplateJournalGuard;
use Bitrix\Main\Loader;

$componentName = 'bitrix:bizproc.diagnostics.template.journal';
$isOpen = Loader::includeModule('bizproc') && (new TemplateJournalGuard())->isOpen();
CBitrixComponent::includeComponentClass($componentName);
$request = \Bitrix\Main\Application::getInstance()->getContext()->getRequest();
$isPartial = $request->get('internal') === 'true'
	&& in_array($request->get('grid_id'), [
		BizprocDiagnosticsTemplateJournal::SUMMARY_GRID_ID,
		BizprocDiagnosticsTemplateJournal::RECORDS_GRID_ID,
	], true)
;

// Checked before the header of the site: a closed page must not differ from a missing one.
if (!$isOpen)
{
	BizprocDiagnosticsTemplateJournal::respondNotFound();
	if (!$isPartial)
	{
		BizprocDiagnosticsTemplateJournal::showNotFoundPage();
	}

	require($_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/main/include/epilog_after.php');
	exit;
}

if ($isPartial)
{
	$APPLICATION->IncludeComponent($componentName, '', [
		'TEMPLATE_ID' => $request->get('TEMPLATE_ID'),
		'JOURNAL_PARTIAL' => 'Y',
	]);

	require($_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/main/include/epilog_after.php');
	exit;
}

require($_SERVER['DOCUMENT_ROOT'] . '/bitrix/header.php');

$APPLICATION->IncludeComponent(
	'bitrix:ui.sidepanel.wrapper',
	'',
	[
		'USE_UI_TOOLBAR' => 'Y',
		'POPUP_COMPONENT_NAME' => $componentName,
		'POPUP_COMPONENT_TEMPLATE_NAME' => '',
		'POPUP_COMPONENT_PARAMS' => [
			'TEMPLATE_ID' => $request->get('TEMPLATE_ID'),
		],
	]
);

require($_SERVER['DOCUMENT_ROOT'] . '/bitrix/footer.php');
