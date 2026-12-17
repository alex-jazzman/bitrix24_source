<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

// BCP 47 locale of the portal language for Intl (LANGUAGE_ID "kz" is "kk" here), as ui.date-picker does
$locale = \Bitrix\Main\Context::getCurrent()?->getLanguageObject()?->getCode();
if (empty($locale))
{
	$locale = defined('LANGUAGE_ID') ? LANGUAGE_ID : '';
}

return [
    'js' => './dist/client-contacts-window.bundle.js',
    'css' => './dist/client-contacts-window.bundle.css',
    'rel' => [
		'main.core',
		'ui.buttons',
		'ui.dialogs.messagebox',
	],
    'skip_core' => false,
    'settings' => [
		'locale' => $locale,
	],
];
