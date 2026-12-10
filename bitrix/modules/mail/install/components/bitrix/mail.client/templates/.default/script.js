;(function() {

	if (window.BXMailMessageController)
		return;

	var BXMailMessageController = {};

	BXMailMessageController.init = function (options)
	{
		if (this.__inited)
			return;

		this.options = options;
		this.__scrollable = this.options.scrollable || null;

		this.__dummyNode = document.createElement('DIV');

		if ('edit' != this.options.type)
		{
			if (this.options.pageSize < 1 || this.options.pageSize > 100)
				this.options.pageSize = 5;

			this.__log = {'a': 0, 'b': 0};

			var details = BX('mail-msg-view-details-'+this.options.messageId);

			var moreA = BX.findChildByClassName(details.parentNode, 'mail-msg-view-log-more-a', true);
			BX.bind(moreA, 'click', this.handleLogClick.bind(this, 'a'));

			var moreB = BX.findChildByClassName(details.parentNode, 'mail-msg-view-log-more-b', true);
			BX.bind(moreB, 'click', this.handleLogClick.bind(this, 'b'));

			var items = BX.findChildrenByClassName(details.parentNode, 'mail-msg-view-log-item', true);
			for (var i in items)
			{
				var log = items[i].getAttribute('data-log').toLowerCase();
				if (typeof this.__log[log] != 'undefined')
					this.__log[log]++;

				BX.bind(items[i], 'click', this.handleLogItemClick.bind(this, items[i].getAttribute('data-id')));
			}

			BX.Event.EventEmitter.subscribe(
				'BXMailMessageActions:CRM_ACTIVITY',
				function (event)
				{
					BX.show(
						BX.findChildByClassName(
							BX('mail-msg-view-details-' + event.getData().messageId),
							'js-msg-view-control-skip',
							true
						)
					);
				}
			);

			BX.Event.EventEmitter.subscribe(
				'BXMailMessageActions:CRM_EXCLUDE',
				function (event)
				{
					BX.hide(
						BX.findChildByClassName(
							BX('mail-msg-view-details-' + event.getData().messageId),
							'js-msg-view-control-skip',
							true
						)
					);
				}
			);
		}

		this.__inited = true;
	};

	BXMailMessageController.initScrollable = function()
	{
		if (!this.__scrollable)
		{
			if (document.scrollingElement)
				this.__scrollable = document.scrollingElement;
		}

		if (!this.__scrollable)
		{
			if (document.documentElement.scrollTop > 0 || document.documentElement.scrollLeft > 0)
				this.__scrollable = document.documentElement;
			else if (document.body.scrollTop > 0 || document.body.scrollLeft > 0)
				this.__scrollable = document.body;
		}

		if (!this.__scrollable)
		{
			window.scrollBy(1, 1);

			if (document.documentElement.scrollTop > 0 || document.documentElement.scrollLeft > 0)
				this.__scrollable = document.documentElement;
			else if (document.body.scrollTop > 0 || document.body.scrollLeft > 0)
				this.__scrollable = document.body;

			window.scrollBy(-1, -1);
		}

		return this.__scrollable;
	}

	BXMailMessageController.scrollWrapper = function (pos)
	{
		var ctrl = this;

		if (!this.initScrollable())
			return;

		if (this.__scrollable.__animation)
		{
			clearInterval(this.__scrollable.__animation);
			this.__scrollable.__animation = null;
		}

		var start = this.__scrollable.scrollTop;
		var delta = pos - start;
		var step = 0;
		this.__scrollable.__animation = setInterval(function()
		{
			step++;
			ctrl.__scrollable.scrollTop = start + delta * step/8;

			if (step >= 8)
			{
				clearInterval(ctrl.__scrollable.__animation);
				ctrl.__scrollable.__animation = null;
			}
		}, 20);
	};

	BXMailMessageController.scrollTo = function (node1, node2)
	{
		if (!this.initScrollable())
			return;

		var pos0 = BX.pos(this.__scrollable);

		pos0.top    += this.__scrollable.scrollTop;
		pos0.bottom += this.__scrollable.scrollTop;

		var pos1 = BX.pos(node1);
		var pos2 = typeof node2 == 'undefined' || node2 === node1 ? pos1 : BX.pos(node2);

		if (pos1.top < pos0.top)
		{
			this.scrollWrapper(this.__scrollable.scrollTop - (pos0.top - pos1.top));
		}
		else if (pos2.bottom > pos0.bottom)
		{
			this.scrollWrapper(Math.min(
				this.__scrollable.scrollTop - (pos0.top - pos1.top),
				this.__scrollable.scrollTop + (pos2.bottom - pos0.bottom)
			));
		}
	};

	BXMailMessageController.handleLogClick = function (log, event)
	{
		BX.PreventDefault(event);

		var button = BX.findChildByClassName(
			BX('mail-msg-view-details-'+this.options.messageId).parentNode,
			'mail-msg-view-log-more-'+log,
			true
		);
		this.loadLog(log, button);
	};

	BXMailMessageController.registerLogItem = function (item, log)
	{
		this.__log[log]++;

		BX.addClass(item, 'mail-msg-show-animation-rev');
		BX.bind(item, 'click', this.handleLogItemClick.bind(this, item.getAttribute('data-id')));
	};

	BXMailMessageController.loadLog = function (log, button)
	{
		var ctrl = this;

		var separator = button.parentNode;

		if (this['__loadingLog'+log])
			return;

		this['__loadingLog'+log] = true;

		var data = {
			sessid: BX.bitrix_sessid(),
			action: 'log',
			id: this.options.messageId,
			log: log + this.__log[log],
			size: this.options.pageSize
		};

		if (this.options.mail_uf_message_token)
		{
			data.mail_uf_message_token = this.options.mail_uf_message_token;
		}

		BX.ajax({
			method: 'POST',
			url: BX.util.add_url_param(this.options.ajaxUrl, {'action': 'log'}),
			data: data,
			dataType: 'json',
			onsuccess: function(json)
			{
				ctrl['__loadingLog'+log] = false;

				if (json.status == 'success')
				{
					ctrl.__dummyNode.innerHTML = json.data.html;

					var threadAdapter = ctrl.options.threadAdapter;
					if (threadAdapter && typeof threadAdapter.insertLog === 'function')
					{
						threadAdapter.insertLog({
							log: log,
							separator: separator,
							responseContainer: ctrl.__dummyNode,
							registerItem: ctrl.registerLogItem.bind(ctrl)
						});
					}
					else
					{
						var marker = log == 'a' ? BX.findNextSibling(separator, {'tag': 'div'}) : separator;
						while (ctrl.__dummyNode.childNodes.length > 0)
						{
							var item = separator.parentNode.insertBefore(ctrl.__dummyNode.childNodes[0], marker);
							if (item.nodeType == 1 && BX.hasClass(item, 'mail-msg-view-log-item'))
							{
								ctrl.registerLogItem(item, log);
							}
						}
					}

					if (json.data.count < ctrl.options.pageSize)
						separator.style.display = 'none';

					var shouldScroll = threadAdapter && typeof threadAdapter.shouldScrollAfterInsert === 'function'
						? threadAdapter.shouldScrollAfterInsert(log)
						: log == 'b';
					if (shouldScroll)
					{
						if (ctrl.initScrollable())
						{
							ctrl.scrollWrapper(ctrl.__scrollable.scrollHeight);
						}
					}

					ctrl.__dummyNode.innerHTML = '';
				}
			},
			onfailure: function()
			{
				ctrl['__loadingLog'+log] = false;
			}
		});
	};

	BXMailMessageController.handleLogItemClick = function (messageId, event)
	{
		event = event || window.event;
		if (event.target && event.target.tagName && event.target.tagName.toUpperCase() == 'A')
			return;

		if (window.getSelection)
		{
			if (window.getSelection().toString().trim() != '')
				return;
		}
		else if (document.selection)
		{
			if (document.selection.createRange().htmlText.trim() != '')
				return;
		}

		BX.PreventDefault(event);

		this.toggleLogItem(messageId);
	};

	BXMailMessageController.toggleLogItem = function (messageId)
	{
		var ctrl = this;

		var wrapper = BX('mail-msg-view-details-'+this.options.messageId).parentNode;

		var logItem = BX.findChildByClassName(wrapper, 'mail-msg-view-logitem-'+messageId, false);
		var details = BX.findChildByClassName(wrapper, 'mail-msg-view-details-'+messageId, false);

		var opened  = BX.hasClass(logItem, 'mail-msg-view-item-open');

		BX.removeClass(logItem, 'mail-msg-show-animation-rev');
		BX.toggleClass(logItem, 'mail-msg-view-item-open');
		logItem.setAttribute('aria-expanded', opened ? 'false' : 'true');

		var collapseBtn = BX.findChildByClassName(details, 'mail-msg-view-collapse-btn', true);
		collapseBtn?.setAttribute('aria-expanded', opened ? 'false' : 'true');

		if (opened)
		{
			details.style.display = 'none';

			BX.addClass(logItem, 'mail-msg-show-animation-rev');
			logItem.style.display = '';
		}
		else
		{
			BX.removeClass(details, 'mail-msg-show-animation-rev');
			BX.addClass(details, 'mail-msg-show-animation');
			details.style.display = '';

			if (details.getAttribute('data-empty'))
			{
				var threadAdapter = this.options.threadAdapter;
				if (threadAdapter && typeof threadAdapter.startItemLoading === 'function')
				{
					threadAdapter.startItemLoading(details);
				}

				var data = {
					sessid: BX.bitrix_sessid(),
					action: 'logitem',
					id: messageId
				};

				if (this.options.mail_uf_message_token)
				{
					data.mail_uf_message_token = this.options.mail_uf_message_token;
				}

				BX.ajax({
					method: 'POST',
					url: BX.util.add_url_param(this.options.ajaxUrl, {'action': 'logitem'}),
					data: data,
					dataType: 'json',
					onsuccess: function (json)
					{
						if (threadAdapter && typeof threadAdapter.finishItemLoading === 'function')
						{
							threadAdapter.finishItemLoading(details);
						}

						if (json.status != 'success')
						{
							json.errors = json.errors.map(
								function (item)
								{
									return item.message;
								}
							);
							details.innerHTML = '<div class="mail-msg-view-log-item-error mail-msg-view-border-bottom">'
								+ json.errors.join('<br>')
								+ '</div>';

							return;
						}

						var response = BX.processHTML(json.data);

						BX.removeClass(details, 'mail-msg-show-animation');
						BX.removeClass(details, 'mail-msg-show-animation-rev');
						setTimeout(function ()
						{
							details.style.textAlign = '';
							details.innerHTML = response.HTML;

							if (details.offsetHeight > 0)
								logItem.style.display = 'none';

							BX.ajax.processScripts(response.SCRIPT);

							BX.addClass(details, 'mail-msg-show-animation-rev');

							var button = BX.findChildByClassName(details, 'mail-msg-view-header', true);
							BX.bind(button, 'click', ctrl.handleLogItemClick.bind(ctrl, messageId));

							var collapseBtn = BX.findChildByClassName(details, 'mail-msg-view-collapse-btn', true);
							if (collapseBtn)
							{
								BX.bind(collapseBtn, 'click', function (e) {
									e.stopPropagation();
									ctrl.toggleLogItem(messageId);
								});
							}

							ctrl.scrollTo(details);
						}, 10);

						details.removeAttribute('data-empty');
					},
					onfailure: function ()
					{
						if (threadAdapter && typeof threadAdapter.finishItemLoading === 'function')
						{
							threadAdapter.finishItemLoading(details);
						}
						details.innerHTML = '';
						details.style.display = 'none';
						BX.removeClass(logItem, 'mail-msg-view-item-open');
						logItem.setAttribute('aria-expanded', 'false');
					}
				});

				this.scrollTo(logItem, details);
			}
			else
			{
				logItem.style.display = 'none';

				this.scrollTo(details);
			}
		}
	};

	BXMailMessageController.removeLogItem = function (messageId)
	{
		var wrapper = BX('mail-msg-view-details-'+this.options.messageId).parentNode;

		var logItem = BX.findChildByClassName(wrapper, 'mail-msg-view-logitem-'+messageId, false);
		var details = BX.findChildByClassName(wrapper, 'mail-msg-view-details-'+messageId, false);

		var log = logItem.getAttribute('data-log').toLowerCase();
		if (typeof this.__log[log] != 'undefined')
			this.__log[log]--;

		setTimeout(function()
		{
			wrapper.removeChild(details);
			wrapper.removeChild(logItem);
		}, 200);

		details.style.maxHeight = (details.offsetHeight*1.5)+'px';
		details.style.transition = 'max-height .2s ease-in';
		details.offsetHeight;
		details.style.maxHeight = '0px';

		BX.removeClass(details, 'mail-msg-show-animation');
		BX.removeClass(details, 'mail-msg-show-animation-rev');
		BX.addClass(details, 'mail-msg-close-animation');
	};

	BXMailMessageController.close = function (destroy)
	{
		var slider = top.BX.SidePanel.Instance.getSliderByWindow(window);
		if (slider)
		{
			slider.setCacheable(!destroy);
			slider.close();
		}
		else
		{
			window.location.href = BX.util.add_url_param(
				this.options.pathList,
				{ 'strict': 'N' }
			);
		}
	};

	var BXMailMessage = function (options)
	{
		var self = this;

		this.ctrl = BXMailMessageController;
		this.options = options;

		this.__dummyNode = document.createElement('DIV');

		this.htmlForm = BX(this.options.formId);
		this.htmlForm.__wrapper = this.htmlForm.parentNode;

		if (this.htmlForm.__inited)
			return;

		if ('edit' != this.ctrl.options.type)
		{
			this.__wrapper = BX('mail-msg-view-details-'+this.ctrl.options.messageId);
			if (this.options.messageId != this.ctrl.options.messageId)
				this.__wrapper = BX.findChildByClassName(this.__wrapper.parentNode, 'mail-msg-view-details-'+this.options.messageId, false);

			BX.addCustomEvent(
				'MailMessage:replyButtonClick',
				function (source)
				{
					if (source !== self)
						self.hideReplyForm();
				}
			);
			top.BX.SidePanel.Instance.postMessage(
				window,
				'mail-message-view',
				{
					id: this.options.messageId
				}
			);

			initMessageBody(options);
			BX.addCustomEvent(this, 'MailMessage:reInitMessageBody', BXMailMessage.reInitMessageBody.bind(this));

			// show hidden rcpt items
			var rcptMore = BX.findChildrenByClassName(this.__wrapper, 'mail-msg-view-rcpt-more');
			for (var i in rcptMore)
			{
				BX.bind(rcptMore[i], 'click', function (event)
				{
					BX.findChildByClassName(this.parentNode, 'mail-msg-view-rcpt-list-hidden', false).style.display = 'inline';
					this.style.display = 'none';

					BX.PreventDefault(event);
				});
			}

			var replyButton  = BX.findChildByClassName(this.__wrapper, 'js-msg-view-reply-panel', true);
			var replyLink    = BX.findChildByClassName(this.__wrapper, 'js-msg-view-control-reply', true);
			var replyAllLink = BX.findChildByClassName(this.__wrapper, 'js-msg-view-control-replyall', true);
			var forwardLink  = BX.findChildByClassName(this.__wrapper, 'js-msg-view-control-forward', true);
			var skipLink     = BX.findChildByClassName(this.__wrapper, 'js-msg-view-control-skip', true);
			var spamLink     = BX.findChildByClassName(this.__wrapper, 'js-msg-view-control-spam', true);
			var deleteLink   = BX.findChildByClassName(this.__wrapper, 'js-msg-view-control-delete', true);

			BX.bind(replyButton, 'click', this.showReplyForm.bind(this, false, 'fast_reply'));
			BX.bind(replyAllLink, 'click', this.showReplyForm.bind(this, true, 'reply_all'));
			BX.bind(replyLink, 'click', this.showReplyForm.bind(this, false, 'reply'));

			BX.bind(forwardLink, 'click', function ()
			{
				if (self.refuseOnMigration())
				{
					return;
				}

				var params = {
					forward: self.options.messageId
				};
				if (self.ctrl.options.mail_uf_message_token)
				{
					params.mail_uf_message_token = self.ctrl.options.mail_uf_message_token;
				}

				window.location.href = BX.util.add_url_param(self.ctrl.options.pathNew, params);
			});

			BX.bind(
				skipLink,
				'click',
				function (event)
				{
					BXMailMessageActions && BXMailMessageActions.createAction(
						event,
						{
							messageId: self.options.messageId,
							value: 'CRM_EXCLUDE',
							disable: BX.addClass.bind(BX, skipLink, 'mail-msg-view-control-disabled'),
							enable: BX.removeClass.bind(BX, skipLink, 'mail-msg-view-control-disabled')
						}
					);
				}
			);

			var uidKeyData = document.querySelector('[data-uid-key]');
			var uid = 0;
			if (uidKeyData)
			{
				uid = uidKeyData.dataset.uidKey;
			}
			BX.bind(spamLink, 'click', this.markAsSpam.bind(this, spamLink, uid));
			BX.bind(deleteLink, 'click', this.delete.bind(this, deleteLink, uid));

			this.__migrationControls = [
				replyButton,
				replyLink,
				replyAllLink,
				forwardLink,
				spamLink,
				deleteLink
			];
			this.__initMigrationGuard();
		}

		var mailForm = BXMainMailForm.getForm(this.options.formId);

		BX.addCustomEvent(mailForm, 'MailForm:footer:buttonClick', BXMailMessage.handleFooterButtonClick.bind(this));
		BX.addCustomEvent(mailForm, 'MailForm:submit', BXMailMessage.handleFormSubmit.bind(this));
		BX.addCustomEvent(mailForm, 'MailForm:submit:ajaxSuccess', BXMailMessage.handleFormSubmitSuccess.bind(this));
		BX.PULL && BX.PULL.extendWatch('mail_mailbox_' + this.options.messageId);
		BX.addCustomEvent("onPullEvent-mail", BX.proxy(function(command, params)
		{
			//outgoing message read confirmed handler
			if (command !== 'onMessageRead')
			{
				return;
			}
			var wrapper = BX('mail-msg-view-details-' + params.messageId);
			if(!wrapper)
			{
				wrapper = BX.findChildByClassName(document, 'mail-msg-view-logitem-' + params.messageId, true);
			}
			if(!wrapper)
			{
				return;
			}
			var items = BX.findChildrenByClassName(wrapper, 'read-confirmed-datetime', true);
			if (items && items.length > 0)
			{
				for (var i in items)
					BX.adjust(items[i], {text: BX.message('MAIL_MESSAGE_READ_CONFIRMED_SHORT')});
			}
		}, this));

		this.htmlForm.__inited = true;
	};

	function initMessageBody(options) {
		var emailContainerId = 'mail_msg_' + options.messageId + '_body';
		initMessageBodyLinks(emailContainerId);
		initMessageBodyQuotes(emailContainerId);
	}

	function initMessageBodyLinks(emailContainerId) {
		// target links
		var emailLinks = typeof document.querySelectorAll != 'undefined'
			? document.querySelectorAll('#' + emailContainerId + ' a')
			: BX.findChildren(BX(emailContainerId), {tag: 'a'}, true);
		for (var i in emailLinks) {
			if (!emailLinks.hasOwnProperty(i))
				continue;

			if (emailLinks[i] && emailLinks[i].setAttribute)
				emailLinks[i].setAttribute('target', '_blank');
		}
	}

	function initMessageBodyQuotes(emailContainerId) {
		// unfold quotes
		var quotesList = typeof document.querySelectorAll != 'undefined'
			? document.querySelectorAll('#' + emailContainerId + ' blockquote')
			: BX.findChildren(BX(emailContainerId), {tag: 'blockquote'}, true);
		for (var i in quotesList) {
			if (!quotesList.hasOwnProperty(i))
				continue;

			BX.bind(quotesList[i], 'click', function () {
				BX.addClass(this, 'mail-msg-view-quote-unfolded');
			});
		}
	}

	BXMailMessage.reInitMessageBody = function () {
		initMessageBody(this.options);
	}

	BXMailMessage.handleFooterButtonClick = function (form, button)
	{
		if (BX.hasClass(button, 'main-mail-form-cancel-button'))
		{
			if ('edit' == this.ctrl.options.type)
			{
				this.ctrl.close();
			}
			else
			{
				this.hideReplyForm();
			}
		}
	};

	BXMailMessage.handleFormSubmit = function (form, event)
	{
		if (this.refuseOnMigration())
		{
			return BX.PreventDefault(event);
		}

		var fields = this.htmlForm.elements;
		var emptyRcpt = true;

		var countCc = 0;
		var countBcc = 0;
		var countTo = 0;

		for (var i = 0; i < fields.length; i++)
		{
			if ('data[to][]' === fields[i].name && fields[i].value.length)
			{
				emptyRcpt = false;
				countTo++;
			}

			if ('data[cc][]' === fields[i].name && fields[i].value.length)
			{
				countCc++;
			}

			if ('data[bcc][]' === fields[i].name && fields[i].value.length)
			{
				countBcc++;
			}
		}

		var emailsLimitToSendMessage = Number(BX.message('EMAILS_LIMIT_TO_SEND_MESSAGE'));

		if(emailsLimitToSendMessage !== -1 && (countTo > emailsLimitToSendMessage || countCc > emailsLimitToSendMessage || countBcc > emailsLimitToSendMessage))
		{
			form.showError(BX.message('MAIL_MESSAGE_NEW_TARIFF_RESTRICTION'));
			return BX.PreventDefault(event);
		}

		if (emptyRcpt)
		{
			// @TODO: hide on select
			form.showError(BX.message('MAIL_MESSAGE_NEW_EMPTY_RCPT'));
			return BX.PreventDefault(event);
		}

		var localLargeAttachmentFeatureAvailable = (
			BX.message('MAIL_LARGE_ATTACHMENT_LOCAL_FEATURE_AVAILABLE') === true
		);
		var totalSize = 0;
		for (var i in form.postForm.controllers)
		{
			if (
				!form.postForm.controllers.hasOwnProperty(i)
				|| form.postForm.controllers[i].storage != 'disk'
			)
			{
				continue;
			}

			var uploads = 0;
			try
			{
				uploads = form.postForm.controllers[i].handler.agent.upload.filesCount;
			}
			catch (err) {}

			if (uploads > 0)
			{
				form.showError(BX.message('MAIL_MESSAGE_NEW_UPLOADING'));
				return BX.PreventDefault(event);
			}

			if (!localLargeAttachmentFeatureAvailable && BX.message('MAIL_MESSAGE_MAX_SIZE') > 0)
			{
				try
				{
					var items = form.postForm.controllers[i].handler.agent.queue.items.items;
					totalSize = Object.keys(items).reduce(
						function (sum, key)
						{
							var file = items[key].file;

							return sum + (file ? parseInt(file.sizeInt || file.size) : 0);
						},
						totalSize
					);
				}
				catch (err) {}
			}
		}

		if (
			!localLargeAttachmentFeatureAvailable
			&& BX.message('MAIL_MESSAGE_MAX_SIZE') > 0
			&& BX.message('MAIL_MESSAGE_MAX_SIZE') <= Math.ceil(totalSize / 3) * 4
		)
		{
			form.showError(BX.message('MAIL_MESSAGE_MAX_SIZE_EXCEED'));
			return BX.PreventDefault(event);
		}
	};

	BXMailMessage.handleFormSubmitSuccess = function (form, data)
	{
		if (data.status != 'success')
		{
			var errorNode = document.createElement('DIV');

			if (!data.errors || !BX.type.isArray(data.errors))
			{
				data.errors = [{
					message: BX.message('MAIL_CLIENT_AJAX_ERROR'),
					code: 0
				}];
			}

			for (var i = 0; i < data.errors.length; i++)
			{
				errorNode.innerHTML += data.errors[i].message + "<br>";
			}

			form.showError(errorNode.innerHTML);
		}
		else
		{
			if ('edit' != this.ctrl.options.type)
			{
				this.hideReplyForm();
			}

			top.BX.SidePanel.Instance.postMessage(window, 'Mail.Client.MessageCreatedSuccess', data);

			top.BX.UI.Notification.Center.notify({
				autoHideDelay: 2000,
				content: BX.message('MAIL_MESSAGE_SEND_SUCCESS')
			});

			this.ctrl.close(true);
		}
	};

	// Opens in the topmost window, so the panel stacks above the message view instead of replacing it.
	function openInSidePanel(url)
	{
		// The width is passed explicitly: intranet binds a rule of its own to this very address and wins as
		// the earlier one, so a rule of ours would never be reached.
		// The skeleton is the one the list and the mailto links pass; without it the loader of the legacy form shows.
		var options = BX.message('MAIL_COMPOSE_REDESIGN_ENABLED') === true
			? { width: 820, cacheable: false, skeleton: '/bitrix/js/mail/client/compose-form/src/skeleton.html?v=4' }
			: undefined;

		top.BX.SidePanel.Instance.open(url, options);
	}

	BXMailMessage.prototype.showReplyForm = function(isReplyAll, analyticsElement)
	{
		if (this.refuseOnMigration())
		{
			return;
		}

		if (BX.message('MAIL_COMPOSE_REDESIGN_ENABLED') === true)
		{
			this.openReplyPanel(isReplyAll === true, analyticsElement);

			return;
		}

		var mailForm = BXMainMailForm.getForm(this.options.formId);
		var replyButton = BX.findChildByClassName(this.__wrapper, 'js-msg-view-reply-panel', true);

		if (this.htmlForm.parentNode === this.__dummyNode)
		{
			this.htmlForm.__wrapper.appendChild(this.htmlForm);
		}

		var isInit = mailForm.init({
			isReplyAll,
		});

		if (isInit === false)
		{
			if (isReplyAll === true)
			{
				mailForm.fillFieldsForReplyAll();
			}
			else
			{
				mailForm.fillFieldsForReply();
			}
		}

		BX.onCustomEvent('MailMessage:replyButtonClick', [this]);

		BX.addClass(this.htmlForm, 'mail-msg-show-animation');
		this.htmlForm.style.display = '';

		replyButton.style.display = 'none';

		BX.onCustomEvent(mailForm, 'MailForm:show', []);

		this.ctrl.scrollTo(this.htmlForm);
	};

	BXMailMessage.prototype.openReplyPanel = function (isReplyAll, analyticsElement)
	{
		var params = {
			reply: this.options.messageId,
			c_element: analyticsElement
		};

		if (isReplyAll)
		{
			params.reply_all = 'Y';
		}

		if (this.ctrl.options.mail_uf_message_token)
		{
			params.mail_uf_message_token = this.ctrl.options.mail_uf_message_token;
		}

		openInSidePanel(BX.util.add_url_param(this.ctrl.options.pathNew, params));
	};

	BXMailMessage.prototype.hideReplyForm = function ()
	{
		var mailForm = BXMainMailForm.getForm(this.options.formId);
		var replyButton = BX.findChildByClassName(this.__wrapper, 'js-msg-view-reply-panel', true);

		BX.addClass(replyButton, 'mail-msg-show-animation-rev');
		replyButton.style.display = '';

		this.htmlForm.style.display = 'none';

		BX.onCustomEvent(mailForm, 'MailForm:hide', []);

		this.__dummyNode.appendChild(this.htmlForm);
	};

	BXMailMessage.prototype.__initMigrationGuard = function ()
	{
		this.__stopMigrationGuard();
		this.__applyMigrationState(null);

		if (!this.__disposeMigrationGuard)
		{
			var slider = top.BX.SidePanel.Instance.getSliderByWindow(window);
			var onClose = function (event)
			{
				if (slider && event.getSlider() === slider)
				{
					this.__stopMigrationGuard();
					this.__applyMigrationState(null);
				}
			}.bind(this);
			var onOpen = function (event)
			{
				if (slider && event.getSlider() === slider && !this.__unsubscribeMigration)
				{
					this.__initMigrationGuard();
				}
			}.bind(this);
			var onDestroy = function (event)
			{
				if (slider && event.getSlider() === slider)
				{
					this.__disposeMigrationGuard();
				}
			}.bind(this);
			this.__disposeMigrationGuard = function ()
			{
				this.__stopMigrationGuard();
				top.BX.removeCustomEvent('SidePanel.Slider:onCloseComplete', onClose);
				top.BX.removeCustomEvent('SidePanel.Slider:onOpenComplete', onOpen);
				top.BX.removeCustomEvent('SidePanel.Slider:onDestroy', onDestroy);
				BX.unbind(window, 'pagehide', this.__disposeMigrationGuard);
			}.bind(this);
			top.BX.addCustomEvent('SidePanel.Slider:onCloseComplete', onClose);
			top.BX.addCustomEvent('SidePanel.Slider:onOpenComplete', onOpen);
			top.BX.addCustomEvent('SidePanel.Slider:onDestroy', onDestroy);
			BX.bind(window, 'pagehide', this.__disposeMigrationGuard);
		}

		var mailboxId = parseInt(this.options.mailboxId, 10);
		if (!(mailboxId > 0) || !BX.Mail || !BX.Mail.getMigrationState)
		{
			return;
		}

		var state = BX.Mail.getMigrationState(mailboxId);
		var revision = this.__migrationRevision;
		var apply = function (active)
		{
			if (revision !== this.__migrationRevision)
			{
				return;
			}

			if (!this.__wrapper.isConnected)
			{
				this.__disposeMigrationGuard();

				return;
			}

			this.__applyMigrationState(active);
		}.bind(this);

		this.__unsubscribeMigration = state.subscribe(function (change)
		{
			apply(change.active === true);
		});

		if (state.isInitialized())
		{
			apply(state.isActive());
		}

		state.initialize().then(function ()
		{
			if (state.isInitialized())
			{
				apply(state.isActive());
			}
		});
	};

	BXMailMessage.prototype.__stopMigrationGuard = function ()
	{
		this.__migrationRevision = (this.__migrationRevision || 0) + 1;
		if (this.__unsubscribeMigration)
		{
			this.__unsubscribeMigration();
			this.__unsubscribeMigration = null;
		}
	};

	BXMailMessage.prototype.__applyMigrationState = function (active)
	{
		this.migrationActive = active;

		var blocked = this.refuseOnMigration();
		var controls = (this.__migrationControls || []).slice();
		var sendButton = this.htmlForm && this.htmlForm.querySelector('.main-mail-form-submit-button');
		if (sendButton)
		{
			controls.push(sendButton);
		}

		this.__migrationControlStates = this.__migrationControlStates || new Map();
		for (var i = 0; i < controls.length; i++)
		{
			var control = controls[i];
			if (!control)
			{
				continue;
			}

			var previous = this.__migrationControlStates.get(control);
			if (blocked)
			{
				if (!previous)
				{
					previous = {
						disabled: control.disabled,
						disabledClass: BX.hasClass(control, 'mail-msg-view-control-disabled'),
						title: control.getAttribute('title'),
						migrationTitle: null
					};
					this.__migrationControlStates.set(control, previous);
				}

				if (control === sendButton)
				{
					control.disabled = true;
				}
				else
				{
					BX.addClass(control, 'mail-msg-view-control-disabled');
				}

				if (active === true)
				{
					previous.migrationTitle = BX.message('MAIL_MIGRATION_ACTION_UNAVAILABLE') || '';
					control.setAttribute('title', previous.migrationTitle);
				}
			}
			else if (previous)
			{
				if (control === sendButton)
				{
					control.disabled = previous.disabled;
				}
				else if (!previous.disabledClass)
				{
					BX.removeClass(control, 'mail-msg-view-control-disabled');
				}

				if (previous.migrationTitle !== null && control.getAttribute('title') === previous.migrationTitle)
				{
					if (previous.title === null)
					{
						control.removeAttribute('title');
					}
					else
					{
						control.setAttribute('title', previous.title);
					}
				}

				this.__migrationControlStates.delete(control);
			}
		}
	};

	BXMailMessage.prototype.refuseOnMigration = function ()
	{
		return this.migrationActive === null || this.migrationActive === true;
	};

	BXMailMessage.prototype.markAsSpam = function (btn, uid)
	{
		if (this.refuseOnMigration())
		{
			return;
		}

		BX.onCustomEvent(btn, 'MailMessage:actionStart');
		btn.classList.add('mail-msg-view-control-disabled');
		BX.ajax.runAction('mail.message.markAsSpam', {
			data: {ids: [uid]}
		}).then(
			this.onMessageActionSuccess.bind(this, btn),
			function (response)
			{
				this.onMessageActionError.bind(this, response)()
			}.bind(this)
		);
	};

	BXMailMessage.prototype.delete = function (btn, uid)
	{
		if (this.refuseOnMigration())
		{
			return;
		}

		if (btn.dataset && btn.dataset.isTrash)
		{
			if (!this.popupDeleteConfirm)
			{
				var buttons = [
					new BX.PopupWindowButton({
						text: BX.message("MAIL_MESSAGE_LIST_CONFIRM_CANCEL_BTN"),
						className: "popup-window-button-cancel",
						events: {
							click: BX.delegate(function ()
							{
								this.popupDeleteConfirm.close();
							}, this)
						}
					}),
					new BX.PopupWindowButton({
						text: BX.message("MAIL_MESSAGE_LIST_CONFIRM_DELETE_BTN"),
						className: "popup-window-button-decline",
						events: {
							click: BX.delegate(function ()
							{
								this.processDelete(btn, uid);
								this.popupDeleteConfirm.close();
							}, this)
						}
					})];
				this.popupDeleteConfirm = new BX.PopupWindow('bx-mail-message-list-popup-delete-confirm', null, {
					zIndex: 1000,
					autoHide: true,
					buttons: buttons,
					closeByEsc: true,
					titleBar: {
						content: BX.create('div', {
							html: '<span class="popup-window-titlebar-text">' + BX.message("MAIL_MESSAGE_LIST_CONFIRM_TITLE") + '</span>'
						})
					},
					events: {
						onPopupClose: function ()
						{
							this.destroy()
						},
						onPopupDestroy: BX.delegate(function ()
						{
							this.popupDeleteConfirm = null
						}, this)
					},
					content: BX.create("div", {
						html: BX.message('MAIL_MESSAGE_LIST_CONFIRM_DELETE')
					})
				});
			}
			this.popupDeleteConfirm.show();
		}
		else
		{
			this.processDelete(btn, uid);
		}
	};

	BXMailMessage.prototype.processDelete = function (btn, uid)
	{
		if (this.refuseOnMigration())
		{
			return;
		}

		BX.onCustomEvent(btn, 'MailMessage:actionStart');
		btn.classList.add('mail-msg-view-control-disabled');
		BX.ajax.runAction('mail.message.delete', {
			data: {ids: [uid]}
		}).then(
			this.onMessageActionSuccess.bind(this, btn),
			function (response)
			{
				this.onMessageActionError.bind(this, response)()
			}.bind(this)
		);
	};

	BXMailMessage.prototype.onMessageActionError = function (response)
	{
		top.BX.UI.Notification.Center.notify({
			autoHideDelay: 4000,
			content: response.errors[0].message
		});
	};

	BXMailMessage.prototype.onMessageActionSuccess = function (btn)
	{
		top.BX.SidePanel.Instance.postMessage(
			window,
			'mail-message-reload-grid',
			{}
		);

		this.ctrl.close(true);
	};

	var BXMailMailbox = {
		syncData: {}
	};

	BXMailMailbox.init = function (mailbox)
	{
		this.mailbox = mailbox || {};

		return this;
	};

	BXMailMailbox.sync = function (stepper, gridId, onlySyncCurrent, showProgressBar)
	{
		var self = this;

		//if synchronization is requested by the user - show the bar even if synchronization is already in progress
		if(showProgressBar)
		{
			BXMailMailbox.updateStepper(stepper, 0, -1);
		}

		if (self.syncLock)
		{
			return;
		}

		self.syncLock = true;

		var filter = BX.Main.filterManager.getById(gridId);
		var dir = filter.getFilterFieldsValues()['DIR'];

		var pr = BX.ajax.runAction(
			'mail.mailboxconnecting.syncMailbox',
			{
				data: {
					id: self.mailbox.ID,
					dir: dir || self.mailbox.OPTIONS.inboxDir,
					onlySyncCurrent: onlySyncCurrent === undefined ? 0 : Number(onlySyncCurrent),
				},
			},
		);

		pr.then(
			function (json)
			{
				top.BX.onCustomEvent('MailClient:syncWasSuccessful', [{
					mailboxId: self.mailbox.ID
				}]);

				BXMailMailbox.syncProgress(stepper, gridId, json.data);
			},
			function (json)
			{
				top.BX.onCustomEvent('MailClient:syncFailedWithErrors', [{
					mailboxId: self.mailbox.ID
				}]);

				if(!json.errors.indexOf('Network error'))
				{
					BXMailMailbox.syncProgress(
						stepper,
						gridId,
						{
							'complete': false,
							'status': -1,
							'errors': json.errors,
							'is_fatal_error': json.data.is_fatal_error,
						},
					);
				}
				else
				{
					/*
						Suspend informing the user that synchronization is in progress
						if synchronization takes too long.
					*/
					BXMailMailbox.syncProgress(
						stepper,
						gridId,
						{
							'complete': true,
							'status': 1,
							'errors': [],
						},
					);
				}
			}
		);
	};

	BXMailMailbox.syncProgress = function (stepper, gridId, params)
	{
		var self = this;

		if (params.timestamp < self.syncData.timestamp)
		{
			return;
		}

		self.syncData.timestamp = params.timestamp;

		if (!BX.type.isNotEmptyString(params.sessid))
		{
			params.sessid = 'dummy';
		}

		if (typeof self.syncData[params.sessid] == 'undefined')
		{
			self.syncData[params.sessid] = {};
		}

		if (params.new > 0)
		{
			self.syncData[params.sessid].new = params.new;
		}

		if (!self.syncData[params.sessid].complete)
		{
			if (self.syncData[params.sessid].new > 0 || params.updated > 0 || params.deleted > 0)
			{
				BXMailMailbox.requestUiRefresh(self.mailbox.ID);
			}

			if (params.final > 0)
			{
				delete self.syncData[params.sessid];
			}
			else
			{
				self.syncData[params.sessid].complete = true;
			}
		}

		BXMailMailbox.updateStepper(stepper, params.complete, params.status, params.errors, params.is_fatal_error);

		//Don't call again if multiple pages are open
		this.syncLock = false;

		if (!params.complete && params.status >= 0)
		{
			//Sync incomplete to end
			BXMailMailbox.sync(stepper, gridId, true);
		}
	}

	BXMailMailbox.requestUiRefresh = function(mailboxId)
	{
		try
		{
			const messageList = BX.Mail && BX.Mail.Home && BX.Mail.Home.MessageList;
			if (messageList && messageList.requestSyncUiRefresh(mailboxId))
			{
				return;
			}

			if (BX.Mail && BX.Mail.Home && BX.Mail.Home.Grid)
			{
				BX.Mail.Home.Grid.reloadTable();
			}
		}
		catch
		{
			// UI refresh must not interrupt mailbox synchronization.
		}
	};

	BXMailMailbox.toggleStepper = function(stepper, show)
	{
		if (show)
		{
			stepper.show();
		}
		else
		{
			stepper.hide();
		}
	}

	BXMailMailbox.updateStepper = function(stepper, complete, status, errors, is_fatal_error)
	{
		stepper.hideTimeout = clearTimeout(stepper.hideTimeout);

		status = parseFloat(status);

		var stepperInfo = stepper.getErrorTitleNode();
		var stepperError = stepper.getErrorTextNode();
		var hintTextNode = stepper.getErrorHintNode();

		//in case of synchronization error:
		if (complete === false && status < 0)
		{
			stepperInfo && (stepperInfo.innerText = BX.message('MAIL_CLIENT_MAILBOX_SYNC_BAR_INTERRUPTED'));

			if (stepperError)
			{
				var details = [];

				if (errors && errors.length > 0)
				{
					for (var i = 0; i < errors.length; i++)
					{
						if (errors[i].code < 0)
						{
							details.push(errors[i].message);
							errors.splice(i--, 1);
						}
						else
						{
							errors[i] = errors[i].message;
						}
					}

					var error = (errors.length > 0 ? errors : details).join(': ');
				}
				else
				{
					var error = BX.message('MAIL_CLIENT_AJAX_ERROR');
				}

				stepperError.innerText = error;

				if (details.length > 0 && errors.length > 0)
				{
					while (hintTextNode.firstChild)
					{
						hintTextNode.removeChild(hintTextNode.firstChild);
					}
					hintTextNode.appendChild(
						BX.UI.Hint.createNode(details.join(': '))
					);
				}

				stepper.showErrorBox();
			}

			if(!stepperError || is_fatal_error)
			{
				BXMailMailbox.toggleStepper(stepper, false);
			}
		}
		else
		{
			stepper.hideErrorBox();

			if (complete)
			{
				stepper.hideTimeout = setTimeout(BXMailMailbox.toggleStepper.bind(this, stepper, false), 2000);
			}
			else
			{
				BXMailMailbox.toggleStepper(stepper, true);
			}
		}

		var event = document.createEvent('Event');
		event.initEvent('resize', true, true);
		window.dispatchEvent(event);
	};

	window.BXMailMessageController = BXMailMessageController;
	window.BXMailMessage = BXMailMessage;
	window.BXMailMailbox = BXMailMailbox;

})();

(function() {

	if (window !== window.top)
	{
		return;

		BX.bind(
			window,
			'beforeunload',
			function ()
			{
				document.body.style.opacity = '0.4';
			}
		);
	}

	var siteDir = ('/' + (BX.message.SITE_DIR || '/').replace(/[\\*+?.()|[\]{}]/g, '\\$&') + '/').replace(/\/+/g, '/');
	var readSkeleton = '/bitrix/components/bitrix/mail.client/templates/.default/read-skeleton.html';

	this.mailLoader = BX.create("div", {
		props: {
			className: 'mail-loader-node'
		},
	})

	var sidePanelRules = [
		{
			condition: [
				siteDir + 'mail(\/|$)',
			],
			options: {
				//loading animation is assigned to this class
				contentClassName: "mail-loader-modifier",
				//replacing the standard loader with an empty element
				loader: this.mailLoader,
				cacheable: false,
				customLeftBoundary: 0,
			}
		},
		{
			condition: [
				'^' + siteDir + 'mail/config/(new|edit)',
			],
			options: {
				width: 760,
				cacheable: false
			}
		},
		{
			condition: [
				'^' + siteDir + 'mail/(blacklist|signature|addressbook)',
			],
			options: {
				width: 1080,
				cacheable: false
			}
		},
		{
			condition: [
				'^' + siteDir + 'mail/(message)'
			],
			options: {
				width: 1080,
			}
		}
	];

	if (!top.BX.MailReadSkeletonHandlerBound)
	{
		top.BX.MailReadSkeletonHandlerBound = true;
		top.BX.addCustomEvent('SidePanel.Slider:onOpenStart', function(event)
		{
			var slider = event.getSlider();
			if (
				BX.message('MAIL_READ_REDESIGN_ENABLED') === true
				&& slider
				&& slider.getUrl().match(new RegExp('^' + siteDir + 'mail/message(?:/|$)', 'i'))
			)
			{
				var frame = slider.getFrame();
				if (
					frame
					&& frame.contentDocument
					&& frame.contentDocument.querySelector('.mail-msg-view-read')
				)
				{
					setTimeout(slider.closeLoader.bind(slider), 0);
					return;
				}

				slider.skeleton = readSkeleton;
				setTimeout(function()
				{
					if (slider.layout.loader)
					{
						top.BX.addClass(
							slider.layout.loader,
							'side-panel-loader mail-msg-view-read-skeleton-loader',
						);
					}
				}, 0);
			}
		});
	}

	top.BX.SidePanel.Instance.bindAnchors({
		rules: sidePanelRules
	});

})();
