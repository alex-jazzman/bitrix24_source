/* eslint-disable */

BX.namespace("BX.Crm");

/**
 * The scope of the availability setting of a system field: every pipeline of the entity type, or the one
 * of the open card. There is no list of pipelines in the form - the pipeline comes from the context of the
 * card - so the choice is of two values, drawn as two radio buttons of ui.forms under the switch of the item.
 */
if (typeof BX.Crm.EntityFieldCategoryScopeConfigurator === "undefined")
{
	BX.Crm.EntityFieldCategoryScopeConfigurator = function()
	{
		this._id = "";
		this._settings = null;

		this._categoryId = null;
		this._categoryTitle = "";
		this._hasOtherCategoryExceptions = false;

		this._initialLevel = BX.Crm.EntityFieldCategoryScopeConfigurator.levelAll;
		this._level = BX.Crm.EntityFieldCategoryScopeConfigurator.levelAll;

		this._radios = [];

		this._isEnabled = false;
		this._isChanged = false;
	};

	BX.Crm.EntityFieldCategoryScopeConfigurator.levelAll = "all";
	BX.Crm.EntityFieldCategoryScopeConfigurator.levelCategory = "category";

	/**
	 * The id of a pipeline as a number, or null where there is no pipeline at all.
	 *
	 * Everything the setting decides by the pipeline - the choice itself, the level it saves and the write of
	 * the setting - asks for a number, while the descriptor of a field carries whatever the serialiser of
	 * the page made of it. Any integer from 0 up is a pipeline - 0 is the default one of deals, contacts
	 * and companies. Anything else is null and never NaN or a negative number: those would pass a check for
	 * a number and address a pipeline nobody has.
	 */
	BX.Crm.EntityFieldCategoryScopeConfigurator.toCategoryId = function(value)
	{
		if (BX.type.isNumber(value))
		{
			return Number.isInteger(value) && value >= 0 ? value : null;
		}

		if (!BX.type.isNotEmptyString(value))
		{
			return null;
		}

		var parsed = parseInt(value, 10);

		return !isNaN(parsed) && parsed >= 0 ? parsed : null;
	};

	// the phrases of the extension, and an empty text where one of them has not arrived: BX.message answers
	// a key it does not know with an empty string, and the choice is the part that goes away because of it
	BX.Crm.EntityFieldCategoryScopeConfigurator.getMessage = function(name)
	{
		var message = BX.message(name);

		return BX.type.isNotEmptyString(message) ? message : "";
	};

	BX.Crm.EntityFieldCategoryScopeConfigurator.prototype =
	{
		initialize: function(id, settings)
		{
			this._id = BX.type.isNotEmptyString(id) ? id : BX.util.getRandomString(4);
			this._settings = settings ? settings : {};

			var scope = BX.prop.getObject(this._settings, "scope", {});
			var levelCategory = BX.Crm.EntityFieldCategoryScopeConfigurator.levelCategory;

			// The descriptor of a field reaches the page through CUtil::PhpToJSObject, and that serialiser
			// writes every number as a text: a pipeline arrives as "1" and not as 1. Taking the type
			// literally is what takes the choice away, so the id is brought back to a number here - the one
			// place it enters the configurator from.
			this._categoryId = BX.Crm.EntityFieldCategoryScopeConfigurator.toCategoryId(
				BX.prop.get(scope, "categoryId", null)
			);
			this._categoryTitle = BX.prop.getString(scope, "categoryTitle", "");
			this._hasOtherCategoryExceptions = BX.prop.getBoolean(scope, "hasOtherCategoryExceptions", false);

			this._initialLevel = BX.prop.getString(scope, "level", "") === levelCategory
				? levelCategory
				: BX.Crm.EntityFieldCategoryScopeConfigurator.levelAll;
			this._level = this._initialLevel;
		},
		getId: function()
		{
			return this._id;
		},
		getCategoryId: function()
		{
			return this._categoryId;
		},
		/**
		 * An entity type without pipelines has no choice at all, and neither has a value whose phrase has not
		 * arrived: the item keeps working without the control instead of being taken down.
		 */
		isApplicable: function()
		{
			return BX.type.isNumber(this._categoryId) && this.hasCaptions();
		},
		hasCaptions: function()
		{
			return (
				this.getCaption(BX.Crm.EntityFieldCategoryScopeConfigurator.levelAll) !== ""
				&& this.getCaption(BX.Crm.EntityFieldCategoryScopeConfigurator.levelCategory) !== ""
			);
		},
		/**
		 * The value of the pipeline names the pipeline of the card, so that "only this one" says which one it
		 * is; a pipeline without a name, or a phrase with the name that has not arrived, falls back to the
		 * plain "this pipeline".
		 */
		getCaption: function(level)
		{
			var getMessage = BX.Crm.EntityFieldCategoryScopeConfigurator.getMessage;

			if (level !== BX.Crm.EntityFieldCategoryScopeConfigurator.levelCategory)
			{
				return getMessage("CRM_AVAILABILITY_SCOPE_ALL");
			}

			var named = getMessage("CRM_AVAILABILITY_SCOPE_CATEGORY_NAMED");
			if (this._categoryTitle !== "" && named !== "")
			{
				return named.replace("#CATEGORY#", function() {
					return this._categoryTitle;
				}.bind(this));
			}

			return getMessage("CRM_AVAILABILITY_SCOPE_CATEGORY");
		},
		/**
		 * A missing phrase takes the control away, not the choice the administrator has already made: the
		 * level saved for the field stays as it is. Every pipeline is the answer only where there is no
		 * pipeline to narrow the setting to.
		 */
		getLevel: function()
		{
			return BX.type.isNumber(this._categoryId)
				? this._level
				: BX.Crm.EntityFieldCategoryScopeConfigurator.levelAll;
		},
		isChanged: function()
		{
			return this._isChanged;
		},
		isEnabled: function()
		{
			return this._isEnabled;
		},
		setEnabled: function(enabled)
		{
			this._isEnabled = !!enabled;
		},
		adjust: function()
		{
			for (var i = 0, length = this._radios.length; i < length; i++)
			{
				var radio = this._radios[i];

				radio.checked = (radio.value === this._level);
				radio.disabled = !this._isEnabled;

				if (this._isEnabled)
				{
					BX.removeClass(radio.parentNode, "ui-ctl-disabled");
				}
				else
				{
					BX.addClass(radio.parentNode, "ui-ctl-disabled");
				}
			}
		},
		prepareLayout: function()
		{
			var levels = BX.Crm.EntityFieldCategoryScopeConfigurator;

			this._radios = [];

			var wrapper = BX.create("div",
				{
					props: { className: "crm-entity-new-field-availability-scope" },
					children:
						[
							this.createItem(levels.levelAll),
							this.createItem(levels.levelCategory)
						]
				}
			);

			this.adjust();

			return [ wrapper ];
		},
		createItem: function(level)
		{
			var radio = BX.create("input",
				{
					props:
						{
							className: "ui-ctl-element",
							type: "radio",
							name: "crm-field-availability-scope-" + this._id,
							value: level
						},
					events: { change: BX.delegate(this.onItemChange, this) }
				}
			);

			this._radios.push(radio);

			return BX.create("label",
				{
					props: { className: "ui-ctl ui-ctl-radio ui-ctl-xs" },
					attrs: { "data-testid": "crm-field-availability-scope-" + level },
					children:
						[
							radio,
							BX.create("span",
								{
									props: { className: "ui-ctl-label-text" },
									text: this.getCaption(level)
								}
							)
						]
				}
			);
		},
		onItemChange: function(e)
		{
			var target = BX.getEventTarget(e);
			var level = target ? target.value : "";

			if (level === "" || level === this._level)
			{
				return;
			}

			if (this.needsExceptionsConfirmation(level))
			{
				this.confirmLevel(level);

				return;
			}

			this.applyLevel(level);
		},
		/**
		 * The rules of the other pipelines go on working after the setting is narrowed down to this one, and an
		 * administrator has to be told so before it happens rather than after.
		 */
		needsExceptionsConfirmation: function(level)
		{
			var text = BX.Crm.EntityFieldCategoryScopeConfigurator
				.getMessage("CRM_AVAILABILITY_SCOPE_EXCEPTIONS_TEXT");

			return (
				level === BX.Crm.EntityFieldCategoryScopeConfigurator.levelCategory
				&& this._initialLevel === BX.Crm.EntityFieldCategoryScopeConfigurator.levelAll
				&& this._hasOtherCategoryExceptions
				&& text !== ""
			);
		},
		confirmLevel: function(level)
		{
			var getMessage = BX.Crm.EntityFieldCategoryScopeConfigurator.getMessage;
			var self = this;

			BX.UI.Dialogs.MessageBox.confirm(
				getMessage("CRM_AVAILABILITY_SCOPE_EXCEPTIONS_TEXT"),
				getMessage("CRM_AVAILABILITY_SCOPE_EXCEPTIONS_TITLE"),
				function(messageBox) {
					messageBox.close();
					self.applyLevel(level);
				},
				null,
				function(messageBox) {
					messageBox.close();
					self.adjust();
				}
			);
		},
		/**
		 * The owner of the configurator is told about a level that was really chosen, and a choice cancelled in
		 * the confirmation tells nothing: the form shows what depends on the level, and it has to follow it.
		 */
		applyLevel: function(level)
		{
			this._level = level;
			this._isChanged = true;

			this.adjust();

			var onLevelChange = BX.prop.getFunction(this._settings, "onLevelChange", null);
			if (onLevelChange)
			{
				onLevelChange(level);
			}
		}
	};

	BX.Crm.EntityFieldCategoryScopeConfigurator.create = function(id, settings)
	{
		var self = new BX.Crm.EntityFieldCategoryScopeConfigurator();
		self.initialize(id, settings);

		return self;
	}
}
