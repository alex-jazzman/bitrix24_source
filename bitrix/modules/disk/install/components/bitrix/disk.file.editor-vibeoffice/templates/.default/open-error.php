<?php

/** @var $this CBitrixComponentTemplate */
/** @var array $arResult */
/** @global CMain $APPLICATION */

use Bitrix\Main\Localization\Loc;
use Bitrix\Main\UI\Extension;
use Bitrix\Main\Web\Json;

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

Loc::loadLanguageFile(__DIR__ . '/template.php');
Extension::load(['ui.design-tokens', 'ui.fonts.opensans', 'disk.editor-vibeoffice']);

$screen = $arResult['OPEN_FAILURE_SCREEN'] ?? [];
$kind = (string)($screen['kind'] ?? 'cloud-error');
$testKind = $kind === 'cloud-error' ? 'error' : $kind;
$containerId = 'open-error-' . $this->randString();
$title = (string)Loc::getMessage((string)($screen['title'] ?? ''));
$description = (string)Loc::getMessage((string)($screen['description'] ?? ''));
if ($kind === 'limit-exceeded')
{
	$title = (string)Loc::getMessage((string)$screen['title'], ['#LIMIT#' => (int)($screen['limit'] ?? 0)]);
}
$title = str_replace('<br>', "\n", $title);
$GLOBALS['APPLICATION']->SetTitle($title);
$description = str_replace('<br>', "\n", $description);
$name = (string)($screen['name'] ?? '');
$size = (string)($screen['size'] ?? '');
$reason = (string)($screen['reason'] ?? '');
$diagnostic = $screen['diagnostic'] ?? null;
$actions = is_array($screen['allowedActions'] ?? null) ? $screen['allowedActions'] : [];
$hasDownload = false;
?>
<div data-id="<?= htmlspecialcharsbx($containerId) ?>-wrapper">
	<div data-id="<?= htmlspecialcharsbx($containerId) ?>-recovery"></div>
	<div class="disk-fe-office-header">
		<div class="disk-fe-office-header-left">
			<div class="disk-fe-office-header-mode">
				<span class="disk-fe-office-header-mode-text">
					<?= htmlspecialcharsbx((string)Loc::getMessage('DISK_FILE_EDITOR_VIBEOFFICE_HEADER_MODE_VIEW')) ?>
				</span>
			</div>
		</div>
	</div>
	<div class="disk-fe-vo-open-error<?= $kind === 'connecting' ? ' disk-fe-vo-open-error--calm' : '' ?>"
		data-testid="disk-vibeoffice-<?= htmlspecialcharsbx($testKind) ?>">
		<main class="disk-fe-vo-open-error__card" role="<?= $kind === 'connecting' ? 'status' : 'alert' ?>"
			aria-labelledby="<?= htmlspecialcharsbx($containerId) ?>-title">
			<div class="disk-fe-vo-open-error__illustration" aria-hidden="true"></div>
			<h1 class="disk-fe-vo-open-error__title" id="<?= htmlspecialcharsbx($containerId) ?>-title">
				<?= htmlspecialcharsbx($title) ?>
			</h1>
			<p class="disk-fe-vo-open-error__description"><?= htmlspecialcharsbx($description) ?></p>
			<?php if (($screen['fileName'] ?? false) && $name !== ''): ?>
				<p class="disk-fe-vo-open-error__file-name"><?= htmlspecialcharsbx($name) ?></p>
			<?php endif; ?>
			<?php if ($kind === 'cloud-error' && isset($screen['reasonLabel']) && $reason !== ''): ?>
				<p class="disk-fe-vo-open-error__reason">
					<?= htmlspecialcharsbx((string)Loc::getMessage((string)$screen['reasonLabel'])) ?>:
					<?= htmlspecialcharsbx($reason) ?>
				</p>
			<?php endif; ?>
			<?php if ($diagnostic !== null): ?>
				<p class="disk-fe-vo-open-error__reason"><?= htmlspecialcharsbx((string)Loc::getMessage(
					'DISK_FILE_EDITOR_VIBEOFFICE_OPEN_DIAGNOSTIC', [
						'#CODE#' => $diagnostic['code'],
						'#TRACE#' => $diagnostic['traceId'] ?? '—',
					],
				)) ?></p>
			<?php endif; ?>
			<?php foreach ($actions as $action): ?>
				<?php
				$type = (string)($action['type'] ?? '');
				$url = (string)($action['url'] ?? '');
				if (!in_array($type, $screen['actions'] ?? [], true)
					|| !in_array($type, ['download', 'view', 'return', 'retry', 'confirm', 'saved-view'], true)
					|| ($type === 'confirm' && !is_array($action['post'] ?? null))
					|| preg_match('#^/(?!/)[^\\\\\x00-\x1F\x7F]*$#D', $url) !== 1)
				{
					continue;
				}
				$hasDownload = $hasDownload || $type === 'download';
				$testId = match ($type)
				{
					'download' => 'disk-vibeoffice-large-file-download',
					'view' => 'disk-vibeoffice-filetype-view',
					'retry' => 'disk-vibeoffice-open-again',
					'confirm' => 'disk-vibeoffice-confirm-closed-outcome',
					'saved-view' => 'disk-vibeoffice-saved-version-view',
					default => '',
				};
				?>
				<?php if (is_array($action['post'] ?? null)): ?>
					<form class="disk-fe-vo-open-error__action-form" method="post"
						action="<?= htmlspecialcharsbx($url) ?>">
						<?php foreach ($action['post'] as $field => $value): ?>
							<input type="hidden" name="<?= htmlspecialcharsbx((string)$field) ?>"
								value="<?= htmlspecialcharsbx((string)$value) ?>">
						<?php endforeach; ?>
						<button type="submit" class="disk-fe-vo-open-error__action"
							data-testid="<?= htmlspecialcharsbx($testId) ?>">
							<?= htmlspecialcharsbx((string)Loc::getMessage((string)($action['label'] ?? ''))) ?>
						</button>
					</form>
					<?php continue; ?>
				<?php endif; ?>
				<a class="disk-fe-vo-open-error__action" href="<?= htmlspecialcharsbx($url) ?>"
					<?php if ($testId !== ''): ?>data-testid="<?= htmlspecialcharsbx($testId) ?>"<?php endif; ?>>
					<?php if ($type === 'download'): ?>
						<span class="disk-fe-vo-open-error__download-icon" aria-hidden="true"></span>
					<?php endif; ?>
					<?= htmlspecialcharsbx((string)Loc::getMessage((string)($action['label'] ?? ''))) ?>
					<?php if ($type === 'download' && $size !== ''): ?> <?= htmlspecialcharsbx($size) ?><?php endif; ?>
				</a>
			<?php endforeach; ?>
			<?php if (($screen['fileSize'] ?? false) && $size !== '' && !$hasDownload): ?>
				<p class="disk-fe-vo-open-error__file-size"><?= htmlspecialcharsbx($size) ?></p>
			<?php endif; ?>
		</main>
	</div>
</div>

<script>
	(() => {
		const container = document.querySelector('[data-id="<?= \CUtil::JSEscape($containerId) ?>-recovery"]');
		const recoveryNotice = BX.Disk.Editor.RecoveryNotice.mount({
			container,
			context: <?= Json::encode($arResult['RECOVERY_NOTICE_CONTEXT'] ?? null) ?>,
			mode: 'error',
			allowBootstrap: false,
		});
		if (recoveryNotice.shown)
		{
			const wrapper = container.parentElement;
			Object.assign(wrapper.style, { display: 'flex', flexDirection: 'column', height: '100vh' });
			const surface = wrapper.querySelector('.disk-fe-vo-open-error');
			Object.assign(surface.style, { flex: '1', minHeight: '0' });
			surface.querySelector('main').style.minHeight = '0';
		}
	})();
</script>
