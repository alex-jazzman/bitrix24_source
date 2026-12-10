<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/vote.bundle.css',
	'js' => 'dist/vote.bundle.js',
	'rel' => [
		'im.v2.application.core',
		'im.v2.const',
		'main.core',
		'main.core.events',
		'ui.vue3.vuex',
		'vote.provider.pull',
		'vote.store.vote',
	],
	'skip_core' => false,
];

