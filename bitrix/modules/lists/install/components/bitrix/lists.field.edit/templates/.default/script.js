BX.namespace("BX.Lists");
BX.Lists.ListsFieldEditClass = (function ()
{
	var ListsFieldEditClass = function (parameters)
	{
		this.randomString = parameters.randomString;
		this.ajaxUrl = '/bitrix/components/bitrix/lists.field.edit/ajax.php';
		this.iblockTypeId = parameters.iblockTypeId;
		this.iblockId = parameters.iblockId;
		this.socnetGroupId = parameters.socnetGroupId;
		this.jsClass = 'ListsFieldEditClass'+parameters.randomString;
		this.maxSort = 0;
		this.generateCode = Boolean(parameters.generateCode);
		this.prefixFieldId = 'bx-lists-field-';
		this.init();
	};

	ListsFieldEditClass.prototype.init = function()
	{
		var listTable = BX('tblLIST');
		this.listRowTemplate = listTable && listTable.rows.length
			? listTable.rows[listTable.rows.length - 1].cloneNode(true)
			: null;
		if (listTable)
		{
			BX.bind(listTable, 'input', BX.delegate(this.updateDefaultOptions, this));
			BX.bind(listTable, 'change', BX.delegate(this.updateDefaultOptions, this));
			BX.bind(listTable, 'mouseup', BX.delegate(this.updateDefaultOptions, this));
			var multiple = document.querySelector('#form_lists_field_edit input[name="MULTIPLE"][type="checkbox"]');
			if (multiple)
			{
				BX.bind(multiple, 'change', BX.delegate(this.updateDefaultOptions, this));
			}
			this.updateDefaultOptions();
		}

		this.transliterate();
		if(this.generateCode && BX(this.prefixFieldId+'name'))
		{
			BX(this.prefixFieldId+'name').onkeyup = BX.delegate(function() {
				this.transliterate();
			}, this);
			BX(this.prefixFieldId+'name').onblur = BX.delegate(function() {
				this.transliterate();
			}, this);
		}

		this.setStyleForForm();
	};

	ListsFieldEditClass.prototype.setStyleForForm = function()
	{
		var rows = BX('tab1_edit_table').rows;

		[].forEach.call((rows || []), function(row) {
			if(row.cells[0] && !row.cells[0].className)
				row.cells[0].className = 'bx-field-name';
			if(row.cells[1] && !row.cells[1].className)
				row.cells[1].className = 'bx-field-value';
		});
	};

	ListsFieldEditClass.prototype.transliterate = function()
	{
		if(!this.generateCode || !BX(this.prefixFieldId+'name') || !BX(this.prefixFieldId+'code'))
			return false;

		var value = BX.translit(BX(this.prefixFieldId+'name').value, { change_case: 'U' });
		while(true)
		{
			var firstSymbol = value.charAt(0);
			if(!isNaN(parseInt(firstSymbol))) value = value.substr(1);
			else break;
		}
		value = value.replace(/([\'`]+)+/g, '');
		BX(this.prefixFieldId+'code').value = value;
	};

	ListsFieldEditClass.prototype.changeType = function(formId)
	{
		var _form = BX(formId);
		var _flag = BX('action');
		if (_form && _flag)
		{
			BX.showWait();
			_flag.value = 'type_changed';
			_form.submit();
		}
	};

	ListsFieldEditClass.prototype.deleteField = function(formId, message)
	{
		var _form = BX(formId);
		var _flag = BX('action');
		if (_form && _flag)
		{
			if (confirm(message))
			{
				_flag.value = 'delete';
				_form.submit();
			}
		}
	};

	ListsFieldEditClass.prototype.deleteListItem = function(item)
	{
		var tableRow = BX.findParent(item, {'tag': 'tr'});
		if (tableRow)
		{
			var hidden = BX.findChild(tableRow, {'tag': 'input', 'class': 'sort-input'}, true);
			if (hidden)
			{
				var table = tableRow.parentNode;
				table.parentNode.appendChild(hidden);
				table.removeChild(tableRow);
				this.updateDefaultOptions();
			}
		}
	};

	ListsFieldEditClass.prototype.toggleInput = function(inputId)
	{
		if (inputId === 'defaults')
		{
			this.updateDefaultOptions();
		}
		var _input = BX(inputId);
		if (_input)
		{
			if (_input.style.display == 'block')
				_input.style.display = 'none';
			else
				_input.style.display = 'block';
		}
	};

	ListsFieldEditClass.prototype.updateDefaultOptions = function()
	{
		var table = BX('tblLIST');
		var defaults = BX('LIST_DEF');
		if (!table || !defaults)
		{
			return;
		}
		var multiple = document.querySelector('#form_lists_field_edit input[name="MULTIPLE"][type="checkbox"]');
		if (multiple)
		{
			defaults.multiple = multiple.checked;
			defaults.size = multiple.checked ? 10 : 1;
		}

		var selected = Object.create(null);
		var emptyOption = null;
		for (var i = 0; i < defaults.options.length; i++)
		{
			var option = defaults.options[i];
			if (option.value === '')
			{
				emptyOption = option;
			}
			else if (option.selected)
			{
				selected[option.value] = true;
			}
		}

		defaults.options.length = 0;
		if (emptyOption)
		{
			defaults.add(emptyOption);
		}

		var inputs = table.querySelectorAll('input.value-input');
		var hasSelection = false;
		for (var index = 0; index < inputs.length; index++)
		{
			var input = inputs[index];
			var match = input.name.match(/^LIST\[([^\]]+)\]\[VALUE\]$/);
			if (!match || input.value.trim() === '')
			{
				continue;
			}

			var isSelected = selected[match[1]] === true;
			defaults.add(new Option(input.value, match[1], false, isSelected));
			hasSelection = hasSelection || isSelected;
		}

		if (emptyOption)
		{
			emptyOption.selected = !hasSelection;
		}
		else if (!hasSelection)
		{
			defaults.selectedIndex = -1;
		}
	};

	ListsFieldEditClass.prototype.addNewTableRow = function(tableId, regexp, rindex)
	{
		var tbl = BX(tableId);
		var cnt = tbl.rows.length;
		var sourceRow = tbl.rows[cnt - 1] || this.listRowTemplate;
		if (!sourceRow)
			return;

		var oRow = tbl.insertRow(cnt);
		var col_count = sourceRow.cells.length;

		if (!this.maxSort)
		{
			var inpSort = BX.findChild(sourceRow, {'tag': 'input', 'class': 'sort-input'}, true);
			if (inpSort)
				this.maxSort = parseInt(inpSort.value) + 10;
		}

		for (var i = 0; i < col_count; i++)
		{
			var oCell = oRow.insertCell(i);
			var html = sourceRow.cells[i].innerHTML;
			oCell.align = sourceRow.cells[i].align;
			if (i == 0)
				oCell.style.display = 'none';
			else
				oCell.className = sourceRow.cells[i].className;
			oCell.innerHTML = html.replace(regexp,
				function (html)
				{
					return html.replace('[n' + arguments[rindex] + ']', '[n' + (1 + parseInt(arguments[rindex])) + ']');
				}
			);
		}

		var newSort = BX.findChild(tbl.rows[cnt], {'tag': 'input', 'class': 'sort-input'}, true);
		if (newSort)
		{
			newSort.value = this.maxSort;
			this.maxSort += 10;
		}
		this.updateDefaultOptions();
	};

	return ListsFieldEditClass;
})();

/* A function for moving the rows in the list */
var dragTable = function (table, callbacks)
{
	var dragTr = false;
	var tbody = false;
	var startY = false;
	var indexStart = false;
	var trStart = false;
	var init = function ()
	{
		tbody = table.getElementsByTagName('tbody')[0];
		table.onmousedown = start;
		table.onmouseleave = stop;
		table.onmouseup = stop;
		table.onmousemove = move;
	};

	var start = function (e)
	{
		var target = e.target || e.srcElement;
		if (target.tagName == 'TD')
		{
			BX.eventReturnFalse(e);
			var tr = target.parentNode;
			if (tr.parentNode.nodeName !== 'TBODY' && target.tagName == "TD") return false;
			if (dragTr && target.tagName == "TD") return false;
			trStart = tr;
			dragTr = tr;
			dragTr.setAttribute('class', 'lists-field-drag-tr');
			startY = e.y || e.clientY;
			indexStart = __getIndex(dragTr);
			if (callbacks && callbacks.start) callbacks.start(table, trStart, indexStart);
		}

	};

	var stop = function (e)
	{
		var target = e.target || e.srcElement;
		if (target.tagName == 'TD')
		{
			if (!dragTr) return false;
			dragTr.removeAttribute('class');
			startY = false;
			dragTr = false;
			if (callbacks && callbacks.stop) callbacks.stop(table, trStart, indexStart, __getIndex(trStart));
		}
	};

	var move = function (e)
	{
		var target = e.target || e.srcElement;
		if (target.tagName == 'TD')
		{
			if (!dragTr) return false;
			var currentTr = target.parentNode;
			if (currentTr === dragTr || currentTr.nodeName !== 'TR' || currentTr.parentNode.nodeName !== 'TBODY') return false;
			var y = e.y || e.clientY;
			var top = y < startY;
			startY = y;
			if (top)
			{
				tbody.insertBefore(dragTr, currentTr);
			}
			else
			{
				tbody.insertBefore(currentTr, dragTr);
			}
			if (callbacks && callbacks.dragging) callbacks.dragging(table, dragTr, currentTr, __getIndex(trStart))
		}
	};

	var __getIndex = function (tr)
	{
		var trs = tbody.getElementsByTagName('tr');
		for (var i = 0, length = trs.length; i < length; i++)
		{
			if (trs[i] === tr) return (i + 1);
		}
		return 0;
	};
	init();
};

function enumerationValues(table)
{
	var listValue = BX.findChildren(table, {"tag": "input", "attribute": {"type": "hidden"}}, true);
	if (listValue[listValue.length - 1].getAttribute('name') == "LIST[n0][SORT]")
	{
		for (var i = 1; i <= listValue.length; i++)
		{
			listValue[i - 1].setAttribute('value', i * 10);
		}
	}
}
