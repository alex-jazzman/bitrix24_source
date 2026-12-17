<?php
if (!defined("B_PROLOG_INCLUDED") || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	"css" => "dist/ui.switcher.bundle.css",
	"js" => "dist/ui.switcher.bundle.js",
	"lang" => "/bitrix/modules/ui/install/ui.switcher.php",
	'namespace' => 'BX.UI',
	'rel' => [
		'main.core',
		'ui.design-tokens',
		'ui.design-tokens.air',
	],
	'skip_core' => false,
];
