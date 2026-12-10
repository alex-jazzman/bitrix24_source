<?php

$migration = \Bitrix\Main\UpdateSystem\Migration::getInstance();
$migration->agent()->add(
	new \Bitrix\Main\Type\Callback([\Bitrix\Vote\Integration\Im\PollLifecycleDeliveryAgent::class, 'run']),
	60,
);
