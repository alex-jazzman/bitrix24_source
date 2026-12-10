<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

use Bitrix\Main\UI\Extension;

/** @global CMain $APPLICATION */
/** @var CDiskExternalLinkComponent $component */
/** @var array $arResult */

Extension::load(['ui.dialogs.messagebox', 'ui.buttons', 'ui.fonts.opensans']);

$message = static fn(string $key): string => htmlspecialcharsbx($component->getMessage($key));
?>
<!DOCTYPE html>
<html lang="<?= htmlspecialcharsbx($component->getLangId()) ?>">
<head>
	<meta charset="<?= LANG_CHARSET ?>">
	<meta name="viewport" content="width=device-width, initial-scale=1">
	<title><?= $message('DISK_EXT_LINK_RECOVERY_TITLE') ?></title>
	<?php $APPLICATION->ShowCSS(); ?>
	<style>
		body {
			display: grid;
			place-items: center;
			min-height: 100vh;
			margin: 0;
			background: var(--ui-color-base-04);
			font-family: var(--ui-font-family-primary, sans-serif);
		}

		.disk-session-recovery {
			width: min(420px, calc(100% - 32px));
			border-radius: var(--ui-border-radius-lg, 12px);
			background: var(--ui-color-palette-white-base, #fff);
			box-shadow: 0 4px 20px rgb(0 0 0 / 10%);
		}

		.disk-session-recovery h1 {
			margin: 0;
		}
	</style>
</head>
<body>
	<main class="disk-session-recovery ui-message-box --air --content-text"
		data-url="<?= htmlspecialcharsbx($arResult['RECOVERY_URL']) ?>">
		<div class="popup-window-titlebar">
			<h1 class="popup-window-titlebar-text"><?= $message('DISK_EXT_LINK_RECOVERY_TITLE') ?></h1>
		</div>
		<div class="popup-window-content" role="status">
			<div id="disk-session-cookies-required"><?= $message('DISK_EXT_LINK_RECOVERY_COOKIES_REQUIRED') ?></div>
			<div id="disk-session-opening" hidden><?= $message('DISK_EXT_LINK_RECOVERY_OPENING') ?></div>
		</div>
		<div class="popup-window-buttons">
			<button id="disk-session-retry" type="button" class="ui-btn --air --style-filled"
				data-open-label="<?= $message('DISK_EXT_LINK_RECOVERY_OPEN') ?>">
				<?= $message('DISK_EXT_LINK_RECOVERY_RETRY') ?>
			</button>
		</div>
	</main>
	<script>
		(() => {
			const page = document.querySelector('.disk-session-recovery');
			const cookiesRequired = document.getElementById('disk-session-cookies-required');
			const opening = document.getElementById('disk-session-opening');
			const button = document.getElementById('disk-session-retry');
			let cookiesAvailable = false;
			let redirectTimer;

			function canUseCookies()
			{
				const name = 'disk_session_probe_' + Math.random().toString(36).slice(2);
				try
				{
					document.cookie = name + '=1; Max-Age=10; SameSite=Lax';
					const available = document.cookie.split(';').some((cookie) => cookie.trim() === name + '=1');
					document.cookie = name + '=; Max-Age=0; SameSite=Lax';

					return available;
				}
				catch
				{
					return false;
				}
			}

			function openLink()
			{
				clearTimeout(redirectTimer);
				window.location.replace(page.dataset.url);
			}

			function checkCookies()
			{
				if (!canUseCookies())
				{
					return;
				}

				cookiesAvailable = true;
				cookiesRequired.hidden = true;
				opening.hidden = false;
				button.textContent = button.dataset.openLabel;

				redirectTimer = setTimeout(openLink, 2000);
			}

			button.addEventListener('click', () => {
				if (cookiesAvailable)
				{
					openLink();

					return;
				}

				checkCookies();
			});
			checkCookies();
		})();
	</script>
</body>
</html>
