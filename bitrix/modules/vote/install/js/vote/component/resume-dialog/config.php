<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/resume-dialog.bundle.js',
    'css' => './dist/resume-dialog.bundle.css',
    'rel' => [
		'main.core',
		'main.date',
		'main.popup',
		'ui.vue3',
		'ui.vue3.components.button',
		'vote.component.deadline-setting',
	],
    'skip_core' => false,
];
