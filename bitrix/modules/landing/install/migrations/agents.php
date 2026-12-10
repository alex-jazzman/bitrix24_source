<?php

$agent = \Bitrix\Main\UpdateSystem\Migration::getInstance()->agent();

$agent->add('Bitrix\Landing\Agent::clearRecycle();', 7200, false);
$agent->add('Bitrix\Landing\Agent::clearFiles();', 3600, false);
$agent->add('Bitrix\Landing\Agent::sendRestStatistic();', 86400, false);
$agent->add('Bitrix\Landing\Agent::clearTempFiles();', 86400, false);
$agent->add('Bitrix\Landing\Agent::clearMarkupUploads();', 900, false);
$agent->add('Bitrix\Landing\Agent::releaseStaleMarkupReservations();', 3600, false);
$agent->add('Bitrix\Landing\Agent::clearAiSiteDrafts();', 3600, false);

// Retries until the aiassistant module is available; the agent removes itself once the trigger is registered.
$agent->add(
	[\Bitrix\Landing\Integration\AiAssistant\Trigger\AiSiteChatTriggerRegistrar::class, 'registerAgent'],
	600,
	false,
);
