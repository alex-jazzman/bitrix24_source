<?php

if (!defined("B_PROLOG_INCLUDED") || B_PROLOG_INCLUDED!==true)
{
	die();
}

use Bitrix\Intranet\Entity\Type\Email;
use Bitrix\Intranet\Entity\Type\Phone;
use Bitrix\Intranet\Internal\Integration\Main\OtpSigner;
use Bitrix\Intranet\Internal\Integration\Main\VerifyEmailService;
use Bitrix\Intranet\Internal\Integration\Security\PersonalOtp;
use Bitrix\Intranet\Internal\Integration\Security\DeferredSmsSendState;
use Bitrix\Intranet\Internal\Service\Otp\MobilePush;
use Bitrix\Intranet\Public\Service\OtpSettingsService;
use Bitrix\Intranet\Repository\UserRepository;
use Bitrix\Intranet\Component\UserProfile;
use Bitrix\Intranet\User\Widget\Content\Tool\AccountChanger;
use Bitrix\Main\Context;
use Bitrix\Main\DI\ServiceLocator;
use Bitrix\Main\Loader;
use Bitrix\Intranet\Internal\Integration\Main\VerifyPhoneService;
use Bitrix\Intranet\Internal\Integration\Security\OtpSettings;
use Bitrix\Intranet\Internal\Service\Otp\PersonalMobilePush;
use Bitrix\Intranet\Internal\Repository\BackupEmailConfirmationRepository;
use Bitrix\Intranet\Internal\Service\Otp\ConfirmationCallAvailability;

$arResult['AUTH_OTP_HELP_LINK'] = $APPLICATION->GetCurPageParam('help=Y');
$arResult['AUTH_OTP_LINK'] = $APPLICATION->GetCurPageParam('', ['help']);
$arResult['CAN_LOGIN_BY_SMS'] = false;
$arResult['CAN_LOGIN_BY_EMAIL'] = false;
$arResult['CAN_LOGIN_BY_CALL'] = false;
$arResult['IS_RECOVERY_CODES_ENABLED'] = false;
$arResult['IS_DEVICE_CONNECT_SKIPPED'] = false;
$arResult['CAN_SEND_REQUEST_RECOVER_ACCESS'] = false;
$arResult['CAN_USE_MESSENGER_CONFIRM'] = false;
$arResult['CURRENT_STEP'] = '';
$arResult['USER_MASKED_AUTH_PHONE_NUMBER'] = null;
$arResult['USER_MASKED_AUTH_EMAIL'] = null;
$arResult['SMS_SEND_STATE'] = null;

/**
 * Pre-auth availability of the confirmation call: the portal channel must accept the login scenario
 * and the deferred user must have a confirmed auth phone. The number itself never leaves the server.
 * The channel is checked first: it reads options only, while the phone confirmation costs a query.
 *
 * `$canLoginBySms` is a shortcut, not the condition itself: `VerifyPhoneService::canLoginBySms()`
 * answers through the very same `isConfirmed()`, so a login available by SMS spares the second query.
 * Should that stop holding, the shortcut has to go and the confirmation below stays the only source.
 */
$isConfirmationCallAvailableForLogin = static function (
	\Bitrix\Intranet\Entity\User $user,
	bool $canLoginBySms,
): bool {
	if (!(new ConfirmationCallAvailability())->forLogin((int)$user->getId()))
	{
		return false;
	}

	if ($canLoginBySms)
	{
		return true;
	}

	$authPhoneNumber = (string)$user->getAuthPhoneNumber();

	return $authPhoneNumber !== '' && (new VerifyPhoneService($user))->isConfirmed(new Phone($authPhoneNumber));
};

$arResult['HELP_BUTTON_CONFIG_BY_STEP'] = [
	'sms' => [
		'articleId' => 27901964,
		'anchor' => 'sms',
	],
	'email' => [
		'articleId' => 27901964,
		'anchor' => 'email',
	],
	'recoveryCodes' => [
		'articleId' => 27901964,
		'anchor' => 'rezerv',
	],
	'applicationOfflineCode' => [
		'articleId' => 27901964,
		'anchor' => 'application',
	],
];
$mobilePush = MobilePush::createByDefault();
$arResult['IS_DEFAULT_PUSH_OTP'] = false;
if ($mobilePush->isDefault())
{
	$arResult['IS_DEFAULT_PUSH_OTP'] = !$mobilePush->isLegacyOtpAllowedByUserId((int)$arResult['USER_ID']);
}
$arResult['RECOVERY_CODES_HELP_LINK'] = '';
$arResult['USER_DEVICE'] = [];
$arResult['USER_DATA'] = null;
$arResult['ACCOUNT_CHANGE_URL'] = '';
$arResult['ERROR_MESSAGE'] = (
	!empty($arParams['~AUTH_RESULT']['MESSAGE'])
	&& $arParams['~AUTH_RESULT']['TYPE'] === 'ERROR'
)
	? $arParams['~AUTH_RESULT']['MESSAGE']
	: ''
;

if (Loader::includeModule('intranet'))
{
	$user = (new UserRepository())->getUserById($arResult['USER_ID']);
	$intranetUser = new \Bitrix\Intranet\User((int)$arResult['USER_ID']);
	if (AccountChanger::isAvailable($intranetUser))
	{
		$accountChangeConfiguration = (new AccountChanger($intranetUser))->getConfiguration();
		$arResult['ACCOUNT_CHANGE_URL'] = $accountChangeConfiguration['loginPath'];
	}
	else
	{
		$arResult['ACCOUNT_CHANGE_URL'] = (string)($arResult['~AUTH_LOGIN_URL'] ?? '');
	}

	$serviceLocator = ServiceLocator::getInstance();
	$otpSettingsService = $serviceLocator->has('intranet.service.settings.otp')
		? $serviceLocator->get('intranet.service.settings.otp')
		: null
	;

	if ($otpSettingsService instanceof OtpSettingsService && $otpSettingsService->isMessengerConfirmOffered())
	{
		$arResult['CAN_USE_MESSENGER_CONFIRM'] = $otpSettingsService
			->canUseMessengerConfirm((int)$arResult['USER_ID'])
		;
	}

	$submittedStep = Context::getCurrent()->getRequest()->getPost('CURRENT_STEP');

	if ($arResult['USE_PUSH_OTP'])
	{
		if ($user)
		{
			$personalOtp = new PersonalOtp($user);
			$arResult['IS_DEVICE_CONNECT_SKIPPED'] = $personalOtp->isDeviceConnectSkipped();
			$arResult['CAN_LOGIN_BY_SMS'] = (new VerifyPhoneService($user))->canLoginBySms();
			$arResult['CAN_LOGIN_BY_EMAIL'] = (new VerifyEmailService($user))->canLoginByEmail();
			$userAuthPhoneNumber = $user->getAuthPhoneNumber();
			$userBackupEmail = $personalOtp->getBackupEmail();

			if ($arResult['CAN_LOGIN_BY_SMS'] && $userAuthPhoneNumber)
			{
				$arResult['USER_MASKED_AUTH_PHONE_NUMBER'] = (new Phone($userAuthPhoneNumber))->getMaskedNumber();
				$arResult['SMS_SEND_STATE'] = (new DeferredSmsSendState())->read($user)?->toArray();
			}

			if ($arResult['CAN_LOGIN_BY_EMAIL'] && $userBackupEmail)
			{
				$arResult['USER_MASKED_AUTH_EMAIL'] = (new Email($userBackupEmail))->getMaskedEmail();
			}

			$arResult['CAN_LOGIN_BY_CALL'] = $isConfirmationCallAvailableForLogin(
				$user,
				$arResult['CAN_LOGIN_BY_SMS'],
			);

			if (!$arResult['IS_DEVICE_CONNECT_SKIPPED'])
			{
				$deviceInfo = PersonalMobilePush::createByUser($user)->getDeviceInfo();
				$platform = strtolower((string)($deviceInfo['platform'] ?? ''));
				$arResult['USER_DEVICE'] = [
					'icon' => in_array($platform, ['android', 'ios'], true) ? $platform : 'unknown',
					'model' => $deviceInfo['displayModel'] ?? '',
				];
			}
			$arResult['SIGNED_USER_ID'] = (new OtpSigner())->signUserId($user->getId());
			$arResult['CAN_SEND_REQUEST_RECOVER_ACCESS'] = $personalOtp->canSendRequestRecoverAccess();
		}

		$arResult['IS_RECOVERY_CODES_ENABLED'] = (new OtpSettings())->isRecoveredCodesEnabled();

		$arResult['CURRENT_STEP'] = $arResult['IS_DEVICE_CONNECT_SKIPPED']
			? 'alternative'
			: 'push';
		$allowedSteps = $arResult['IS_DEVICE_CONNECT_SKIPPED']
			? ['sms', 'email', 'recoveryCodes']
			: ['push', 'sms', 'email', 'recoveryCodes', 'applicationOfflineCode'];

		if (in_array($submittedStep, $allowedSteps, true))
		{
			$arResult['CURRENT_STEP'] = $submittedStep;
		}

		if (Loader::includeModule('ui'))
		{
			$arResult['RECOVERY_CODES_HELP_LINK'] = \Bitrix\UI\Util::getArticleUrlByCode('26676294');
		}
	}
	else
	{
		if ($user)
		{
			$arResult['USER_DATA'] = [
				'login' => $user->getLogin(),
				'fullName' => $user->getFormattedName(),
				'photoUrl' => UserProfile::getUserPhoto($user->getPersonalPhoto(), 32),
			];
		}
	}

	if ($arResult['CAN_USE_MESSENGER_CONFIRM'] && $submittedStep === 'messengerConfirm')
	{
		$arResult['CURRENT_STEP'] = 'messengerConfirm';
	}
}
