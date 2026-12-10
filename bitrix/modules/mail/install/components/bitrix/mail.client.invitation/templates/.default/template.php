<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	return;
}

\Bitrix\Main\UI\Extension::load('mail.invitation');
if (($_REQUEST['IFRAME'] ?? null) === 'Y' && ($_REQUEST['IFRAME_TYPE'] ?? null) === 'SIDE_SLIDER')
{
	$APPLICATION->ShowHead();
}
?>
<div id="mail-invitation-host" class="--ui-context-content-light"></div>
<script>
	(() => {
		let started = false;
		const openMailInvitation = () => {
			if (started)
			{
				return;
			}
			started = true;
			BX.Runtime.loadExtension('mail.invitation').then(({ Invitation }) => {
				const mailboxId = <?= \Bitrix\Main\Web\Json::encode($arResult['MAILBOX_ID']) ?>;
				const hostSlider = BX.SidePanel.Instance.getSliderByWindow(window);
				if (hostSlider)
				{
					new Invitation().mount(document.getElementById('mail-invitation-host'), mailboxId);
				}
				else
				{
					Invitation.open(mailboxId);
				}
			});
		};

		if (document.readyState === 'loading')
		{
			document.addEventListener('DOMContentLoaded', openMailInvitation, { once: true });
		}
		else
		{
			openMailInvitation();
		}
	})();
</script>
