<?php

use Bitrix\Main\Context;
use Bitrix\Main\Localization\Loc;

if (!defined("B_PROLOG_INCLUDED") || B_PROLOG_INCLUDED!==true)
{
	die();
}
/**
 * @global CMain $APPLICATION
 * @var array $arParams
 * @var array $arResult
 */

\CJSCore::Init(['helper']);
\Bitrix\Main\UI\Extension::load([
	'ui.forms',
	'ui.vue3',
	'intranet.login.otp-auth',
	'ui.hint',
	'ui.icon-set.outline'
]);

$helpUrl = \Bitrix\UI\InfoHelper::getUrl('/widget2/', byLang: true);
$frameOpenUrl = (new \Bitrix\Main\Web\Uri($helpUrl))->addParams(['action' => 'open'])->getUri();
?>

<?php
if ($arResult['REQUIRED_BY_MANDATORY'] === true)
{
?>
	<div class="intranet-island__otp">
	<?php
	$APPLICATION->IncludeComponent(
		'bitrix:security.auth.otp.mandatory',
		$arResult['IS_DEFAULT_PUSH_OTP'] ? 'push-otp' : '',
		[
			'AUTH_LOGIN_URL' => $arResult['~AUTH_LOGIN_URL'],
			'NOT_SHOW_LINKS' => $arParams['NOT_SHOW_LINKS'],
		],
	);
	?>
	</div>
<?php
}
elseif (isset($_GET['help']) && $_GET['help'] === 'Y')
{
?>
	<div class="intranet-island__otp">
		<div>
			<div class="intranet-otp-help-header"><?=Loc::getMessage('INTRANET_AUTH_OTP_HELP_TITLE')?></div>
			<div class="intranet-otp-help-additional-wrap">
				<a href="<?=htmlspecialcharsbx($arResult['AUTH_OTP_LINK'])?>" class="intranet-otp-help-additional-text"><?=Loc::getMessage('INTRANET_AUTH_OTP_BACK')?></a>
			</div>
		</div>
		<hr class="b_line_gray">
		<div class="intranet-otp-help-text">
			<?=Loc::getMessage('INTRANET_AUTH_OTP_HELP_TEXT_MSGVER_1', array('#PATH#' => $this->GetFolder()))?>
			<div class="intranet-otp-help-footer">
				<a href="<?=htmlspecialcharsbx($arResult['AUTH_OTP_LINK'])?>" class="intranet-otp-help-btn"><?=Loc::getMessage('INTRANET_AUTH_OTP_BACK')?></a>
			</div>
		</div>
	</div>
<?php
}
else
{
	$errorMessage = (string)($arResult['ERROR_MESSAGE'] ?? '');
	$showPushOtpFailureDetails = false;
	$incorrectOtpMessage = (string)Loc::getMessage('USER_LOGIN_OTP_INCORRECT');
	$request = Context::getCurrent()->getRequest();
	$isAutomaticPushOtp = ($arResult['CURRENT_STEP'] ?? null) === 'push'
		|| $request->getPost('OTP_SOURCE') === 'push';
	if (
		$errorMessage !== ''
		&& $incorrectOtpMessage !== ''
		&& str_starts_with($errorMessage, $incorrectOtpMessage)
		&& $arResult['USE_PUSH_OTP']
		&& $isAutomaticPushOtp
		&& $request->getPost('TYPE') === 'OTP'
		&& empty($arResult['CAPTCHA_CODE'])
	)
	{
		$showPushOtpFailureDetails = true;
	}
	$currentStep = $showPushOtpFailureDetails ? 'push' : ($arResult['CURRENT_STEP'] ?? '');
?>
<div class="intranet-island__otp <?= $arResult['USE_PUSH_OTP'] ? '--push' : '' ?>" data-role="otp-container">

</div>

<script>
	BX.ready(() => {
		BX.Helper.init({
			frameOpenUrl: '<?= CUtil::JSUrlEscape($frameOpenUrl) ?>',
			langId: '<?= LANGUAGE_ID ?>',
		});

		const params = {
			signedUserId: '<?= $arResult['SIGNED_USER_ID'] ?? '' ?>',
			containerNode: document.querySelector("[data-role='otp-container']"),
			authUrl: <?= \Bitrix\Main\Web\Json::encode($arResult['~AUTH_URL']) ?>,
			authOtpHelpLink: '<?= CUtil::JSUrlEscape($arResult['AUTH_OTP_HELP_LINK']) ?>',
			helpButtonConfigByStep: <?= \Bitrix\Main\Web\Json::encode($arResult['HELP_BUTTON_CONFIG_BY_STEP']) ?>,
			authLoginUrl: <?= \Bitrix\Main\Web\Json::encode($arResult['~AUTH_LOGIN_URL']) ?>,
			backButtonLabel: <?= \Bitrix\Main\Web\Json::encode((string)Loc::getMessage('INTRANET_AUTH_OTP_BACK')) ?>,
			accountChangeUrl: <?= \Bitrix\Main\Web\Json::encode($arResult['ACCOUNT_CHANGE_URL']) ?>,
			rememberOtp: <?= $arResult['REMEMBER_OTP'] ? 'true' : 'false' ?>,
			captchaCode: '<?= $arResult['CAPTCHA_CODE'] ?? '' ?>',
			notShowLinks: <?= $arParams['NOT_SHOW_LINKS'] === 'Y' ? 'true' : 'false' ?>,
			<?php if ($arResult['USE_PUSH_OTP']): ?>
			pushOtpConfig: <?= \Bitrix\Main\Web\Json::encode($arResult['PUSH_OTP']) ?>,
			canLoginBySms: <?= $arResult['CAN_LOGIN_BY_SMS'] ? 'true' : 'false' ?>,
			canLoginByEmail: <?= $arResult['CAN_LOGIN_BY_EMAIL'] ? 'true' : 'false' ?>,
			canLoginByCall: <?= $arResult['CAN_LOGIN_BY_CALL'] ? 'true' : 'false' ?>,
			isRecoveryCodesEnabled: <?= $arResult['IS_RECOVERY_CODES_ENABLED'] ? 'true' : 'false' ?>,
			isDeviceConnectSkipped: <?= $arResult['IS_DEVICE_CONNECT_SKIPPED'] ? 'true' : 'false' ?>,
			maskedUserAuthPhoneNumber: '<?= $arResult['USER_MASKED_AUTH_PHONE_NUMBER'] ?? '' ?>',
			maskedUserAuthEmail: '<?= $arResult['USER_MASKED_AUTH_EMAIL'] ?? '' ?>',
			recoveryCodesHelpLink: '<?= $arResult['RECOVERY_CODES_HELP_LINK'] ?>',
			userDevice: <?= \Bitrix\Main\Web\Json::encode($arResult['USER_DEVICE']) ?>,
			<?php else: ?>
			userData: <?= \Bitrix\Main\Web\Json::encode($arResult['USER_DATA']) ?>,
			<?php endif; ?>
			currentStep: '<?= $currentStep ?>',
			smsSendState: <?= \Bitrix\Main\Web\Json::encode($arResult['SMS_SEND_STATE'] ?? null) ?>,
			canUseMessengerConfirm: <?= $arResult['CAN_USE_MESSENGER_CONFIRM'] ? 'true' : 'false' ?>,
			showPushOtpFailureDetails: <?= $showPushOtpFailureDetails ? 'true' : 'false' ?>,
			errorMessage: '<?= CUtil::JSescape($errorMessage) ?>',
			canSendRequestRecoverAccess: <?= $arResult['CAN_SEND_REQUEST_RECOVER_ACCESS'] ? 'true' : 'false' ?>,
			userId: <?= (int)($arResult['USER_ID'] ?? 0) ?>,
		};
		BX.Intranet.Login.OtpAuth.init(params);
	});
</script>
<?php
}
?>
