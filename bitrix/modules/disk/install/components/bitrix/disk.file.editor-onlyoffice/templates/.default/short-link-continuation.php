<?php

/** @var array $arResult */
/** @var CBitrixComponentTemplate $this */

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

$continuation = $arResult['SHORT_LINK_CONTINUATION'] ?? null;
if (!is_array($continuation))
{
	return;
}

$formId = 'short-link-continuation-' . $this->randString();
?>

<form data-id="<?= htmlspecialcharsbx($formId) ?>" method="post"
	action="<?= htmlspecialcharsbx((string)$continuation['url']) ?>">
	<?php foreach ($continuation['fields'] as $field => $value): ?>
		<input type="hidden" name="<?= htmlspecialcharsbx((string)$field) ?>"
			value="<?= htmlspecialcharsbx((string)$value) ?>">
	<?php endforeach; ?>
</form>

<script>
	document.querySelector('[data-id="<?= htmlspecialcharsbx($formId) ?>"]').submit();
</script>
