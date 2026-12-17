<?php
if (!defined("B_PROLOG_INCLUDED") || B_PROLOG_INCLUDED !== true)
	die;

use Bitrix\Main\Localization\Loc;
use Bitrix\Main\UI\Extension;
use Bitrix\Main\Web\Json;

/**
 * @var $arResult array
 * @var $arParams array
 */

Extension::load([
	"ui.buttons",
	"ui.alerts",
	"ui.fonts.opensans",
	"intranet.notify-banner.push-otp",
	"intranet.push-otp.connect-popup",
	"intranet.push-otp.menu",
	'ui.design-tokens',
	'ui.design-tokens.air',
	'intranet.design-tokens',
	'ui.system.typography',
	'ui.dialogs.tooltip',
]);

$this->addExternalCss('/bitrix/components/bitrix/intranet.user.profile.section.security/templates/.default/style.css');

$isOwnProfile = (int)$USER->GetID() === (int)$arParams["USER_ID"];
$hasTrustedDeviceBinding = $arResult['OTP']['HAS_TRUSTED_DEVICE_BINDING'] === true;
$hasConnectedPushDevice = $hasTrustedDeviceBinding;
$isPushDeviceLost = $hasConnectedPushDevice && ($arResult['OTP']['IS_PUSH_DEVICE_LOST'] ?? false) === true;
$otpSectionId = uniqid('intranet-user-otp-');
$lostDeviceLabel = Loc::getMessage('INTRANET_USER_OTP_LIST_DEVICE_LOST_ARIA');
$lostDeviceHint = Loc::getMessage(
	$arResult['OTP']['CAN_EDIT_OTP'] === 'Y'
		? 'INTRANET_USER_OTP_LIST_DEVICE_LOST_HINT'
		: 'INTRANET_USER_OTP_LIST_DEVICE_LOST_HINT_VIEW_ONLY',
);
$deviceHint = Loc::getMessage(
	$isOwnProfile
		? 'INTRANET_USER_OTP_LIST_DEVICES_HINT_WITHOUT_CONNECT'
		: 'INTRANET_USER_OTP_LIST_DEVICES_HINT_WITHOUT_CONNECT_FOREIGN',
);
$deviceActionText = Loc::getMessage(
	$hasConnectedPushDevice
		? 'INTRANET_USER_OTP_LIST_CHANGE_BTN'
		: 'INTRANET_USER_OTP_LIST_CONNECT_DEVICE_BTN',
);
$canRemoveChannel = $arResult['OTP']['CAN_REMOVE_CHANNEL'] === true;
$showRemovePhone = $canRemoveChannel
	&& !empty($arResult['OTP']['PHONE_NUMBER'])
	&& $arResult['OTP']['PHONE_NUMBER_CONFIRMED'] === true
;
$canRemovePhone = $showRemovePhone && $arResult['OTP']['CAN_REMOVE_AUTH_PHONE'] === true;
$canRemoveEmail = $canRemoveChannel && !empty($arResult['OTP']['EMAIL']);
$removeActionText = Loc::getMessage('INTRANET_USER_OTP_LIST_REMOVE_BTN');
$removePhoneActionLabel = Loc::getMessage('INTRANET_USER_OTP_LIST_REMOVE_PHONE_BTN_LABEL');
$removeEmailActionLabel = Loc::getMessage('INTRANET_USER_OTP_LIST_REMOVE_EMAIL_BTN_LABEL');
$removeChannelHint = Loc::getMessage('INTRANET_USER_OTP_LIST_REMOVE_HINT_WITHOUT_DEVICE');
$removePhoneHint = $arResult['OTP']['AUTH_PHONE_REMOVAL_UNAVAILABLE_REASON'] ?? $removeChannelHint;

$arJSParams = [
	"signedParameters" => $this->getComponent()->getSignedParameters(),
	"componentName" => $this->getComponent()->getName(),
	"otpDays" => $arResult["OTP"]["DAY_LIST"],
	"showOtpPopup" => (isset($_GET["otp"]) && $_GET["otp"] == "Y") ? "Y" : "N",
	//"otpRecoveryCodes" => $arResult["IS_OTP_RECOVERY_CODES_ENABLE"] ? "Y" : "N",

	...$arResult["OTP"]["PUSH_OTP_CONFIG"],
	'provideSmsOtp' => $arResult['PROVIDE_SMS_OTP'] === true,
	'canSendSms' => $arResult['PROVIDE_SMS_OTP'] === true,
	'canSendEmail' => $arResult['PROVIDE_EMAIL_OTP'] === true,
	'canShowBannerPushOtp' => $isOwnProfile,
	'isOtpActive' => $arResult["OTP"]["IS_ACTIVE"] === true,
	'isNotPushOtp' => $arResult['OTP']['TYPE'] !== \Bitrix\Security\Mfa\OtpType::Push,
	'canSkipDeviceConnect' => $arResult['OTP']['CAN_SKIP_DEVICE_CONNECT'] === true,
	"tooltipTitle" => Loc::getMessage("INTRANET_USER_OTP_RECOVERY_TOOLTIP_TITLE"),
	"tooltipDescription" => Loc::getMessage("INTRANET_USER_OTP_RECOVERY_TOOLTIP_DESCRIPTION"),
];

?>

<div class="intranet-user-otp" id="<?= htmlspecialcharsbx($otpSectionId) ?>" data-testid="intranet-user-otp">
	<p class="intranet-user-otp__description ui-text --sm">
		<?= Loc::getMessage('INTRANET_USER_OTP_LIST_DESCRIPTION')?>
	</p>

	<ul class="intranet-user-otp-list">
		<li class="intranet-user-otp-list__section-row">
			<div class="intranet-user-otp-list__section-row-header-wrapper">
				<div class="intranet-user-otp-list__section-row-header">
					<div class="intranet-user-otp-list__row-label ui-text --md">
						<div class="ui-icon-set --o-mobile"></div>
						<?= Loc::getMessage('INTRANET_USER_OTP_LIST_DEVICES') ?>
					</div>
					<div class="intranet-user-otp-list__row-status<?= !$hasConnectedPushDevice ? ' --single' : '' ?>">
						<div class="intranet-user-otp-list__row-value ui-text --md">
							<?php if ($isPushDeviceLost): ?>
							<button
								type="button"
								class="intranet-user-otp-list__device-lost-warning"
								data-role="intranet-otp-device-lost"
								aria-expanded="false"
								aria-label="<?= htmlspecialcharsbx($lostDeviceLabel) ?>"
							>
								<span class="ui-icon-set --o-alert-accent" aria-hidden="true"></span>
							</button>
							<?php endif; ?>
							<?php if ($hasConnectedPushDevice && !empty($arResult["OTP"]["DEVICE_INFO"])): ?>
								<?php if(
										!empty($arResult['OTP']['DEVICE_INFO']['platform'])
										&& in_array(strtolower($arResult['OTP']['DEVICE_INFO']['platform']), ['ios', 'android'])
								): ?>
									<div class="intranet-user-otp-list__device-icon intranet-user-otp-list__device-icon--<?= mb_strtolower($arResult['OTP']['DEVICE_INFO']['platform']) ?>"></div>
								<?php else: ?>
									<div class="intranet-user-otp-list__device-icon intranet-user-otp-list__device-icon--unknown"></div>
								<?php endif; ?>
								<?= htmlspecialcharsbx($arResult["OTP"]["DEVICE_INFO"]['displayModel']) ?>
							<?php elseif (!$hasConnectedPushDevice): ?>
								<div
									data-hint="<?= $deviceHint ?>"
									data-hint-no-icon="true"
									class="ui-hint ui-icon-set --o-alert-accent"
									<?php if ($arResult["OTP"]["CAN_EDIT_OTP"] === 'Y'): ?>
									onclick="BX.Intranet.UserOtpConnected.getPopupOtpProvider().onlyPushOtp().show()"
									<?php endif; ?>
								></div>
								<?= Loc::getMessage('INTRANET_USER_OTP_LIST_DEVICES_NOT_CONNECTED') ?>
							<?php endif; ?>
						</div>
						<?php if ($arResult["OTP"]["CAN_EDIT_OTP"] === 'Y'): ?>
						<button
							type="button"
							class="intranet-user-otp-list__change-btn --device-action ui-link ui-link-secondary ui-link-dashed"
							onclick="BX.Intranet.UserOtpConnected.getPopupOtpProvider().onlyPushOtp().show()"
						>
							<?= $deviceActionText ?>
						</button>
						<?php endif; ?>
					</div>
				</div>
				<div class="intranet-user-otp-list__section-row-description">
					<?= Loc::getMessage('INTRANET_USER_OTP_LIST_DEVICES_DESCRIPTION')?>
				</div>
			</div>
		</li>

		<?php if ($arResult['PROVIDE_SMS_OTP']): ?>
		<li class="intranet-user-otp-list__section-row">
			<div class="intranet-user-otp-list__section-row-header-wrapper">
				<div class="intranet-user-otp-list__section-row-header">
					<div class="intranet-user-otp-list__row-label ui-text --md">
						<div class="ui-icon-set --o-sms"></div>
						<?= Loc::getMessage('INTRANET_USER_OTP_LIST_SMS') ?>
					</div>
					<div class="intranet-user-otp-list__row-status<?= empty($arResult['OTP']['PHONE_NUMBER']) ? ' --single' : '' ?>">
						<div class="intranet-user-otp-list__row-value ui-text --md" data-testid="intranet-user-otp-phone-value">
							<?php if (!$arResult['OTP']['PHONE_NUMBER_CONFIRMED'] && $arResult['OTP']['PHONE_NUMBER']): ?>
							<div
								data-hint="<?= Loc::getMessage($isOwnProfile ? 'INTRANET_USER_OTP_LIST_SMS_HINT' : 'INTRANET_USER_OTP_LIST_SMS_HINT_FOREIGN') ?>"
								data-hint-no-icon="true"
								class="ui-hint ui-icon-set --o-alert-accent"
								<?php if ($arResult["OTP"]["CAN_EDIT_OTP"] === 'Y'): ?>
								onclick="BX.Intranet.UserOtpConnected.getPopupOtpProvider().onlySmsOtpConfirm().show()"
								<?php endif; ?>
							></div>
							<?php elseif (empty($arResult['OTP']['PHONE_NUMBER'])): ?>
								<div
									data-hint="<?= Loc::getMessage($isOwnProfile ? 'INTRANET_USER_OTP_LIST_SMS_HINT_WITHOUT_CONNECT' : 'INTRANET_USER_OTP_LIST_SMS_HINT_WITHOUT_CONNECT_FOREIGN') ?>"
									data-hint-no-icon="true"
									class="ui-hint ui-icon-set --o-alert-accent"
									<?php if ($arResult["OTP"]["CAN_EDIT_OTP"] === 'Y'): ?>
									onclick="BX.Intranet.UserOtpConnected.getPopupOtpProvider().onlySmsOtpChange().show()"
									<?php endif; ?>
								></div>
							<?php endif; ?>
							<?= $arResult['OTP']['PHONE_NUMBER'] ?? '' ?>
						</div>
						<?php if ($arResult["OTP"]["CAN_EDIT_OTP"] === 'Y'): ?>
						<a class="intranet-user-otp-list__change-btn ui-link ui-link-secondary ui-link-dashed" data-testid="intranet-user-otp-change-phone" onclick="BX.Intranet.UserOtpConnected.getPopupOtpProvider().onlySmsOtpChange().show()">
							<?= !empty($arResult['OTP']['PHONE_NUMBER']) ? Loc::getMessage('INTRANET_USER_OTP_LIST_CHANGE_BTN') : Loc::getMessage('INTRANET_USER_OTP_LIST_ADD_PHONE_NUMBER_BTN') ?>
						</a>
						<?php endif; ?>
						<?php if ($canRemovePhone && $hasTrustedDeviceBinding): ?>
						<button
							type="button"
							class="intranet-user-otp-list__change-btn intranet-user-otp-list__link-btn ui-link ui-link-secondary ui-link-dashed"
							data-testid="intranet-user-otp-remove-phone"
							aria-label="<?= htmlspecialcharsbx($removePhoneActionLabel) ?>"
							onclick="BX.Intranet.UserOtpConnected.getPopupOtpProvider().removeChannel('phone')"
						><?= htmlspecialcharsbx($removeActionText) ?></button>
						<?php elseif ($showRemovePhone): ?>
						<button
							type="button"
							class="intranet-user-otp-list__change-btn intranet-user-otp-list__text-btn ui-text --md"
							data-testid="intranet-user-otp-remove-phone-unavailable"
							aria-disabled="true"
							aria-label="<?= htmlspecialcharsbx($removePhoneActionLabel) ?>"
							aria-describedby="intranet-user-otp-remove-phone-reason"
						><?= htmlspecialcharsbx($removeActionText) ?></button>
						<span id="intranet-user-otp-remove-phone-reason" hidden><?= htmlspecialcharsbx($removePhoneHint) ?></span>
						<div
							data-hint="<?= htmlspecialcharsbx($removePhoneHint) ?>"
							data-hint-no-icon="true"
							data-testid="intranet-user-otp-remove-phone-reason-hint"
							class="ui-hint ui-icon-set --o-alert-accent"
						></div>
						<?php endif; ?>
					</div>
				</div>
				<div class="intranet-user-otp-list__section-row-description">
					<?= Loc::getMessage('INTRANET_USER_OTP_LIST_SMS_DESCRIPTION')?>
				</div>
			</div>
		</li>
		<?php endif; ?>

		<?php if ($arResult['PROVIDE_EMAIL_OTP'] && (!empty($arResult['OTP']['EMAIL']) || $arResult["OTP"]["CAN_EDIT_OTP"] === 'Y')): ?>
		<li class="intranet-user-otp-list__section-row">
			<div class="intranet-user-otp-list__section-row-header-wrapper">
				<div class="intranet-user-otp-list__section-row-header">
					<div class="intranet-user-otp-list__row-label ui-text --md">
						<div class="ui-icon-set --o-mail"></div>
						<?= Loc::getMessage('INTRANET_USER_OTP_LIST_EMAIL') ?>
					</div>
					<div class="intranet-user-otp-list__row-status<?= empty($arResult['OTP']['EMAIL']) ? ' --single' : '' ?>">
						<div class="intranet-user-otp-list__row-value ui-text --md" data-testid="intranet-user-otp-email-value">
							<?php if (empty($arResult['OTP']['EMAIL'] ?? '')): ?>
								<div
									data-hint="<?= Loc::getMessage('INTRANET_USER_OTP_LIST_EMAIL_HINT_WITHOUT_CONNECT') ?>"
									data-hint-no-icon="true"
									class="ui-hint ui-icon-set --o-alert-accent"
									<?php if ($arResult["OTP"]["CAN_EDIT_OTP"] === 'Y'): ?>
										onclick="BX.Intranet.UserOtpConnected.getPopupOtpProvider().onlyEmailOtpChange().show()"
									<?php endif; ?>
								></div>
							<?php endif; ?>
							<?= htmlspecialcharsbx($arResult['OTP']['EMAIL'] ?? '') ?>
						</div>
						<?php if ($arResult["OTP"]["CAN_EDIT_OTP"] === 'Y'): ?>
						<a class="intranet-user-otp-list__change-btn ui-link ui-link-secondary ui-link-dashed" data-testid="intranet-user-otp-change-email" onclick="BX.Intranet.UserOtpConnected.getPopupOtpProvider().onlyEmailOtpChange().show()">
							<?= !empty($arResult['OTP']['EMAIL']) ? Loc::getMessage('INTRANET_USER_OTP_LIST_CHANGE_BTN') : Loc::getMessage('INTRANET_USER_OTP_LIST_ADD_EMAIL_BTN') ?>
						</a>
						<?php endif; ?>
						<?php if ($canRemoveEmail && $hasTrustedDeviceBinding): ?>
						<button
							type="button"
							class="intranet-user-otp-list__change-btn intranet-user-otp-list__link-btn ui-link ui-link-secondary ui-link-dashed"
							data-testid="intranet-user-otp-remove-email"
							aria-label="<?= htmlspecialcharsbx($removeEmailActionLabel) ?>"
							onclick="BX.Intranet.UserOtpConnected.getPopupOtpProvider().removeChannel('email')"
						><?= htmlspecialcharsbx($removeActionText) ?></button>
						<?php elseif ($canRemoveEmail): ?>
						<button
							type="button"
							class="intranet-user-otp-list__change-btn intranet-user-otp-list__text-btn ui-text --md"
							data-testid="intranet-user-otp-remove-email-unavailable"
							aria-disabled="true"
							aria-label="<?= htmlspecialcharsbx($removeEmailActionLabel) ?>"
							aria-describedby="intranet-user-otp-remove-email-reason"
						><?= htmlspecialcharsbx($removeActionText) ?></button>
						<span id="intranet-user-otp-remove-email-reason" hidden><?= htmlspecialcharsbx($removeChannelHint) ?></span>
						<div
							data-hint="<?= htmlspecialcharsbx($removeChannelHint) ?>"
							data-hint-no-icon="true"
							data-testid="intranet-user-otp-remove-email-reason-hint"
							class="ui-hint ui-icon-set --o-alert-accent"
						></div>
						<?php endif; ?>
					</div>
				</div>
				<div class="intranet-user-otp-list__section-row-description">
					<?= Loc::getMessage('INTRANET_USER_OTP_LIST_EMAIL_DESCRIPTION')?>
				</div>
			</div>
		</li>
		<?php endif; ?>

		<?php if ($arResult["OTP"]["CAN_USE_RECOVERED_CODES"]):
			$component = new \CBitrixComponent();
			$component->initComponent('bitrix:security.user.recovery.codes');
			$component->setSiteTemplateId('bitrix24');
			$component->IncludeComponent('push', [
					"MODE" => '',
					"PATH_TO_CODES" => $arParams['PATH_TO_CODES'],
			], null);
		endif; ?>

		<?php if (($arResult['OTP']['CAN_EXPORT_CURRENT_OTP'] ?? false) === true): ?>
		<li>
			<?php include __DIR__ . '/current-provisioning.php'; ?>
		</li>
		<?php endif; ?>
	</ul>

	<div class="intranet-user-otp__footer">
		<?php if ($arResult["OTP"]["CAN_ACTIVATE_OTP"] === 'Y' && !$arResult["OTP"]["IS_ACTIVE"] && $arResult["OTP"]["IS_EXIST"]): ?>
			<a class="intranet-user-otp-list__disable-link ui-link ui-link-dashed" href="#" onclick="resumeOtp()">
				<?= Loc::getMessage('INTRANET_USER_OTP_LIST_ENABLE_DEF_BTN')?>
			</a>
		<?php elseif ($arResult["OTP"]["IS_ACTIVE"] && $arResult["OTP"]["CAN_DEACTIVATE_OTP"] === 'Y'): ?>
			<a class="intranet-user-otp-list__disable-link intranet-user-otp-list__disable-link--alert ui-link ui-link-dashed" href="#" onclick="pauseOtp(this)">
				<?= Loc::getMessage('INTRANET_USER_OTP_LIST_DISABLE_DEF_BTN')?>
			</a>
		<?php endif ?>
	</div>
</div>

<script>
	BX.ready(function () {
		<?php if ($arResult["OTP"]["CAN_EDIT_OTP"] === 'Y'): ?>
		BX.Intranet.UserOtpConnected.init(<?= CUtil::PhpToJSObject($arJSParams)?>);
		<?php endif; ?>
		BX.Intranet.UserOtpConnected.initLostDeviceWarning(
			BX(<?= CUtil::PhpToJSObject($otpSectionId) ?>),
			{ text: <?= CUtil::PhpToJSObject($lostDeviceHint) ?> },
		);
		BX.UI.Hint.init(BX('intranet-user-otp'));
	});

	<?php if ($arResult["OTP"]["CAN_DEACTIVATE_OTP"] === 'Y'): ?>
	function pauseOtp(element)
	{
		const callback = (item) => {
			BX.Intranet.PushOtp.pauseOtpRequest(
				item.numDays,
				'<?= CUtil::JSEscape($arResult["OTP"]["PUSH_OTP_CONFIG"]['signedUserId'])?>',
			).then(() => BX.Intranet.UserOtpConnected.reload());
		}

		const menu = new BX.Intranet.PushOtp.Menu(element, {
			days: <?= Json::encode($arResult["OTP"]["DAY_LIST"])?>,
			callback: callback,
		});

		menu.show();
	}
	<?php endif; ?>

	<?php if ($arResult["OTP"]["CAN_ACTIVATE_OTP"] === 'Y'): ?>
	function resumeOtp()
	{
		BX.Intranet.UserOtpConnected
			.getPopupOtpProvider()
			.resumeOtpRequest()
			.then(() => BX.Intranet.UserOtpConnected.reload())
			.catch((response) => {
				BX.Intranet.UserOtpConnected.showError(response.errors?.[0]?.message ?? '');
			});
	}
	<?php endif; ?>
</script>
