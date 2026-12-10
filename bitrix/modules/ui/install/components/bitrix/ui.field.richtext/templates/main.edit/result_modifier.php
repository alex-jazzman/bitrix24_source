<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

use Bitrix\Main\Event;
use Bitrix\Main\EventResult;
use Bitrix\Main\Text\HtmlFilter;
use Bitrix\Main\UI\Extension;
use Bitrix\UI\Format\BBCode\Whitelist;

/** @var array $arResult */

Extension::load('ui.userfield.rich-text');
CJSCore::init(['uf']);

$copilot = null;
$event = new Event('ui', 'onRichTextUserFieldGetCopilotOptions', [
	'userField' => $arResult['userField'] ?? [],
]);
$event->send();
foreach ($event->getResults() as $eventResult)
{
	if ($eventResult->getType() !== EventResult::SUCCESS)
	{
		continue;
	}

	$parameters = $eventResult->getParameters();
	if (isset($parameters['copilot']) && is_array($parameters['copilot']))
	{
		$copilot = $parameters['copilot'];
		break;
	}
}

$toolbar = Whitelist::getToolbarTools();
if ($copilot !== null)
{
	$toolbar[] = 'copilot';
}

$placeholder = $arResult['userField']['EDIT_FORM_LABEL'] ?? '';
if (is_array($placeholder))
{
	$placeholder = (string)(reset($placeholder) ?: '');
}

$arResult['editorConfig'] = [
	'toolbar' => $toolbar,
	'copilot' => $copilot,
	'placeholder' => (string)$placeholder,
	'inputName' => $arResult['fieldName'],
];

$arResult['editorValues'] = [];
$arResult['editorConfigs'] = [];
$arResult['blockedValues'] = [];
$userField = $arResult['userField'] ?? [];
$isCrmField = RichTextUfComponent::supportsFileSettings($userField['ENTITY_ID'] ?? null);
$arResult['editorConfig']['protectDiskValue'] = $isCrmField;
$fieldFileConfig = $isCrmField
	? ($arResult['additionalParameters'][RichTextUfComponent::FILE_CONFIG_PARAMETER] ?? null)
	: null
;
foreach (array_values($arResult['value']) as $valueIndex => $value)
{
	$arResult['editorValues'][$valueIndex] = HtmlFilter::encode((string)($value ?? ''));
	$arResult['editorConfigs'][$valueIndex] = $arResult['editorConfig'];
	$fileConfig = RichTextUfComponent::prepareEditorFileConfig($fieldFileConfig, $valueIndex);
	$hasDiskReference = preg_match('/\[disk\s+(?:file\s+)?[^\]]*\bid\s*=/i', (string)$value) === 1;
	if (
		$fileConfig !== null
		&& $fileConfig['fieldIdentity']['ufId'] === (int)($userField['ID'] ?? 0)
		&& $fileConfig['fieldIdentity']['fieldName'] === ($userField['FIELD_NAME'] ?? null)
		&& (
			$fileConfig['presentation']['files'] !== []
			|| !$hasDiskReference
		)
	)
	{
		$arResult['editorConfigs'][$valueIndex]['file'] = $fileConfig;
		continue;
	}

	$arResult['blockedValues'][$valueIndex] = $isCrmField
		&& $hasDiskReference
	;
}
