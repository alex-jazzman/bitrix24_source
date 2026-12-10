<? use Bitrix\Main\Localization\Loc;

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true) {
	die();
} ?>
<script id="external-link-setting-input" type="text/html">
	<div class="disk-public-link" data-testid="disk-public-link">

		<div class="disk-public-link-block {{#link}}disk-public-link-block-show{{/link}} {{^link}}disk-public-link-block-hide{{/link}}" id="disk-detail-sidebar-public-link-block" data-entity="external-link-block">
			<div class="disk-public-link-block-wrapper" id="disk-detail-sidebar-public-link-block-wrapper" data-entity="external-link-block-wrapper">
				<div class="disk-public-link-copy disk-public-link-copy-center">
					<div class="disk-switcher disk-switcher-flex">
						<button type="button" role="switch" aria-checked="{{#link}}true{{/link}}{{^link}}false{{/link}}" aria-label="<?= htmlspecialcharsbx(Loc::getMessage('DISK_JS_EL_INPUT_EXTERNAL_LINK')) ?>" class="disk-switcher {{#link}}js-disk-switcher-on{{/link}} {{^link}}js-disk-switcher-off{{/link}} {{#link}}js-disk-switcher-on{{/link}} {{#firstRender}} {{#link}}disk-switcher-on{{/link}} {{^link}}disk-switcher-off{{/link}} {{/firstRender}} {{^firstRender}} {{#link}}disk-switcher-animate-to-on{{/link}} {{^link}}disk-switcher-animate-to-off{{/link}} {{/firstRender}}" data-entity="external-link-switcher" data-testid="disk-public-link-switcher">
							<span class="disk-switcher-label" id="bx-disk-sidebar-shared-outlink-label" aria-hidden="true">{{#link}}<?= Loc::getMessage('DISK_JS_EL_INPUT_EXT_LINK_ON') ?>{{/link}}{{^link}}<?= Loc::getMessage('DISK_JS_EL_INPUT_EXT_LINK_OFF') ?>{{/link}}</span>
							<span class="disk-switcher-point"></span>
						</button>
					</div>
					<button type="button" class="disk-public-link-input-copy" data-entity="copy-btn" data-testid="disk-public-link-copy-btn" aria-label="<?= htmlspecialcharsbx(Loc::getMessage('DISK_JS_EL_INPUT_COPY_LINK')) ?>" {{^link}}disabled{{/link}}></button>
					<input class="disk-public-link-input" id="bx-disk-sidebar-shared-outlink-input" value="{{link}}" type="text" data-entity="external-link-input" data-testid="disk-public-link-field" readonly="readonly" aria-label="<?= htmlspecialcharsbx(Loc::getMessage('DISK_JS_EL_INPUT_LINK_ADDRESS')) ?>" {{^link}}disabled{{/link}}>
					<button type="button" class="disk-public-link-config" id="disk-detail-sidebar-public-link-config" data-entity="public-link-config" data-testid="disk-public-link-settings-btn" aria-label="<?= htmlspecialcharsbx(Loc::getMessage('DISK_JS_EL_INPUT_SETTINGS')) ?>" aria-expanded="false" aria-controls="disk-public-link-config-place" {{^link}}disabled{{/link}}></button>
				</div>
				{{&placeholderDescription}}
				<div class="disk-public-link-config-place" id="disk-public-link-config-place" data-entity="external-link-config-place" data-testid="disk-public-link-settings-place"></div>
			</div>
		</div>

	</div>

</script>
