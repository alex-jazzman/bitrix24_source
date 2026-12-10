<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

if (!\Bitrix\Main\Loader::includeModule('im'))
{
	return;
}

$result = [
	'userChatOptions' => CIMChat::GetChatOptions(),
];
if (\Bitrix\Main\Loader::includeModule('call'))
{
	$result['call_server_max_users'] = \Bitrix\Call\Call::getMaxCallServerParticipants();

	// A call started by the only member of a chat ends after the sync invite period in the JWT scheme alone:
	// the classic one times out the invited peers, not the call. So the period goes to the client only when
	// a group chat call takes the JWT scheme, chosen the way callmobile does it: the Bitrix call server when
	// it is on, otherwise a plain call, and the scheme by the jwtCallsEnabled and jwtInPlainCallsEnabled flags.
	$settings = \Bitrix\Call\Settings::class;
	$isGroupCallJwt =
		method_exists($settings, 'isNewCallsEnabled')
		&& $settings::isNewCallsEnabled()
		&& (
			(method_exists($settings, 'isCallServerEnabled') && $settings::isCallServerEnabled())
			|| (method_exists($settings, 'isPlainCallsUseNewScheme') && $settings::isPlainCallsUseNewScheme())
		)
	;

	if ($isGroupCallJwt && method_exists($settings, 'getSyncCallInvitePeriod'))
	{
		$result['call_sync_invite_period'] = $settings::getSyncCallInvitePeriod();
	}
}

return $result;
