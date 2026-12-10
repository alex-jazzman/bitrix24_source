<?
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

// Registers the 'file_dialog' core extension, which is otherwise available only if 'disk' was loaded elsewhere
\Bitrix\Main\Loader::includeModule('disk');

return [
	'css' => 'dist/connector.disk.bundle.css',
	'js' => 'dist/connector.disk.bundle.js',
	'rel' => [
		'file_dialog',
		'main.core',
	],
	'skip_core' => false,
];