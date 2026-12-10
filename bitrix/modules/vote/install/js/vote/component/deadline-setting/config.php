<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/deadline-setting.bundle.js',
	'css' => './dist/deadline-setting.bundle.css',
	'rel' => [
		'main.core',
		'ui.forms',
		'ui.vue3',
		'vote.lib.deadline',
	],
	'skip_core' => false,
];
