<? use Bitrix\Main\Localization\Loc;

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true) {
	die();
} ?>
<script id="external-link-setting-popup" type="text/html">
		<div class="disk-external-link-setting-popup">
			<label for="public-link-setting-checkbox-time-limit" class="disk-external-link-setting-popup-label">
				<input type="checkbox" {{#hasDeathTime}} checked="checked" {{/hasDeathTime}} class="disk-external-link-setting-checkbox" data-entity="public-link-setting-checkbox-time-limit" data-testid="disk-public-link-time-limit-checkbox" id="public-link-setting-checkbox-time-limit">
				<span><?= Loc::getMessage('DISK_JS_EL_SETTINGS_LINK_HINT_PROTECT_BY_LIFETIME') ?></span>
			</label>
		</div>
		{{#hasDeathTime}}
		<div class="disk-external-link-setting-popup" data-entity="public-link-setting-time-limit" data-testid="disk-public-link-time-limit-block">
			<span class="disk-external-link-setting-time-limit"><?= Loc::getMessage('DISK_JS_EL_SETTINGS_LINK_VALUE_PROTECT_BY_LIFETIME_2') ?>{{! getFormattedDeathTime}}</span>
		</div>
		{{/hasDeathTime}}
		{{^hasDeathTime}}
		<div class="disk-external-link-setting-popup disk-external-link-setting-popup-flex disk-external-link-setting-popup-disabled"
			 data-entity="public-link-setting-time-limit" data-testid="disk-public-link-time-limit-block">
			<input type="text" class="disk-external-link-setting-popup-input" data-entity="public-link-setting-popup-input" data-testid="disk-public-link-time-limit-value" value="{{defaultValueForTime}}" aria-label="<?= htmlspecialcharsbx(Loc::getMessage('DISK_JS_EL_SETTINGS_LINK_LIFETIME_VALUE')) ?>" disabled>
			<button type="button" class="disk-external-link-setting-popup-dropdown" id="public-link-setting-popup-dropdown" data-entity="public-link-setting-popup-dropdown" data-testid="disk-public-link-time-limit-unit" aria-haspopup="menu" aria-expanded="false" aria-labelledby="public-link-setting-popup-dropdown-label public-link-setting-popup-dropdown" disabled><?= Loc::getMessage('DISK_JS_EL_SETTINGS_LINK_LABEL_MINUTE') ?></button>
			<span class="disk-external-link-setting-popup-hidden-label" id="public-link-setting-popup-dropdown-label" aria-hidden="true"><?= Loc::getMessage('DISK_JS_EL_SETTINGS_LINK_LIFETIME_UNIT') ?></span>
		</div>
		{{/hasDeathTime}}
		<div class="disk-external-link-setting-popup">
			<label for="public-link-setting-checkbox-password" class="disk-external-link-setting-popup-label">
				<input type="checkbox" {{#hasPassword}} checked="checked" {{/hasPassword}} class="disk-external-link-setting-checkbox" data-entity="public-link-setting-checkbox-password" data-testid="disk-public-link-password-checkbox" id="public-link-setting-checkbox-password">
				<span><?= Loc::getMessage('DISK_JS_EL_SETTINGS_LINK_PROTECT_BY_PASSWORD') ?></span>
			</label>
		</div>
		{{^hasPassword}}
		<form onsubmit="return false;" autocomplete="off">
			<div class="disk-external-link-setting-popup disk-external-link-setting-popup-password disk-external-link-setting-popup-disabled"
				 data-entity="public-link-setting-password" data-testid="disk-public-link-password-block">
				<input type="password" class="disk-external-link-setting-popup-input disk-external-link-setting-popup-input-password"
					   data-entity="public-link-setting-popup-input-password" data-testid="disk-public-link-password-value" placeholder="<?= Loc::getMessage('DISK_JS_EL_SETTINGS_LINK_HINT_PROTECT_BY_PASSWORD') ?>" autocomplete="new-password"
					   aria-label="<?= htmlspecialcharsbx(Loc::getMessage('DISK_JS_EL_SETTINGS_LINK_PASSWORD_LABEL')) ?>" disabled>
				<button type="button" class="disk-external-link-setting-popup-password-show" data-entity="public-link-setting-popup-password-show" data-testid="disk-public-link-password-show" aria-label="<?= htmlspecialcharsbx(Loc::getMessage('DISK_JS_EL_SETTINGS_LINK_PASSWORD_SHOW')) ?>" aria-pressed="false" disabled></button>
			</div>
		</form>
		{{/hasPassword}}
		{{#hasPassword}}
		<div class="disk-external-link-setting-popup disk-external-link-setting-popup-password" data-entity="public-link-setting-password" data-testid="disk-public-link-password-block">
			<span class="disk-external-link-setting-password"><?= Loc::getMessage('DISK_JS_EL_SETTINGS_LINK_VALUE_PROTECT_BY_PASSWORD') ?></span>
		</div>
		{{/hasPassword}}
        {{#availableEdit}}
        <div class="disk-external-link-setting-popup">
            <label for="public-link-setting-checkbox-can-edit" class="disk-external-link-setting-popup-label">
                <input type="checkbox" {{#canEditDocument}} checked="checked" {{/canEditDocument}} class="disk-external-link-setting-checkbox" data-entity="public-link-setting-checkbox-can-edit" data-testid="disk-public-link-can-edit-checkbox" id="public-link-setting-checkbox-can-edit">
                <span>{{#isBoard}}<?= Loc::getMessage('DISK_JS_EL_SETTINGS_LINK_CAN_EDIT_DOCUMENT_BOARD') ?>{{/isBoard}}{{^isBoard}}<?= Loc::getMessage('DISK_JS_EL_SETTINGS_LINK_CAN_EDIT_DOCUMENT') ?>{{/isBoard}}</span>
            </label>
        </div>
        {{/availableEdit}}
</script>