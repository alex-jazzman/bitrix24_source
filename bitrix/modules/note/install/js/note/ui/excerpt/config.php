<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/excerpt.bundle.js',
	'css' => './dist/excerpt.bundle.css',
	'rel' => [
		'main.core',
		'ui.vue3',
	],
	'skip_core' => false,
];
