(function() {

	"use strict";

	/**
	 * @namespace BX.Disk.Model.ExternalLink
	 */
	BX.namespace("BX.Disk.Model.ExternalLink");

	var FOCUSABLE_SELECTOR = 'input, select, textarea, button, a[href], [tabindex]:not([tabindex="-1"])';

	/**
	 *
	 * @param {object} parameters
	 * @extends {BX.Disk.Model.Item}
	 * @constructor
	 */
	BX.Disk.Model.ExternalLink.Input = function(parameters)
	{
		BX.Disk.Model.Item.apply(this, arguments);

		this.templateId = this.templateId || 'external-link-setting-input';

		this.externalLinkSettings = parameters.models.externalLinkSettings;
		this.externalLinkDescription = parameters.models.externalLinkDescription;
	};

	BX.Disk.Model.ExternalLink.Input.prototype =
	{
		__proto__: BX.Disk.Model.Item.prototype,
		constructor: BX.Disk.Model.ExternalLink.Input,

		getDefaultStateValues: function ()
		{
			return {
				placeholderDescription: this.placeholderDescription.bind(this),
				firstRender: this.getRenderCount() === 0
			};
		},

		renderSubItems: function ()
		{
			this.externalLinkDescription.render();
			var placeholder = this.getEntity(this.getContainer(), 'external-link-placeholderDescription');
			placeholder.parentNode.replaceChild(this.externalLinkDescription.getContainer(), placeholder);
		},

		bindEvents: function ()
		{
			var config = this.getEntity(this.getContainer(), 'public-link-config');
			var copyButton = this.getEntity(this.getContainer(), 'copy-btn');
			var input = this.getEntity(this.getContainer(), 'external-link-input');
			var switcher = this.getEntity(this.getContainer(), 'external-link-switcher');

			BX.bind(config, 'click', this.handleConfigButton.bind(this));
			BX.bind(copyButton, 'click', this.handleCopyLink.bind(this));
			BX.bind(input, 'click', this.handleClickInput);
			BX.bind(switcher, 'click', this.handleSwitcher.bind(this));
		},

		handleSwitcher: function(e)
		{
			var switcher = e.currentTarget;
			var block = this.getEntity(this.getContainer(), 'external-link-block');
			if (switcher.getAttribute('aria-checked') === 'true')
			{
				// the switch goes off at once, and a refusal (a reader without the right to manage the
				// link reaches this window too) brings it back: the link is still alive then
				var restore = function(response) {
					if (switcher.getAttribute('aria-checked') === 'false')
					{
						this.toggleOnOff(switcher, block);
					}

					this.notifyError(response);
				}.bind(this);

				BX.ajax.runAction('disk.api.commonActions.disableExternalLink', {
					data: {
						objectId: this.data.objectId
					}
				}).then(function(response) {
					if (!response || response.status !== 'success')
					{
						restore(response);
					}
				}, restore);

				this.toggleOnOff(switcher, block);
			}
			else
			{
				BX.ajax.runAction('disk.api.commonActions.generateExternalLink', {
					data: {
						objectId: this.data.objectId
					}
				}).then(function (response) {
					if (!response || response.status !== 'success')
					{
						this.notifyError(response);

						return;
					}

					this.setState(response.data.externalLink);
					this.render();
					this.adjustHeight();

					// the render has just replaced the node the click came from: the focus would
					// otherwise fall to the body in the middle of the window
					var renderedSwitcher = this.getEntity(this.getContainer(), 'external-link-switcher');
					if (renderedSwitcher)
					{
						renderedSwitcher.focus();
					}

				}.bind(this), this.notifyError.bind(this));
			}
		},

		notifyError: function(response)
		{
			var message = response && response.errors && response.errors[0] && response.errors[0].message;
			if (message)
			{
				BX.UI.Notification.Center.notify({
					content: BX.util.htmlspecialchars(message),
					autoHideDelay: 5000,
				});
			}
		},

		toggleOnOff: function(switcher, block)
		{
			switcher.classList.toggle('js-disk-switcher-on');
			switcher.classList.toggle('js-disk-switcher-off');

			switcher.classList.remove('disk-switcher-on');
			switcher.classList.remove('disk-switcher-off');

			var isOn = switcher.classList.contains('js-disk-switcher-on');
			if (isOn)
			{
				switcher.classList.toggle('disk-switcher-animate-to-on');
			}
			else
			{
				switcher.classList.toggle('disk-switcher-animate-to-off');
			}

			switcher.setAttribute('aria-checked', isOn ? 'true' : 'false');
			this.toggleLinkControls(isOn);

			// `disk-detail-sidebar-public-link-block-*` belonged to the sidebar of the file card,
			// whose js-template is gone: here the pair only drove adjustHeight into collapsing the
			// whole block, switcher included, and left the focus on an invisible control
			block.classList.toggle('disk-public-link-block-hide');

			setTimeout(function () {
				this.adjustHeight();
			}.bind(this), 0);
		},

		/**
		 * The link is gone while the switcher stays: everything that works on the link follows it
		 * out of the tab order instead of being dimmed by a class alone.
		 */
		toggleLinkControls: function(isOn)
		{
			var container = this.getContainer();
			['copy-btn', 'external-link-input', 'public-link-config'].forEach(function(entity) {
				var control = this.getEntity(container, entity);
				if (control)
				{
					control.disabled = !isOn;
				}
			}, this);

			if (!isOn)
			{
				this.collapseSettings();
			}
		},

		/**
		 * The panel of the settings belongs to a link that is on: left unfolded it would keep its
		 * fields in the tab order behind a gear that is already switched off and still tells a
		 * screen reader it is expanded. The container of the panel survives the removal, so the
		 * gear unfolds it again once the link is back.
		 *
		 * The pending values leave with the panel: unfolding it again draws the fields from the saved
		 * state, so what a later save would send is no longer anywhere on the screen.
		 */
		collapseSettings: function()
		{
			this.externalLinkSettings.hidePassword();
			this.externalLinkSettings.initNewState();

			var panel = this.externalLinkSettings.getContainer();
			if (panel && panel.parentNode)
			{
				BX.remove(panel);
			}

			var configButton = this.getEntity(this.getContainer(), 'public-link-config');
			if (configButton)
			{
				configButton.setAttribute('aria-expanded', 'false');
			}
		},

		handleClickInput: function()
		{
			BX.focus(this);
			this.setSelectionRange(0, this.value.length);
		},

		handleCopyLink: function (event)
		{
			var copyInput = this.getEntity(this.getContainer(), 'external-link-input');
			if (!copyInput)
			{
				return;
			}

			copyInput.select();
			document.execCommand('copy');

			var message = BX.message('DISK_JS_EL_INPUT_LINK_COPIED');
			// the balloon below says the same, and it says it to the eye only
			BX.UI?.Accessibility?.LiveAnnouncer?.announce(message);

			if (!this.popupOuterLink)
			{
				this.showCopyLinkPopup(copyInput, message);
			}
		},

		showCopyLinkPopup: function(node, message)
		{
			this.popupOuterLink = new BX.PopupWindow('disk-popup-copy-link', node, {
				className: 'disk-popup-copy-link',
				bindPosition: {
					position: 'top'
				},
				offsetLeft: -10,
				darkMode: true,
				angle: true,
				content: message
			});

			this.popupOuterLink.show();

			setTimeout(function() {
				BX.addClass(BX(this.popupOuterLink.uniquePopupId), 'disk-popup-copy-link-hide');
			}.bind(this), 2000);

			setTimeout(function() {
				this.popupOuterLink.destroy();
				this.popupOuterLink = null;
			}.bind(this), 2200)
		},

		handleConfigButton: function(event)
		{
			if (this.state.canEditSettings === false)
			{
				BX.UI.Notification.Center.notify({
					content: BX.message('DISK_JS_EL_INPUT_SETTINGS_EDIT_DENIED'),
					autoHideDelay: 5000,
				});

				return;
			}

			// an unfolded panel is announced as such, and the button is the only way back out of it
			var configButton = this.getEntity(this.getContainer(), 'public-link-config');
			if (configButton && configButton.getAttribute('aria-expanded') === 'true')
			{
				this.collapseSettings();

				return;
			}

			var configPlace = this.getEntity(this.getContainer(), 'external-link-config-place');

			this.externalLinkSettings.render();

			if (configPlace)
			{
				configPlace.appendChild(this.externalLinkSettings.getContainer());
				var block = this.getEntity(this.getContainer(), 'external-link-block');
				block.style.height = '';

				if (configButton)
				{
					configButton.setAttribute('aria-expanded', 'true');
				}

				this.focusSettingsPanel(configPlace);
			}
			else
			{
				var zIndex = null;
				if (BX.getClass('BX.SidePanel.Instance') && BX.SidePanel.Instance.isOpen())
				{
					zIndex = BX.SidePanel.Instance.getTopSlider().getZindex();
				}

				var paramMenu = new BX.PopupWindow(
					'disk-detail-public-link-settings-popup',
					BX.getEventTarget(event),
					{
						className: 'disk-detail-public-link-settings-popup',
						closeByEsc: true,
						offsetTop: -6,
						offsetLeft: 17,
						zIndex: zIndex,
						overlay: {
							backgroundColor: 'rgba(0,0,0,0)'
						},
						autoHide: true,
						angle: true,
						events: {
							onPopupClose: function() {
								this.externalLinkSettings.save(function(state, model) {
									this.setState(state);
								}.bind(this));

								paramMenu.destroy();
							}.bind(this)
						},
						content: this.externalLinkSettings.getContainer()
					}
				);

				paramMenu.show();
			}

			BX.onCustomEvent("Disk.ExternalLink.Input:onShowConfig", []);
		},

		/**
		 * Puts the focus on the first control the unfolded panel offers.
		 *
		 * The entry point is looked for and not named: the halves of the panel replace each other
		 * with the state of the link, and a control named here would sooner or later be the one
		 * rendered as plain text.
		 */
		focusSettingsPanel: function (configPlace)
		{
			var controls = configPlace.querySelectorAll(FOCUSABLE_SELECTOR);
			for (var i = 0; i < controls.length; i++)
			{
				// offsetParent is the check itself: the half of the panel the state hides is out of
				// the layout rather than disabled, and an element out of it takes no focus
				if (!controls[i].disabled && controls[i].offsetParent !== null)
				{
					controls[i].focus();

					return;
				}
			}
		},

		adjustHeight: function ()
		{
			var block = this.getEntity(this.getContainer(), 'external-link-block');
			if (
				block.classList.contains('disk-detail-sidebar-public-link-block-show') ||
				block.classList.contains('disk-detail-properties-public-link-block-show') ||
				block.classList.contains('disk-public-link-block-show')
			)
			{
				var blockWrapper = this.getEntity(this.getContainer(), 'external-link-block-wrapper');
				block.style.height = blockWrapper.offsetHeight + 'px';
				block.style.opacity = '1';
			}
			else
			{
				block.style.opacity = '0';
				block.style.height = '0';
			}

			if (block.classList.contains('disk-detail-sidebar-public-link-block-hide'))
			{
				block.style.opacity = '0';
				block.style.height = '0';
			}
		},

		placeholderDescription: function ()
		{
			return '<span data-entity="external-link-placeholderDescription"></span>';
		}
	};

})();
