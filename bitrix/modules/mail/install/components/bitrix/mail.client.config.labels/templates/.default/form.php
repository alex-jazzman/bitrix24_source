<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

use Bitrix\Main\Localization\Loc;
use Bitrix\Main\UI\Extension;
use Bitrix\Main\Web\Json;
use Bitrix\UI\Toolbar\Facade\Toolbar;

/** @var \CMain $APPLICATION */
/** @var array $arResult */

Extension::load([
	'ui.design-tokens',
	'ui.fonts.opensans',
	'ui.buttons',
	'ui.notification',
	'ui.dialogs.messagebox',
	'ui.system.input',
	'ui.system.menu',
	'ui.switcher',
	'ui.sidepanel-content',
	'mail.label.core',
	'mail.label.form-controls',
]);

\Bitrix\Main\Loader::includeModule('ui');
\CJSCore::init('sidepanel');

Toolbar::deleteFavoriteStar();

$APPLICATION->setAdditionalCSS('/bitrix/components/bitrix/mail.client.config.labels/templates/.default/style.css');
$bodyClass = $APPLICATION->getPageProperty('BodyClass', '');
$APPLICATION->setPageProperty('BodyClass', trim($bodyClass . ' workarea-transparent no-background'));

// The form is served into a slider, and an extension loaded on that path brings its scripts but not
// its phrases: the controls of the rule constructor and of the color palette would draw empty. The
// phrases of those extensions are handed to the page here, next to the markup that needs them.
$labelExtensionMessages = [];
foreach (['mail/label/core', 'mail/label/form-controls'] as $extensionPath)
{
	$languageFile = $_SERVER['DOCUMENT_ROOT']
		. '/bitrix/js/' . $extensionPath . '/lang/' . LANGUAGE_ID . '/config.php';
	if (!file_exists($languageFile))
	{
		continue;
	}

	$MESS = [];
	include $languageFile;
	$labelExtensionMessages += $MESS;
}

$isEdit = !empty($arResult['EDIT_ID']);
$submitText = Loc::getMessage($isEdit ? 'MAIL_LABEL_CONFIG_FORM_SUBMIT_EDIT' : 'MAIL_LABEL_CONFIG_FORM_SUBMIT_CREATE');
$submitTestId = $isEdit ? 'mail-label-config-save-btn' : 'mail-label-config-add-btn';
?>
<script>
	BX.message(<?= \CUtil::PhpToJSObject($labelExtensionMessages) ?>);
</script>

<div class="mail-label-config-form" data-role="mail-label-config-form" data-testid="mail-label-config-form" role="group" aria-labelledby="mail-label-config-form-section-title">
	<h2 class="mail-label-config-form__section-title" id="mail-label-config-form-section-title" data-testid="mail-label-config-section-title"><?= htmlspecialcharsbx(Loc::getMessage('MAIL_LABEL_CONFIG_FORM_SECTION_TITLE')) ?></h2>
	<div class="mail-label-config-form__description"><?= htmlspecialcharsbx(Loc::getMessage('MAIL_LABEL_CONFIG_FORM_DESCRIPTION')) ?></div>
	<div class="mail-label-config-form__body">
		<div class="mail-label-config-form__input" data-role="mail-label-config-form-input"></div>
		<div class="mail-label-config-form__mailbox" data-role="mail-label-config-form-mailbox"></div>
		<div class="mail-label-config-form__color" data-role="mail-label-config-form-color"></div>
		<div class="mail-label-config-form__rules-switch" data-role="mail-label-config-form-rules-switch"></div>
		<div class="mail-label-config-form__rules" data-role="mail-label-config-form-rules" hidden></div>
		<div class="mail-label-config-form__controls">
			<button
				type="button"
				class="ui-btn ui-btn-lg --air --style-filled ui-btn-no-caps"
				data-role="mail-label-config-form-submit"
				data-testid="<?= $submitTestId ?>"
			><?= htmlspecialcharsbx($submitText) ?></button>
			<button
				type="button"
				class="ui-btn ui-btn-lg --air --style-plain-no-accent ui-btn-no-caps"
				data-role="mail-label-config-form-cancel"
				data-testid="mail-label-config-cancel-btn"
			><?= htmlspecialcharsbx(Loc::getMessage('MAIL_LABEL_CONFIG_FORM_CANCEL')) ?></button>
		</div>
	</div>
</div>
<script>
	BX.namespace('BX.Mail.Label.Config.Form');

	BX.Mail.Label.Config.Form = {
		init: function(options)
		{
			this.apiClient = BX.Mail.Label.Core.apiClient;
			this.editId = options.editId || 0;
			this.container = options.container;
			this.input = null;
			this.field = null;
			this.errorElement = null;

			this.isEdit = this.editId > 0;
			this.isSubmitting = false;
			this.isCloseConfirmed = false;
			this.isConfirmPending = false;
			// The slider is remembered here because by the time it finishes closing it is no longer
			// among the open ones, and there would be nothing left to recognize it by.
			this.slider = BX.SidePanel.Instance.getSliderByWindow(window);
			this.mailboxes = Array.isArray(options.mailboxes) ? options.mailboxes : [];
			this.selectedMailboxId = options.mailboxId || 0;
			this.mailboxName = options.mailboxName || '';
			this.mailboxInput = null;
			this.mailboxField = null;
			this.mailboxMenu = null;
			this.colorSelect = null;
			this.ruleList = null;
			this.rulesSwitcher = null;
			this.rulesLocked = false;

			this.submitButton = this.container.querySelector('[data-role="mail-label-config-form-submit"]');
			this.cancelButton = this.container.querySelector('[data-role="mail-label-config-form-cancel"]');
			this.inputContainer = this.container.querySelector('[data-role="mail-label-config-form-input"]');
			this.mailboxContainer = this.container.querySelector('[data-role="mail-label-config-form-mailbox"]');
			this.colorContainer = this.container.querySelector('[data-role="mail-label-config-form-color"]');
			this.rulesContainer = this.container.querySelector('[data-role="mail-label-config-form-rules"]');
			this.rulesSwitchContainer = this.container.querySelector('[data-role="mail-label-config-form-rules-switch"]');

			this.renderInput(options.value || '');
			this.renderMailboxControl();
			this.renderColorControl(options.color || '');
			this.renderRulesSwitch();
			this.renderRuleList();

			BX.Event.bind(this.submitButton, 'click', this.submit.bind(this));
			BX.Event.bind(this.cancelButton, 'click', this.close.bind(this));

			BX.addCustomEvent('SidePanel.Slider:onClose', this.onSliderClose.bind(this));
			BX.addCustomEvent('SidePanel.Slider:onCloseByEsc', this.onSliderClose.bind(this));
			BX.addCustomEvent('SidePanel.Slider:onCloseComplete', this.onSliderCloseComplete.bind(this));

			this.input.focus();
		},

		renderMailboxControl: function()
		{
			if (!this.mailboxContainer)
			{
				return;
			}

			if (this.isEdit)
			{
				this.mailboxInput = new BX.UI.System.Input.Input({
					label: BX.message('MAIL_LABEL_CONFIG_MAILBOX_LABEL'),
					ariaLabel: BX.message('MAIL_LABEL_CONFIG_MAILBOX_LABEL'),
					value: this.mailboxName,
					design: 'disabled',
					readonly: true,
					dataTestId: 'mail-label-config-mailbox',
				});
				BX.Dom.append(this.mailboxInput.render(), this.mailboxContainer);

				return;
			}

			this.mailboxInput = new BX.UI.System.Input.Input({
				label: BX.message('MAIL_LABEL_CONFIG_MAILBOX_LABEL'),
				ariaLabel: BX.message('MAIL_LABEL_CONFIG_MAILBOX_LABEL'),
				value: this.mailboxLabel(this.selectedMailboxId),
				dropdown: true,
				readonly: true,
				dataTestId: 'mail-label-config-mailbox-select',
				onClick: this.openMailboxMenu.bind(this),
			});
			var wrapper = this.mailboxInput.render();
			BX.Dom.append(wrapper, this.mailboxContainer);

			this.mailboxField = wrapper.querySelector('.ui-system-input-value');
			if (this.mailboxField)
			{
				this.mailboxField.setAttribute('aria-haspopup', 'dialog');
				this.mailboxField.setAttribute('aria-expanded', 'false');
				BX.Event.bind(this.mailboxField, 'keydown', this.onMailboxKeydown.bind(this));
			}

			this.mailboxMenu = new BX.UI.System.Menu({
				bindElement: wrapper,
				items: this.buildMailboxMenuItems(),
				focusTrap: { initialFocus: true },
				events: {
					onClose: this.setMailboxExpanded.bind(this, false),
				},
			});
		},

		renderColorControl: function(color)
		{
			if (!this.colorContainer)
			{
				return;
			}

			this.colorSelect = new BX.Mail.Label.FormControls.ColorSelect({
				container: this.colorContainer,
				value: color,
			});
		},

		/**
		 * The rule constructor is the long part of the form, and most labels are put on by hand, so it
		 * stays folded until it is asked for.
		 */
		renderRulesSwitch: function()
		{
			if (!this.rulesSwitchContainer)
			{
				return;
			}

			this.rulesSwitcher = new BX.UI.Switcher({
				useAirDesign: true,
				checked: false,
				handlers: {
					toggled: this.onRulesToggled.bind(this),
				},
			});

			this.rulesHint = BX.Tag.render`
				<div class="mail-label-config-form__rules-switch-hint"></div>
			`;

			BX.Dom.append(
				BX.Tag.render`
					<div class="mail-label-config-form__rules-switch-row">
						<div class="mail-label-config-form__rules-switch-text">
							<div class="mail-label-config-form__rules-switch-title">
								${BX.Text.encode(BX.message('MAIL_LABEL_CONFIG_RULES_SWITCH_TITLE'))}
							</div>
							<div class="mail-label-config-form__rules-switch-description">
								${BX.Text.encode(BX.message('MAIL_LABEL_CONFIG_RULES_SWITCH_DESCRIPTION'))}
							</div>
							${this.rulesHint}
						</div>
						${this.rulesSwitcher.getNode()}
					</div>
				`,
				this.rulesSwitchContainer,
			);
		},

		onRulesToggled: function()
		{
			var isChecked = this.rulesSwitcher.isChecked();

			// Rules already written keep being applied by the server, so the switch cannot claim they
			// are off: turning it off is the same as throwing them away, and that is asked for.
			if (!isChecked && this.ruleList && this.ruleList.hasRules())
			{
				if (this.rulesLocked)
				{
					this.rulesSwitcher.check(true, false);
					this.setRulesHint(BX.message('MAIL_LABEL_CONFIG_RULES_SWITCH_LOCKED'));

					return;
				}

				this.ruleList.resetDraftRules();
			}

			this.setRulesHint('');
			this.setRulesVisible(isChecked);
		},

		setRulesVisible: function(isVisible)
		{
			if (this.rulesContainer)
			{
				this.rulesContainer.hidden = !isVisible;
			}
		},

		setRulesHint: function(message)
		{
			if (this.rulesHint)
			{
				this.rulesHint.textContent = message;
			}
		},

		renderRuleList: function()
		{
			if (!this.rulesContainer)
			{
				return;
			}

			this.ruleList = new BX.Mail.Label.FormControls.RuleList({
				container: this.rulesContainer,
				labelId: this.editId,
				onRulesLoaded: this.onRulesLoaded.bind(this),
			});
		},

		/**
		 * Saved rules keep the switch on until they are deleted from the label.
		 */
		onRulesLoaded: function(hasSavedRules)
		{
			this.rulesLocked = hasSavedRules;
			if (!hasSavedRules || !this.rulesSwitcher)
			{
				return;
			}

			this.rulesSwitcher.check(true, false);
			this.setRulesVisible(true);
		},

		buildMailboxMenuItems: function()
		{
			var items = [this.createMailboxMenuItem(0, BX.message('MAIL_LABEL_CONFIG_MAILBOX_ALL'))];

			this.mailboxes.forEach(function(mailbox)
			{
				items.push(this.createMailboxMenuItem(mailbox.id, mailbox.name));
			}.bind(this));

			return items;
		},

		createMailboxMenuItem: function(mailboxId, title)
		{
			return {
				id: String(mailboxId),
				title: title,
				isSelected: this.selectedMailboxId === mailboxId,
				onClick: this.selectMailbox.bind(this, mailboxId),
			};
		},

		selectMailbox: function(mailboxId)
		{
			this.selectedMailboxId = mailboxId;
			this.mailboxInput.setValue(this.mailboxLabel(mailboxId));
		},

		mailboxLabel: function(mailboxId)
		{
			if (mailboxId === 0)
			{
				return BX.message('MAIL_LABEL_CONFIG_MAILBOX_ALL');
			}

			var match = this.mailboxes.filter(function(mailbox)
			{
				return mailbox.id === mailboxId;
			})[0];

			return match ? match.name : '';
		},

		openMailboxMenu: function()
		{
			if (!this.mailboxMenu)
			{
				return;
			}

			this.mailboxMenu.updateItems(this.buildMailboxMenuItems());
			this.setMailboxExpanded(true);
			this.mailboxMenu.show(this.mailboxInput.render());
		},

		onMailboxKeydown: function(event)
		{
			if (event.key === 'Enter' || event.key === ' ' || event.key === 'ArrowDown')
			{
				event.preventDefault();
				this.openMailboxMenu();
			}
		},

		setMailboxExpanded: function(expanded)
		{
			if (this.mailboxField)
			{
				this.mailboxField.setAttribute('aria-expanded', expanded ? 'true' : 'false');
			}
		},

		renderInput: function(value)
		{
			this.input = new BX.UI.System.Input.Input({
				label: BX.message('MAIL_LABEL_CONFIG_NAME_LABEL'),
				placeholder: BX.message('MAIL_LABEL_CONFIG_NAME_PLACEHOLDER'),
				ariaLabel: BX.message('MAIL_LABEL_CONFIG_NAME_LABEL'),
				value: value,
				dataTestId: 'mail-label-config-add-input',
			});
			BX.Dom.append(this.input.render(), this.inputContainer);

			this.field = this.inputContainer.querySelector('.ui-system-input-value');
			this.errorElement = this.inputContainer.querySelector('.ui-system-input-label.--error');
			if (this.errorElement)
			{
				this.errorElement.id = 'mail-label-config-form-error';
				this.errorElement.setAttribute('role', 'alert');
			}
			if (this.field)
			{
				BX.Event.bind(this.field, 'keydown', this.onFieldKeydown.bind(this));
				BX.Event.bind(this.field, 'input', this.clearError.bind(this));
			}
		},

		onFieldKeydown: function(event)
		{
			if (event.key === 'Enter')
			{
				event.preventDefault();
				this.submit();
			}
			else if (event.key === 'Escape')
			{
				event.preventDefault();
				this.close();
			}
		},

		submit: function()
		{
			if (this.isSubmitting)
			{
				return;
			}

			var name = this.input.getValue().trim();
			if (name === '')
			{
				this.setError(BX.message('MAIL_LABEL_CONFIG_ERROR_EMPTY'));

				return;
			}

			this.clearError();

			// A label being created carries its rules with it, so there is nothing to lose and nothing
			// to ask about. The question belongs to the form of a label that already exists, where a
			// rule is saved by its own button.
			if (!this.editId)
			{
				if (this.ruleList && !this.ruleList.validateDraftRules())
				{
					return;
				}

				this.save(name);

				return;
			}

			this.withRulesConfirmed(
				this.save.bind(this, name),
				BX.message('MAIL_LABEL_CONFIG_UNSAVED_RULES_ON_SAVE'),
				BX.message('MAIL_LABEL_CONFIG_UNSAVED_RULES_SAVE'),
			);
		},

		save: function(name)
		{
			this.setSubmitting(true);

			var color = this.colorSelect ? this.colorSelect.getValue() : '';
			var wantsRules = this.rulesSwitcher ? this.rulesSwitcher.isChecked() : true;
			var rules = (this.ruleList && wantsRules) ? this.ruleList.getDraftRules() : [];
			var request = this.editId
				? this.apiClient.update(this.editId, name, color)
				: this.apiClient.add(name, this.selectedMailboxId, color, rules);

			request.then(this.onSuccess.bind(this), this.onError.bind(this));
		},

		/**
		 * A rule is sent by its own button, and the form takes the constructor away with it, so every
		 * path that closes the form asks first. The question is asked once, before the form acts.
		 */
		withRulesConfirmed: function(proceed, message, confirmCaption)
		{
			if (this.isConfirmPending)
			{
				return;
			}

			if (!this.hasUnsavedRules())
			{
				proceed();

				return;
			}

			this.isConfirmPending = true;

			var messageBox = BX.UI.Dialogs.MessageBox.confirm(
				message,
				BX.message('MAIL_LABEL_CONFIG_UNSAVED_RULES_TITLE'),
				function()
				{
					proceed();

					return true;
				},
				confirmCaption,
				null,
				BX.message('MAIL_LABEL_CONFIG_UNSAVED_RULES_BACK'),
			);

			// The dialog is left by three ways — both of its buttons and its own cross — and only the
			// popup closing is common to all of them, so the form is released there and not in a button
			// callback the cross never reaches.
			messageBox.getPopupWindow().subscribeOnce('onClose', function()
			{
				this.isConfirmPending = false;
			}.bind(this));
		},

		hasUnsavedRules: function()
		{
			return Boolean(this.ruleList) && this.ruleList.hasUnsavedRules();
		},

		/**
		 * The slider has doors of its own — the cross and Escape pressed anywhere in the form — and they
		 * do not go through close(). They are held here until the question is answered.
		 */
		onSliderClose: function(event)
		{
			if (event.getSlider() !== this.slider || this.isCloseConfirmed || !this.hasUnsavedRules())
			{
				return;
			}

			event.denyAction();
			this.withRulesConfirmed(
				this.closeSlider.bind(this),
				BX.message('MAIL_LABEL_CONFIG_UNSAVED_RULES'),
				BX.message('MAIL_LABEL_CONFIG_UNSAVED_RULES_LEAVE'),
			);
		},

		onSliderCloseComplete: function(event)
		{
			if (event.getSlider() !== this.slider)
			{
				return;
			}

			this.destroyControls();
		},

		onSuccess: function(label)
		{
			var labelId = this.editId || (label && label.id) || 0;
			if (this.slider)
			{
				BX.SidePanel.Instance.postMessage(this.slider, 'mail-label-saved', { labelId: labelId });
			}
			this.closeSlider();
		},

		onError: function(response)
		{
			this.setSubmitting(false);

			// An answer about one of the rules names it, and then it belongs to that rule and not to
			// the name field the user has not touched.
			if (this.ruleList && this.ruleList.showServerError(response))
			{
				return;
			}

			this.setError(this.extractError(response));
			this.input.focus();
		},

		setSubmitting: function(isSubmitting)
		{
			this.isSubmitting = isSubmitting;
			BX.Dom.toggleClass(this.submitButton, 'ui-btn-wait', isSubmitting);
			this.submitButton.disabled = isSubmitting;
		},

		setError: function(message)
		{
			this.input.setError(message);

			if (!this.field)
			{
				return;
			}

			this.field.setAttribute('aria-invalid', 'true');

			var describedBy = this.field.getAttribute('aria-describedby') || '';
			if (describedBy.indexOf('mail-label-config-form-error') === -1)
			{
				this.field.setAttribute('aria-describedby', (describedBy + ' mail-label-config-form-error').trim());
			}
		},

		clearError: function()
		{
			if (this.input.getError() === '')
			{
				return;
			}

			this.input.setError('');

			if (!this.field)
			{
				return;
			}

			this.field.removeAttribute('aria-invalid');

			var describedBy = (this.field.getAttribute('aria-describedby') || '')
				.split(' ')
				.filter(function(token)
				{
					return token !== '' && token !== 'mail-label-config-form-error';
				})
				.join(' ');

			if (describedBy === '')
			{
				this.field.removeAttribute('aria-describedby');
			}
			else
			{
				this.field.setAttribute('aria-describedby', describedBy);
			}
		},

		close: function()
		{
			if (this.slider)
			{
				this.slider.close();
			}
		},

		/**
		 * Closes the slider without being asked again: the question has already been answered.
		 */
		closeSlider: function()
		{
			if (!this.slider)
			{
				return;
			}

			this.isCloseConfirmed = true;
			try
			{
				this.slider.close();
			}
			finally
			{
				this.isCloseConfirmed = false;
			}
		},

		/**
		 * The widgets hang their popups outside the containers they were given, so the form that
		 * created them takes them off with itself — once the closing is over, not before it.
		 */
		destroyControls: function()
		{
			if (this.mailboxMenu)
			{
				this.mailboxMenu.destroy();
				this.mailboxMenu = null;
			}

			if (this.colorSelect)
			{
				this.colorSelect.destroy();
				this.colorSelect = null;
			}

			if (this.ruleList)
			{
				this.ruleList.destroy();
				this.ruleList = null;
			}
		},

		extractError: function(response)
		{
			var error = response && response.errors && response.errors[0] && response.errors[0].message;

			return error || BX.message('MAIL_LABEL_CONFIG_ERROR_GENERIC');
		},
	};

	BX.ready(function() {
		<?= 'BX.message(' . \CUtil::PhpToJSObject(Loc::loadLanguageFile(__FILE__)) . ');' ?>

		BX.Mail.Label.Config.Form.init({
			container: document.querySelector('[data-role="mail-label-config-form"]'),
			editId: <?= (int)($arResult['EDIT_ID'] ?? 0) ?>,
			value: <?= \CUtil::PhpToJSObject((string)($arResult['EDIT_NAME'] ?? '')) ?>,
			color: <?= \CUtil::PhpToJSObject((string)($arResult['EDIT_COLOR'] ?? '')) ?>,
			mailboxId: <?= (int)($arResult['EDIT_MAILBOX_ID'] ?? 0) ?>,
			mailboxName: <?= \CUtil::PhpToJSObject((string)($arResult['EDIT_MAILBOX_NAME'] ?? '')) ?>,
			mailboxes: <?= Json::encode($arResult['MAILBOXES'] ?? []) ?>,
		});
	});
</script>
