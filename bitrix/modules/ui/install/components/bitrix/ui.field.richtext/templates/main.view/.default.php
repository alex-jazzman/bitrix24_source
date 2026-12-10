<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

use Bitrix\UI\Format\BBCode\Converter;

/** @var array $arResult */

$userField = $arResult['userField'] ?? [];
$fieldFileConfig = RichTextUfComponent::supportsFileSettings($userField['ENTITY_ID'] ?? null)
	? ($arResult['additionalParameters'][RichTextUfComponent::FILE_CONFIG_PARAMETER] ?? null)
	: null
;
foreach (array_values($arResult['value']) as $valueIndex => $value)
{
	$fileConfig = RichTextUfComponent::prepareEditorFileConfig($fieldFileConfig, $valueIndex);
	if (
		$fileConfig !== null
		&& $fileConfig['fieldIdentity']['ufId'] === (int)($userField['ID'] ?? 0)
		&& $fileConfig['fieldIdentity']['fieldName'] === ($userField['FIELD_NAME'] ?? null)
	)
	{
		$html = RichTextUfComponent::renderViewValue((string)($value ?? ''), $fileConfig);
	}
	else
	{
		$html = Converter::toHtml((string)($value ?? ''));
	}
	if ($html === '')
	{
		continue;
	}
	?><div class="ui-field-rich-text"><?= $html ?></div><?php
}
