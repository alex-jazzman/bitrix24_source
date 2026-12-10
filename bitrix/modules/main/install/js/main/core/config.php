<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => 'core.js',
	'lang' => BX_ROOT.'/modules/main/js_core.php',
	'rel' => [],
	'includes' => [
		'ajax',
		'promise',
		'loadext',
		'main.polyfill.intersectionobserver',
		'main.polyfill.core',
		'main.lazyload',
		'main.parambag',
		'main.fixfontsize',
	],
];