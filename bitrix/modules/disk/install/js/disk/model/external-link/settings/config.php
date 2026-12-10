<?
if (!defined("B_PROLOG_INCLUDED") || B_PROLOG_INCLUDED !== true)
{
	die();
}

return array(
	'js' => '/bitrix/js/disk/model/external-link/settings/external-link-settings.js',
	'css' => '/bitrix/js/disk/model/external-link/settings/style.css',
	'rel' => [
		'ui.a11y',
		'ui.design-tokens',
		'ui.design-tokens.air',
		'disk.model.item',
		'date',
		'main.popup',
	],
);