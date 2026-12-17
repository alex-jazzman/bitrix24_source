<?php

declare(strict_types=1);

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

$stateModifiers = [
	'managed' => 'managed',
	'trial_available' => 'trial-available',
	'trial_active' => 'trial-active',
	'subscription_inactive' => 'subscription-inactive',
];

$projection = $arResult['projection'] ?? null;
$action = $projection['action'] ?? null;
$state = $projection['state'] ?? null;
$actionType = is_array($action) ? ($action['type'] ?? null) : null;
$actionUrl = is_array($action) ? ($action['url'] ?? null) : null;
$styling = \Bitrix\Intranet\Internal\Marketplace\Banner\RemoteStyling::normalize(
	($projection['source'] ?? null) === 'managed' ? $projection : [],
);
$backgroundImageUrl = $styling['backgroundImageUrl'];
$textColor = $styling['textColor'];
$buttonBackgroundColor = $styling['buttonBackgroundColor'];
$buttonTextColor = $styling['buttonTextColor'];
$hasRemoteBackground = ($projection['source'] ?? null) === 'managed'
	&& $backgroundImageUrl !== null
	&& $backgroundImageUrl !== '';
$hasRequiredFields = is_string($projection['id'] ?? null)
	&& $projection['id'] !== ''
	&& is_string($projection['source'] ?? null)
	&& in_array($projection['source'], ['managed', 'local'], true)
	&& is_string($state)
	&& isset($stateModifiers[$state])
	&& is_string($projection['title'] ?? null)
	&& $projection['title'] !== ''
	&& is_string($projection['description'] ?? null)
	&& $projection['description'] !== ''
	&& is_array($action)
	&& is_string($actionType)
	&& in_array($actionType, ['link', 'activate_trial', 'show_subscription'], true)
	&& is_string($action['label'] ?? null)
	&& $action['label'] !== '';
$helpdeskUri = new \Bitrix\Main\Web\Uri(\Bitrix\UI\Util::getHelpdeskUrl());
$helpdeskScheme = mb_strtolower($helpdeskUri->getScheme());
$helpdeskHost = mb_strtolower($helpdeskUri->getHost());
$helpdeskOrigin = $helpdeskScheme === 'https'
	&& $helpdeskHost !== ''
	&& $helpdeskUri->getPort() === 443
	&& $helpdeskUri->getUserInfo() === ''
		? 'https://' . $helpdeskHost
		: null;
$hasSafeLink = $actionType !== 'link';
if ($actionType === 'link' && is_string($actionUrl) && preg_match('~[\\x00-\\x20\\\\]~', $actionUrl) !== 1)
{
	if (preg_match('~^/(?![/\\\\])~', $actionUrl) === 1)
	{
		$hasSafeLink = true;
	}
	elseif (($projection['source'] ?? null) === 'managed')
	{
		if ($helpdeskOrigin !== null)
		{
			$actionUri = new \Bitrix\Main\Web\Uri($actionUrl);
			$hasSafeLink = preg_match('~^https://[^/?#]*@~i', $actionUrl) !== 1
				&& mb_strtolower($actionUri->getScheme()) === $helpdeskScheme
				&& mb_strtolower($actionUri->getHost()) === $helpdeskHost
				&& $actionUri->getPort() === 443
				&& $actionUri->getUserInfo() === '';
		}
	}
	else
	{
		$hasSafeLink = preg_match('~^https://~i', $actionUrl) === 1;
	}
}
$hasValidButtonAction = $actionType === 'link' || $actionUrl === null;

$hasProjection = $hasRequiredFields && $hasSafeLink && $hasValidButtonAction;

if ($hasProjection)
{
	\Bitrix\Main\UI\Extension::load(['ui.design-tokens', 'ui.buttons']);
}

$containerId = 'intranet-marketplace-banner-container';
$rootId = 'intranet-marketplace-banner-' . substr(hash('sha256', $hasProjection ? $projection['id'] : ''), 0, 12);
$titleId = $containerId . '-title';
$illustrationUrl = $this->GetFolder() . '/images/illustration.webp';

$this->SetViewTarget('sidebar', 600);
?>
<div
	id="<?= htmlspecialcharsbx($containerId) ?>"
	data-testid="intranet-marketplace-banner-container"
	<?php if (!$hasProjection): ?>hidden<?php endif; ?>
>
<?php if ($hasProjection): ?>
<section
	id="<?= htmlspecialcharsbx($rootId) ?>"
	class="intranet-marketplace-banner intranet-marketplace-banner--<?= htmlspecialcharsbx($stateModifiers[$state]) ?>"
	data-role="marketplace-banner"
	data-testid="intranet-marketplace-banner"
	data-banner-id="<?= htmlspecialcharsbx($projection['id']) ?>"
	data-source="<?= htmlspecialcharsbx($projection['source']) ?>"
	data-state="<?= htmlspecialcharsbx($state) ?>"
	<?php if ($textColor !== null && $textColor !== ''): ?>
		data-text-color="<?= htmlspecialcharsbx($textColor) ?>"
	<?php endif; ?>
	<?php if ($buttonBackgroundColor !== null && $buttonBackgroundColor !== ''): ?>
		data-button-background-color="<?= htmlspecialcharsbx($buttonBackgroundColor) ?>"
	<?php endif; ?>
	<?php if ($buttonTextColor !== null && $buttonTextColor !== ''): ?>
		data-button-text-color="<?= htmlspecialcharsbx($buttonTextColor) ?>"
	<?php endif; ?>
	aria-labelledby="<?= htmlspecialcharsbx($titleId) ?>"
>
	<div class="intranet-marketplace-banner__content">
		<h2
			id="<?= htmlspecialcharsbx($titleId) ?>"
			class="intranet-marketplace-banner__title"
			data-testid="intranet-marketplace-banner-title"
		>
			<?= htmlspecialcharsbx($projection['title']) ?>
		</h2>
		<p class="intranet-marketplace-banner__description" data-testid="intranet-marketplace-banner-description">
			<?= htmlspecialcharsbx($projection['description']) ?>
		</p>
		<div class="intranet-marketplace-banner__footer">
			<?php if ($actionType !== 'link'): ?>
				<button
					type="button"
					class="ui-btn ui-btn-primary intranet-marketplace-banner__action"
					data-role="marketplace-banner-action"
					data-testid="intranet-marketplace-banner-action"
					data-action="<?= htmlspecialcharsbx($actionType) ?>"
				>
					<?= htmlspecialcharsbx($action['label']) ?>
				</button>
			<?php else: ?>
				<a
					class="ui-btn ui-btn-primary intranet-marketplace-banner__action"
					data-testid="intranet-marketplace-banner-action"
					href="<?= htmlspecialcharsbx($actionUrl) ?>"
				>
					<?= htmlspecialcharsbx($action['label']) ?>
				</a>
			<?php endif; ?>
		</div>
	</div>
	<?php if ($hasRemoteBackground): ?>
		<img
			class="intranet-marketplace-banner__remote-background"
			referrerpolicy="no-referrer"
			src="<?= htmlspecialcharsbx($backgroundImageUrl) ?>"
			width="262"
			height="128"
			alt=""
			aria-hidden="true"
		>
	<?php else: ?>
		<img
			class="intranet-marketplace-banner__illustration"
			src="<?= htmlspecialcharsbx($illustrationUrl) ?>"
			width="192"
			height="120"
			alt=""
			aria-hidden="true"
		>
	<?php endif; ?>
</section>
<?php endif; ?>
</div>
<script>
	BX.ready(function() {
		var root = document.getElementById('<?= \CUtil::JSEscape($containerId) ?>');
		if (root && BX.Intranet && BX.Intranet.MarketplaceBanner)
		{
			new BX.Intranet.MarketplaceBanner(root, {
				refreshRequired: <?= ($arResult['refreshRequired'] ?? false) === true ? 'true' : 'false' ?>,
				illustrationUrl: '<?= \CUtil::JSEscape($illustrationUrl) ?>',
				helpdeskOrigin: '<?= \CUtil::JSEscape($helpdeskOrigin ?? '') ?>',
			}).init();
		}
	});
</script>
<?php
$this->EndViewTarget();
