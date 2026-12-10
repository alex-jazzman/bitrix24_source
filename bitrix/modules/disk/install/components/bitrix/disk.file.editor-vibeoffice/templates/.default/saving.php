<?php

/** @var $this CBitrixComponentTemplate */
/** @var array $arParams */
/** @var array $arResult */
/** @global CMain $APPLICATION */
/** @var CBitrixComponentTemplate $this */
/** @var BaseComponent $component */

use Bitrix\Disk\Internals\BaseComponent;
use Bitrix\Disk\Document\Vibeoffice\OpeningBudgetToken;
use Bitrix\Disk\Document\Vibeoffice\OpeningOperation;
use Bitrix\Main\Loader;
use Bitrix\Main\Localization\Loc;
use Bitrix\Main\UI\Extension;
use Bitrix\Main\Web\Json;
use Bitrix\Main\Web\Uri;
use Bitrix\UI\Buttons\Button;
use Bitrix\UI\Buttons\Color;
use Bitrix\UI\Buttons\Size;
use Bitrix\UI\Buttons\Tag;

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}
Loc::loadLanguageFile(__DIR__ . '/template.php');

// Extension::load() only queues the assets: the namespace of the button classes is registered by the
// module itself, and this screen is drawn on the failure path, where a fatal costs the most.
Loader::includeModule('ui');

/** @var array $arResult */
Extension::load([
	'ui.design-tokens',
	'ui.fonts.opensans',
	'ui.buttons',
	'ui.a11y',
	'disk.editor-vibeoffice',
]);

$containerId = 'saving-' . $this->randString();
$renderRecoveryNotice = static function (string $id, ?array $context): void {
	?>
	<script>
		(() => {
			const container = document.querySelector('[data-id="<?= \CUtil::JSEscape($id) ?>-recovery"]');
			try
			{
				const retry = container.parentElement.querySelector('[data-testid="disk-vibeoffice-saving-retry"]');
				const recoveryNotice = BX.Disk.Editor.RecoveryNotice.mount({
					container,
					context: <?= Json::encode($context) ?>,
					mode: 'error',
					allowBootstrap: false,
					consumeOnShow: false,
					retryLink: retry instanceof HTMLAnchorElement ? retry : null,
					retryForm: retry instanceof HTMLButtonElement ? retry.form : null,
				});
				container.recoveryNotice = recoveryNotice;
				if (recoveryNotice.shown)
				{
					const wrapper = container.parentElement;
					Object.assign(wrapper.style, { display: 'flex', flexDirection: 'column', height: '100vh' });
					const surface = wrapper.querySelector('[data-id="<?= \CUtil::JSEscape($id) ?>"]');
					Object.assign(surface.style, { flex: '1', minHeight: '0', height: 'auto' });
				}
			}
			catch (error)
			{
				// The saving retry must remain available when the recovery bundle fails to load.
			}
		})();
	</script>
	<?php
};
$headerText = Loc::getMessage('DISK_FILE_EDITOR_VIBEOFFICE_HEADER_MODE_VIEW');

$title = Loc::getMessage('DISK_FILE_EDITOR_VIBEOFFICE_SAVING_TITLE');
$description = Loc::getMessage('DISK_FILE_EDITOR_VIBEOFFICE_SAVING_DESCR');
$diagnostic = $arResult['OPEN_ADMISSION_FAILURE'] ?? null;
$retryDelay = max(1, min(5, (int)($arResult['OPEN_RETRY_DELAY'] ?? 2)));

// Capacity has already released the EDIT: only its precomputed safe route can start another attempt.
if (($arResult['VO_OPEN_REFUSAL']['CAPACITY_FALLBACK'] ?? false) === true)
{
	$retryTarget = $arResult['CAPACITY_RETRY_URL'] ?? null;
	if (!is_string($retryTarget) || preg_match('#^/(?!/)[^\\\\\x00-\x20\x7F]*$#D', $retryTarget) !== 1)
	{
		$retryTarget = null;
	}
	?>
	<div data-id="<?= $containerId ?>-wrapper">
		<div data-id="<?= $containerId ?>-recovery"></div>
	<div class="disk-fe-vo-saving" data-id="<?= $containerId ?>" data-testid="disk-vibeoffice-saving">
		<h1 class="disk-fe-vo-saving-title"><?= htmlspecialcharsbx((string)$title) ?></h1>
		<div class="disk-fe-vo-saving-desc" role="status"><?= htmlspecialcharsbx((string)$description) ?></div>
		<?php if ($retryTarget !== null): ?>
			<?php
			$retryPost = $arResult['CAPACITY_RETRY_POST'] ?? null;
			$retryLabel = htmlspecialcharsbx((string)Loc::getMessage('DISK_FILE_EDITOR_VIBEOFFICE_SAVING_RETRY'));
			?>
			<?php if ($retryPost !== null): ?>
				<form method="post" action="<?= htmlspecialcharsbx($retryTarget) ?>">
					<?php foreach ($retryPost as $name => $value): ?>
						<input type="hidden" name="<?= htmlspecialcharsbx($name) ?>"
							value="<?= htmlspecialcharsbx($value) ?>">
					<?php endforeach; ?>
					<button
						class="ui-btn ui-btn-primary ui-btn-lg"
						type="submit"
						data-testid="disk-vibeoffice-saving-retry"
					>
						<?= $retryLabel ?>
					</button>
				</form>
			<?php else: ?>
				<a
					class="ui-btn ui-btn-primary ui-btn-lg"
					href="<?= htmlspecialcharsbx($retryTarget) ?>"
					data-testid="disk-vibeoffice-saving-retry"
				>
					<?= $retryLabel ?>
				</a>
			<?php endif; ?>
		<?php endif; ?>
	</div>
	</div>
	<?php
	$renderRecoveryNotice($containerId, $arResult['RECOVERY_NOTICE_CONTEXT'] ?? null);
	return;
}


// Automatic reloads keep the signed deadline; an explicit retry can start a fresh opening budget.
$retryError = Loc::getMessage('DISK_FILE_EDITOR_VIBEOFFICE_SAVING_FAILED');
$retryAddress = $_SERVER['REQUEST_URI'] ?? '';
if ($retryAddress !== '')
{
	$retryAddress = (new Uri($retryAddress))->deleteParams([OpeningBudgetToken::QUERY_PARAMETER])->getUri();
}
$retryKey = $retryAddress === '' ? null : 'disk-vibeoffice-saving:v2:' . hash('sha256', $retryAddress);
$retryButton = new Button([
	'text' => Loc::getMessage('DISK_FILE_EDITOR_VIBEOFFICE_SAVING_RETRY'),
	'tag' => Tag::BUTTON,
	'color' => Color::PRIMARY,
	'size' => Size::LARGE,
]);
$retryButton
	->addClass('disk-fe-vo-saving-retry')
	->addAttribute('type', 'button')
	->addAttribute('data-testid', 'disk-vibeoffice-saving-retry')
;
$manualRetryTarget = $arResult['OPEN_RETRY_URL'] ?? null;
if (is_string($manualRetryTarget) && preg_match('#^/(?!/)[^\\\\\x00-\x20\x7F]*$#D', $manualRetryTarget) === 1)
{
	$retryButton->addAttribute('data-retry-url', $manualRetryTarget);
}
$retryPost = $arResult['OPEN_ADMISSION_RETRY_POST'] ?? null;
$automaticRetryTarget = $arResult['OPEN_AUTOMATIC_RETRY_URL'] ?? null;
$operationRemainingMs = $arResult['OPEN_OPERATION_REMAINING_MS'] ?? null;
if (is_int($operationRemainingMs) && $operationRemainingMs >= 0)
{
	$retryButton->addAttribute('data-operation-remaining-ms', (string)$operationRemainingMs);
}
if (($arResult['OPEN_AUTOMATIC_RETRY_DISABLED'] ?? false) === true)
{
	$retryButton->addAttribute('data-automatic-retry-disabled', 'Y');
}
elseif (is_string($automaticRetryTarget) && preg_match('#^/(?!/)[^\\\\\x00-\x20\x7F]*$#D', $automaticRetryTarget) === 1)
{
	$retryButton->addAttribute('data-automatic-retry-url', $automaticRetryTarget);
	$operation = $arParams['OPENING_OPERATION'] ?? null;
	if (($arResult['SAVE_RECOVERY_PENDING'] ?? false) === true)
	{
		$operationId = $operation instanceof OpeningOperation
			? (string)$operation->startedAt() : 'Y';
		$retryButton->addAttribute('data-save-recovery-pending', $operationId);
		if (is_string($manualRetryTarget) && $manualRetryTarget !== '')
		{
			$retryKey = 'disk-vibeoffice-saving:recovery:' . hash('sha256', $manualRetryTarget);
		}
	}
	elseif (($diagnostic['code'] ?? null) === 'vibeoffice_transition_busy'
		&& $operation instanceof OpeningOperation && is_int($operationRemainingMs) && $operationRemainingMs >= 0)
	{
		$retryUri = new Uri($automaticRetryTarget);
		parse_str($retryUri->getQuery(), $retryQuery);
		$budgetToken = $retryQuery[OpeningBudgetToken::QUERY_PARAMETER] ?? null;
		if (is_string($budgetToken) && $budgetToken !== '')
		{
			$route = $retryUri->deleteParams([OpeningBudgetToken::QUERY_PARAMETER])->getUri();
			$retryKey = 'disk-vibeoffice-saving:transition:' . hash('sha256', $route);
			$retryButton->addAttribute('data-transition-retry-operation', sprintf('%.6F', $operation->startedAt()));
		}
	}
}
$cancelButton = new Button([
	'text' => Loc::getMessage('DISK_FILE_EDITOR_VIBEOFFICE_SAVING_CANCEL'),
	'tag' => Tag::BUTTON,
	'color' => Color::LIGHT_BORDER,
	'size' => Size::LARGE,
]);
$cancelButton->addAttribute('type', 'button')->addAttribute('data-testid', 'disk-vibeoffice-saving-cancel');
?>
<div data-id="<?= $containerId ?>-wrapper">
	<div data-id="<?= $containerId ?>-recovery"></div>
	<div class="disk-fe-office-header">
		<div class="disk-fe-office-header-left">
			<div class="disk-fe-office-header-mode">
				<span class="disk-fe-office-header-mode-text"><?= $headerText ?></span>
			</div>
		</div>
	</div>
	<div data-id="<?= $containerId ?>" style="height: calc(100vh - 70px)">
		<div
			class="disk-fe-vo-saving"
			data-id="<?= $containerId ?>-base"
			data-testid="disk-vibeoffice-saving"
		>
			<h1 class="disk-fe-vo-saving-title"><?= $title ?></h1>
			<div
				class="disk-fe-vo-saving-desc"
				role="status"
				data-retry-error="<?= htmlspecialcharsbx((string)$retryError) ?>"
			><?= $description ?></div>
			<?php if ($diagnostic !== null): ?>
				<p><?= htmlspecialcharsbx((string)Loc::getMessage('DISK_FILE_EDITOR_VIBEOFFICE_OPEN_DIAGNOSTIC', [
					'#CODE#' => $diagnostic['code'],
					'#TRACE#' => $diagnostic['traceId'] ?? '—',
				])) ?></p>
			<?php endif; ?>
			<?php if (is_array($retryPost)): ?>
				<form method="post" data-testid="disk-vibeoffice-saving-form">
					<?php foreach ($retryPost as $field => $value): ?>
						<input type="hidden" name="<?= htmlspecialcharsbx($field) ?>" value="<?= htmlspecialcharsbx($value) ?>">
					<?php endforeach; ?>
					<?= $retryButton->render(false) ?>
				</form>
			<?php else: ?>
				<?= $retryButton->render(false) ?>
			<?php endif; ?>
			<?= $cancelButton->render(false) ?>
		</div>
	</div>
</div>
<?php $renderRecoveryNotice($containerId, $arResult['RECOVERY_NOTICE_CONTEXT'] ?? null); ?>
<script>
	BX.ready(() => {
		const recoveryNotice = document.querySelector('[data-id="<?= $containerId ?>-recovery"]').recoveryNotice;
		const cancelButton = document.querySelector('[data-testid="disk-vibeoffice-saving-cancel"]');
		const retryButton = document.querySelector('[data-testid="disk-vibeoffice-saving-retry"]');
		const retryForm = document.querySelector('[data-testid="disk-vibeoffice-saving-form"]');
		const retryKey = <?= Json::encode($retryKey) ?>;
		const openRecovery = <?= Json::encode($arResult['OPEN_RECOVERY'] ?? null) ?>;
		const recoveryPageStartedAt = Date.now();
		const saveRecovery = !openRecovery && retryButton?.dataset.saveRecoveryPending;
		const transitionOperation = retryButton?.dataset.transitionRetryOperation;
		const maxRetries = transitionOperation ? Infinity : (saveRecovery ? 15 : 3);
		let saveRecoveryDeadline = saveRecovery ? recoveryPageStartedAt + 30000 : null;
		let reloadScheduled = false;
		let cancelled = false;
		let timerId = null;
		let unmigratedRetryKey = null;
		const operationRemainingMs = Number.parseInt(retryButton?.dataset.operationRemainingMs ?? '', 10);
		let operationDeadline = Number.isInteger(operationRemainingMs) ? Date.now() + operationRemainingMs : null;
		const isOperationExhausted = () => (operationDeadline !== null && Date.now() >= operationDeadline)
			|| (saveRecoveryDeadline !== null && Date.now() >= saveRecoveryDeadline);
		const parseRetryCount = (savedRetry) => {
			const saved = savedRetry ? JSON.parse(savedRetry) : null;
			if (transitionOperation && saved?.operation !== transitionOperation)
			{
				return 0;
			}
			if (transitionOperation && Number.isSafeInteger(saved?.operationDeadline))
			{
				operationDeadline = Math.min(operationDeadline, saved.operationDeadline);
			}
			if (saveRecovery && saved?.operation && saved.operation !== saveRecovery)
			{
				return 0;
			}
			if (saveRecovery && Number.isSafeInteger(saved?.saveRecoveryDeadline))
			{
				saveRecoveryDeadline = Math.min(saveRecoveryDeadline, saved.saveRecoveryDeadline);
			}
			const count = savedRetry ? saved?.count : 0;

			return Number.isInteger(count) && count >= 0 ? count : (transitionOperation ? 3 : null);
		};
		const loadSavedRetry = () => {
			const savedRetry = sessionStorage.getItem(retryKey);
			if (transitionOperation || saveRecovery || savedRetry !== null)
			{
				return savedRetry;
			}

			const retryTarget = `${location.pathname}${location.search}`;
			let retryTargetHash = 0;
			for (let index = 0; index < retryTarget.length; index += 1)
			{
				retryTargetHash = (retryTargetHash * 31 + retryTarget.charCodeAt(index)) | 0;
			}
			const legacyKey = `disk-vibeoffice-saving:${retryTargetHash}`;
			const legacyRetry = sessionStorage.getItem(legacyKey);
			if (legacyRetry !== null)
			{
				unmigratedRetryKey = legacyKey;
				sessionStorage.setItem(retryKey, legacyRetry);
				sessionStorage.removeItem(legacyKey);
				unmigratedRetryKey = null;
			}

			return legacyRetry;
		};
		let retryCount = null;
		if (retryKey !== null)
		{
			try
			{
				retryCount = parseRetryCount(loadSavedRetry());
			}
			catch (error)
			{
				// Storage can be unavailable in a restricted browsing context.
				retryCount = transitionOperation ? 3 : null;
			}
		}
		const showManualRetry = (count) => {
			cancelButton?.remove();
			if (count !== null && count >= maxRetries)
			{
				const status = document.querySelector('[data-id="<?= $containerId ?>-base"] .disk-fe-vo-saving-desc');
				status.textContent = status.dataset.retryError;
			}
		};
		const stopAutoReload = () => {
			cancelled = true;
			if (timerId !== null)
			{
				clearTimeout(timerId);
				timerId = null;
			}
			window.removeEventListener('online', scheduleReload);
			document.removeEventListener('visibilitychange', scheduleReload);
		};
		const reload = (manual) => {
			if (reloadScheduled)
			{
				return;
			}

			stopAutoReload();
			try
			{
				if (manual)
				{
					if (unmigratedRetryKey !== null)
					{
						sessionStorage.removeItem(unmigratedRetryKey);
					}
					if (retryKey !== null)
					{
						sessionStorage.removeItem(retryKey);
					}
				}
				else if (!openRecovery)
				{
					if (isOperationExhausted())
					{
						showManualRetry(maxRetries);

						return;
					}
					const count = parseRetryCount(sessionStorage.getItem(retryKey));
					if (count === null || count >= maxRetries)
					{
						showManualRetry(count);

						return;
					}
					const next = { count: count + 1 };
					if (saveRecovery)
					{
						next.operation = saveRecovery;
						next.saveRecoveryDeadline = saveRecoveryDeadline;
					}
					if (transitionOperation)
					{
						next.operation = transitionOperation;
						next.operationDeadline = operationDeadline;
					}
					sessionStorage.setItem(retryKey, JSON.stringify(next));
				}
			}
			catch (error)
			{
				if (!manual && !transitionOperation)
				{
					showManualRetry(null);

					return;
				}
			}
			if (!manual && stopOnExhaustedOperation())
			{
				return;
			}
			reloadScheduled = true;
			const target = manual ? retryButton?.dataset.retryUrl : retryButton?.dataset.automaticRetryUrl;
			if (target && retryForm)
			{
				retryForm.action = target;
				retryForm.requestSubmit();
			}
			else if (target)
			{
				if (manual)
				{
					location.assign(target);
				}
				else
				{
					location.replace(target);
				}
			}
			else
			{
				location.reload();
			}
		};
		const stopOnExhaustedOperation = () => {
			if (!isOperationExhausted())
			{
				return false;
			}

			stopAutoReload();
			showManualRetry(maxRetries);

			return true;
		};
		const scheduleReload = () => {
			if (cancelled || stopOnExhaustedOperation())
			{
				return;
			}
			if (recoveryNotice?.blocked === true || timerId !== null || !navigator.onLine || document.hidden)
			{
				return;
			}

			const baseDelay = <?= $retryDelay * 1000 ?>;
			if (openRecovery && (openRecovery.resolveCalls >= 6 || openRecovery.remainingMs <= 0))
			{
				return;
			}
			// The last reload asks the server for its exhausted screen without another resolve.
			const delay = openRecovery
				? Math.min(baseDelay, Math.max(0, openRecovery.remainingMs - (Date.now() - recoveryPageStartedAt)))
				: baseDelay * (saveRecovery ? 1 : 2 ** Math.min(retryCount, 3))
			;
			const jitteredDelay = (openRecovery || saveRecovery) ? delay : Math.round(delay * (0.8 + Math.random() * 0.4));
			const retryDelay = transitionOperation ? Math.min(jitteredDelay, 8000) : jitteredDelay;
			const timerDelay = operationDeadline === null
				? retryDelay
				: Math.min(retryDelay, Math.max(0, operationDeadline - Date.now()))
			;
			timerId = setTimeout(() => {
				timerId = null;
				if (stopOnExhaustedOperation())
				{
					return;
				}
				if (navigator.onLine && !document.hidden)
				{
					reload(false);
				}
			}, timerDelay);
		};
		document.querySelector('.disk-fe-vo-saving-retry')?.addEventListener('click', () => reload(true), { once: true });
		if (retryButton?.dataset.automaticRetryDisabled === 'Y')
		{
			showManualRetry(maxRetries);

			return;
		}
		if (!openRecovery && (retryCount === null || retryCount >= maxRetries))
		{
			showManualRetry(retryCount);

			return;
		}

		cancelButton?.addEventListener('click', stopAutoReload, { once: true });
		window.addEventListener('online', scheduleReload);
		document.addEventListener('visibilitychange', scheduleReload);
		scheduleReload();
	});
</script>
<script>
	BX.ready(() => {
		const baseId = '<?= \CUtil::JSEscape($containerId) ?>-base';
		const node = document.querySelector(`[data-id="${baseId}"] .disk-fe-vo-saving-desc`);
		const text = node?.textContent.trim();
		if (text)
		{
			BX.UI?.Accessibility?.LiveAnnouncer?.announce(text);
		}
	});
</script>
