<?php

$MESS['BICONNECTOR_AGENT_GUIDE_LAYOUT_BATCH_1'] = '## Layout: operation package

A package is a list of operations applied in order and as a whole: either all of them or none. Each next operation sees the result of the previous ones.

Parameters of `apply_dashboard_layout` and `biconnector.builder.dashboard.layout.apply`:
- `dashboardId`: integer from 1, required.
- `operations`: a list of 1 to 50 operations, required.
- `version`: the version from the read. Required without `dryRun`.
- `dryRun`: `true` predicts the result and writes nothing. Default is `false`.

### How to work

1. Read the layout and remember `version`.
2. Build the package of operations from the read response. Take IDs only from the response.
3. Call the package with `dryRun: true`. The response is the resulting layout, `summary` and the predicted `version`. The report and its version don\'t change.
4. Show the user a clear summary: which report, the order of sections and charts before and after, relative sizes. Show technical warnings only on an error, a risk or on request.
5. Get confirmation of the package if the layout was not part of an already confirmed package.
6. Call the same package without `dryRun` and with the `version` from step 1. The write happens at once, with no second step.
7. Check the response: `changed: true`, `baseVersion` equals the version you read. The `version` in the response is the version after the write.
8. Read the layout again: it matches the package response.

The package response has the same fields as the read, plus `dryRun`, `changed`, `baseVersion`, `summary` (`lines`, summary lines in English, and `changes`, the number of changes).

### Chart address

An operation finds a chart by `componentId` or `chartId`, one of the two. The reference chart is `referenceComponentId` or `referenceChartId`. For `swap_charts`, it is `firstComponentId` or `firstChartId` and `secondComponentId` or `secondChartId`. A header is `componentId` or `currentText`: the text is compared case-insensitively. An extra key in an operation is a refusal.

### Operations

| Operation | Required | Optional |
|---|---|---|
| `add_chart_to_new_row` | `chartId`, `title` | `width` (12), `height` (50), `parentId` (GRID for ROOT→GRID; first TAB in `TABS.children` for ROOT→TABS), `index` (at the end) |
| `move_chart_before`, `move_chart_after` | chart, reference chart | — |
| `move_chart_to_row` | chart, `rowId` | `index` (at the end) |
| `move_chart_to_new_row` | chart | `parentId` (GRID for ROOT→GRID; first TAB in `TABS.children` for ROOT→TABS), `index` |
| `move_chart_to_tab` | chart, `tabId` | `rowId` (otherwise a new row), `index` |
| `swap_charts` | two charts | — |
| `resize_chart` | chart, `width` and/or `height` | — |
| `rename_chart_title` | chart, `title` | — |
| `add_header_before_chart` | reference chart, `text` | `headerSize` (`MEDIUM_HEADER`) |
| `upsert_header_before_chart` | reference chart, `text` | `headerSize` (`MEDIUM_HEADER`) |
| `update_header` | header, `text` and/or `headerSize` | — |
| `delete_header` | header | — |
| `delete_empty_rows` | — | — |
| `repair_parent_paths` | — | — |

- `add_chart_to_new_row` puts a chart into the report in a new row; `title` is the card caption. The chart must exist and be available to the user, must not be in the report yet, and the report must have a `time_range` filter. One package can have no more than 10 such operations. Filters that applied to all charts of the report start applying to the new chart too.
- `move_chart_before` and `move_chart_after` put a chart into the row of the reference chart next to it. A row left empty after the move is removed automatically. `delete_empty_rows` removes empty rows that were already in the report.
- `rename_chart_title` changes only the card caption in this report. The name of the chart itself is changed by `update_chart_metadata` (section `skill-charts`).
- `add_header_before_chart` adds a section header before the chart row. `upsert_header_before_chart` finds a HEADER by its full text anywhere in the report, ignoring case, and moves it before the chart row; it creates one if none matches and refuses multiple matches with `ambiguous_header`. Omitting `headerSize` sets `MEDIUM_HEADER`, including for an existing header. Header size is `SMALL_HEADER`, `MEDIUM_HEADER` or `LARGE_HEADER`.
- `swap_charts` swaps two charts.

Operations don\'t create tabs or rows, except a new row. A package doesn\'t add a new tab: if one is needed, tell the user that they can add it in BI Builder.';
$MESS['BICONNECTOR_AGENT_GUIDE_LAYOUT_BATCH_2'] = '## Layout: package rules

### Sizes

- Width from the package is from 1 to 12, height from 10 to 200. The values set by the package are checked at the end of the package.
- The sum of card widths in a row is no more than 12 if the package increased it. Otherwise the refusal names the last operation that increased the sum.
- Stretch a single chart to the full width: `width` 12. Two charts in a row get 6 each, three get 4 each, or a proportion that fits the meaning, but 12 in total.
- To put a chart into a full row, reduce the width of its neighbors with `resize_chart` in the same package. Sizes and the sum of widths are checked against the result of the package.

### Full report layout

For a new report layout, build one package: list all charts, give each a positive height and fill exactly 12 columns in each row. Typical package order:
1. moving charts to the right rows and order;
2. section headers with `add_header_before_chart` before the first chart of each section;
3. `resize_chart` for width and height;
4. `delete_empty_rows` at the end.

First fill a new empty report with charts and filters through `set_dashboard_content`, then refine the layout with a package. Add a new chart to a report with a finished layout with `add_chart_to_new_row`: calling `set_dashboard_content` again replaces the whole layout, and headers and tabs are lost.

### Version

`version` is a fingerprint of the canonical layout and filter-scope projection described in `start`. It changes when this projection changes; writing other fields or returning to a previous projection does not guarantee a new version.
- A write without `dryRun` requires `version`. If the report version is already different, the package is not applied: refusal `VERSION_CONFLICT`.
- A package that changes nothing is refused with `INVALID_ARGUMENT` and the reason `no_changes`. This means the layout is already as needed: read it and continue.
- The version only catches an edit made before the package read the report. An edit in the BI Builder interface made while the package is being written will be overwritten by the package. If the user is working with the report at the same time, agree on a pause.

### Example

Put a key figure at the top of the report across the full width and add a section header:

```json
{
  "dashboardId": 15,
  "version": "<version from the read>",
  "operations": [
    {"operation": "move_chart_to_new_row", "chartId": 42, "index": 0},
    {"operation": "resize_chart", "chartId": 42, "width": 12, "height": 30},
    {"operation": "add_header_before_chart", "referenceChartId": 42, "text": "Key figures"},
    {"operation": "delete_empty_rows"}
  ]
}
```

The IDs in the example are placeholders: take them from the read response.

### Summary for the user

Don\'t retell the package `summary` to the user line by line. Describe the result in words: which sections, which charts in which order and how wide.';
$MESS['BICONNECTOR_AGENT_GUIDE_LAYOUT_BATCH_TITLE'] = 'Layout: operation package';
$MESS['BICONNECTOR_AGENT_GUIDE_LAYOUT_READ_1'] = '## Layout: reading a report

The layout is where the report charts are: tabs, rows, order, card width and height, section headers. The agent changes the layout with a package of operations, not by editing the report by coordinates. Layout sections:
- `layout-read`: reading and checking the layout, this section;
- `layout-batch`: the operation package, `dryRun` and version;
- `layout-refusals`: refusals and what to do about them.

Calls:
- MCP: `get_dashboard_layout` for reading, `apply_dashboard_layout` for the operation package. Both are in the `bi_dashboards` set.
- REST: `biconnector.builder.dashboard.layout.get` for reading, `biconnector.builder.dashboard.layout.apply` for the operation package.

Both entry points take the same arguments and give the same response. The same report, version and package give the same result or refusal.

### Reading

The parameter is `dashboardId`, the report ID from `list_dashboards` or `create_dashboard`. Reading changes nothing and works for a published report.

Response:
- `id`: the report;
- `published`: whether the report is published; the layout can be written only to a draft;
- `version`: the layout version, needed for writing;
- `layout.charts`: charts: `componentId`, `chartId`, `title`, `width`, `height`, `parentId`, `index`, `tabPath`;
- `layout.rows`: rows: `componentId`, `parentId`, `index`;
- `layout.tabs`: tabs: `componentId`, `title`, `parentId`;
- `layout.headers`: section headers: `componentId`, `text`, `headerSize`, `parentId`;
- `layout.others`: other elements (columns, texts, dividers): `componentId`, `type`, `parentId`, `width`;
- `warnings`: layout warnings: `code` and `componentId`.

`componentId` is the card ID in the layout. `chartId` is the chart ID from `list_charts`. Operations accept either of them. The chart `title` is the card caption in this report. `index` is the position among siblings inside the parent, starting from zero. `tabPath` lists the tabs the chart is in. The root of the report grid is `GRID_ID`.

Width is in grid columns from 1 to 12: a row has 12 columns. Height is in relative units from 10 to 200.

### Warnings

`warnings` don\'t prevent reading the report. Some warnings are fixed by service operations of the package:
- `empty_row`: an empty row; fixed by `delete_empty_rows`;
- `parent_path`: the parent path of a card doesn\'t match the structure; fixed by `repair_parent_paths`;
- `empty_header`: a header without text; fix it with `update_header` or delete it with `delete_header`.

Structural violations block writing: no root, a cycle, duplicates or unknown elements in the structure, an unreachable card, a chart without `chartId`. The agent doesn\'t repair such a report. Tell the user that the report layout must be fixed in BI Builder, and continue working with the data.

### Report reading order

A good layout leads the user from a signal to a cause and an action:
1. key figures (`big_number`): the first row;
2. overview: the main comparison charts;
3. trends: charts over time;
4. details: a table across the full row width.

Check in the read response that:
- charts are in the agreed sections, on the right tabs and in the right order;
- there are no empty rows or empty headers;
- a single chart in a row takes the full width, and the charts of one row fill it;
- charts in one row have the same height if they are related in meaning;
- charts with long labels and tables are wide enough;
- a copy of a chart for side-by-side comparison is next to the original, if the user asked to compare.

The response doesn\'t show how the report looks on screen, such as truncated labels and overlaps. Ask the user to look at the report after the write.';
$MESS['BICONNECTOR_AGENT_GUIDE_LAYOUT_READ_TITLE'] = 'Layout: reading a report';
$MESS['BICONNECTOR_AGENT_GUIDE_LAYOUT_REFUSALS_1'] = '## Layout: refusals

In MCP, a refusal comes as an error with the reason text. In REST, as `error` with `code`, `message` and `data`. A refused package writes nothing.

### Operation error

An invalid operation rejects the whole package. REST: `INVALID_ARGUMENT`, with the zero-based `index` of the operation, its `operation` and `reason` in `data`. MCP: text like `operations[2] move_chart_to_row: chart_not_found.`.

`reason` values:
- `unknown_operation`, `unknown_key`, `required_field`, `invalid_field`, `invalid_address`: the operation has a wrong form: name, an extra or missing key, value type or length. Fix the operation using the table in the `layout-batch` section.
- `chart_not_found`, `header_not_found`, `node_not_found`, `parent_not_found`: there is no chart, header, element or parent with this ID. Read the layout again and take the ID from the response.
- `ambiguous_header`: several headers were found by `currentText`. Address the header by `componentId`.
- `same_chart`: the operation refers to the same chart twice.
- `chart_already_in_layout`: the chart is already in the report. Move it instead of adding it.
- `chart_not_accessible`: the chart doesn\'t exist or the user can\'t open it.
- `no_time_range`: the report has no `time_range` filter. Add it first with `set_dashboard_content`.
- `chart_not_in_row`, `row_not_in_tab`, `invalid_parent`: an invalid position, for example a header for a chart that is not in a row, or a row in the wrong tab.
- `width`, `height`: the size is out of bounds. `row_overflow`: the sum of widths in a row is more than 12. Reduce the width of the neighbors in the same package.
- `broken_layout`: the operation broke the layout structure.
- `layout_limit`: the layout exceeded the limit on the number of elements or depth.
- `version_required`: no `version` in a write without `dryRun`.
- `no_changes`: the package changes nothing.

### Version conflict

`VERSION_CONFLICT`: the report changed after you read it. `data` contains `reason` and `version`.
- `stale`: the version is outdated; `version` is the current version of the report.
- `busy`: another call is writing the report right now.

Read the layout again, compare it with what you saw before, and build the package again from the fresh response. Don\'t blindly resend the old package with the new version: IDs and positions may have changed. If a person changed the report, show the user what changed and agree on how to continue.

### Report and access

- `PUBLISHED_REPORT`: the report is published, and the layout can be written only to a draft. Reading and `dryRun` work. Make a draft copy with the `biconnector.builder.dashboard.copy` method and edit it. MCP has no copy: ask the user to copy the report or, with their separate consent, unpublish it with `unpublish_dashboard`.
- `NOT_CUSTOM`: the report is a system one or from Market. Work with a copy.
- `NOT_FOUND`: the report doesn\'t exist.
- `ACCESS_DENIED`: no permission to view or edit the report. Ask the user to request the permission; don\'t change permissions yourself.
- `FEATURE_DISABLED`: BI Builder is not available on the plan.

### Limits and structure

`DOMAIN_RULE`:
- `data` has `limit` and `value`: a limit is exceeded: the size of the source layout, the response or the write, the number of elements or the nesting depth. The report is too large for a package: tell the user.
- `rule: broken_layout` and `problems`: the report layout structure is broken; a list of lines in the `<код>:<componentId>` form. Writing is blocked. Tell the user that the layout must be fixed in BI Builder.
- `rule: broken_source`: the report layout data can\'t be read: the layout JSON is broken or not an object. Writing is blocked. Tell the user.
- `rule: incomplete_layout`: a chart linked to the report is missing from the layout. The package and `dryRun` are refused before writing; there is no automatic repair. A draft can be rebuilt with `set_dashboard_content` or `biconnector.builder.dashboard.content.set` with the full list of charts, only with explicit user consent: this replaces the whole content. A published report is opened and saved by the user in BI Builder. Then read the layout again.

### BI failures

- `BI_UNAVAILABLE` with `reason: write_unknown`: it is unknown whether the package was written. Don\'t repeat the package: read the layout again. If the version equals the predicted one, the package was written; if it equals the previous one, repeat the package with this version.
- `BI_UNAVAILABLE` with `reason: ai_tools_disabled`: BI AI tools are turned off in the Bitrix24. Retrying won\'t help.
- `BI_UNAVAILABLE` with `reason: chart_membership_unknown`: BI did not confirm which charts are linked to the report. The package was not applied. Don\'t repeat it blindly: read the layout again. If `warnings` still has `chart_membership_unknown`, don\'t write the layout and tell the user that the report content can\'t be checked right now.
- Otherwise `BI_UNAVAILABLE`: BI didn\'t respond or the report is being prepared. Try again later.
- `RATE_LIMIT_EXCEEDED`: the call limit is exceeded. Try again in `retryAfter` seconds.';
$MESS['BICONNECTOR_AGENT_GUIDE_LAYOUT_REFUSALS_TITLE'] = 'Layout: refusals';
$MESS['BICONNECTOR_AGENT_GUIDE_REF_MCP_CHARTS_1'] = '## MCP reference: `bi_charts` tool set

Tools for charts. A chart is built on a dataset and shown in reports. Common refusals and the two-step confirmation with `confirm` are described in the `start` section.

### `list_charts`

**Purpose.** Lists the charts in this Bitrix24. Call it before creating a chart to avoid a duplicate, and to find a chart for a report.

**Parameters.**
- `limit`: integer from 1 to 50, default 20. Page size; values above 50 are reduced to 50.
- `offset`: integer from 0, default 0. Rounded down to a multiple of `limit`.

**Result.** `charts`: a list of `{id, chart_name, viz_type, dataset_id, description}`; descriptions are cut to 200 characters. Also `total`, `limit`, `offset` (the actual offset) and `has_more`. If `has_more: true`, request the next page with `offset` increased by `limit`.

**Errors.** No BI access permission: "Access denied: ACTION_BIC_ACCESS is required." BI did not respond: "The BI request could not be completed right now"; try again later.

### `get_chart`

**Purpose.** Returns the configuration of one chart: title, description, type, dataset, owners, reports and query fields. Call it before `replace_chart_config`, because that tool replaces the whole configuration.

**Parameters.**
- `chartId`: integer from 1, required. The `id` from `list_charts`.

**Result.** `id`, `name`, `description`, `viz_type`, `dataset_id`, `datasource_type`, `params`, `owners`, `dashboards`. `params` keeps only query fields, such as metrics, dimensions, columns, X axis, filters, `row_limit` and `time_range`; styling is removed. `dashboards`: a list of `{id, title}` for the reports that contain this chart. Here `id` is the report ID in BI, not the Bitrix24 report `id` from `list_dashboards`.

**Errors.** No BI access permission. Empty `chartId`. The chart was not found or BI did not respond: "The BI request could not be completed right now".

### `create_chart`

**Purpose.** Creates a chart on an existing dataset. Types: `bar`, `line`, `scatter`, `pie`, `table`, `big_number`. Steps: pick a dataset with `list_datasets`; get the real column names, with `get_bi_table_schema` for a physical dataset or from the SELECT in `sql` for a virtual one; choose a date column for `temporalColumn`; then call the tool. Don\'t guess column names: they are case-sensitive.

**Parameters.**
- `name`: string, required, not empty. Chart title.
- `datasetId`: integer from 1, required. The `id` from `list_datasets`.
- `vizType`: required, one of the types above.
- `temporalColumn`: string, required. The date column the chart uses to respond to the report\'s date filter.
- `metrics`: list of `{column, aggregate, label}`; `aggregate` is `SUM`, `AVG`, `COUNT`, `COUNT_DISTINCT`, `MIN` or `MAX`. Required for all types except a `table` without aggregation; `pie` and `big_number` take exactly one metric.
- `dimensions`: list of grouping columns. `pie` needs at least one.
- `xAxis`: dataset column for the X axis of `bar`, `line`, and `scatter`. Use a date for trends or a category for comparisons. If omitted, the first column from `dimensions` is used. Set `temporalColumn` separately.
- `filters`: list of `{column, operator, value}`. Operators: `=`, `!=`, `<`, `>`, `<=`, `>=`, `in`, `not_in`, `like`, `is_null`, `is_not_null`, `between`. Filter date columns only with `between`.
- `description`: string, chart description.
- `rowLimit`: integer from 1 to 50000. Defaults: 100 for `pie`, 1000 for `table`, 10000 for other types.
- `sortBy`: `metric` (the first metric) or `xAxis`; `sortDirection`: `asc` or `desc` (default). `bar`, `line`, `scatter`: only without a second dimension; `pie`: only `metric`, descending; `table` with metrics: `metric`. `xAxisTitle`, `yAxisTitle`: axis titles of `bar`, `line`, `scatter`, up to 100 characters. `showLegend`: `false` hides the legend; `legendPosition`: `top`, `bottom`, `left` or `right` (`bar`, `line`, `scatter`, `pie`). `numberFormat`: value format `SMART_NUMBER`, `,d`, `,.1f`, `,.2f`, `.1%`, `.2%`, `$,.2f` or `.3s` (not for `table`). Without these fields the default look is kept; a field the type does not have is refused.

**Result.** `id`, `name`, `viz_type`, `dataset_id` of the new chart.

**Errors.** BI Builder is not available on the current plan: "BI Builder feature is not enabled on this portal." No BI access permission or no report edit permission. Invalid configuration: the message gives the reason, such as an unknown `vizType`, missing `temporalColumn`, a missing metric or dimension, or an invalid item in `metrics` or `filters`. BI did not respond: "The BI request could not be completed right now".';
$MESS['BICONNECTOR_AGENT_GUIDE_REF_MCP_CHARTS_2'] = '## MCP reference: chart editing and deletion

### `update_chart_metadata`

**Purpose.** Changes the chart title and description. The type, dataset and query fields stay the same: use `replace_chart_config` for them. Works in two steps with `confirm`.

**Parameters.**
- `chartId`: integer from 1, required.
- `name`: string, not empty. If omitted, the title stays the same.
- `description`: string. An empty string clears the description; if the parameter is omitted, the description stays the same.
- `confirm`: `true` only after the user explicitly agrees.

Pass at least one of `name` and `description`.

**Result.** Without confirmation: a preview with `name` and `description` as `{old, new}`. With confirmation: `id`, `name` and `description` if it was passed.

**Errors.** BI Builder is not available on the current plan. No BI access permission. Nothing to change: "Nothing to update". Empty `name`. The user cannot edit any report that contains this chart, which also applies to a chart with no reports: "You can edit this chart only if you have edit rights on at least one dashboard that uses it." The chart was not found or BI did not respond: "The BI request could not be completed right now".

### `replace_chart_config`

**Purpose.** Replaces the whole chart configuration: type, dataset, metrics, dimensions, X axis, filters, `rowLimit` and date column. Any field you don\'t pass gets its default value, not the previous one. So read the chart with `get_chart` first and pass everything you need to keep. The title and description stay the same. Works in two steps with `confirm`.

**Parameters.**
- `chartId`: integer from 1, required.
- `datasetId`, `vizType`, `temporalColumn`: required, same as for `create_chart`.
- `metrics`, `dimensions`, `xAxis`, `filters`, `rowLimit`, `sortBy`, `sortDirection`, `xAxisTitle`, `yAxisTitle`, `showLegend`, `legendPosition`, `numberFormat`: same as for `create_chart`.
- `confirm`: `true` only after the user explicitly agrees.

**Result.** Without confirmation: a preview with `name`, `newVizType`, `newDatasetId` and `impact`. With confirmation: `id`, `name`, `viz_type`.

**Errors.** Same as for `update_chart_metadata`, except "Nothing to update". Invalid configuration: the message gives the reason, as for `create_chart`.

### `delete_chart`

**Purpose.** Permanently deletes a chart and removes it from all reports. The reports themselves and their other charts are kept. Works in two steps with `confirm`.

**Parameters.**
- `chartId`: integer from 1, required.
- `confirm`: `true` only after the user explicitly agrees.

**Result.** Without confirmation: a preview with `name`, `dashboards` (the reports that contain the chart) and `impact`. With confirmation: `{deleted: true, id, name}`. If the chart is already deleted: `deleted: true` and `already_deleted: true`.

**Errors.** BI Builder is not available on the current plan. No BI access permission. The user cannot edit any report that contains this chart. The limit of irreversible operations is exceeded: "Destructive limit exceeded". BI did not respond: "The BI request could not be completed right now".';
$MESS['BICONNECTOR_AGENT_GUIDE_REF_MCP_CHARTS_TITLE'] = 'MCP reference: charts';
$MESS['BICONNECTOR_AGENT_GUIDE_REF_MCP_DASHBOARDS_1'] = '## MCP reference: `bi_dashboards` set

A dashboard is a BI Builder dashboard; get its Bitrix24 `id` from `list_dashboards`/`create_dashboard`. Shared errors and `confirm` rules are described in `start`.

### `list_dashboards`

**Purpose.** Lists dashboards the user can view; find the dashboard before working with it.

**Parameters.**
- `query`: optional string. Substring of the dashboard title or description.
- `offset`: integer ≥0, default 0. Dashboards to skip; up to 50 dashboards per page.

**Result.** `dashboards` lists `{id, title, type, description, requiresScope}`, followed by `has_more` and `total`, the total accessible dashboard count. For `has_more: true`, repeat with `offset` +50. `requiresScope: true` means an object scope (task flow, workflow template); first call `search_dashboard_parameters`.

**Errors.** General errors only. Users without dashboard permissions get an empty list.

### `search_dashboard_parameters`

**Purpose.** Lists dashboard parameter values: objects the user can select for a dashboard with `requiresScope: true`. Does not query data.

**Parameters.**
- `dashboardId`: required integer ≥1.
- `search`: string ≤200 characters. Case-insensitive substring of a value\'s name.
- `offset`: integer, default 0. Value page offset when a parameter has `hasMore: true`.

**Result.** `dashboardId`, `required` and `parameters`, a list of `{paramCode, paramTitle, availableValues, offset, hasMore}`; `availableValues` contains each value\'s `id` and `name`. With `required: false`, there are no parameters: proceed to `get_dashboard_meta`. Otherwise, show the values and pass the selection in `urlParams`: `{"<paramCode>": <id>}`.

**Errors.** Missing dashboard: "Dashboard not found." No view permission: "Access denied." A Market dashboard without an active subscription or a dashboard unavailable on the plan returns an access refusal with the reason in the text.

### `get_dashboard_meta`

**Purpose.** Reads dashboard structure, aggregates and filters without data rows. Use after `list_dashboards`. Set an explicit period from the first call as in `start`.

**Parameters.**
- `dashboardId`: required integer ≥1.
- `appliedFilters`: list of `{name, value}`. Period: `name` is `period`, `value` is `{"from":"YYYY-MM-DD","to":"YYYY-MM-DD"}`, at most 366 days. Column filter: `name` is a column from `available_filters[].column`, `value` is a value list. See `start` for the period rule.
- `urlParams`: object with dashboard parameter values, such as `{"tasks_flows_flow_id": 28}`. The server supplies global parameters such as `current_user`.

**Result.** `dashboard`: `{id, title}`; `caller_filters`: applied filters; `charts`: charts with `id`, `name`, `kind`, `viz_label`, `tab_path`, `description`, `stats`, `stats_omitted`, `column_descriptions`; `available_filters`: filters with `name`, `kind`, `column`, `default`, `passthrough`, `allowed_values`. Filter `kind`: `date_range`, `values_list` or `grain`. There may be `meta` with `period`, `charts_with_stats` and `charts_total`, plus top-level `filter_coverage`. Each filter can have `chartIds`, the IDs from the response in the UI scope. `[]` means the scope is empty. The field is omitted if the scope is unknown. A supplied `period` applies to all charts requested with `get_chart_data`.

**Errors.**
- Missing dashboard or access denied: as for `search_dashboard_parameters`.
- BI or dashboard is preparing: "BI is preparing" or "Dashboard is preparing". Retry later.
- Temporarily unavailable: "Dashboard is temporarily unavailable". Retry or select another dashboard.
- BI Builder instance limit per license key reached: "Maximum number of BI Builder instances reached".
- Unknown filter name: `unknown_filter_names` with `validFilterColumns`. Invalid period: "Invalid period filter" or "Period exceeds 1 year".
- Required dashboard parameter missing: `missing_url_parameter`; invalid value: `invalid_url_parameter`. The response includes `availableValues`; show them to the user.
- BI refused the request with a readable reason: the reason text is returned unchanged.

### `get_dashboard_layout`

**Purpose.** Reads the layout without changes, including published dashboards; contract: `start`.

**Parameters.** `dashboardId`: required integer ≥1, dashboard ID in Bitrix24.

**Result.** `id`, `published`, `version`, `layout`, `warnings` as in `start`.

**Errors.** Missing dashboard/view permission/Market subscription; dashboard unavailable on the plan; feature/BI/plan disabled; BI unavailable; missing/broken source, charts without a layout, source/node/depth/response limit exceeded. Broken tree: `warnings`. General errors: `start`.

### `apply_dashboard_layout`

**Purpose.** Saves a batch from `start` with no `confirm` step. Get approval before writing.

**Parameters.** `dashboardId`: integer ≥1; `operations`: 1..50, ≤10 adds; `version`: string for writes; `dryRun`: boolean, false by default. See `start`.

**Result.** `id`, `published`, `version`, `layout`, `warnings`, `dryRun`, `changed`, `baseVersion`, `summary` as in `start`: when writing, `version` matches the version returned by the next read; with `dryRun` it is a forecast, and the stored version does not change.

**Errors.** BI and report permissions, plan, system or Market report, or BI not ready. For a published report, write to a draft via `biconnector.builder.dashboard.copy`; dryRun works. Operation errors: `index`, `operation`, `reason`. Other refusals, including `version_required`, `no_changes`, `stale`/`busy` and `write_unknown`, are in `start`.';
$MESS["BICONNECTOR_AGENT_GUIDE_REF_MCP_DASHBOARDS_2"] = '## MCP reference: dashboard data and editing

### `get_chart_data`

**Purpose.** Data rows for up to 5 dashboard charts per call. Use after `get_dashboard_meta` only for specific rows: names, top records, column values; `stats` from that call is sufficient for a summary.

**Parameters.**
- `dashboardId`: required integer ≥1.
- `chartIds`: required list of 1 to 5 chart `id` values from `get_dashboard_meta`.
- `appliedFilters`: required list of `{name, value}` as in `get_dashboard_meta`. Choose an explicit `period` using `skill-data`.
- `urlParams`: same as in `get_dashboard_meta`.
- `rowLimit`: integer 1..300, default 20. Rows per chart.
- `offset`: integer ≥0, default 0. Next page: +`rowLimit` while `has_more: true`.
- `sortBy`: column from `column_descriptions` to sort before truncation.
- `sortOrder`: `asc` or `desc`, default `desc`. Has no effect without `sortBy`.

**Result.** `applied_filters`, `dashboard` with `title`, `charts` and `filter_coverage`. Each chart has `id`, `name`, `kind`, `viz_label`, `tab_path`, `description`, `column_descriptions`, `stats`, `slice_stable`, `columns`, `data`, `offset`, `row_limit`, `total_rows`, `has_more`. `stats`: `full` covers the whole chart, `slice` the response rows. `slice_stable: false` means an undefined order; warn about the incomplete selection. Charts not found: `missing_chart_ids`.

**Errors.** Same as `get_dashboard_meta`. More than 5 charts: "Too many charts requested". None found: "None of the requested charts were found". A chart query failure in BI: "Dashboard is temporarily unavailable".

### `get_filter_values`

**Purpose.** Lists `values_list` values by frequency for the user to choose.

**Parameters.**
- `dashboardId`: required integer ≥1.
- `filterColumn`: required string. Column from `available_filters[].column`, not the filter\'s display name.
- `search`: string ≤200 characters. Case-insensitive substring of the value.
- `appliedFilters`: as in `get_dashboard_meta`; narrow the values. See `start` for the period rule.
- `urlParams`: as in `get_dashboard_meta`.
- `limit`: integer 1..50, default 20.

**Result.** `column`, `values_for_display` for display, `values_for_filter` with exact values, `has_more`. Use `values_for_filter` unchanged in `appliedFilters[].value`.

**Errors.** Same as `get_dashboard_meta`. Empty `filterColumn`: "filterColumn is required". Unknown column: `unknown_filter_names`.

### `create_dashboard`

**Purpose.** Creates an empty draft dashboard. Use `set_dashboard_content` for charts and filters and `publish_dashboard` to publish. Get approval before creating the draft.

**Parameters.**
- `name`: required nonempty string. Dashboard name. `description`: as in REST `dashboard.add`, for new dashboards only. A reused dashboard keeps its description.

**Result.** `id`, `name`, `published: false` for a new dashboard. An existing custom dashboard by the same author with the same name returns `reused: true`, without a duplicate; `published` reflects its current status. If BI is not ready, the dashboard is created in Bitrix24 and linked to BI later.

**Errors.** Plan does not include BI Builder: "BI Builder feature is not enabled on this portal." Empty `name`. No BI access or dashboard edit permission. No dashboard groups the user can edit. BI did not respond: "The BI request could not be completed right now".

### `update_dashboard_metadata`

**Purpose.** Renames a draft dashboard. Preserves charts/filters/layout/publication. Two steps with `confirm`.

**Parameters.**
- `dashboardId`: required integer ≥1.
- `name`, `description`: as in REST `dashboard.update`; at least one is required.
- `confirm`: `true` only after explicit user approval.

**Result.** Without confirmation: preview with `name` as `{old, new}` and `impact`. With confirmation: `id`, `name`, `published`.

**Errors.** Published dashboard is refused at preview: "Dashboard is published and cannot be edited in place". Create a draft copy only through REST `biconnector.builder.dashboard.copy`. Alternative with explicit approval: `unpublish_dashboard`, edit, then `publish_dashboard`.

Common MCP write errors: `start`.';
$MESS['BICONNECTOR_AGENT_GUIDE_REF_MCP_DASHBOARDS_3'] = '## MCP reference: dashboard content, publication and deletion

### `set_dashboard_content`

**Purpose.** Completely replaces a draft\'s chart layout and/or filters: supply the full list. Preserves name/publication. Two steps with `confirm`.

**Parameters.**
- `dashboardId`: required integer ≥1.
- `charts`: full dashboard chart list. Item: `chartId` required; `width` 1..12, default 6; `height` 10..200, default 50; `sliceName` is the chart label in the dashboard. Order is left to right; a width sum >12 starts a new row.
- `filters`: full filter list. Item: `name` required; `filterType` required: `time_range`, `value` or `range`; `datasetId` and `column` for `value` and `range`; `chartIds` lists charts covered by the filter, defaulting to all charts in the call; `defaultValue` required for `time_range`, for example `Last day` or `2024-01-01 : 2024-01-02`.
- `confirm`: as in `start`.

Requires `charts` and/or `filters`, always with `time_range`. Supply `charts` and `filters` together for the first charts. If the user did not specify a period, choose one using `skill-data`.

**Result.** Without confirmation: preview with `name`, `impact`, `charts_count` and `filters_count`. With confirmation: `id`, `name`, `published`, `charts_count`, `filters_count` (null for an omitted part).

**Errors.** Neither `charts` nor `filters`: "Nothing to update". No `time_range` with nonempty `defaultValue` in `filters`. Only `charts` supplied and no `time_range` filter in the dashboard. Invalid `charts` or `filters` item: text identifies the item number and reason. Published dashboard: same refusal at preview and same copy/unpublish choice as `update_dashboard_metadata`; otherwise, common MCP write errors in `start`.

### `publish_dashboard`

**Purpose.** Publishes a draft for other users; repeating makes no change. Preserves charts/filters/name. Two steps with `confirm`.

**Parameters.**
- `dashboardId`: required integer ≥1.
- `confirm`: as in `start`.

**Result.** Without confirmation: preview with `name` and `impact`. With confirmation: `id`, `name`, `published: true`.

**Errors.** No `time_range` filter in the dashboard: first add it through `set_dashboard_content`. Otherwise, common MCP write errors in `start`.

### `unpublish_dashboard`

**Purpose.** Hides the dashboard from others and returns it to drafts; all public links are permanently revoked. Does not change an existing draft. After a failure, repeating resumes from the failed step. Two steps with `confirm`.

**Parameters.**
- `dashboardId`: required integer ≥1.
- `confirm`: as in `start`.

**Result.** Without confirmation: preview with `name` and `impact`. With confirmation: `id`, `name`, `published: false`.

**Errors.** Irreversible operation limit exceeded: "Destructive limit exceeded". Step failure: text names the steps already completed. Otherwise, common MCP write errors in `start`.

### `delete_dashboard`

**Purpose.** Permanently deletes a custom Bitrix24 dashboard, excluding built-in and Market dashboards. Charts remain. Two steps with `confirm`.

**Parameters.**
- `dashboardId`: required integer ≥1.
- `confirm`: as in `start`.

**Result.** Without confirmation: preview with `name` and `impact`. With confirmation: `{deleted: true, id, name}`. Already deleted: `deleted: true` and `already_deleted: true`. If copies exist, neither step deletes anything: `requiresConfirmation: false`, `possible: false`, `reason: "has_copies"`; tell the user deletion is blocked.

**Errors.** No delete permission: "Access denied: ACTION_BIC_DASHBOARD_DELETE is required to delete dashboards." Irreversible operation limit exceeded: "Destructive limit exceeded". Otherwise, common MCP write errors in `start`.

### `get_bi_guide`

**Purpose.** This guide: table of contents or a section. Available in every BI set.

**Parameters.**
- `section`: optional string. Section ID from the table of contents. Omit to get the table of contents.

**Result.** Markdown: table of contents with rules/sections/bytes or section text; after `---`: `revision`, `language`, `next`. Pass `section`=`next` until `—`.

**Errors.** Unknown section: text lists the allowed sections. Broken section in this module revision: retrying will not help; read other sections. The tool is not listed if the guide is disabled or the user has no BI access.';
$MESS['BICONNECTOR_AGENT_GUIDE_REF_MCP_DASHBOARDS_TITLE'] = 'MCP reference: reports';
$MESS["BICONNECTOR_AGENT_GUIDE_REF_MCP_DATASETS_1"] = '## MCP reference: `bi_datasets` tool set

Tools for datasets. A dataset is the data source of a chart: a physical BI table or a virtual dataset based on SQL. Common refusals and the two-step confirmation with `confirm` are described in the `start` section.

### `list_datasets`

**Purpose.** Lists the datasets in this Bitrix24. Call it before creating a dataset to avoid a duplicate, and to pick a dataset for a chart.

**Parameters.**
- `limit`: integer from 1 to 50, default 20. Page size; values above 50 are reduced to 50.
- `offset`: integer from 0, default 0. Rounded down to a multiple of `limit`.

**Result.** `datasets`: a list of `{id, table_name, schema, is_virtual, description, sql_preview}`. `schema` and `sql_preview` are not always present; descriptions and SQL are cut to 200 characters. Also `total`, `limit`, `offset` and `has_more`.

**Errors.** No BI access permission: "Access denied: ACTION_BIC_ACCESS is required." BI did not respond: "The BI request could not be completed right now".

### `get_dataset`

**Purpose.** Returns the full description of one dataset, including its columns. Read-only.

**Parameters.**
- `datasetId`: integer from 1, required. The `id` from `list_datasets`.

**Result.** `id`, `table_name`, `description`, `is_virtual`, `sql` and `columns`: a list of `{name, type, is_dttm, verbose_name, description}`; the last two fields are not always present. `is_dttm: true` marks a date column.

**Errors.** BI Builder is not available on the current plan. No BI access permission. Empty `datasetId`. The dataset does not exist: "Dataset with id=… was not found". BI did not respond: "The BI request could not be completed right now".

### `create_virtual_dataset`

**Purpose.** Creates a virtual dataset that selects columns from one physical BI table. Steps: find the table with `list_bi_tables`, check its columns with `get_bi_table_schema` and make sure the name is not taken with `list_datasets`. Stop if the table is missing or inaccessible. A refusal for one table does not mean BI is down. If the schema lookup worked but creation reports BI is unavailable (REST: `BI_UNAVAILABLE`), retry at most once, following `retryAfter` if present. If the retry fails, report the reason.

**Parameters.**
- `datasetName`: string, required. The name must be unique in this Bitrix24.
- `sourceTable`: string, required. A table from `list_bi_tables`.
- `columns`: required list of strings naming columns from the table schema. Builder trims surrounding whitespace and drops blank strings; at least one string must remain. An additional BI check requires names matching `^[A-Za-z_][A-Za-z0-9_]*$`: an invalid name causes refusal; duplicates are removed. This is a runtime rule, not a `pattern` in the catalog schema.
- `sourceSchema`: string. The table schema; if omitted, the default BI schema is used.

**Result.** `id`, `name`, `sql`, `source_table`, `source_schema`, `columns` of the new dataset.

**Errors.** BI Builder is not available on the current plan. No BI access permission or no report edit permission. Empty `datasetName`, `sourceTable` or column list. A dataset with this name already exists: the message gives its `id`, so choose another name or use that dataset. BI did not respond: "The BI request could not be completed right now".

### `create_dataset_from_sql`

**Purpose.** Creates a virtual dataset from your own SELECT query with joins, aggregates, calculated columns or subqueries. To simply select columns from one table, use `create_virtual_dataset`.

**Parameters.**
- `datasetName`: string, required. The name must be unique in this Bitrix24.
- `sql`: string, required. A single SELECT for the BI database on Trino. Write table names as `"bitrix24"."TABLE_NAME"`.

**Result.** `id`, `name` and the saved `sql` of the new dataset.

**Errors.** Same as for `create_virtual_dataset`, except that an empty `sql` replaces an empty `sourceTable`.';
$MESS["BICONNECTOR_AGENT_GUIDE_REF_MCP_DATASETS_2"] = '## MCP reference: dataset editing and deletion

### `update_dataset`

**Purpose.** Changes the SQL, name or column set of a dataset the user owns. The new list replaces the old one completely: columns missing from the list are removed, and charts that use them may break. Read the dataset with `get_dataset` first. Works in two steps with `confirm`. Before replacing the SQL or column list, read the configurations of the dependent charts. Preserve names and compatible types for the columns used in metrics, dimensions, axes, and filters, including the date column. If they need to change, agree on the corresponding chart updates.

**Parameters.**
- `datasetId`: integer from 1, required.
- `columns`: the full list of columns, optional, at least one. Item: `name`, nonempty after trimming whitespace; `type`: `INT`, `STRING`, `DOUBLE`, `DATE` or `DATETIME`.
- `sql`: the new query of a dataset made from SQL: one read-only `SELECT`. Omit to keep the current query. Columns are refreshed from the new query. If charts lack a real column or its type is incompatible with an aggregate, the call refuses with chart and column names and checks restoration; the previous state is unconfirmed without a successful read.
- `datasetName`: a new unique name, only for a dataset made from SQL. `sql` and `datasetName` can be changed independently. A physical dataset accepts `columns` updates; passing its current name after trimming whitespace makes no name change. Pass at least one of `columns`, `sql`, `datasetName`.
- `confirm`: `true` only after the user explicitly agrees.

**Result.** Without confirmation: a preview with `name`, `columns` and `impact`. With confirmation: `{updated: true, id, name, columns}`. If `sql` is supplied, the response also contains the saved `sql`. When `sql` is supplied, the preview also contains `sql`.

**Errors.** BI Builder is not available on the current plan. No BI access permission or no report edit permission. Empty `datasetId` or column list. A column has no name or an unsupported type. The dataset does not exist: "Dataset with id=… was not found". The user does not own the dataset: "You can modify or delete only datasets you own." BI did not respond: "The BI request could not be completed right now". Invalid SQL, incompatible chart dependencies, a taken or overlong name, unconfirmed saving or restoration cause refusal; see details below.

The service saves and verifies `sql` first, then `datasetName`, then supplied `columns` replaces the entire column set after SQL refresh. Omit `columns` when only changing the query. Dataset names allow at most 250 characters. Column names are trimmed on update and must be nonempty; identifier restrictions for creation from a table do not apply here. When `sql` or `datasetName` changes, a successful response contains the saved name and columns and, when `sql` is supplied, the saved query. When only `columns` changes, the response lists the requested set; existing columns keep their types. Read the dataset again to verify the actual types and letter case of names. If BI does not support saving SQL or the name, the operation refuses and verifies restoration. After a write error or an unknown outcome, read the dataset first: restoration is unconfirmed without a successful read. There is no automatic protection against concurrent changes.

`COUNT(*)` does not require a physical `*` column. `COUNT` of a real field requires that field; `SUM` requires the field to exist and have a numeric type.

When table permissions are enabled, a confirmed write of new `sql` first checks its sources as the author through the existing SQL Lab without reading rows. An explicit `SQLLAB_ACCESS_DENIED` stops the write: REST returns `ACCESS_DENIED` (403), `reason: dataset_sql_source_access_denied`; MCP returns the reason as text. A restricted table hidden by `TABLE_NOT_FOUND` is indistinguishable from a nonexistent table: REST returns `INVALID_ARGUMENT` (400), not a refusal with this reason. HTTP 403 alone does not determine this reason. Any check failure stops writing. With table permissions disabled, the previous path without this check remains. Writing SQL as the author is an additional boundary. After a source error during writing, reading must confirm restoration; do not promise restoration without it.

For REST: `INVALID_ARGUMENT` means an invalid SELECT, SQL or renaming a physical dataset, an overlong name or incompatible chart dependencies; dependency failures set `validation[].field` to `sql`. `DOMAIN_RULE` means a name conflict or BI did not save the requested SQL/name. `FEATURE_DISABLED` also covers an old BI proxy without restore support. `BI_UNAVAILABLE` means a BI failure or unconfirmed restoration. Read the message and `retryAfter`, if present, first; repeating the same write before reading the state is unsafe.

### `delete_dataset`

**Purpose.** Permanently deletes a dataset. Charts built on it will break: delete them or move them to another dataset beforehand. Works in two steps with `confirm`.

**Parameters.**
- `datasetId`: integer from 1, required.
- `confirm`: `true` only after the user explicitly agrees.

**Result.** Without confirmation: a preview with `name` and `impact`. With confirmation: `{deleted: true, id, name}`. If the dataset is already deleted: `deleted: true` and `already_deleted: true`.

**Errors.** BI Builder is not available on the current plan. No BI access permission or no report edit permission. The user does not own the dataset. The limit of irreversible operations is exceeded: "Destructive limit exceeded". BI did not respond: "The BI request could not be completed right now".';
$MESS['BICONNECTOR_AGENT_GUIDE_REF_MCP_DATASETS_TITLE'] = 'MCP reference: datasets';
$MESS['BICONNECTOR_AGENT_GUIDE_REF_MCP_TABLES_1'] = '## MCP reference: `bi_tables` tool set

Tools for BI tables and SQL queries. All three tools require report edit permission. Common refusals are described in the `start` section.

### `list_bi_tables`

**Purpose.** Lists the physical tables of the BI database. Use it to pick a source for a virtual dataset.

**Parameters.**
- `schema`: string. The schema; if omitted, the default BI schema is used.
- `limit`: integer from 1 to 50, default 20.
- `offset`: integer from 0, default 0. For the next page, add `limit`.

**Result.** `tables`: a list of `{name, type, schema}`; `type` and `schema` are not always present. Also `database_id`, `total`, `limit`, `offset` and `has_more`.

**Errors.** No report edit permission: "Access denied: report editing permission (ACTION_BIC_DASHBOARD_EDIT) is required to browse BI tables." BI did not respond: "The BI request could not be completed right now".

### `get_bi_table_schema`

**Purpose.** Returns the columns of one BI table with their names and types. Names are case-sensitive: pass them on unchanged.

**Parameters.**
- `tableName`: string, required. A table from `list_bi_tables`.
- `schema`: string. The schema; if omitted, the default BI schema is used.

**Result.** `tableName`, `schema` and `columns`: a list of `{name, type, nullable}`.

**Errors.** No report edit permission. Empty `tableName`. BI did not respond: "The BI request could not be completed right now". If BI confirms the table is missing, the error names the requested table as unavailable in BI. If BI cannot distinguish a missing table from restricted access, the error gives both possibilities.

### `execute_sql`

**Purpose.** Runs a read-only SELECT query on the BI database through SQL Lab and returns the rows. Use it for one-off questions about the data when you don\'t need a dataset or chart. First, look up tables and columns with `list_bi_tables` and `get_bi_table_schema`. Use an explicit period for every source read, including CTEs, subqueries, and UNION branches. See `skill-data`.

**Parameters.**
- `sql`: string, required. A single SELECT for the BI database on Trino, up to 50000 characters. Write table names as `"bitrix24"."TABLE_NAME"`.
- `limit`: integer from 1 to 10000, default 1000. Maximum number of rows.

**Result.** `columns` with column names and types, `rows`, `rowCount` and the applied `limit`.

**Errors.** No report edit permission. Empty or too long `sql`. No BI user to run the query. An SQL Lab error, such as a syntax error, a timeout or no access to a table, comes with the reason text: fix the query and try again.';
$MESS['BICONNECTOR_AGENT_GUIDE_REF_MCP_TABLES_TITLE'] = 'MCP reference: BI tables and SQL';
$MESS['BICONNECTOR_AGENT_GUIDE_REF_PLACEMENT_1'] = '## Dashboard groups and scopes

### `get_dashboard_placement`
**Purpose.** Read a dashboard\'s groups and scopes as the current user.
**Parameters.** Required `dashboardId` is a positive dashboard ID. Optional `contextGroupId` is a positive context ID; it does not change the dashboard view permission check when reading placement.
**Result.** `dashboardId`, `groups: [{id, name, type}]`, `scopes: [{code, name}]`. Only groups and scopes accessible to the user are returned. A hidden link missing from the response does not grant permission to remove it.
**Errors.** `NOT_FOUND`, `ACCESS_DENIED`, `INVALID_ARGUMENT`, `FEATURE_DISABLED`, `BI_UNAVAILABLE`, `RATE_LIMIT_EXCEEDED`.

### `list_dashboard_placement_options`
**Purpose.** Get placement options and permitted actions before making a change.
**Parameters.** Required `dashboardId`; optional `contextGroupId`. Both are positive IDs.
**Result.** `dashboardId`, `groups` with `id`, `name`, `type`, `selectable`, `readonly`, `groupScopes`, the `scopes` catalog, `selectedGroupIds`, `canClearGroups`, `canModify`, `canModifyScopes`, `published`. A selectable group must allow saving under the UI rules. For legacy dashboard types, existing links may appear as labels that cannot be changed. The catalog for explicit scope selection is available only in the context of a group already linked to the dashboard, with permission to change scopes. If the group operation is allowed but viewing the dashboard is denied, the response contains only `dashboardId`; this does not prohibit a permitted change from the group. In a full response, `canModify: true` means that the operation is allowed. With `canClearGroups: true`, the catalog and `selectedGroupIds` for legacy dashboard types contain only groups the user can view.
**Errors.** `NOT_FOUND`, `ACCESS_DENIED`, `INVALID_ARGUMENT`, `FEATURE_DISABLED`, `BI_UNAVAILABLE`, `RATE_LIMIT_EXCEEDED`.

### `set_dashboard_placement`
**Purpose.** Change groups or scopes using the same permissions as the UI. This tool does not create or publish a dashboard.
**Parameters.** Required `dashboardId`. Provide at least one change:
- `groupIds: [id, ...]` sets the complete selected group set;
- `membership: {groupId, action: "add" | "remove"}` changes one link. It cannot be combined with `groupIds`;
- `scopeSelection: {mode: "groups"}` recalculates scopes from groups using the UI rules for acquiring, retaining and releasing scopes;
- `scopeSelection: {mode: "explicit", groupId, codes: [code, ...]}` sets scopes explicitly. The context group must be linked to the dashboard before the operation. Adding it in the same command cannot grant this permission.
Optional `confirm` is boolean. Omitting a change field preserves its previous state exactly; `[]` means an explicit empty set if the UI allows clearing it. `null` is not allowed. Do not pass fields from another `scopeSelection` mode. Select new explicit codes only from the available catalog. Explicit writes normalize `tasks_efficiency` and `tasks_flows` to `tasks`.
**Result.** With `confirm: false` or without `confirm`, the tool returns `requiresConfirmation: true`, `action`, `id`, a safe `diff` and `confirmHint`; nothing is written. Show the user the plan and ask for confirmation. After approval, repeat the command with `confirm: true`: permissions and state are checked again. Success returns the actual accessible groups and scopes with `dashboardId` and `changed`. Without view permission, or if reading after saving is unavailable, only `dashboardId` and the confirmed `changed` are returned. Reapplying an applicable explicit set returns `changed: false`. Repeating removal of a link that is already absent is refused with `DOMAIN_RULE`.
**Errors.** The read errors above and `DOMAIN_RULE` with a safe proposal. If a group change requires a scope decision, inspect the proposal and choose `scopeSelection`; do not repeat the command blindly. The server preserves existing hidden links. In `explicit` mode, a required scope of a remaining group cannot be removed; do not guess a hidden new code and pass it explicitly — use `groups` mode. Obsolete scopes are cleaned up only on an explicit write. URL parameter values do not change.

### Goal: "Create a dashboard and show it in CRM"
Get approval before calling the creation tool.

Create the dashboard with the usual tool and keep its ID. Read its placement and options. Find an available group and CRM scope in the returned catalog; do not guess an ID or code. Prepare the change with `set_dashboard_placement`, show the plan, then apply it after confirmation. Adding requires dashboard view permission and availability under the plan; removing an existing link and setting explicit scopes from a group may be allowed without dashboard view permission. General BI access, the license and group permissions are checked through the native rules. The agent has no more access than the user. Publishing, renaming, deleting and creating without an explicitly selected group retain their existing behavior.
';
$MESS['BICONNECTOR_AGENT_GUIDE_REF_PLACEMENT_2'] = '## Dashboard groups and scopes

### `biconnector.builder.dashboard.placement.get`
**Purpose.** Read a dashboard\'s placement as the calling user.
**Parameters.** `dashboardId` is a required positive dashboard ID; `contextGroupId` is an optional positive context group ID. The method ignores this context: dashboard view permission is required regardless of it.
**Result.** `dashboardId`, `groups: [{id, name, type}]`, `scopes: [{code, name}]`; only data accessible to the user.
**Errors.** `NOT_FOUND`, `ACCESS_DENIED`, `INVALID_ARGUMENT`, `FEATURE_DISABLED`, `BI_UNAVAILABLE`, `RATE_LIMIT_EXCEEDED`.

### `biconnector.builder.dashboard.placement.options`
**Purpose.** Get available placement options and permitted changes under the UI rules.
**Parameters.** Required `dashboardId`, optional `contextGroupId`. Both are positive IDs.
**Result.** `dashboardId`, `groups` with fields `id`, `name`, `type`, `selectable`, `readonly`, `groupScopes`, the `scopes` catalog, `selectedGroupIds`, `canClearGroups`, `canModify`, `canModifyScopes`, `published`. The explicit scope catalog is returned only in the context of a group already linked to the dashboard, with permission to change scopes. For a permitted group operation without dashboard view permission, the response is limited to `{dashboardId}`. This response does not prohibit a permitted write from the group. In a full response, `canModify: true` means that the operation is allowed. With `canClearGroups: true`, the catalog and `selectedGroupIds` for legacy dashboard types contain only groups the user can view.
**Errors.** `NOT_FOUND`, `ACCESS_DENIED`, `INVALID_ARGUMENT`, `FEATURE_DISABLED`, `BI_UNAVAILABLE`, `RATE_LIMIT_EXCEEDED`.

### `biconnector.builder.dashboard.placement.update`
**Purpose.** Save placement. Unlike MCP, REST writes immediately and has no `confirm` parameter.
**Parameters.** Required `dashboardId` and at least one change field:
- `groupIds: [id, ...]` — the complete selected group set;
- `membership: {groupId, action: "add" | "remove"}` — one link; cannot be combined with `groupIds`;
- `scopeSelection: {mode: "groups"}` — scopes under the group rules;
- `scopeSelection: {mode: "explicit", groupId, codes: [code, ...]}` — explicit scopes in a group linked to the dashboard before the call.
An omitted change field is preserved exactly. An empty array explicitly clears the set if the UI allows it; `null` is not allowed. Do not mix `scopeSelection` modes. New explicit codes must be accessible to the user; `tasks_efficiency` and `tasks_flows` are normalized to `tasks` only on explicit writes.
**Result.** `dashboardId`, confirmed `changed` and the actual accessible `groups`/`scopes`. After a successful write without view permission, or if reading fails, the response contains only `dashboardId` and `changed`. Reapplying an applicable explicit set returns `changed: false`; repeating removal of an absent link is refused with `DOMAIN_RULE`.
**Errors.** `NOT_FOUND`, `ACCESS_DENIED`, `INVALID_ARGUMENT`, `DOMAIN_RULE`, `FEATURE_DISABLED`, `BI_UNAVAILABLE`, `RATE_LIMIT_EXCEEDED`. Public data for `DOMAIN_RULE` may contain only safe `dashboardId`, `changed`, `groupIds`, `scopeCodes`. If a group change requires a scope choice, use the safe proposal for the next command with an explicit `scopeSelection`. Do not infer hidden data from missing fields.

Permissions match the UI: the dashboard form checks permission to edit CUSTOM or modify the settings of a legacy type; the group context checks section management and group view permission. Adding also requires dashboard view permission and plan availability; removing an existing link and setting explicit scopes from a group do not require additional dashboard view permission. Existing hidden links are preserved. In `explicit` mode, required scopes of linked groups cannot be removed; new hidden codes cannot be passed explicitly, so use `mode: "groups"` for derived scopes. Obsolete scopes are cleaned up on explicit writes; URL parameter values are preserved. For the CRM goal, get options first, then use an available group and scope from the response. Existing create, rename, publish and delete methods are unchanged.
';
$MESS['BICONNECTOR_AGENT_GUIDE_REF_PLACEMENT_TITLE'] = 'Dashboard groups and scopes';
$MESS["BICONNECTOR_AGENT_GUIDE_REF_REST_CATALOG_1"] = '## REST reference: `catalog` resource

The general rules for responses and error codes are described at the beginning of the `ref-rest-dashboard` section.

### `biconnector.builder.catalog.get`

**Purpose.** Lists the `biconnector.builder.*` methods with the error codes of each method. `parameters` is a standalone JSON Schema of the arguments for each method; resolve local `$ref` inside that object. Check `required`, `additionalProperties` and `x-domain-rule`. `error_codes` lists codes; the method reference describes their conditions. REST writes immediately and does not accept the MCP parameter `confirm`. The method describes the API, not the account data, so it requires neither BI Builder nor user permissions. Methods of a feature that is disabled for the user are not listed. The schema defines structural constraints and `x-domain-rule`; the guide describes additional runtime checks. For example, the operation enforces the 250-character name limit on update, but the schema has no `maxLength`. The catalog describes the portal API. An external client may block individual publishing, placement, or SQL calls. Check availability on the current connection. If the client blocks a call, do not retry it. Offer the action in the BI Builder interface or another route you have verified is available.

**Parameters.** None.

**Result.** `methods`: a list of `{method, error_codes, parameters}` sorted by method name. Field methods and `biconnector.builder.catalog.get` itself are not listed. `scope: portal_rest` and `clientRestrictionsApplied: false` indicate that the catalog describes the portal\'s direct REST API without applying external client restrictions. Check your client\'s method list for callable methods.

**Errors.**
- `RATE_LIMIT_EXCEEDED` (429): the call limit is exceeded. Try again later.';
$MESS['BICONNECTOR_AGENT_GUIDE_REF_REST_CATALOG_TITLE'] = 'REST reference: method catalog';
$MESS['BICONNECTOR_AGENT_GUIDE_REF_REST_CHART_1'] = '## REST reference: `chart` resource

General rules for responses and error codes are described at the beginning of the `ref-rest-dashboard` section. Read methods check only the BI access permission. A user can change or delete a chart if they can edit at least one report that contains it.

### `biconnector.builder.chart.list`

**Purpose.** Lists charts in the account. The response is the same as for `list_charts`.

**Parameters.**
- `limit`: integer from 1 to 50, default 20. Page size.
- `offset`: non-negative integer, default 0. Rounded down to a multiple of `limit`.

**Result.** `charts`: a list of `{id, chart_name, viz_type, dataset_id, description}`. Also `total`, `limit`, `offset` (the actual offset) and `has_more`.

**Errors.** `ACCESS_DENIED` (no BI access permission), `FEATURE_DISABLED`, `BI_UNAVAILABLE` (BI did not respond), `INVALID_ARGUMENT`, `RATE_LIMIT_EXCEEDED`.

### `biconnector.builder.chart.get`

**Purpose.** Returns the configuration of a single chart. The response is the same as for `get_chart`. Call this method before `biconnector.builder.chart.config.set`, because that method replaces the entire configuration.

**Parameters.**
- `chartId`: positive integer, required. An `id` from `biconnector.builder.chart.list`.

**Result.** `id`, `name`, `description`, `viz_type`, `dataset_id`, `datasource_type`, `params`, `owners`, `dashboards`. These fields are described for `get_chart` in the `ref-mcp-charts` section.

**Errors.** `ACCESS_DENIED` (no BI access permission), `FEATURE_DISABLED`, `NOT_FOUND` (the requested chart was not found), `BI_UNAVAILABLE` (BI did not respond, or its response does not identify the requested chart), `INVALID_ARGUMENT` (invalid `chartId`), `RATE_LIMIT_EXCEEDED`.

### `biconnector.builder.chart.add`

**Purpose.** Creates a chart from an existing dataset. The response is the same as for `create_chart`. The new chart is not added to any report: to add it, use `biconnector.builder.dashboard.content.set`. How to choose a dataset and columns is described for `create_chart` in the `ref-mcp-charts` section.

**Parameters.**
- `name`: non-empty string, required. Chart name.
- `datasetId`: positive integer, required. An `id` from `biconnector.builder.dataset.list`.
- `vizType`: required. One of `bar`, `line`, `scatter`, `pie`, `table` or `big_number`.
- `temporalColumn`: string, required. The date column that the report date filter applies to.
- `metrics`, `dimensions`, `xAxis`, `filters`, `rowLimit`, `sortBy`, `sortDirection`, `xAxisTitle`, `yAxisTitle`, `showLegend`, `legendPosition`, `numberFormat`: same as for `create_chart`. The X axis can use a category. Set the date column separately in `temporalColumn`.
- `description`: string, empty by default. Chart description.

**Result.** `id`, `name`, `viz_type`, `dataset_id` of the new chart.

**Errors.** `ACCESS_DENIED` (no BI access permission or no report editing permission), `FEATURE_DISABLED`, `BI_UNAVAILABLE`, `INVALID_ARGUMENT` (invalid configuration; the message states the reason), `RATE_LIMIT_EXCEEDED`.';
$MESS['BICONNECTOR_AGENT_GUIDE_REF_REST_CHART_2'] = '## REST reference: editing charts and chart data

### `biconnector.builder.chart.update`

**Purpose.** Changes the chart title and description. Does not change the type, dataset or query fields: to change them, use `biconnector.builder.chart.config.set`. The response is the same as for a confirmed `update_chart_metadata`.

**Parameters.**
- `chartId`: integer, minimum 1, required.
- `name`: non-empty string. If omitted, the title stays the same.
- `description`: string. An empty string clears the description; if omitted, the description stays the same.

Pass at least one of `name` and `description`.

**Result.** `id`, `name` and `description` if it was passed.

**Errors.** `ACCESS_DENIED` (no permission to access BI, or no permission to edit any dashboard that contains this chart, including when the chart is not on any dashboard), `FEATURE_DISABLED`, `NOT_FOUND` (the requested chart was not found), `BI_UNAVAILABLE` (BI did not respond or its response does not identify the requested chart), `INVALID_ARGUMENT` (nothing to change or empty `name`), `RATE_LIMIT_EXCEEDED`.

### `biconnector.builder.chart.config.set`

**Purpose.** Replaces the whole chart configuration: type, dataset, metrics, dimensions, X axis, filters, `rowLimit` and the date column. Any field you do not pass gets its default value, not its previous value. Read the chart with `biconnector.builder.chart.get` first and pass everything you need to keep. Does not change the title or description. The response is the same as for a confirmed `replace_chart_config`.

**Parameters.**
- `chartId`: integer, minimum 1, required.
- `datasetId`, `vizType`, `temporalColumn`: required, same as for `biconnector.builder.chart.add`.
- `metrics`, `dimensions`, `xAxis`, `filters`, `rowLimit`, `sortBy`, `sortDirection`, `xAxisTitle`, `yAxisTitle`, `showLegend`, `legendPosition`, `numberFormat`: same as for `biconnector.builder.chart.add`.

**Result.** `id`, `name`, `viz_type`.

**Errors.** `ACCESS_DENIED` (same as for `biconnector.builder.chart.update`), `FEATURE_DISABLED`, `NOT_FOUND` (the requested chart or dataset was not found), `BI_UNAVAILABLE` (BI did not respond or its response does not identify the requested chart), `INVALID_ARGUMENT` (invalid configuration; the message gives the reason), `RATE_LIMIT_EXCEEDED`.

### `biconnector.builder.chart.delete`

**Purpose.** Permanently deletes a chart and removes it from all dashboards. The dashboards and their other charts remain. The response is the same as for a confirmed `delete_chart`.

**Parameters.**
- `chartId`: integer, minimum 1, required.

**Result.** `{deleted: true, id, name}`. If the chart is already deleted: `deleted: true` and `already_deleted: true`.

**Errors.** `ACCESS_DENIED` (same as for `biconnector.builder.chart.update`), `FEATURE_DISABLED`, `BI_UNAVAILABLE` (BI did not respond), `INVALID_ARGUMENT` (invalid `chartId`), `DESTRUCTIVE_BUDGET_EXCEEDED`, `RATE_LIMIT_EXCEEDED`.

### `biconnector.builder.chart.data.get`

**Purpose.** Returns data rows for up to 5 charts on a dashboard the user can view. The response is the same as for `get_chart_data`. Call it after `biconnector.builder.dashboard.get`, and only when the user needs specific rows.

**Parameters.**
- `dashboardId`: integer, minimum 1, required.
- `chartIds`: list of 1 to 5 integer chart `id` values from `biconnector.builder.dashboard.get`, required.
- `appliedFilters`: same as in `biconnector.builder.dashboard.get`, empty by default. Pass an explicit `period` of up to 366 days. If the user did not specify dates, choose a short range as described in `skill-data`.
- `urlParams`: same as in `biconnector.builder.dashboard.get`. For a dashboard with parameters, pass them explicitly.
- `rowLimit`: integer from 1 to 300, default 20. Rows per chart.
- `offset`: integer, minimum 0, default 0. To get the next page, increase it by `rowLimit` while `has_more: true`.
- `sortBy`: string up to 255 characters, empty by default. The column to sort by before the rows are truncated. If empty, the server order is kept.
- `sortOrder`: `asc` or `desc`, default `desc`.

**Result.** `applied_filters`, `dashboard`, `charts`, `filter_coverage` and sometimes `missing_chart_ids`. The fields are described for `get_chart_data` in the `ref-mcp-dashboards` section. For a `table` chart, compare the returned `columns` with the requested `dimensions`. If the columns differ, explain the discrepancy and report the result as incomplete.

**Errors.** `NOT_FOUND` (the dashboard does not exist), `ACCESS_DENIED`, `FEATURE_DISABLED`, `BI_UNAVAILABLE`, `INVALID_ARGUMENT` (empty `chartIds`, more than 5 charts, an `id` less than 1, none of the charts were found, plus the same reasons as for `biconnector.builder.dashboard.get`), `DOMAIN_RULE`, `RATE_LIMIT_EXCEEDED`.';
$MESS['BICONNECTOR_AGENT_GUIDE_REF_REST_CHART_TITLE'] = 'REST reference: charts';
$MESS["BICONNECTOR_AGENT_GUIDE_REF_REST_DASHBOARD_1"] = '## REST reference: `dashboard` resource

Call REST `biconnector.builder.*` methods as a webhook or OAuth application user with the `biconnector` scope. A successful response has data in `result`. A refusal has `error` with `code`, `message` and sometimes `data`. REST rejects arguments with invalid types or ranges before calling the method. If BI Builder methods are disabled for the user, the method responds as if it does not exist.

A normal REST write changes data immediately. This includes `biconnector.builder.dashboard.layout.apply` when called without preview. Get explicit user approval for the proposed work before creating, copying, editing, deleting, publishing, or unpublishing.

See `start` for the layout and its 15 operations. layout.get uses the Read quota; layout.apply uses Write, including dryRun. Without `BuilderAgentSkill`, MCP layout calls are hidden and REST returns 404 before quota checks. REST requires `BuilderRest`.

Error codes:
- `ACCESS_DENIED` (403): administrator disabled the BI tool; no BI access, object or action permission; Market subscription expired; dashboard unavailable on the plan.
- `FEATURE_DISABLED` (403): plan does not include BI Builder. Retrying will not help.
- `NOT_FOUND` (404): object does not exist: dashboard or dataset.
- `NOT_CUSTOM` (409): built-in or Market dashboard. Only dashboards created in Bitrix24 can be edited.
- `PUBLISHED_REPORT` (409): published dashboard; only drafts can be edited. Create a copy with `biconnector.builder.dashboard.copy` and edit it.
- `BI_UNAVAILABLE` (409): Bitrix24 not linked to BI yet, BI or dashboard is preparing, dashboard temporarily unavailable or BI did not respond. Read the reason: if the connection or query needs fixing, retrying without a fix will not help. After an unknown write outcome, read the state first.
- `INVALID_ARGUMENT` (400): invalid argument; text gives the reason.
- `DOMAIN_RULE` (400): BI or BI Builder refused the request; text gives the reason.
- `DESTRUCTIVE_BUDGET_EXCEEDED` (429): irreversible operation limit exceeded: at most 10 distinct objects per minute. A retry for the same object does not count toward the limit. Wait `retryAfter` seconds and retry the same call, without reporting the refusal to the user.
- `RATE_LIMIT_EXCEEDED` (429): call limit exceeded. Retry later.

### `biconnector.builder.dashboard.list`

**Purpose.** Lists dashboards the user can view. Response as in `list_dashboards`.

**Parameters.**
- `query`: string, empty by default. Substring of the title or description.
- `offset`: integer ≥0, default 0. Up to 50 dashboards per page.

**Result.** `dashboards`: list of `{id, title, type, description, requiresScope}`, `has_more`, `total`. Users without dashboard permissions get an empty list.

**Errors.** `ACCESS_DENIED`, `FEATURE_DISABLED`, `BI_UNAVAILABLE`, `INVALID_ARGUMENT`, `RATE_LIMIT_EXCEEDED`.

### `biconnector.builder.dashboard.get`

**Purpose.** Reads dashboard structure, aggregates and filters without data rows. Response as in `get_dashboard_meta`. Set an explicit period from the first call as in `start`.

**Parameters.**
- `dashboardId`: required integer ≥1.
- `appliedFilters`: list of `{name, value}`; `name` is a string, `value` an object or array. Period: `{"name": "period", "value": {"from": "YYYY-MM-DD", "to": "YYYY-MM-DD"}}`. See `start` for the period rule.
- `urlParams`: object containing dashboard parameter values.

**Result.** `dashboard`, `caller_filters`, `charts`, `available_filters` and sometimes `meta` and `filter_coverage`; fields described in `get_dashboard_meta` under `ref-mcp-dashboards`. `available_filters[].chartIds` describes the UI scope when it is known.

**Errors.** `NOT_FOUND`, `ACCESS_DENIED`, `FEATURE_DISABLED`, `BI_UNAVAILABLE`, `INVALID_ARGUMENT`: malformed `appliedFilters`, unknown filter, invalid period, missing/invalid dashboard parameter value; `DOMAIN_RULE`, `RATE_LIMIT_EXCEEDED`.

### `biconnector.builder.dashboard.filter.values`

**Purpose.** Values for one dashboard filter. Response as in `get_filter_values`.

**Parameters.**
- `dashboardId`: required integer ≥1.
- `filterColumn`: required string. Column from `available_filters[].column`.
- `search`: string ≤200 characters, empty by default.
- `limit`: integer 1..50, default 20.
- `appliedFilters`: as in `biconnector.builder.dashboard.get`. See `start` for the period rule.
- `urlParams`: as in `biconnector.builder.dashboard.get`.

**Result.** `column`, `values_for_display`, `values_for_filter`, `has_more`. Pass values from `values_for_filter` to filters.

**Errors.** `NOT_FOUND`, `ACCESS_DENIED`, `FEATURE_DISABLED`, `BI_UNAVAILABLE`, `INVALID_ARGUMENT`: empty/unknown column and the same reasons as `biconnector.builder.dashboard.get`; `DOMAIN_RULE`, `RATE_LIMIT_EXCEEDED`.

### `biconnector.builder.dashboard.parameters.search`

**Purpose.** Dashboard parameter values the user can select. Response as in `search_dashboard_parameters`.

**Parameters.**
- `dashboardId`: required integer ≥1.
- `search`: string ≤200 characters, empty by default.
- `offset`: integer, default 0. Value page offset.

**Result.** `dashboardId`, `required`, `parameters`: list of `{paramCode, paramTitle, availableValues, offset, hasMore}`.

**Errors.** `NOT_FOUND`, `ACCESS_DENIED`, `FEATURE_DISABLED`, `BI_UNAVAILABLE`, `INVALID_ARGUMENT`, `RATE_LIMIT_EXCEEDED`.

### `biconnector.builder.dashboard.layout.get`

**Purpose.** Reads an accessible dashboard\'s layout, including published dashboards, without changes. Shared contract: `start`.

**Parameters.** `dashboardId`: required integer ≥1.

**Result.** `id`, `published`, `version`, `layout`, `warnings`; nested fields and limits: `start`; REST envelope: start of this section.

**Errors.** `NOT_FOUND`, `ACCESS_DENIED`, `INVALID_ARGUMENT`: `dashboardId` is not an integer greater than 0; `DOMAIN_RULE`: broken source/no layout despite existing charts or limit exceeded, `data: {rule, problems, limit, value}` depending on the reason; `FEATURE_DISABLED`, `BI_UNAVAILABLE`, `RATE_LIMIT_EXCEEDED`. Existing structural problems: `warnings`.';
$MESS["BICONNECTOR_AGENT_GUIDE_REF_REST_DASHBOARD_2"] = '## REST reference: editing dashboards

REST: metadata, content and deletion are available only for your own drafts. MCP: the metadata and content of a published dashboard cannot be edited, but confirmed deletion is allowed. Edit a copy instead: `biconnector.builder.dashboard.copy`.

### `biconnector.builder.dashboard.add`

**Purpose.** Creates an empty draft. Response as in `create_dashboard`. Charts/filters: `biconnector.builder.dashboard.content.set`.

**Parameters.**
- `name`: required string, 1 to 128 characters. Dashboard title.
- `description`: optional string up to 2000 characters. Only for a new dashboard; the same as in the "General" form of the dashboard, returned in the response. With `reused: true`, the previous description is kept.

**Result.** New dashboard: `id`, `name`, `published: false`. If you already have your own dashboard with the same title: `reused: true`, no duplicate is created; `published` is its current status. The method first finishes setting up in BI any dashboard that a previous call left incomplete.

**Errors.** `ACCESS_DENIED`: no BI access permission or dashboard edit permission, or no dashboard groups the user can edit; `FEATURE_DISABLED`, `BI_UNAVAILABLE`, `INVALID_ARGUMENT`: empty `name`; `RATE_LIMIT_EXCEEDED`.

### `biconnector.builder.dashboard.update`

**Purpose.** Renames a draft dashboard or changes its description. Does not change charts, filters or publication. Response as in `update_dashboard_metadata` with confirmation.

**Parameters.**
- `dashboardId`: required integer ≥1.
- `name`: optional string, 1 to 128 characters. New title.
- `description`: optional string up to 2000 characters. New description, as in the "General" form of the dashboard; an empty string clears it. At least one of `name` and `description` is required, otherwise `INVALID_ARGUMENT` "Nothing to update". The changed description is returned in the response; `biconnector.builder.dashboard.get` returns a non-empty description in `dashboard.description`.

**Result.** `id`, `name`, `published`.

**Errors.** `NOT_FOUND`, `ACCESS_DENIED`: no permission to edit the dashboard; `NOT_CUSTOM`, `PUBLISHED_REPORT`, `FEATURE_DISABLED`, `BI_UNAVAILABLE`, `INVALID_ARGUMENT`: empty `name`; `RATE_LIMIT_EXCEEDED`.

### `biconnector.builder.dashboard.content.set`

**Purpose.** Replaces the chart layout, the filters or both in a draft dashboard. The replacement is complete: pass the whole list every time. Does not change the title or publication. Response as in `set_dashboard_content` with confirmation.

**Parameters.**
- `dashboardId`: required integer ≥1.
- `charts`: the whole list of dashboard charts, up to 50 items. Item as in `set_dashboard_content`: `chartId`, `width`, `height`, `sliceName`.
- `filters`: the whole list of filters, up to 20 items. Item as in `set_dashboard_content`: `name`, `filterType`, `datasetId`, `column`, `chartIds`, `defaultValue`.

Pass at least one of `charts` and `filters`; both are lists, not objects. The dashboard must always have a `time_range` filter with a non-empty `defaultValue`. When you add the first charts, pass `charts` and `filters` together. To rename the dashboard, call `biconnector.builder.dashboard.update`.

**Result.** `id`, `name`, `published`, `charts_count` and `filters_count`: the number of charts and filters passed, or `null` if that part was not passed.

**Errors.** `NOT_FOUND`, `ACCESS_DENIED`, `NOT_CUSTOM`, `PUBLISHED_REPORT`, `FEATURE_DISABLED`, `BI_UNAVAILABLE`, `INVALID_ARGUMENT`: neither `charts` nor `filters` passed, a part passed as an object, more than 50 charts or 20 filters, no `time_range` filter, invalid item (the text gives the item number and the reason); `RATE_LIMIT_EXCEEDED`.

### `biconnector.builder.dashboard.copy`

**Purpose.** Copies a dashboard the user can open into a new draft. The copy gets the tags, scopes, parameters and groups of the source dashboard. Permissions of the source dashboard are carried over to the copy only for the user\'s roles, as when copying in the interface.

The copy uses the same charts as the original: `dashboard.copy` does not copy them, and any edit to a shared chart changes it in all dashboards. To change only the copy, first replace the shared charts with separate ones via `dashboard.content.set` or the layout; do not change the shared charts until they are replaced.

**Parameters.**
- `dashboardId`: required integer ≥1.

**Result.** `id`, `name`, `published: false` of the copy. The copy title is built the same way as when copying in the interface.

**Errors.** `NOT_FOUND`: the dashboard does not exist or the user cannot open it; `ACCESS_DENIED`: no permission to copy the dashboard; `FEATURE_DISABLED`, `BI_UNAVAILABLE`: the dashboard is not linked to BI yet or BI did not respond; `INVALID_ARGUMENT`; `RATE_LIMIT_EXCEEDED`.

### `biconnector.builder.dashboard.delete`

**Purpose.** Permanently deletes a draft dashboard created in this Bitrix24. The dashboard charts are kept. A published dashboard can be deleted only by a user in the BI Builder interface. Response as in `delete_dashboard` with confirmation.

**Parameters.**
- `dashboardId`: required integer ≥1.

**Result.** `{deleted: true, id, name}`. If the dashboard is already deleted: `deleted: true` and `already_deleted: true`.

**Errors.** `ACCESS_DENIED`: no permission to delete the dashboard; `FEATURE_DISABLED`, `NOT_CUSTOM`, `PUBLISHED_REPORT`: the dashboard is published; `BI_UNAVAILABLE`, `DOMAIN_RULE`: the dashboard has copies, `data` contains `reason: "has_copies"`, delete the copies first; `DESTRUCTIVE_BUDGET_EXCEEDED`: `data` contains `retryAfter`, the number of seconds to wait before retrying; `INVALID_ARGUMENT`; `RATE_LIMIT_EXCEEDED`.

### `biconnector.builder.dashboard.layout.apply`

**Purpose.** An atomic batch of 15 layout operations from `start`. Get approval for the batch before writing. `dryRun` previews without writing and also works for published dashboards.

**Parameters.** `dashboardId`: required integer ≥1; `operations`: required list of 1..50 items, at most 10 additions; `version`: string, required for writing; `dryRun`: boolean, false by default. Schema, selectors and defaults: `start`.

**Result.** `id`, `published`, `version`, `layout`, `warnings`, `dryRun`, `changed`, `baseVersion`, `summary`; nested fields: `start`. After a write, the result version matches the next read; dryRun leaves the saved version unchanged.

**Errors.** `NOT_FOUND`, `ACCESS_DENIED`, `NOT_CUSTOM`, `PUBLISHED_REPORT`: only when writing, create a draft with `biconnector.builder.dashboard.copy`; `INVALID_ARGUMENT` (400): `data: {index, operation, reason}` for an operation; missing version or no changes, not tied to an operation: `validation[]` with a message, without `data.reason`; `VERSION_CONFLICT` (409): `data: {reason, version}`, `stale`/`busy`: read the layout again; `DOMAIN_RULE`: `data: {rule, problems, limit, value}` depending on the reason; `FEATURE_DISABLED`, `BI_UNAVAILABLE`: `reason: write_unknown`: read the layout again first, the write outcome is unknown; `RATE_LIMIT_EXCEEDED` with `retryAfter`. All conditions and atomicity: `start`.';
$MESS["BICONNECTOR_AGENT_GUIDE_REF_REST_DASHBOARD_3"] = "## REST reference: publishing dashboards

### `biconnector.builder.dashboard.publish`

**Purpose.** Publishes a dashboard created in this Bitrix24, making it available to other users. The response is the same as for a confirmed `publish_dashboard`; calling it again for a published dashboard returns the same response.

**Parameters.** `dashboardId`: required integer ≥1.

**Result.** `id`, `name`, `published: true`.

**Errors.** `NOT_FOUND`, `ACCESS_DENIED` (no permission to edit the dashboard), `NOT_CUSTOM`, `FEATURE_DISABLED`, `BI_UNAVAILABLE`, `INVALID_ARGUMENT`, `DOMAIN_RULE` (the dashboard has no `time_range` filter; add it with `biconnector.builder.dashboard.content.set`), `RATE_LIMIT_EXCEEDED`.

### `biconnector.builder.dashboard.unpublish`

**Purpose.** Returns the dashboard to drafts and permanently revokes all its public links. The response is the same as for a confirmed `unpublish_dashboard`.

**Parameters.** `dashboardId`: required integer ≥1.

**Result.** `id`, `name`, `published: false`.

**Errors.** `NOT_FOUND`, `ACCESS_DENIED`, `NOT_CUSTOM`, `FEATURE_DISABLED`, `BI_UNAVAILABLE`, `INVALID_ARGUMENT`, `DOMAIN_RULE` (unpublishing was only partially completed: the completed steps are in `data.completed`; retry the request), `DESTRUCTIVE_BUDGET_EXCEEDED` (the limit is shared with MCP; `data` contains `retryAfter`), `RATE_LIMIT_EXCEEDED`.";
$MESS['BICONNECTOR_AGENT_GUIDE_REF_REST_DASHBOARD_TITLE'] = 'REST reference: reports';
$MESS["BICONNECTOR_AGENT_GUIDE_REF_REST_DATASET_1"] = '## REST reference: `dataset` resource

The general rules for responses and error codes are described at the beginning of the `ref-rest-dashboard` section. Read methods check only the BI access permission. Creating a dataset requires the report editing permission, and a user can change or delete only their own dataset.

### `biconnector.builder.dataset.list`

**Purpose.** Lists the account datasets. The response is the same as for `list_datasets`.

**Parameters.**
- `limit`: integer from 1 to 50, default 20. Page size.
- `offset`: integer from 0, default 0. Rounded down to a multiple of `limit`.

**Result.** `datasets`: a list of `{id, table_name, schema, is_virtual, description, sql_preview}`; `schema` and `sql_preview` are not always present. Also `total`, `limit`, `offset` and `has_more`.

**Errors.** `ACCESS_DENIED` (no BI access permission), `FEATURE_DISABLED`, `BI_UNAVAILABLE` (BI did not respond), `INVALID_ARGUMENT`, `RATE_LIMIT_EXCEEDED`.

### `biconnector.builder.dataset.get`

**Purpose.** Returns the full description of one dataset with its columns. The response is the same as for `get_dataset`.

**Parameters.**
- `datasetId`: integer from 1, required. An `id` from `biconnector.builder.dataset.list`.

**Result.** `id`, `table_name`, `description`, `is_virtual`, `sql` and `columns`. The fields are described for `get_dataset` in the `ref-mcp-datasets` section.

**Errors.** `NOT_FOUND` (the dataset does not exist), `ACCESS_DENIED`, `FEATURE_DISABLED`, `BI_UNAVAILABLE`, `INVALID_ARGUMENT` (invalid `datasetId`), `RATE_LIMIT_EXCEEDED`.

### `biconnector.builder.dataset.add`

**Purpose.** Creates a virtual dataset from your own SELECT query. The response is the same as for `create_dataset_from_sql`. To simply select columns of one table, use `biconnector.builder.dataset.addfromtable`.

**Parameters.**
- `datasetName`: string, required. A name unique within the account.
- `sql`: string, required. A single SELECT for the BI database on Trino. Reference tables as `"bitrix24"."TABLE_NAME"`.

**Result.** `id`, `name` and the saved `sql` of the new dataset.

**Errors.** `ACCESS_DENIED` (no BI access permission or report editing permission), `FEATURE_DISABLED`, `BI_UNAVAILABLE`, `INVALID_ARGUMENT` (empty `datasetName` or `sql`), `DOMAIN_RULE` (a dataset with this name already exists; the message gives its `id`), `RATE_LIMIT_EXCEEDED`.

### `biconnector.builder.dataset.addfromtable`

**Purpose.** Selects columns from one BI table, like `create_virtual_dataset`. Find the table with `biconnector.builder.table.list` and its schema with `biconnector.builder.table.schema.get`. Stop if the table is missing or inaccessible. For BI unavailability, follow the MCP retry rules.

**Parameters.**
- `datasetName`: string, required. A name unique within the account.
- `sourceTable`: string, required. A table from `biconnector.builder.table.list`.
- `columns`: required list of strings naming columns from the table schema. Builder trims surrounding whitespace and drops blank strings; at least one string must remain. An additional BI check requires names matching `^[A-Za-z_][A-Za-z0-9_]*$`: an invalid name causes refusal; duplicates are removed. This is a runtime rule, not a `pattern` in the catalog schema.
- `sourceSchema`: string, empty by default. The table schema; empty means the default BI schema.

**Result.** `id`, `name`, `sql`, `source_table`, `source_schema`, `columns` of the new dataset.

**Errors.** `ACCESS_DENIED`, `FEATURE_DISABLED`, `BI_UNAVAILABLE`, `INVALID_ARGUMENT` (empty `datasetName`, `sourceTable` or column list), `DOMAIN_RULE` (a dataset with this name already exists), `RATE_LIMIT_EXCEEDED`.

### `biconnector.builder.dataset.update`

**Purpose.** Changes a dataset the user owns, like a confirmed `update_dataset`. Read `biconnector.builder.dataset.get` and the dependent charts first. If you pass a column list, include compatible column types for their metrics, axes, dimensions, and filters, including the date column.

**Parameters.**
- `datasetId`: integer from 1, required.
- `columns`: the full list of columns, optional, at least one. An item has `name` and `type`: `INT`, `STRING`, `DOUBLE`, `DATE` or `DATETIME`.
- `sql`: the new query of a dataset made from SQL: one read-only `SELECT`. Omit to keep the current query. Columns are refreshed from the new query. If charts lack a real column or its type is incompatible with an aggregate, the call refuses with chart and column names and checks restoration; the previous state is unconfirmed without a successful read.
- `datasetName`: a new unique name, only for a dataset made from SQL. `sql` and `datasetName` can be changed independently. A physical dataset accepts `columns` updates; passing its current name after trimming whitespace makes no name change. Pass at least one of `columns`, `sql`, `datasetName`.

**Result.** `{updated: true, id, name, columns}`. If `sql` is supplied, the response also contains the saved `sql`.

**Errors.** `NOT_FOUND` (the dataset does not exist), `ACCESS_DENIED` (including when the user does not own the dataset), `FEATURE_DISABLED`, `BI_UNAVAILABLE`, `INVALID_ARGUMENT` (empty column list, a column without a name or with an unsupported type), `DOMAIN_RULE` (a name conflict or unconfirmed saving of SQL/name), `RATE_LIMIT_EXCEEDED`.

Writes `sql` first, then `datasetName`, then `columns` if supplied. For SQL only, omit `columns`. Names are up to 250 characters. Column names are trimmed and cannot be empty. The creation regex does not apply. With `sql` or `datasetName`, the response gives the saved name and columns. With `columns` only, it gives the requested set with existing types retained. Read again after an error to verify types, case, and restoration. Concurrent changes are not controlled.

`COUNT(*)` does not require a physical `*` column. `COUNT` of a real field requires that field; `SUM` requires the field to exist and have a numeric type.

The source check for new `sql` before writing and restoration confirmed by reading follow `update_dataset` in `ref-mcp-datasets`.

`INVALID_ARGUMENT`: invalid SELECT, SQL or rename for a physical dataset, a name that is too long, or incompatible chart dependencies (`validation[].field` is `sql`). `DOMAIN_RULE`: name taken or write unverified. `FEATURE_DISABLED`: includes a proxy without restoration support. `BI_UNAVAILABLE`: failure or unverified restoration. Read the reason and `retryAfter` if present. Read the object before retrying a write.

### `biconnector.builder.dataset.delete`

**Purpose.** Permanently deletes the user\'s own dataset. Charts based on this dataset will break: delete them or switch them to another dataset beforehand. The response is the same as for a confirmed `delete_dataset`.

**Parameters.**
- `datasetId`: integer from 1, required.

**Result.** `{deleted: true, id, name}`. If the dataset is already deleted: `deleted: true` and `already_deleted: true`.

**Errors.** `ACCESS_DENIED` (including when the user does not own the dataset), `FEATURE_DISABLED`, `BI_UNAVAILABLE`, `DESTRUCTIVE_BUDGET_EXCEEDED`, `INVALID_ARGUMENT`, `RATE_LIMIT_EXCEEDED`.';
$MESS['BICONNECTOR_AGENT_GUIDE_REF_REST_DATASET_TITLE'] = 'REST reference: datasets';
$MESS['BICONNECTOR_AGENT_GUIDE_REF_REST_GUIDE_1'] = '## REST reference: `guide` resource

The general response rules and error codes are described at the beginning of the `ref-rest-dashboard` section.

### `biconnector.builder.guide.get`

**Purpose.** Returns this guide: the table of contents or one section. The text is the same as from `get_bi_guide`. If the guide is disabled, the method responds as if it did not exist.

**Parameters.**
- `section`: string, up to 64 characters, optional. Section ID from the table of contents. Without it, the method returns the table of contents.

**Result.** Table of contents: `revision`, `language`, `rules`, `start` and `sections`, a list of `{id, title, bytes}`. Section: `revision`, `language`, `id`, `title`, `text` and `next`, which is the next section or `null` after the last one.

**Errors.**
- `NOT_FOUND` (404): the section does not exist. `data` contains `section` and `allowed`, the list of valid sections.
- `ACCESS_DENIED` (403): an administrator has disabled the BI tool or the user has no BI access permission.
- `FEATURE_DISABLED` (403): BI Builder is not available on the current plan.
- `BI_UNAVAILABLE` (409): the section is broken in this edition of the module, and `data` contains `section`; retrying won\'t help. The same code without `section` in response to a table of contents request, with a message about the table of contents of the guide, means the rules are broken; retrying won\'t help. Otherwise, the code without `section` means Bitrix24 is not connected to BI yet.
- `INVALID_ARGUMENT` (400): `section` is longer than 64 characters.
- `RATE_LIMIT_EXCEEDED` (429): the call limit is exceeded.';
$MESS['BICONNECTOR_AGENT_GUIDE_REF_REST_GUIDE_TITLE'] = 'REST reference: guide';
$MESS["BICONNECTOR_AGENT_GUIDE_REF_REST_SQL_1"] = '## REST reference: `sql` resource

The general rules for responses and error codes are described at the beginning of the `ref-rest-dashboard` section.

### `biconnector.builder.sql.execute`

**Purpose.** Runs one read-only query against the BI database through SQL Lab and returns the rows. The response is the same as for `execute_sql`. Use it for one-off questions about the data without a dataset or a chart. Look up tables and columns with `biconnector.builder.table.list` and `biconnector.builder.table.schema.get`. The method requires the dashboard editing permission and an enabled `SqlLabRest`. Send it as a separate request, not in a `batch`: inside a batch, the Bitrix24 Proactive Filter can distort the query text. Use an explicit period for every source read, including CTEs, subqueries, and UNION branches. See `skill-data`.

**Parameters.**
- `sql`: required string. One `SELECT` or `WITH … SELECT` for the BI database on Trino, up to 50000 characters. Specify tables as `"bitrix24"."TABLE_NAME"`.
- `limit`: integer from 1 to 10000, default 1000. The maximum number of rows.

**Result.** `columns` (column names and types), `rows`, `rowCount`, the applied `limit` and `truncated`: `true` means the rows were cut off by the limit, `null` means this is unknown.

**Errors.** `ACCESS_DENIED` (`SqlLabRest` is disabled, no dashboard editing permission, no BI user or the call came neither through a webhook nor through an app; if the query uses a table the user has no permission to access, remove that table), `FEATURE_DISABLED`, `BI_UNAVAILABLE` (`data.reason` is `sql_timeout`: the query ran too long, simplify it or reduce `limit`; or `sql_unavailable`: SQL Lab is unavailable right now, try again later), `INVALID_ARGUMENT` (empty `sql` or longer than 50000 characters, `limit` outside 1..10000, a query that is not read-only or has an error: the text gives the reason, fix the query), `RATE_LIMIT_EXCEEDED` (the SQL Lab limit shared with `biconnector.sqllab.execute`: 10 queries per minute and one at a time per user, 20 and 2 per app or webhook, 30 and 3 per Bitrix24; try again later).';
$MESS["BICONNECTOR_AGENT_GUIDE_REF_REST_SQL_TITLE"] = "REST reference: SQL query";
$MESS['BICONNECTOR_AGENT_GUIDE_REF_REST_TABLE_1'] = '## REST reference: `table` resource

The general rules for responses and error codes are described at the beginning of the `ref-rest-dashboard` section. Tables are physical tables of the BI database, the sources of new datasets. Both methods require the report editing permission.

### `biconnector.builder.table.list`

**Purpose.** Lists the physical tables of the BI database. The response is the same as for `list_bi_tables`.

**Parameters.**
- `schema`: string, empty by default. The schema; empty means the default BI schema.
- `limit`: integer from 1 to 50, default 20.
- `offset`: integer from 0, default 0. For the next page, add `limit`.

**Result.** `tables`: a list of `{name, type, schema}`; `type` and `schema` are not always present. Also `database_id`, `total`, `limit`, `offset` and `has_more`.

**Errors.** `ACCESS_DENIED` (no report editing permission), `FEATURE_DISABLED`, `BI_UNAVAILABLE` (BI did not respond), `INVALID_ARGUMENT`, `RATE_LIMIT_EXCEEDED`.

### `biconnector.builder.table.schema.get`

**Purpose.** Returns the columns of one BI table: names and types. The response is the same as for `get_bi_table_schema`. Names are case-sensitive: pass them on unchanged.

**Parameters.**
- `tableName`: string, required. A table from `biconnector.builder.table.list`.
- `schema`: string, empty by default. The schema; empty means the default BI schema.

**Result.** `tableName`, `schema` and `columns`: a list of `{name, type, nullable}`.

**Errors.** `ACCESS_DENIED`: no report edit permission, or the table was not found or is unavailable to the user. `FEATURE_DISABLED`; `BI_UNAVAILABLE`: BI did not respond; `INVALID_ARGUMENT`: empty `tableName`, or BI confirmed the table is missing and the error names the requested table as unavailable in BI; `RATE_LIMIT_EXCEEDED`.';
$MESS['BICONNECTOR_AGENT_GUIDE_REF_REST_TABLE_TITLE'] = 'REST reference: BI tables';
$MESS['BICONNECTOR_AGENT_GUIDE_RULES'] = '## Rules

- Read the guide before you change a dashboard, chart, or dataset for the first time. Start with the `start` section and follow `next`.
- First look for a suitable existing dashboard, including system dashboards, and offer to use it. Read a system dashboard directly. If changes are needed, offer to make a copy.
- Before the first write, show what will change and which objects the proposed work affects. Get explicit approval before creating, editing, copying, saving a layout, or deleting anything. "I need a lead dashboard" gives you the topic and does not authorize a write.
- Set an explicit date range before reading data, for example with `get_dashboard_meta`, `biconnector.builder.dashboard.get`, `get_filter_values` or validation queries. In SQL, apply it to each source read within every CTE, subquery, and UNION branch. For a table without a date, use a verified join to a dated entity within the same branch. Stop if there is no verified join. "Without a date" can mean hiding the date from the output while keeping the date range on reads. Reuse structure; `stats` depend on `appliedFilters` and `urlParams`. Do not repeat identical arguments; read fresh data after they change.
- Read the current state of an object before you change it. Rely on the latest response, not on earlier ones. Change only the objects the user approved.
- Take dashboard, chart, dataset, and field IDs only from the responses of tools and methods. Never make them up.
- Name parameters exactly as the method reference does, without synonyms: `dashboardId`, `chartId`, `datasetId`, `tableName`, not `id`, `dashboard_id` or `table_name`; a title is `name`, not `title`; a search string is `search`; the charts of `chart.data.get` are the list `chartIds`. A refusal with `validation[].field` names the parameter to fix.
- If a call is refused, read the error code and message. Retry only if the refusal says that retrying may help. After two or three refusals for the same reason, stop trying alternatives and tell the user what is blocking progress.
- Tell the user what you did and share the dashboard link if the response contains one.';
$MESS['BICONNECTOR_AGENT_GUIDE_SKILL_CHANGE_1'] = '## Skill: changing an existing report

Use this section for any change to an existing report, chart, filter or dataset. The rules of the `skill-flow` section (period, data, confirmation, acceptance) remain required. The goal is to do only the needed scope and keep the user\'s familiar workflow.

### 1. Target object and safe mode

1. Find the report and read it: `get_dashboard_meta`, `get_dashboard_layout`.
2. Define its status: own draft, published, system or from Market.
3. Choose the mode:
   - own draft: edit it after the package is confirmed;
   - system or from Market: copy only;
   - published or needed by several audiences: a draft copy or separate consent to unpublish;
   - status or owner unclear: investigate by reading only, don\'t write anything until it is clear.
4. Don\'t create a duplicate if the current object can be changed safely and the user chose it.

### 2. Working period

Check the period invariant from the `skill-rules` section. If the period filter is missing or broken, fix it first. This is a separate required change.

### 3. Initial state

Before designing, record what you need for comparison:
- the layout and `version` from `get_dashboard_layout`;
- the affected charts, filters, datasets and their relations;
- the period and filter values of the reference scenario;
- reference values of the affected and important unaffected figures from `get_chart_data`;
- existing errors and empty states.

Don\'t copy sensitive data unless needed.

### 4. Kind of change

1. Layout: position, size, order, sections.
2. Presentation: title, labels without changing the calculation.
3. Chart change: measure, dimension, sorting, row limit, date column.
4. New element: chart, figure, table, header, filter.
5. Filters: scope, default values, parameters.
6. Meaning and data: formula, dataset, SQL, source, `JOIN`, granularity, date logic.
7. Removing or replacing an element.
8. Fix: a wrong value, an empty result, a query error.

Compared to the agreed result, a request is a defect, a clarification, an improvement, a new scope or a replacement of the solution. Handle defects and clarifications within the current package. For an improvement, a new scope or a replacement, show the change to the package and get confirmation.

### 5. Impact area

A change is not local just because the user named one chart. Trace the relations from the changed object to its consumers.
- Local: only the layout or presentation changes. Check the changed area, readability, and that the set of charts, reference values and filters stay the same.
- Related: a chart, filter or parameter changes. Check the object itself, its dataset, incoming filters, neighboring elements and figures on the same measure or source.
- System-wide: the calculation, SQL, dataset, source, relation, granularity or date logic changes. Check the whole data chain: all charts and filters on the changed dataset, counts, sums, uniqueness, `NULL`, dates, the 10,000-row limit and the whole report.

When in doubt, take the wider area. After investigation, you can narrow it down with an explanation.

### 6. Change package

Show the user: what will change, be added, be removed and what will stay the same; why the report user needs it; the affected charts, filters and data; whether a copy is needed; acceptance criteria and the scope of checks; known limitations. Get confirmation of the part that changes.

### 7. Implementation

1. Change only the agreed objects and the needed dependencies.
2. Before editing a shared dataset, check whether there is a local solution that doesn\'t duplicate logic.
3. Don\'t overwrite concurrent changes. Apply the layout with the `version` from your own read. A version conflict means someone else made a change: read the report again and compare it with the initial state. If the changes overlap, stop this part and agree with the user.
4. After a write, read each changed object again.
5. If the impact area grew, stop the new part, update the package and get confirmation.

### 8. Before-and-after comparison

1. Repeat the reference scenario with the same period and filters.
2. Make sure the expected change appeared and answers the business question.
3. Compare the reference values. An unplanned difference is a defect until its cause is explained.
4. Check everything in the impact area.
5. After a fix, repeat the affected check.

Hand over: which report and what was changed, what the user can do now, which scenario was checked, what was intentionally left unchanged and what remains unchecked. If only part of the package is ready, call the result a draft and name the point to continue from.';
$MESS['BICONNECTOR_AGENT_GUIDE_SKILL_CHANGE_TITLE'] = 'Skill: changing an existing report';
$MESS['BICONNECTOR_AGENT_GUIDE_SKILL_CHARTS_1'] = '## Skill: charts

### Chart contract

Before choosing the type, write down:
- the business question and the user\'s action;
- the granularity of one row of input data;
- the measure, dimension, date column and time unit;
- the expected number of categories and rules for `NULL` and "Other";
- the sort order and what colors mean;
- the filters that affect the chart;
- a reference number or table for comparison.

If you can\'t state the contract, don\'t design the chart: fix the meaning of the dataset first.

### Choosing the type

`create_chart` builds the types `big_number`, `line`, `bar`, `pie`, `table` and `scatter`.

| Business question | Type | Data and settings | Common mistakes | Check |
|---|---|---|---|---|
| What is the current value? | `big_number` | One named measure, an explicit period | A figure without a period; sum mixed up with count; no unit | Compare with a reference SQL query, check an empty period |
| How does the value change over time? | `line` | A real date column in `xAxis`, one or more comparable measures | Month as text on the axis and alphabetical sorting; too many points | Chronology, period boundaries, gaps |
| How do categories or periods compare? | `bar` | Category or date in `xAxis`, a measure, and extra categories in `dimensions` | Too many categories; narrow bars | Category or date order, series, labels |
| Which categories are larger? | `table` or `pie` | A category in `dimensions`, a measure, a reasonable row limit; `pie` only for few categories | Random order; long labels cut off | Order, top N, labels |
| What makes up the whole? | `pie` | One measure, one dimension, few categories | Dozens of slices; several measures as slices | Sum of shares, denominator, small segments |
| How do individual values vary over time or by category? | `scatter` | Date or category in `xAxis`, a measure | Incorrect date or category order; points interpreted as a correlation between numeric variables | Outliers, scale |
| Are exact records needed? | `table` | Only the needed columns, a link to the entity | Trying to show the whole source; truncated columns | Full volume, sorting, links |

The X axis of `bar`, `line`, and `scatter` can display categories. Use a date to show change over time. To show a funnel as a `table`, put the stage in `dimensions` and add a measure. Check the stage order in `get_chart_data`. The user can configure other types in BI Builder.

### Configuration rules

- Set the date column explicitly in `temporalColumn`: the chart uses it to respond to the report period filter. The time axis is a date, not a string: don\'t sort months and weeks as text.
- For `bar`, `line`, and `scatter`, set a date or category in `xAxis`. Pass `temporalColumn` separately. If `xAxis` is omitted, the first column in `dimensions` becomes the axis. The other `dimensions` columns define the series.
- Give each measure a short name in `label`. Don\'t leave an SQL expression or the technical name of an aggregate in the legend.
- `pie` and `big_number` take exactly one measure. `pie` needs at least one dimension.
- `rowLimit` sets the chart row limit; keep it meaningful for the type.
- Filter date columns in the chart `filters` only with the `between` operator.
- The order of stages and priorities must not depend on the alphabetical order of labels.
- The same status has the same color throughout the report. Color is not the only carrier of meaning. Growth of a figure that means things are getting worse, such as a positive number of overdue days, is not colored green.
- `replace_chart_config` replaces the whole configuration: read the chart with `get_chart` first and pass everything you need to keep. After changing the type, check the measures and dimensions again.

### Chart name and caption in a report

Tell apart the actual chart name and the card caption in one report.
- A request to rename a chart: `update_chart_metadata` with `name`. Check the result with `get_chart`. For REST, use `biconnector.builder.chart.update`.
- The `rename_chart_title` layout operation changes only the card caption in this report (`sliceNameOverride`) and doesn\'t rename the chart itself. Use it only when the user asks for a different name in this particular report.
- How the report looks doesn\'t prove the rename: check the name in the `get_chart` response.

### Chart acceptance

1. Read the chart rows with `get_chart_data` and make sure there is no error. For a `table` chart, compare the returned `columns` with the requested `dimensions`. If the columns differ, explain the discrepancy and report the result as incomplete.
2. Compare the value with the reference query.
3. Check the period, date column, granularity and boundaries.
4. Check sorting, top N, "Other", `NULL` and an empty result.
5. Check measure labels and units.
6. Apply all report filters and check that the chart responds to them.
7. After a write, read the chart and the report again.';
$MESS['BICONNECTOR_AGENT_GUIDE_SKILL_CHARTS_2'] = '## Skill: report filters

Report filters are set by `set_dashboard_content` in `filters`. The list replaces the previous filters completely: pass all report filters.

Filter types:
- `time_range`: period. It is required in a report, with a non-empty `defaultValue`.
- `value`: a choice of column values; needs `datasetId` and `column`.
- `range`: a numeric range of a column; needs `datasetId` and `column`.

The `chartIds` of a filter are its scope. Without `chartIds`, the filter applies to all charts of the call.

### Rules

- The period filter applies to all charts where a date makes sense. The default value is the period selected as described in the `skill-data` section.
- A period inside a chart is a technical initial limit on the volume. The report period filter overrides it for analysis. Don\'t remove the chart period just because the report has a filter.
- Each filter gives the user a meaningful choice. Don\'t create a filter with one constant value without an explicit reason from the user.
- The column of a `value` or `range` filter exists in the dataset of each chart from `chartIds`. The same filter name doesn\'t prove that the columns are compatible.
- Check where the filter applies for a virtual dataset: inside SQL through the template or outside. A filter after aggregation can change the meaning of a measure.
- Take selection values from `get_filter_values`: pass `values_for_filter` to `appliedFilters` unchanged.
- By default, set `time_range` for the entire report. You can use `chartIds` to narrow its scope. The interface respects that scope. `get_chart_data` applies the supplied period to every requested chart, so the numbers can differ.
- One column, one area: give `value` and `range` filters on the same column name, even from different datasets, the same `chartIds`. Otherwise the call is refused.
- Data of `get_chart_data` (REST — `biconnector.builder.chart.data.get`) applies the report period and the inner period of the chart together. After the chart is saved in the BI interface, this data may ignore the period for a dataset without a period template: compare the numbers in the interface.

### What the tools don\'t set up

Tools and methods can\'t set up a dependency of one filter on another, the "Company structure" filter, the time unit filter, filter presets or cross-filters. The BI Builder methodology recommends these settings:
- each new filter, except the period, time unit and company structure, depends on the date period, and its values are limited to the selected period;
- for tasks and employees, one "Company structure" filter instead of a pair of "Employee" and "Department" filters, without a dependency on the period;
- the time unit filter (day, week, month) applies only to trend charts and doesn\'t change the dates in a detailed table.

If the package requires such a setting, tell the user before confirmation. Suggest that they set it up in BI Builder after the agent builds the report, or leave it out and explain the impact.

### Reports on tasks and employees

- Long labels for employees, departments, and statuses should be readable in full. If there are many labels, check the categorical X axis in a `bar` chart or use a wide enough `table` with a meaningful sort order (see `layout-*`).
- Limit the detail of trends with many points.
- A detailed table takes the full row width. Without extra actions, it shows the task, assignee, creator, deadline, status, overdue time and a link.
- Don\'t meet an "everything on one screen" requirement at the cost of unreadable labels and a squeezed table. For a manager\'s report, scrolling in the order "key figures → overview → trends → details" is acceptable.
- If task complexity is not stored in a separate reliable field, an estimate by priority is acceptable; tell the user about it. Don\'t call the number of tasks an employee\'s full workload without data on planned effort, available time and absences.';
$MESS['BICONNECTOR_AGENT_GUIDE_SKILL_CHARTS_TITLE'] = 'Skill: charts and filters';
$MESS["BICONNECTOR_AGENT_GUIDE_SKILL_CHECK_1"] = '## Skill: acceptance and handover of the result

### Period completeness

1. Before acceptance, confirm that the period is complete with a `COUNT(*)` query without a final `LIMIT`.
2. If the full result is more than 10,000 rows, don\'t check or hand over the dashboard on a truncated sample. Shorten the period or aggregate the dataset and repeat the count.
3. For acceptance, choose a representative period using `skill-data`. If needed, raise the sample size for that period from 1000 to at most 10,000 rows. Keep the saved default unchanged.

### Dashboard check

1. Read the dashboard again: `get_dashboard_meta` and `get_dashboard_layout`.
2. Read the rows of all charts with `get_chart_data` for the short default period, for a representative period and for an empty period.
3. Compare key figures with reference queries.
4. Check titles, measure labels, units, sorting, empty categories, money formats and percentage formats.
5. Check that the period filter and other filters change all expected charts. The internal period of the charts doesn\'t interfere with the dashboard filter.
6. Check the layout as described in the `layout-read` section: reading order, no empty rows, card captions.
7. Evaluate the dashboard as the user\'s path from a signal to a cause and an action: sections, clear terms, no overload.
8. Fix the problems found within the package and repeat the check after the write.

For a dashboard on tasks, check on a period with real data: full labels of employees and departments, the number of points in trends, visibility of the required table columns, highlighting of overdue tasks and the link to the task.

The tools don\'t show how the dashboard looks: truncated labels, overlaps, colors. Don\'t claim that the dashboard looks right: ask the user to open the dashboard and send a screenshot or confirm how it looks.

The tools don\'t measure loading time. Don\'t promise speed. If the user complains about speed, shorten the default period, the dataset volume and the number of `JOIN`s that multiply rows, keeping the reference values.

### Checklist before handover

- [ ] There is a period filter, its non-empty default value is no longer than a month, and it applies to all charts with a date.
- [ ] `COUNT(*)` for the default period is no more than 10,000 rows.
- [ ] SQL has no `SELECT *`, uses Trino syntax, and the period template is checked in all dated branches.
- [ ] Column names, keys and types are checked against the schema; the granularity is stated.
- [ ] `JOIN` doesn\'t multiply entities; sums are checked on a reference slice.
- [ ] The type of each chart is chosen by the business question; measures have clear names.
- [ ] Each chart returns data without an error and is compared with a reference value.
- [ ] The chart rename is checked in the `get_chart` response; the card caption is used only on request.
- [ ] The layout follows the order "key figures → overview → trends → details".
- [ ] Each filter gives a meaningful choice.
- [ ] The dashboard stays a draft if publishing was not confirmed.
- [ ] The agent didn\'t change permissions, roles or scopes.

### Handing over the result

Suggest that the user open the dashboard only after the check. Take the link to the dashboard from the `url` field in the REST response of `biconnector.builder.dashboard.add`, `.get`, `.copy` or `.list`; do not build it yourself and do not replace it with the dashboard ID. First give the status and where the dashboard is, then no more than three short blocks:
- **done**: what was created and changed;
- **checked**: period, reference values, filters;
- **remaining**: what was not done or not checked, and why.

Don\'t repeat one fact in several blocks, and don\'t describe the sequence of calls. If the check is not complete, call the dashboard a draft or the current version and don\'t write "ready". Don\'t call the package done if any agreed item is not implemented or not checked. Add sources, fields, SQL and diagnostics on request or when a significant limitation is unclear without them.

Tell the statuses apart: "saved" means the object is written to BI; "data checked" means the data of every chart was read without an error; "ready" means the check is passed and the user confirmed the look. A local HTML file, an image or a table outside BI Builder is not a result: the dashboard exists only when it is created in BI and read again. Publish the dashboard with `publish_dashboard` (REST: `biconnector.builder.dashboard.publish`) only after explicit user approval. REST has no confirmation step: the call publishes the dashboard right away. Confirm chart placement by rereading the dashboard and verify data with a separate period-bound read. These responses do not verify the appearance in the interface.

Unpublishing with `unpublish_dashboard` (REST: `biconnector.builder.dashboard.unpublish`) permanently revokes the dashboard\'s public links, so call it only with explicit user approval as well. There is no isPublished parameter: only these calls change the publishing status.

A chart write is checked before it is saved: a table needs at least one measure or column; a pie chart and a big number need exactly one measure; the columns of measures, dimensions, the axis and filters must be in the dataset; `SUM` and `AVG` only over a numeric column. A REST refusal `INVALID_ARGUMENT` names the field in `validation[].field`: fix that field by the text of the error, do not try argument variants one by one.

If a write returned 502, 504, `BI_UNAVAILABLE` or its outcome is unknown, first read the state with `*.list` or `*.get`, then decide whether to retry. Do not repeat creation or copying blindly: this creates duplicates.

Give the user a short check scenario (period, filter and expected result) if it is needed for acceptance.

If the user is not familiar with BI, offer a short glossary of only the terms that appear in their dashboard: dataset, measure, dimension, filter, period, draft, publication.

Remind the user to check the permissions of the dashboard group: the agent gives a recommendation, and the user or an administrator sets them up.';
$MESS['BICONNECTOR_AGENT_GUIDE_SKILL_CHECK_TITLE'] = 'Skill: acceptance and handover of the result';
$MESS["BICONNECTOR_AGENT_GUIDE_SKILL_DATA_1"] = '## Skill: data sources

The BI database is Trino, schema `bitrix24`. A physical dataset is one database table. A virtual dataset is a saved SELECT query against one or more tables.

The working limit is 10,000 rows of the full result for the selected period. Check it with a separate `COUNT(*)` after all `JOIN`, required filters and transformations. `LIMIT` doesn\'t replace this check.

### Choosing a dataset

- One suitable table without calculations: `create_virtual_dataset`, a selection of the needed columns of one table.
- `JOIN`, calculations, normalization or pre-aggregation are needed: `create_dataset_from_sql`.
- Before creating, check `list_datasets`: a suitable dataset may already exist. Don\'t make copies that can\'t be told apart. Before creating anything, verify the table and its columns against the schema. Stop if the table is missing or inaccessible.
- Calculate the same business figures with one confirmed formula, not with copies of SQL in different charts.

### Main tables

The names below are a guide. Take the exact names and columns for this Bitrix24 from `list_bi_tables` and `get_bi_table_schema`.

- Tasks and projects: `task` for tasks, `task_uf` for custom task fields, `task_elapsed_time` for time spent, `task_stages` for stages, `task_efficiency` for efficiency, `flow` for flows, `socialnetwork_group` for projects.
- Leads: `crm_lead`, `crm_lead_uf`, `crm_lead_status_history`, `crm_lead_product_row`.
- Deals: `crm_deal`, `crm_deal_uf`, `crm_deal_stage_history`, `crm_deal_product_row`.
- Products: `crm_product`, `crm_product_property`, `crm_product_property_value`.

### Tables without their own date

Treat these tables as tables without a date until the schema shows otherwise: `task_uf`, `task_stages`, `flow`, `crm_product`, `crm_product_property`, `crm_product_property_value`, `crm_dynamic_items_prod_<type_id>`, `crm_automated_solution_<workspace_id>`, `crm_smart_proc`, `crm_entity_relation`, `crm_activity_relation`, `user`, `org_structure`, `catalog_store`, `catalog_store_product`. Verify keys and columns against the schema instead of sampling rows without a period.

Take the date of such a table from the related main entity: deal properties through `crm_deal`, custom task fields through `task`. Check the actual relation keys first.

`socialnetwork_group` has dates: `DATE_CREATE`, `DATE_MODIFY`, `DATE_ACTIVITY`, `PROJECT_DATE_START`, `PROJECT_DATE_FINISH`.

### Large tables

Limit the period especially strictly for the tables `task`, `task_efficiency`, `task_elapsed_time`, `crm_lead`, `crm_deal`, `crm_lead_status_history`, `crm_lead_product_row`, `crm_deal_stage_history`, `crm_deal_product_row`, `crm_activity`, `crm_activity_relation`, `crm_entity_relation`, `crm_contact`, `bizproc_task`, `bizproc_workflow_state`, `telephony_call`.

### Relations and granularity

1. Use only the tables needed for measures, dimensions and filters.
2. Check column names and types in this Bitrix24. Don\'t assume that the `id` of one table matches a field with the same name in another.
3. Before a `JOIN`, define the granularity of each table: a row per entity, event, product item or custom field.
4. Product tables and stage history tables multiply entity rows. Aggregate them in advance or use `COUNT(DISTINCT ...)`, depending on what the measure means.
5. Don\'t join several one-to-many relations directly without controlling the number of rows.
6. For custom fields, first find out how they are stored: a wide table, key-value pairs or another form.
7. For money, check the currency and the meaning of the field before summing.
8. For employees and departments, decide whether the current company structure or historical membership is needed.

### Data profile

Before designing charts, build a data profile on a sample of up to 1000 rows: date range, granularity, how well fields are filled, the number of values of future filters, reference values of figures. If 1000 rows are not enough for a rare category, justify a temporary increase of the sample.

### Checking data with an SQL query

For a one-off question about the data without a dataset, call `execute_sql` in MCP (reference: `ref-mcp-tables`) or `biconnector.builder.sql.execute` in REST (reference: `ref-rest-sql`). The call runs one read-only query: `SELECT` or `WITH … SELECT`. DDL and DML, several queries and `SELECT INTO` are not allowed. The parameters are `sql` and `limit`. The call requires the dashboard editing permission. In REST, the method is available only when `SqlLabRest` is enabled and the Bitrix24 deployment type is supported: cloud or self-hosted. In REST, call the method in a separate request, not in a `batch`. It doesn\'t need a temporary dataset. If the call is unavailable or access is denied, don\'t promise the user an SQL query: check the data through a dataset and a chart.

### Checking through a dataset and a chart

If SQL Lab is unavailable, check the data like this. Create a check dataset through `biconnector.builder.dataset.add`: the query returns a date column of type DATE, DATETIME or TIMESTAMP and the number to check, for example `COUNT(*)` grouped by date. A dataset with a single `COUNT(*)` won\'t do: `biconnector.builder.chart.add` requires a date column of the dataset in `temporalColumn` and responds with `INVALID_ARGUMENT` without it. On the dataset, create a `big_number` or `table` chart through `biconnector.builder.chart.add`: this date column in `temporalColumn`, and `SUM` of the checked number as the measure. Read its rows through `biconnector.builder.chart.data.get` in a draft dashboard. Check objects are persistent changes: include them in the confirmed package and delete them after the check. If this check is not possible, state the unchecked condition honestly. Every validation dataset must bound each branch with explicit dates from the agreed period.';
$MESS['BICONNECTOR_AGENT_GUIDE_SKILL_DATA_2'] = '## Skill: SQL rules and period selection

### Required rules

1. Write SQL for Trino in the `bitrix24` schema. Refer to tables as `"bitrix24"."TABLE_NAME"`.
2. List only the needed columns. Don\'t use `SELECT *`.
3. Don\'t use PostgreSQL (`::TIMESTAMP`) or ClickHouse (`toDate`) syntax.
4. Give columns stable, clear aliases.
5. Don\'t guess fields and keys: check the schema first.
6. Limit the dated main table by period before heavy `JOIN`, as far as the query structure allows.
7. A regular query for the default period fits entirely into 10,000 rows.
8. Add report parameters only by confirmed codes, and check the behavior without the parameter.

### Stop condition: a date in each branch

Before running any data query, including validations, set an explicit period within every CTE, subquery, and UNION branch. Apply the condition to each dated source read. An outer filter, a filter only on the main table, a `LIMIT`, a chart filter, or relying on the optimizer does not meet this requirement.

Inside the same branch, join a table without a date to a dated entity and limit it by that entity\'s date. If there is no reliable date, stop developing this branch and agree on another data model with the user.

Before the first run, list all CTEs, subqueries and table reads, and check the period of each dated source. Run development queries through `execute_sql` with `limit`, no more than 1000.

### Choosing the default period

Choose the default period by data density instead of assigning a calendar month.

1. Fix the end date at today or the last date explicitly given by the user. Keep it fixed across checks. Do not look for it with an unbounded `MAX` or `COUNT`.
2. Extend the period backward step by step: 1 day → 3 days → 7 days → 14 days → 21 days → 1 calendar month. Don\'t skip steps.
3. At each step, use a period-bound `COUNT(*)` after all `JOIN`, filters, and transformations, without a final `ORDER BY` or `LIMIT`. If there are at most 10,000 rows, run a short check with the same logic and period using `LIMIT 1000`.
4. Extend the period only when there is too little data to check. If the count exceeds 10,000 rows, stop expanding and go back to the last step with a suitable volume.
5. The default period is no longer than one month. Leave headroom below the limit for data that arrives later.
6. If even 1 day has more than 10,000 rows, don\'t switch to hours: reduce the result by selecting columns, filtering early, removing multiplying `JOIN` or pre-aggregating.

Exactly 10,000 rows in a response with `LIMIT 10000` don\'t prove completeness: check `COUNT(*)`. Record the date column, the right boundary, all steps with their row counts and the resulting period.

The selected period becomes the default for `time_range`: an explicit `YYYY-MM-DD : YYYY-MM-DD` range or a rolling `Last week` or `Last month` if it covers the verified volume. Check any user-specified range separately against the data volume and the dataset column contract.

If the analysis needs more than fits into 10,000 detailed rows, make an aggregated dataset for this range or explicitly name the unsupported range. One wide period filter is not enough.

### Period template

Keep explicit date boundaries until the data contents, `JOIN`, granularity, boundary dates, reference values and the full volume of the period are checked. Then replace the explicit boundaries in every branch of the SQL draft with the report period template. Repeat the reference queries on the same boundaries and confirm that the result has not changed. For an existing SQL dataset, use `update_dataset` (REST: `biconnector.builder.dataset.update`) with the full new `sql`. Create a new dataset with `create_dataset_from_sql` (REST: `biconnector.builder.dataset.add`) for a separate data variant; agree chart reassignment with the user.

```sql
SELECT
    entity_id,
    created_date,
    amount
FROM "bitrix24"."source_table"
{% if from_dttm is defined and from_dttm is not none and from_dttm|trim not in [\'\', \'None\']
  and to_dttm is defined and to_dttm is not none and to_dttm|trim not in [\'\', \'None\'] %}
WHERE created_date >= from_iso8601_timestamp(\'{{ from_dttm }}\')
  AND created_date < from_iso8601_timestamp(\'{{ to_dttm }}\')
{% else %}
WHERE created_date >= CURRENT_TIMESTAMP - INTERVAL \'1\' DAY
  AND created_date < CURRENT_TIMESTAMP
{% endif %}
```

This is a structure, not a ready query: confirm field and table names against the schema. The range is half-open: `to_dttm` is the start of the next interval. For a `DATE` field, convert values with `CAST(... AS DATE)` after checking the types. If a child table gives several rows per entity, aggregate it in a CTE before the join and put the period template into each dated branch.

Keep `is defined` on both bounds. BI may run the SQL without dates to detect columns. Include each chart on this dataset in the `time_range` scope and set both bounds. In the interface, the template uses the past 24 hours if the chart is outside the scope, the filter is disabled, or a bound is missing. Report that slice as incomplete for a wider period. If `create_dataset_from_sql` (REST: `biconnector.builder.dataset.add`) returns `BI_UNAVAILABLE`, check the template conditions and run the SQL with explicit bounds before retrying. Passing a filter from another dataset is unconfirmed.

Insert a report parameter with the `url_param()` function by the code from the report settings, for example `{% if url_param(\'current_user\') %} AND assigned_by_id = CAST({{ url_param(\'current_user\') }} AS BIGINT) {% endif %}`. A parameter doesn\'t protect data: permissions are checked by the user or an administrator.

### Checking the query

1. Run the query on a short period with explicit boundaries.
2. Check the column types and that there are no SQL errors.
3. Compare the number of unique main entities before and after the `JOIN`.
4. Check boundary dates and `NULL` after a `LEFT JOIN`.
5. Make sure that money amounts are not multiplied and only the needed columns are returned.
6. Estimate the number of rows and the risk of exceeding 10,000.
7. After switching to the template, repeat the reference values on the same boundaries.';
$MESS['BICONNECTOR_AGENT_GUIDE_SKILL_DATA_TITLE'] = 'Skill: data, datasets and SQL';
$MESS["BICONNECTOR_AGENT_GUIDE_SKILL_FLOW_1"] = '## Skill: how to build a dashboard

Follow the order strictly: don\'t skip checkpoints. To change an existing dashboard, also follow the `skill-change` section.

### 1. Choose the target dashboard

1. Briefly restate how you understood the business task.
2. If the user didn\'t name a dashboard, find suitable available dashboards with `list_dashboards` using the `query` parameter and show a short list. If the dashboard is named and available, work with it without a list or another choice.
3. Highlight dashboards close to the request in subject area, audience and data.
4. Offer options in this order:
   1. use a suitable dashboard, including a system dashboard, if it already answers the question;
   2. edit a custom draft or make a copy of a suitable dashboard to edit;
   3. offer a new dashboard if none is suitable or the user declines the other options.
5. Don\'t ask a yes-or-no question about the dashboard status. Don\'t create an empty dashboard before the choice is made.

The `biconnector.builder.dashboard.copy` method makes a draft copy. MCP has no copy tool: if a copy is needed, ask the user to copy the dashboard in BI Builder and continue with the copy.

A dashboard with `requiresScope: true` is linked to a Bitrix24 object: first choose the parameter value with `search_dashboard_parameters`.

**Checkpoint:** the user chose an existing dashboard, an edit, a copy, or a new dashboard.

### 2. Agree on the name and group

Agree on the dashboard name before creating it. A new dashboard goes to every group where the user has edit permission. If other groups or scopes are needed, read the current placement and the options of an existing dashboard or draft: `get_dashboard_placement` and `list_dashboard_placement_options` in MCP, `biconnector.builder.dashboard.placement.get` and `biconnector.builder.dashboard.placement.options` in REST. Change them through `set_dashboard_placement` or `biconnector.builder.dashboard.placement.update`; the parameters and restrictions are in the `ref-placement` section. Take into account the user\'s permissions, the availability of the calls and `canClearGroups`. In MCP, first get the change plan without saving (without `confirm`), show it and apply it with `confirm: true` after the user confirms. The REST method saves at once and has no `confirm` parameter: agree on the change before the call. If the calls are unavailable or the permissions don\'t allow the change, say that the user can change the groups themselves. For dashboards on Bitrix24 areas, suggest the system groups: "CRM dashboards", "Sites and stores dashboards", "Automation dashboards", "Tasks and flows dashboards", "User profile dashboards". Don\'t discuss the permissions of the group itself at this stage.

**Checkpoint:** the target dashboard or copy source and the exact name are known.

### 3. Write the brief

Offer the user two equal options: fill in the requirements template or describe the task freely. In the second case, ask only the necessary questions and write the brief yourself. If the request already has enough data, don\'t ask to fill in the template again.

Record:
- the business goal and audience;
- the decisions the dashboard supports and the business questions;
- figures and calculation rules;
- dimensions and level of detail;
- the date column and the meaning of the period;
- dashboard filters and parameters;
- acceptance criteria.

Give each measure a short name for the legend and tooltip in advance. Don\'t show the user an SQL expression or the technical name of an aggregate.

Classify the request: dashboard, physical or virtual dataset, chart, filter, chart placement in the dashboard, chart order and sizes. Placement and order are covered in the `layout-*` sections.

**Checkpoint:** the goal, audience, main questions, period logic and acceptance criteria are defined.

### 4. Read the target dashboard

1. To change a dashboard, read it: `get_dashboard_meta` for charts and filters, `get_dashboard_layout` for the layout and the `published` flag.
2. The dashboard is published: edit a draft copy (step 1). A method that writes to a published dashboard responds with `PUBLISHED_REPORT`.
3. The dashboard is a system one or from Market: writing responds with `NOT_CUSTOM`. Work with a copy.
4. Creating a dashboard or a copy is a persistent change: it is part of the confirmed package.

**Checkpoint:** an available dashboard for reading or a draft to edit has been chosen, or a source for a future copy has been agreed. Create only after the user approves the proposed work.

### 5. Check the working period

Before viewing and interpreting figures, check the period invariant from the `skill-rules` section. If a condition is not met, stop the regular work. Until it is fixed, only the period filter may be changed.

**Checkpoint:** the dashboard has a checked working period. A new empty dashboard gets its period filter together with the first charts (step 9).';
$MESS['BICONNECTOR_AGENT_GUIDE_SKILL_FLOW_2'] = '## Skill: from data to a finished dashboard

### 6. Audit the data

1. Check the schema, types, tables and relation keys: `list_bi_tables`, `get_bi_table_schema`, `get_dataset`.
2. Bound each branch to a short period using `skill-data`. Use `execute_sql` to build the data profile:
   - the actual date range and a period with representative data;
   - the number of rows and the granularity of the main entity;
   - how well key fields are filled, the share of `NULL` and empty categories;
   - the number of distinct values of each future filter;
   - currency, units and label length;
   - reference values of the main figures;
   - the risk of row multiplication in a `JOIN`.
3. Don\'t guess fields, stages, IDs or the meaning of dates.
4. Give the user a conclusion in business terms: what can be calculated reliably, what is missing and what can replace it.

Don\'t create a filter if it gives no meaningful choice, for example when a column has only one value.

**Checkpoint:** it is confirmed that the main questions can be answered, or a new scope is agreed.

### 7. Design and check the dataset

Choose a physical or virtual dataset and check it against the `skill-data` section: a date in each branch, period selection, `COUNT(*)` no more than 10,000 rows, the period template in all branches.

**Stop condition:** while any branch is not limited by date or the period template is not checked, don\'t create charts.

### 8. Design the dashboard and get confirmation

1. Build the reading path "key figures → overview → trends → details".
2. For each chart, define the business question, title, type, measure and dimensions, date column, sorting, row limit, format, dashboard section and size. The rules are in the `skill-charts` section.
3. Define the filters and their scope.
4. Show the user the whole package in business terms: what will appear or change, where, what it will show and which filters will affect it. Don\'t show datasets, fields, SQL or IDs unless asked.
5. Say that publishing is not part of the package.
6. Get one explicit confirmation.

**Checkpoint:** the user confirmed a specific package.

### 9. Build the charts, filters and layout

1. If the user approved a new dashboard or a copy, create the agreed draft. Then create any necessary datasets with `create_virtual_dataset` or `create_dataset_from_sql`.
2. Create charts according to the agreed specification with `create_chart`, one at a time. Read each new chart right away with `get_chart` and compare its type, dataset, measures and date column with the specification.
3. Put the charts and filters into the dashboard with `set_dashboard_content`. When adding the first charts, pass `charts` and `filters` together, with a `time_range` filter. The default value is the period selected as described in the `skill-data` section.
4. Set the order, rows, tabs, sizes and headers with a layout package: see the `layout-*` sections. In a dashboard whose layout is already set up, add a new chart with the `add_chart_to_new_row` layout operation, not with a new `set_dashboard_content` list: that call replaces the whole layout, and headers and tabs are lost.
5. After each write, read the object again: `get_dashboard_meta` and `get_chart_data` for charts and filters, `get_dashboard_layout` for the layout. A write response without an error doesn\'t prove the result. Saving a chart does not verify its placement or appearance. Add it to the agreed dashboard, read the dashboard again, and check the data.

**Checkpoint:** the dashboard reads without errors, all charts return data, and the period filter changes their results.

### 10. Run acceptance

Check the dashboard as described in the `skill-check` section. Don\'t call the work finished just because the calls returned no errors.

### 11. Hand over the result and finish the dashboard

Hand over the result as described in the `skill-check` section. The dashboard stays a draft. Publish it with `publish_dashboard` only after a separate confirmation from the user.

After acceptance, offer to add chart descriptions: the user writes them, or the agent prepares descriptions, agrees on them and writes them with `update_chart_metadata` only after confirmation. A chart description covers the business question, the source and date column, the formula or calculation method, groupings and filters, limitations and the point the chart makes. Don\'t invent where the data comes from: rely on the saved settings and SQL. Tools don\'t change the description and image of the dashboard card: the user does this in BI Builder.

At the end, remind the user to check the permissions of the dashboard group. The agent explains the impact and gives a recommendation, but doesn\'t change permissions.';
$MESS['BICONNECTOR_AGENT_GUIDE_SKILL_FLOW_TITLE'] = 'Skill: how to build a dashboard';
$MESS["BICONNECTOR_AGENT_GUIDE_SKILL_RULES_1"] = '## Skill: rules for working with a dashboard

The skill describes how an AI agent designs, builds and refines a BI Builder dashboard: datasets, charts, filters and layout. The agent works only through the BI tool sets in MCP or the `biconnector.builder.*` methods in REST. The agent never opens the Superset interface. Don\'t ask the user for a Superset login, password, cookie or token.

Skill sections:
- `skill-rules`: invariants and communication with the user;
- `skill-flow`: the order of work from the request to the handover of the dashboard;
- `skill-data`: data sources, datasets and SQL;
- `skill-charts`: charts and filters;
- `skill-change`: changes to an existing dashboard;
- `skill-check`: acceptance and handover of the result.

The dashboard layout (chart order, rows, tabs, sizes and headers) is described in the `layout-*` sections. Parameters and refusals of each call are described in the `ref-mcp-*` and `ref-rest-*` sections.

### MCP and REST calls

The skill steps are the same for both entry points. The table shows which call performs each step in each entry point.

| Step | MCP | REST |
|---|---|---|
| Find a dashboard | `list_dashboards` | `biconnector.builder.dashboard.list` |
| Read the charts and filters of a dashboard | `get_dashboard_meta` | `biconnector.builder.dashboard.get` |
| Read chart rows | `get_chart_data` | `biconnector.builder.chart.data.get` |
| Copy a dashboard to a draft | none | `biconnector.builder.dashboard.copy` |
| Create a dashboard | `create_dashboard` | `biconnector.builder.dashboard.add` |
| Find BI tables and columns | `list_bi_tables`, `get_bi_table_schema` | `biconnector.builder.table.list`, `biconnector.builder.table.schema.get` |
| Run an SQL query | `execute_sql` | `biconnector.builder.sql.execute` (conditions in `skill-data`) |
| Read and change the groups and scopes of a dashboard | `get_dashboard_placement`, `list_dashboard_placement_options`, `set_dashboard_placement` | `biconnector.builder.dashboard.placement.get`, `biconnector.builder.dashboard.placement.options`, `biconnector.builder.dashboard.placement.update` |
| Find and read a dataset | `list_datasets`, `get_dataset` | `biconnector.builder.dataset.list`, `biconnector.builder.dataset.get` |
| Create a dataset | `create_virtual_dataset`, `create_dataset_from_sql` | `biconnector.builder.dataset.addfromtable`, `biconnector.builder.dataset.add` |
| Find and read a chart | `list_charts`, `get_chart` | `biconnector.builder.chart.list`, `biconnector.builder.chart.get` |
| Create a chart | `create_chart` | `biconnector.builder.chart.add` |
| Change how a chart is calculated | `replace_chart_config` | `biconnector.builder.chart.config.set` |
| Rename a chart | `update_chart_metadata` | `biconnector.builder.chart.update` |
| Set the charts and filters of a dashboard | `set_dashboard_content` | `biconnector.builder.dashboard.content.set` |
| Read and change the layout | `get_dashboard_layout`, `apply_dashboard_layout` | `biconnector.builder.dashboard.layout.get`, `biconnector.builder.dashboard.layout.apply` |
| Publish or unpublish | `publish_dashboard`, `unpublish_dashboard` | `biconnector.builder.dashboard.publish`, `biconnector.builder.dashboard.unpublish` |

From here on, the skill names MCP calls. In REST, use the call from the same table row. If an entry point has no call for a step, tell the user that the agent can\'t perform this step and that the user can do it in BI Builder.

### Hard invariant: a dashboard exists only with a working period

A dashboard without a working date filter must not be shown to the user, handed over for acceptance, published or changed in content. A filter without a default value or with an unconfirmed scope counts as missing.

Before any action with a dashboard, check all conditions:

1. The dashboard has a period filter: in the `get_dashboard_meta` response, it is a `date_range` filter in `available_filters`.
2. The charts have a date column `temporalColumn`.
3. The period filter has a non-empty default value `default`.
4. The default period is chosen by data density and is no longer than one month (section `skill-data`).
5. The filter applies to all charts where a date makes sense.
6. Changing the period changes the results of these charts: compare the `get_chart_data` responses for two different periods.
7. The full `COUNT(*)` for the default period is no more than 10,000 rows.

If any condition is not met, stop the regular work with the dashboard. Don\'t interpret or retell its figures as business results, and don\'t present the dashboard as ready. The only allowed change is to fix the period filter: pass the `filters` list to `set_dashboard_content`. It replaces all dashboard filters, so pass all dashboard filters together with the fixed `time_range` filter. After the change, read the dashboard again and check the conditions; only then continue.

If the dashboard is already published, tell the user about the violation first. Edit a draft copy or, with separate user approval, unpublish the dashboard. Until it is fixed, don\'t treat the dashboard as usable.

### Dataset under development

While a virtual dataset is being developed and checked, each subquery, each CTE and each read of a dated table is limited to an explicit short period inside its own branch. An outer `WHERE`, a filter in only one CTE or a `LIMIT` doesn\'t replace this requirement. The rules are in the `skill-data` section. Until the rule is met, don\'t create charts on the dataset. The same rule applies to one-off queries and validations, including UNION branches.

A dashboard copy uses the same charts as the original: `dashboard.copy` does not duplicate charts. Changing the data, configuration or appearance of a shared chart changes it in every dashboard. To change charts only in the copied dashboard, first create separate charts and replace the shared ones with them via `dashboard.content.set` or the layout. Do not change the shared charts until they are replaced. Include the separate charts and their swap in the agreed scope.';
$MESS["BICONNECTOR_AGENT_GUIDE_SKILL_RULES_2"] = '## Skill: communication with the user

First analyze all available context and data yourself, then show the user a short conclusion. Don\'t turn the user into a technical analyst. Don\'t ask about what you can reliably learn from the conversation history, tool responses or data.

At any moment, the user must understand four things: how the agent understood the task, what stage the work is at, what is already decided and whether the user needs to act.

### Three kinds of messages

In a regular dialog, keep only three kinds of messages:

1. A short description of how you understand the expected result, in business terms.
2. One request to confirm the whole package before the first persistent change and, for tools with `confirm`, a short display of their preview with a request to agree.
3. A short summary: what was done, what was actually checked and what significant limitations remain.

Run technical checks silently. Unless the user asks, don\'t show tool and method names, IDs, service fields, SQL, JSON, response codes, intermediate refusals or the sequence of calls. Name a technical reason only if it blocks the result, changes the agreed meaning, requires a new permission from the user, or if the user asks for diagnostics.

Describe an intermediate status as a stage or a result: "checking the source report", "settings prepared", "saving the confirmed version", "checking the result". Don\'t describe the mechanics of calls.

### Package confirmation

A persistent change is any call that changes a report, chart, dataset or publication: creating, editing, copying, applying a layout, deleting.

- Before the first persistent change, list the result for the user and the affected objects. Ask for one explicit confirmation of the whole package.
- One confirmation allows the whole unchanged package, whatever way the agent performs it. The exception is the second step of tools with `confirm`, below.
- Tools with the `confirm` parameter need their second step: a call without `confirm` returns a preview. The package confirmation doesn\'t replace this step. Show the preview to the user in terms of the result and repeat the same arguments with `confirm=true` only after the user explicitly agrees to this preview: the tool description and the `start` section require it. Don\'t set `confirm=true` on your own and don\'t infer consent from earlier conversation. If the preview differs from the package or changes how it is understood, agree on the package again first.
- REST methods and `apply_dashboard_layout` apply the change at once, with no second step. Call them only within a confirmed package.
- A new confirmation is needed if the amount of work grows, the target object or the business meaning changes, and also for deleting, publishing, unpublishing and overwriting other people\'s changes.
- After confirmation, work on your own until you get the result. Switching to another technical method with the same result, object and risk doesn\'t need a new confirmation.

Don\'t start implementation until the goal, audience, main business questions and target report are defined. Optional preferences don\'t hold up the work: state a reasonable assumption and move on, if it is reversible and doesn\'t change the meaning of the report.

### What the agent doesn\'t do

- Doesn\'t assign, change or remove permissions and roles of report groups, even on a direct request. Group permissions are set by the user or an administrator; the agent can explain what to check. The agent changes the groups and scopes of a specific report only through the calls from `ref-placement` and with the user\'s consent.
- Doesn\'t publish a report without a separate confirmation.
- Doesn\'t start a global data refresh: it affects all reports of the Bitrix24. BI data can be cached for up to an hour; keep this in mind when comparing values.
- Doesn\'t change CSS styling or create public links: there are no such calls. If the user needs this, say that they can do it in BI Builder.
- Doesn\'t claim an action is done if it only gave instructions.

### No access

- If BI tools are missing from the list, the cause is unknown: check the availability conditions in `start`. For `ACCESS_DENIED`, read the refusal text: it may identify a disabled tool or a missing permission. Ask an administrator to resolve the stated cause.
- Reading works, but writing returns a permission refusal: there is no permission to edit reports. Ask the user to request this permission.
- `FEATURE_DISABLED`: BI Builder is not available on the Bitrix24 plan.

Don\'t work around these refusals with other calls, and don\'t treat them as BI failures. After two or three refusals for the same reason, stop trying alternatives and tell the user what is blocking progress.

### Instructions instead of actions

If the user asks only for instructions, not for the work itself, answer in this order:

1. What needs to be done: objects and result.
2. Data: tables, relations, fields and the date column.
3. SQL: a ready Trino query with an explanation, if a virtual dataset is needed.
4. Steps: calls and parameter values.
5. Filters: type, default value and scope.
6. Checks and limitations: how to verify the result and a warning about the 10,000-row limit.';
$MESS['BICONNECTOR_AGENT_GUIDE_SKILL_RULES_TITLE'] = 'Skill: rules for working with a report';
$MESS["BICONNECTOR_AGENT_GUIDE_START_1"] = '## How to read the guide

Get the BI Builder guide through MCP `get_bi_guide` or REST `biconnector.builder.guide.get`. Omit `section` to get the table of contents: rules, section IDs, titles and sizes in bytes. Supply `section` to get one section. Both return the same text; there is no single response containing everything. Start with `start`, then request `next` until it is `null` in REST or `—` in MCP. Sections can also be requested out of order.
Before reading data, set a date range, for each source in each SQL branch. The first `get_dashboard_meta`/`biconnector.builder.dashboard.get` reads aggregates: include `period` in the `appliedFilters` list even to inspect structure. Without dates, use one day without a SQL period ladder. Tell the user the period; it may differ from the interface. Before writing, show the proposed work and get explicit approval. Offer a suitable existing or system dashboard first. Check whether the call is available on your connection. See the table of contents rules and `skill-data`.

### General MCP rules

- A refusal is an MCP error with a reason and JSON details, when available.
- Each user can make 60 BI calls per minute. Exceeding this returns "Rate limit exceeded" and the number of seconds to wait.
- BI tools are not listed if the plan does not include BI Builder, an administrator has disabled the tool, Bitrix24 is not connected to BI or the connection has no BI tool set.
- For methods with a `confirm` parameter, a call without it or with `confirm=false` writes nothing. The preview contains `requiresConfirmation: true`, `action`, `id`, `confirmHint` and call-specific fields. Show the preview to the user. Only after explicit approval, repeat the same arguments with `confirm=true`.
- Irreversible operations allow up to 10 distinct objects per minute. Exceeding this returns "Destructive limit exceeded" and seconds to wait; a retry for the same object does not count toward the limit.

In responses, `revision` identifies the text revision and `language` its language. After the revision changes, read the table of contents and relevant sections again. The guide uses the user\'s language; if unavailable, `language` identifies the default language used.

Unknown section: `NOT_FOUND`; allowed IDs are in REST `allowed` or the MCP error text. Choose from the table of contents. Broken section: `BI_UNAVAILABLE`; retrying will not help. Read other sections and tell the user which is unavailable. Other BI Builder calls keep working.

### Common MCP write refusals

For metadata/content/publish/unpublish/delete: plan does not include BI Builder: "BI Builder feature is not enabled on this portal."; missing dashboard: "Dashboard not found."; built-in or Market dashboard: "Only custom dashboards can be updated."; no edit permission: "Access denied."; status is neither draft nor published, or BI is not connected: "Dashboard is temporarily unavailable"; BI did not respond: "The BI request could not be completed right now". The restriction on editing published dashboards applies only to metadata/content, not publish/unpublish/delete. `failed`: REST `BI_UNAVAILABLE`, MCP refuses.

### MCP and REST layout

See `ref-mcp-dashboards` and `ref-rest-dashboard` for the calls. `dashboardId` is an integer ≥1 from the dashboard list or creation response. Reading requires view permission and a batch requires edit permission for a custom dashboard. `get` and `dryRun` work for published reports. Write only to drafts. Copy with `biconnector.builder.dashboard.copy`. A write applies the batch immediately without `confirm`. Get approval first.

`operations` is a list of 1..50 items; at most 10 can be `add_chart_to_new_row`. Each item contains `operation`; extra fields are forbidden. In the table: chart means exactly one of `componentId`/`chartId`; reference means exactly one of `referenceComponentId`/`referenceChartId`; header means exactly one of `componentId`/`currentText`. A pair uses `firstComponentId`/`firstChartId` and `secondComponentId`/`secondChartId`, one selector in each. A chart selector must resolve to exactly one CHART; a header selector to exactly one HEADER other than `HEADER_ID`.

Integer fields accept an int or digit string matching `^[0-9]+$` within PHP_INT_MAX; bool/float are forbidden; chart IDs must be >0. Strings are trimmed, nonempty and ≤250 characters; component IDs match `^[A-Za-z0-9_-]{1,64}$`. `currentText` is a string matched in full using `mb_convert_case(..., MB_CASE_FOLD)`: `ß` = `SS`. `headerSize`: `SMALL_HEADER`, `MEDIUM_HEADER`, `LARGE_HEADER`. `index` defaults to the end and must be within [0, child count] of the selected container. For a new row, `parentId` must be GRID or TAB; ROW membership in a tab is checked through `children`.

In `add_chart_to_new_row`/`move_chart_to_new_row` without `parentId`: ROOT→TABS selects the first TAB in `TABS.children` order, not by ID or JSON order; ROOT→GRID selects `GRID_ID`. An explicit parent is preserved; an unreachable GRID is refused. Without a valid first TAB, a structural error is returned without creating a TAB.

Only an empty `GRID_ID` of type GRID with no incoming `children` references is allowed when the sole ROOT container is an existing TABS with valid TAB children. Nonempty GRID, cycles and second parents are forbidden; the tree is not rebuilt.

| Operation | Required | Optional / result and specific errors |
|---|---|---|
| `add_chart_to_new_row` | `chartId`, `title` | `width`=12, `height`=50, `parentId`, `index`; creates a row containing the chart. The chart must exist, be accessible and not yet be in the dashboard; requires `time_range`. |
| `move_chart_before` | chart, reference | Moves before the reference in its ROW. Relative to itself: `same_chart`; reference outside a ROW: refused. |
| `move_chart_after` | chart, reference | Same, after the reference. |
| `move_chart_to_row` | chart, `rowId` | `index`; moves to an existing ROW. |
| `move_chart_to_new_row` | chart | `parentId`, `index`; creates a ROW and moves the chart. |
| `move_chart_to_tab` | chart, `tabId` | `rowId`, `index`; creates a row if no ROW is specified; ROW outside TAB: `row_not_in_tab`. |
| `swap_charts` | pair | Swaps charts in ROWs; the same chart makes no change; a parent other than ROW is refused. |
| `resize_chart` | chart, `width` and/or `height` | Changes only the supplied dimensions. |
| `rename_chart_title` | chart, `title` | Changes `meta.sliceNameOverride`, not the chart\'s own name. |
| `add_header_before_chart` | reference, `text` | `headerSize`=`MEDIUM_HEADER`; creates a HEADER before the chart\'s ROW in GRID/TAB. Chart in COLUMN: `chart_not_in_row`; other container: `invalid_parent`. |
| `upsert_header_before_chart` | reference, `text` | `headerSize`=`MEDIUM_HEADER`; finds a HEADER by fully case-folded text and moves it before the ROW; creates one if absent; multiple matches: `ambiguous_header`. Omitting the size resets even an existing HEADER to medium. |
| `update_header` | header, `text` and/or `headerSize` | Changes supplied fields; missing/ambiguous header: `header_not_found`. |
| `delete_header` | header | Deletes the HEADER; same selection rules; no unique parent: `parent_not_found`. |
| `delete_empty_rows` | none | Deletes empty ROWs. |
| `repair_parent_paths` | none | Rebuilds `parents` from `ROOT_ID` through `children`. |';
$MESS['BICONNECTOR_AGENT_GUIDE_START_2'] = '## Layout validation, versions and responses

Shared layout contract for `ref-mcp-dashboards` and `ref-rest-dashboard`; the 15 operations and their parameters are at the start of `start`.

Moving a chart deletes its old ROW if left empty and rebuilds its subtree paths; swapping rebuilds paths for both charts. Missing node: `node_not_found`; invalid destination type: `invalid_parent`; missing/ambiguous chart in the layout: `chart_not_found`. Adding a missing or inaccessible chart returns the same `chart_not_accessible`. A chart with no dashboards is accessible to its owner; otherwise, view permission for one linked dashboard is sufficient. Repeated addition: `chart_already_in_layout`; no period filter: `no_time_range`. Filter scopes are recalculated for the final chart set.

### Integrity and limits

Sources are `position_json` and the `json_metadata` string: missing field — `BI_UNAVAILABLE`; broken JSON/not an object — `DOMAIN_RULE`, `rule: broken_source`; an empty string is read as an empty array. Full membership comes from metadata, not `positions`: a linked chart missing from CHART `meta.chartId` makes GET add exactly one `{code: incomplete_layout, componentId: ROOT_ID}` to `warnings`; apply and `dryRun` return `DOMAIN_RULE`, `rule: incomplete_layout` before the batch, without PUT. An empty layout with charts is incomplete; without charts it is valid. Nodes/version stay unchanged, with no automatic repair or placement. Recovery: open and save the dashboard in the Superset editor. For a draft, `set_dashboard_content` with the full `charts` list is another option: full replacement with explicit user consent. For a published dashboard, use the editor. Reread the layout afterwards.

Membership unconfirmed: GET adds `{code: chart_membership_unknown, componentId: ROOT_ID}`; apply and `dryRun` return `BI_UNAVAILABLE`, `reason: chart_membership_unknown`, without PUT. Unknown membership does not mean empty; membership API/format/limit errors return `BI_UNAVAILABLE` for GET too. Resolve the cause and reread.

Structural problems (except the GRID exception above): `DASHBOARD_VERSION_KEY` is not `v2`; missing `ROOT_ID`/`GRID_ID`; node is not an object or its key differs from `id`; `children` is not a list, has duplicates/unknown children; parent count is not one except for `ROOT_ID`/`HEADER_ID`; cycle; unreachable node except `HEADER_ID`; CHART `meta.chartId` is not an int >0; CHART/HEADER/MARKDOWN/DIVIDER has children. Reading returns `warnings`; an initial problem returns `DOMAIN_RULE`, `rule: broken_layout`, with `problems` as `<code>:<componentId>` strings; a new problem after an operation returns `INVALID_ARGUMENT`, `reason: broken_layout`. Traversal is cycle-safe.

Other warnings: `parents` differs from the path through `children`; an empty ROW; empty `meta.text` on a HEADER other than `HEADER_ID`. After each operation, only new problems are refused; existing ones may be fixed or left unchanged. Parents and ancestors, including ROW membership in a tab, are determined through `children`, not `parents`.

Dimensions are checked at the end of the batch, only for values supplied through add/resize: `width` 1..12, `height` 10..200. Existing dimensions of moved UI nodes are not checked. The sum of `meta.width` across all ROW children, including CHART/COLUMN/MARKDOWN, must be ≤12 if the batch increased it. `row_overflow` identifies the last operation that increased the sum; reduce widths first with `resize_chart`.

Limits: each source JSON string ≤1048576 bytes before parsing; ≤1000 nodes; depth through `children` ≤10; response JSON ≤65536 bytes; write string ≤2097152 bytes. Exceeding these or the limits of 1..50 operations and ≤10 additions returns `DOMAIN_RULE`, `data: {limit, value}`. Checks run before traversal/PUT; node count and depth are also checked after operations.

### Version and atomic batch

`version` is the first 16 hex digits of SHA256 of the canonical projection JSON: `positions` without CHART `meta.uuid`, recursively sorted keys, empty object equivalent to `[]`, plus `filters` with `id` and `chartsInScope` (ascending int[]), filters sorted by `id`. Other fields from fresh `json_metadata` are preserved. Superset assigns `uuid`; the batch does not introduce `dashboardTitle`. New ID: `<TYPE>-` followed by the first 10 hex digits of SHA256 of `<baseVersion>|<index>|<n>`; operation index starts at 0, counter n at 0 and grows until unique. The same base and batch produce the same IDs/result through every entry point.

Without `dryRun`, a version is required; otherwise: `INVALID_ARGUMENT`, internal `reason: version_required`. `dryRun` defaults to false; true neither locks nor writes, but checks a supplied version and returns a prediction. Writing locks the dashboard for up to 5 seconds, rereads the source, checks the version, runs operations on a copy, validates added charts/period and dimensions, rechecks draft status, writes in one request and releases the lock on any outcome. A refusal leaves no partial batch. Two concurrent batches with one version: one succeeds, the other gets a conflict; the winner\'s write remains intact.

`VERSION_CONFLICT` (409): `data.reason` is `stale` or `busy`; `data.version` is the current version for stale, null for busy. Reread the layout before retrying. If the projection returns A→B→A, the version returns to A. Superset UI edits or `set_dashboard_content`/`biconnector.builder.dashboard.content.set` after the batch\'s internal read can be overwritten: these entry points do not acquire its lock.

No projection change: `INVALID_ARGUMENT`, internal `reason: no_changes`, including dryRun. Operation error: `INVALID_ARGUMENT` (400), `data: {index, operation, reason}`; zero-based index, text `operations[i] <operation>: <reason>`. Unexpected operation exception: `reason: operation_failed`, not 500. PUT timeout/error: `BI_UNAVAILABLE`, `reason: write_unknown`; the write outcome is unknown, so reread before retrying. A late BI write may overwrite the next batch.

### Result fields

Reading: `id`, `published`, `version`, `layout`, `warnings`. Inside `layout`:
- `charts`: `{componentId, chartId, title, width, height, parentId, index, tabPath}`; title uses `meta.sliceNameOverride`, otherwise `meta.sliceName`; `tabPath` lists tab `{componentId, title}` entries from the root.
- `rows`: `{componentId, parentId, index}`.
- `tabs`: `{componentId, title, parentId}`.
- `headers`: `{componentId, text, headerSize, parentId}`.
- `others`: `{componentId, type, parentId, width}` for COLUMN, MARKDOWN, DIVIDER and other UI nodes; service nodes ROOT_ID/GRID_ID/HEADER_ID are omitted.

Top-level `warnings`: `{code, componentId}`; missing node properties may be null. `index` is the zero-based position among the parent\'s children. Traversal follows `children` order, then unreachable nodes by ID.

A batch returns the same fields plus `dryRun`, `changed`, `baseVersion`, `summary: {lines, changes}`. `baseVersion` is the version read; `version` is the result version: after a write it matches the next read; dryRun predicts it while leaving the stored version unchanged. `summary.lines` contains English `Applied <operation>.` strings only for operations that changed the projection; `changes` is their count. A successful batch has `changed: true`. REST plain `INVALID_ARGUMENT` without operation: HTTP400, `validation[]` with a message, no `data.reason`; MCP returns refusal text. Public data: operation error: index/operation/reason; conflict: reason/version; domain rule: rule/problems/limit/value; unavailable: reason; quota: retryAfter.';
$MESS['BICONNECTOR_AGENT_GUIDE_START_TITLE'] = 'How to read the guide';
