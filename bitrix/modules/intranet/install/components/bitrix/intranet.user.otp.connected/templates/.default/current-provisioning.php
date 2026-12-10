<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die;
}

if (($arResult['OTP']['CAN_EXPORT_CURRENT_OTP'] ?? false) !== true)
{
	return;
}

\Bitrix\Main\UI\Extension::load('intranet.otp.current-provisioning');
\Bitrix\Main\Page\Asset::getInstance()->addCss(
	'/bitrix/js/intranet/otp/current-provisioning/dist/current-provisioning.bundle.css',
);
$currentProvisioningId = 'intranet-otp-current-provisioning-' . \Bitrix\Main\Security\Random::getString(12);
?>
<div id="<?= htmlspecialcharsbx($currentProvisioningId) ?>">
	<section class="intranet-otp-current-provisioning" data-testid="intranet-otp-current-provisioning">
		<div class="intranet-otp-current-provisioning__header">
			<div class="intranet-otp-current-provisioning__title">
				<?= htmlspecialcharsbx(GetMessage('INTRANET_USER_OTP_EXTRA_AUTHENTICATOR_TITLE')) ?>
			</div>
			<button
				type="button"
				class="ui-btn intranet-otp-current-provisioning__action"
				data-testid="intranet-otp-current-provisioning-show"
				aria-haspopup="dialog"
				disabled
			>
				<?= htmlspecialcharsbx(GetMessage('INTRANET_USER_OTP_EXTRA_AUTHENTICATOR_SHOW_QR')) ?>
			</button>
		</div>
		<div class="intranet-otp-current-provisioning__description">
			<?= htmlspecialcharsbx(GetMessage('INTRANET_USER_OTP_EXTRA_AUTHENTICATOR_DESCRIPTION')) ?>
		</div>
	</section>
</div>
<script>
	BX.ready(function () {
		BX.Runtime.loadExtension('intranet.otp.current-provisioning')
			.then(({ CurrentProvisioning }) => {
				const container = document.getElementById('<?= CUtil::JSEscape($currentProvisioningId) ?>');
				if (container && container.isConnected)
				{
					new CurrentProvisioning({ container: container });
				}
			})
			.catch(() => {
				console.error('Unable to load current OTP provisioning.');
			});
	});
</script>
