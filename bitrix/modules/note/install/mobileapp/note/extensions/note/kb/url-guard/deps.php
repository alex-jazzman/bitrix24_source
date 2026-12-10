<?php

// The rule for addresses lives apart from the shell on purpose: the background context of the
// application checks every address with it on a cold start, and pulling the whole shell there would
// put the entire knowledge base bundle into the launch of the application for every user.
return [
	'extensions' => [
		'type',
	],
	'bundle' => [
		'./src/url-guard',
	],
];
