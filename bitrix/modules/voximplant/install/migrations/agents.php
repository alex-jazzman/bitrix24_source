<?php

$agent = \Bitrix\Main\UpdateSystem\Migration::getInstance()->agent();

// On Bitrix24 the phone numbers of a user come from the portal itself, so the synchronizer has nothing to do there.
if (!\Bitrix\Main\ModuleManager::isModuleInstalled('bitrix24'))
{
	$agent->add([\CVoxImplantPhone::class, 'SynchronizeUserPhones'], 300);
}

$agent->add([\Bitrix\Voximplant\Agent\CallCleaner::class, 'finishStaleCalls'], 86400);
$agent->add([\Bitrix\Voximplant\Agent\CallCleaner::class, 'deleteOldCalls'], 864000);
$agent->add([\Bitrix\Voximplant\Agent\VerificationChecker::class, 'checkInternodWarning'], 86400);
$agent->add([\Bitrix\Voximplant\Agent\CallHistoryPuller::class, 'pull'], 86400);
// The name this builds must match ExternalLineCleaner::getAgentName() byte for byte, otherwise the
// updater looking the agent up by that name would not find it and would register a duplicate.
$agent->add([\Bitrix\Voximplant\Agent\ExternalLineCleaner::class, 'run'], 86400);
