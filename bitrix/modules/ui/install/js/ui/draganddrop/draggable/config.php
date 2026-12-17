<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/draggable.bundle.css',
	'js' => 'dist/draggable.bundle.js',
	'namespace' => 'BX.UI.DragAndDrop',
	'rel' => [
		'main.core',
		'main.core.events',
	],
	'skip_core' => false,
];
