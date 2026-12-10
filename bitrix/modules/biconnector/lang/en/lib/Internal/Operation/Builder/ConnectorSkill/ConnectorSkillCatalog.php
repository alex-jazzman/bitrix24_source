<?php

$MESS["BICONNECTOR_CONNECTOR_AGENT_SKILL_RULES"] = "## Connect an application to BI Builder

This skill supports cloud Bitrix24 only. On self-hosted Bitrix24, tariffAvailable=not-applicable means this
skill is unsupported; it does not prohibit existing REST connectors on self-hosted Bitrix24.

### Read the skill

Request the table of contents and fresh readiness from the same method without section:
{\"language\":\"en\"}

The table of contents and its sections use the same method, biconnector.connector.skill.get. Request start:
{\"section\":\"start\",\"language\":\"en\"}
A successful response is in result.item. In the contents, sections lists ids and start is the first id. Request
result.item.next as section on the same method to continue; next=null ends the sequence. Keep language unchanged.
Pass auth through normal REST authorization. Do not copy credentials into messages or logs.

Read the table of contents, then follow next through the sections. This skill connects and updates application
datasets; it does not build reports. Obtain consent to connect. Preserve BI permissions, application APP_ID
ownership and table group permissions. Do not add roles or promise creator-only privacy. Check readiness before data
analysis or implementation. Unknown and not-applicable in required
appContext/biAccess/externalConfig/tariffAvailable stop implementation pending verification. The optional sqlLab
affects SQL verification only; see start. Readiness is a snapshot and does not replace write guards. Never disclose
credentials, settings, callback URLs or internal errors. Claim success only after checking the actual result.";

$MESS['BICONNECTOR_CONNECTOR_AGENT_SKILL_START_TITLE'] = 'Start and prerequisites';

$MESS["BICONNECTOR_CONNECTOR_AGENT_SKILL_START_1"] = "## Start: connect or update

This skill supports cloud Bitrix24 only. On self-hosted Bitrix24, tariffAvailable=not-applicable means this
skill is unsupported; it does not prohibit existing REST connectors on self-hosted Bitrix24.

### For an agent developing the application

An explicit request to connect the application already gives consent. Before registration, require actual
application OAuth with the biconnector scope, user permissions and BI availability, business data, and a persistent
HTTP application service reachable by the portal server at the four callback URLs in connect. An API-only
application key does not create that service. Without a deployed service, prepare the schema, data and callback code
described in connect, explain the deployment requirement, and stop before connector.add/source.add/table.add. Do not
register invented URLs or start a temporary server without deployment authorization. If the platform owns the
callbacks, first confirm their real URLs and contract.

### Platform assistant only: offering a connection

SC-001: a request to connect already supplies consent. SC-002: offer connection only when an application credential
has BI access, business records exist and the application is not connected. Offer at most once per person across all
their applications. Remember refusal and never offer again; a direct request remains available. The platform owns
this memory. Without reliable memory, do not promise once-per-person behavior or initiate automatic offers.

### Both modes: readiness and current permissions

Before inspecting data or building code, read fresh readiness from the index. appContext=false means ERR-002;
biAccess=false identifies the missing \"BI Builder access\" permission (ERR-003) regardless of the plan.
This permission is checked first, then external-data availability: tariffAvailable=false means ERR-001.
Only when tariffAvailable=true does externalConfig=false identify \"Analytics hub access\" (ERR-003). When
tariffAvailable
is false, unknown or not-applicable, do not infer a specific missing permission from externalConfig. Unknown or
not-applicable in appContext/biAccess/externalConfig/tariffAvailable stops implementation: explain which required
prerequisite is unverified. Writes require the actual application credential and current BI permissions. A user
webhook can read this instruction but cannot supply application ownership for writes.

For updates, read sources and tables through the owning application and continue with change. An integrated
assistant uses the platform's discovery/OAuth/callbacks. An application developer provides the application's HTTP
service and checks it against connect. If no route or credential exists, state the limitation; never replace the
owning client_id with a personal or administrator credential.

externalConfig is the current external-data access check: it includes external-data availability on the portal and
the Analytics hub access permission. It is not a connector setting or proof that callbacks are reachable.
Permissions for a table group not yet selected are checked separately when writing.

### Optional SQL Lab availability

readiness.sqlLab is bool|unknown and checks only the SqlLabRest flag and supported placement availability for the
current user. true does not prove usable OAuth identity, BI/SQL Lab permissions, Superset availability or query
success. false/unknown does not prohibit external-table registration when required prerequisites hold, but does not
authorize automatic SQL Lab COUNT verification. The user then checks reads and COUNT in BI as explained in connect.
Do not call sqllab.execute merely to discover a disabled flag.

### Hosting and callback reachability

The application and infrastructure owner authorizes hosting. Consent to connect BI does not itself permit a service
on someone else's infrastructure or network/proxy changes. Deployment to your approved runtime can be part of this
task and must remain continuously available. A temporary server is not a permanent connection. Before connector.add,
test HTTP POST to the actual callback URLs from the portal's network or container. Reachability from the agent's
terminal, localhost, or host DNS does not prove portal-server reachability. With an authorized environment, make a
test POST; otherwise ask the hosting owner to test from that side. Do not bypass network failures with unauthorized
proxy, network or routing changes. Do not register before this check.

### A test server for live verification

When the application and infrastructure owner authorizes test hosting and the environment permits it, a test HTTP
server may be used for live verification. State that the connection is test-only, its process lifetime and lack of
automatic startup. Do not call it a permanent production connection. After the server stops, fresh reads fail with
ERR-007 even if BI objects remain. Do not remove someone else's test objects without explicit instructions.";

$MESS['BICONNECTOR_CONNECTOR_AGENT_SKILL_DATA_TITLE'] = 'Data selection, names and descriptions';

$MESS['BICONNECTOR_CONNECTOR_AGENT_SKILL_DATA_1'] = '## Application data

Choose business records, reference data and event dates yourself. Do not ask the person to design tables, field
types or technical names. Exclude sessions, logs, cache, queues, migrations, technical flags and fields that are
always empty. Include a business table when in doubt. With service data only, stop with ERR-009; there is no minimum
record count. Do not exclude personal data solely because it is personal: BI controls access.

Preserve employee, deal, contact and other portal entity IDs for joins to system tables. Give datasets meaningful
names in the application language (verboseName) and full descriptions. Choose a unique table name using only
lowercase a-z, digits and _, starting with a lowercase letter, including the application prefix, at most 30
characters including that prefix, distinct from system names. Field names use uppercase Latin letters and must not
repeat. NAME is the technical field name; description carries the full meaning. This API has no separate
human-readable field label; a description does not fulfill that separate-label requirement.

Describe what one dataset row means and the period it covers. Each field description explains its business meaning;
units, currency and scale; format and date time zone; possible and final values; empty-value meaning; how and where
it is populated; links to portal entities; and known limitations or pitfalls.

SC-003: collect all questions affecting analysis into one message in the person\'s terms, without technical field,
table or type names. Apply the answers. If the meaning remains unknown and no answer is available, say purpose not
established instead of guessing.

The application prefix is a stable short ASCII slug you choose, such as shop; a table name is shop_orders. It is
part of the name, not an API parameter, OAuth client_id, token or secret. Choose a portal-unique slug, check the
name with table.list, and reuse it for this application\'s datasets. Never put credentials in a technical name.

The 30-character limit, including the prefix, is a product constraint for this scenario. The current API allows up
to 230 characters; that does not expand this scenario\'s naming limit.';

$MESS['BICONNECTOR_CONNECTOR_AGENT_SKILL_CONNECT_TITLE'] = 'Registration and verification';

$MESS["BICONNECTOR_CONNECTOR_AGENT_SKILL_CONNECT_1"] = "## Connect to BI

### Contract and examples

Read the current documentation before writing. methods and *.fields show available methods and top-level fields, not
the complete nested contract. Register with biconnector.connector.add, then biconnector.source.add, then
biconnector.table.add. Get complete request bodies, responses and examples from these sources:
- Overview and errors: https://apidocs.bitrix24.com/api-reference/biconnector/index.html
- Connectors and four callbacks: https://apidocs.bitrix24.com/api-reference/biconnector/connector/index.html
- Sources: https://apidocs.bitrix24.com/api-reference/biconnector/source/index.html
- Tables and field updates: https://apidocs.bitrix24.com/api-reference/biconnector/table/index.html
- B24PHPSDK example: https://github.com/bitrix24/b24sdk-examples/tree/main/php/special/biconnector
- Documentation MCP server for agent lookup: https://apidocs.bitrix24.com/ai-tools/mcp.html

Distinguish the nested values: connector.settings is a list of setting definitions, for example
[{\"code\":\"tenantId\",\"name\":\"Tenant\",\"type\":\"STRING\"}], with type STRING or INT. source.settings is an object
of values, for example {\"tenantId\":\"shop\"}. A table.fields element is:
{\"name\":\"ID\",\"externalCode\":\"id\",\"type\":\"int\",\"description\":\"Order identifier\"}
Field types are int, string, double, date, datetime, money and timezone. Agree formats with the consumer, for
example date as YYYY-MM-DD and datetime as YYYY-MM-DD HH:mm:ss. The source callback does not normalize dates or
automatically convert time zones. Describe the format and time zone in description; use the connector reference for
the contract. logo is an image URL or base64 as documented, not an arbitrary object. Replace example URLs
https://app.example.test/bi/check, /tables, /describe, /data with your deployed service URLs. Reuse the returned
connector ID when creating source, and source ID when creating table. After an interrupted write, read the actual
state before retrying to avoid duplicates. Check result.error even on HTTP 200 (see errors).

### Callback essentials

urlCheck/urlTableList/urlTableDescription/urlData use HTTP POST with a form-encoded body; connection[settingCode]
contains the source.settings values. urlTableDescription receives the external table code in table=<externalCode>.
urlData receives table/select/filter/limit and mapFields, not a JSON body. It returns a bare JSON matrix whose first
row contains external field codes, followed by value rows, for example [[\"id\",\"amount\"],[1,125.5]]. There is no
result wrapper. The ordinary row callback has no start/next pagination; REST list pagination (page, 50 items) does
not apply to it. Respect select/filter/limit; see the connector contract for exact shapes and all four responses.
urlCapabilities/urlAggregatedData are optional for initial connection; do not promise unimplemented aggregation.

source.add checks the connection via urlCheck; extended diagnostics may call other addresses as well. Table lists,
descriptions and data are requested during selection, preview, synchronization and fresh BI reads. table.add with
explicit fields saves metadata and does not prove that BI called /tables, /describe or /data. Observe callbacks in
your own log of time, path and HTTP status, without tokens, connection values or data content.

### Evidence and completion

Preserve the application's APP_ID and existing BI/table-group permissions. With table permissions enabled, groups
define visibility; without that axis, visibility restrictions do not apply. Do not promise creator/admin-only
access. table.get and table.list (dataset.list is the legacy alias) confirm registration and stored schema only.
They do not prove callback reads, correct dates/amounts, or complete data.

With readiness.sqlLab=true and valid identity, permissions and BI service, the application can call
biconnector.sqllab.execute:
{\"sql\":\"SELECT COUNT(*) AS total FROM \\\"bitrix24\\\".\\\"shop_orders\\\"\",\"limit\":1}
First call biconnector.table.get with {\"id\":123}, using the actual registered table ID. The BI name is
result.item.name. Use it in schema bitrix24; replace the SQL example shop_orders with the returned name. Do not
derive it from externalCode or the portal table ID. Quote SQL identifiers with double quotes and double any embedded
double quote. The dataset count is the COUNT value in rows, not rowCount: rowCount is the number of SQL result rows.
Compare BI and application counts on the same snapshot with the same filters. readiness.sqlLab reflects the flag and
placement only, not valid identity, permissions, Superset or query success. For ACCESS_DENIED without a reason, do
not guess the missing permission or plan, or bypass the refusal. Confirm registration/schema only and say that data
and COUNT in BI remain unverified. The user must verify them in BI, or the application can do so after SQL Lab
access is provided. COUNT remains a completion condition; preview and page size do not replace it. A mismatch is
ERR-006. Only after actual verification report which datasets and how many records are available. BI controls
access; a department needs a table group. See After registering an external table below for the next manual steps.
This skill does not build reports.

### Current API clarifications

Documentation JSON objects may illustrate value structure rather than the HTTP body transport. The four ordinary
callbacks receive POST form-encoded; connection[code] carries settings, and urlTableDescription receives table, not
name. Do not switch the wire format to JSON because of an illustrative documentation example. Setting types are
case-sensitive: the current API supports STRING and INT even if a page lists STRING only. The current table.add API
supports fields.verboseName for a readable table name and description on each fields.fields element. Check top-level
fields using the current *.fields; documentation may lag behind the API. With table permissions enabled, omitted
tableGroupIds uses the \"External sources\" group and requires access to it; an empty [] is rejected. Explicit groups
must use actual positive IDs with edit permission for each group. Never invent IDs or promise a permissions bypass
by omitting this parameter.";

$MESS['BICONNECTOR_CONNECTOR_AGENT_SKILL_CHANGE_TITLE'] = 'Application and dataset changes';

$MESS['BICONNECTOR_CONNECTOR_AGENT_SKILL_CHANGE_1'] = '## Update

SC-004: after changing the application data model, update BI data selection and descriptions in the same
conversation through the same application (same client_id / APP_ID), with current user and group permissions. No
separate consent for the owner\'s synchronization is needed. Add new tables and fields; update descriptions through
biconnector.table.update for dataset metadata and biconnector.table.fields.update for fields. An omitted description
preserves the value; an empty string clears it. verboseName names the dataset; a field description does not replace
a separate field label.

When a field or table disappears, warn about affected reports and remove the missing elements. Name the reports if
visible. When field meaning changes, update its description and explain that old and new numbers cannot be compared.
Verify the result and give a brief change statement.

SC-005: when a coauthor has a different application credential or current BI permissions refuse the update, preserve
the application change but do not change BI (ERR-010). Warn that reports use this data and may keep the old
structure until the owner updates it. Coauthor consent does not transfer APP_ID. Connection author means the owning
application, not the person\'s CREATED_BY_ID. Do not invent an author name or promise an administrator-key bypass.

SC-006: add data requested by the person immediately under the data rules. Before removing requested data, warn
about affected reports and wait for confirmation. Remove it only then and verify the result. Do not present partial
synchronization as success.

### Exact field update request

biconnector.table.update changes dataset metadata only, for example {"id":123,"fields":{"verboseName":"Orders",
"description":"One row per order"}}. Do not send table fields through table.update.
For field structure and descriptions, use biconnector.table.fields.update only. Request body:
```json
{"id":123,"add":[{"name":"AMOUNT","externalCode":"amount","type":"double","description":"Amount"}],
 "update":[{"id":456,"visible":true,"description":"Updated amount"}],"delete":[789]}
```
add/update/delete are top-level arrays, without a fields wrapper. Obtain dataset and field IDs from table.get
first; 123/456/789 are examples, not actual IDs. add requires name/externalCode/type; update requires id and at
least visible or description; delete contains numeric IDs. Do not substitute externalCode for field IDs.
Success is result=true without result.error. biconnector.dataset.fields.update is the deprecated alias of the same
method. Even if a table.update error suggests that alias, use the canonical table.fields.update.';

$MESS['BICONNECTOR_CONNECTOR_AGENT_SKILL_LIFECYCLE_TITLE'] = 'Disable, enable and remove';

$MESS['BICONNECTOR_CONNECTOR_AGENT_SKILL_LIFECYCLE_1'] = '## Lifecycle

SC-007: immediately disable or enable transfer on request with biconnector.source.update and fields.active set to
JSON false or true. Strings (including form encoding), numbers and null are unsupported. Send only active for this
action: the active-only route does not call an unavailable callback or replace settings, title or description.
Verify the persisted state using source.get. Keep tables, reports, settings and descriptions. Disabling does not
revoke the application key or delete data. Fresh reads reject a disabled source; cached report content is not
evidence of a successful new query. Re-enabling alone does not prove application availability: verify a fresh read.
Do not promise current report rendering without checking it.

SC-008: disable does not mean delete. For remove from BI, first warn about affected reports and obtain confirmation.
Delete application tables, then source. Keep a shared connector while it has sources. Verify each deletion and
report what remains after a partial result.

Deleting the application itself is the external ERR-008 boundary. Platform lifecycle and the contract for marking
orphaned datasets need separate integration; this method does not implement it. Warn that reports lose their source.
Do not promise automatic orphan marking or silent dataset deletion.

If documentation says source active cannot be changed through REST, that is outdated for this implementation:
biconnector.source.update saves fields.active as JSON boolean true/false, not strings or numbers.';

$MESS['BICONNECTOR_CONNECTOR_AGENT_SKILL_ERRORS_TITLE'] = 'Refusals and unknown outcomes';

$MESS["BICONNECTOR_CONNECTOR_AGENT_SKILL_CONNECT_2"] = "### Result boundary

An external REST table with metadata is not a BI dataset for reporting. biconnector.table.add registers an external
table and metadata; it does not create a Superset dataset, report or dashboard. A portal table ID is not a Superset
dataset ID. Do not extend that statement to legacy dataset.add, which behaves differently. If SQL Lab is unavailable
(sqlLab=false/unknown), ask the user to open the table in BI and inspect your /data log. That call proves a read,
not completeness. The user separately runs COUNT on the same snapshot with the same filters and compares it with the
application. Without confirmed data reads and COUNT, the connection is not fully verified.

### filter and mapFields in the ordinary row callback

This JSON illustrates the tree before form-encoding, not a JSON wire body:
{\"filter\":{
 \">=ORDER_DATE\":\"<date in portal culture>\",\"<ORDER_DATE\":\"<date of following day>\",
 \"0\":{\"LOGIC\":\"OR\",\"0\":{\"=STATUS\":[\"NEW\",\"DONE\"]}}}}
Top-level filter entries include direct conditions with string keys (dateRange/rawInfo.FILTER) and groups with
numeric keys. All top-level entries combine with AND; conditions inside the illustrated group use LOGIC=OR. = means
equality or IN for a list; % means contains, >< means between, and > >= < <= are comparisons; prefix ! excludes a
condition. Filter keys and select use registered BI field names. mapFields maps externalCode→BI name, for example
{\"status\":\"STATUS\",\"amount\":\"AMOUNT\"}; reverse that mapping to address application fields.
Date filters use portal culture, not necessarily ISO. dateRange normally sends >= the lower bound and < the day
following the upper bound; for MAX_END_DATE the upper condition is <= the end of that day. Do not confuse filter
dates with the callback data-value format. NULL has a legacy wire limitation: PHP false for =FIELD becomes form
string \"0\", indistinguishable from scalar equality to \"0\". Do not promise a universal NULL predicate or invent
IS_NULL or JSON null on the wire. Explicitly reject unknown operators, ambiguous NULLs or unsupported filters; never
return successful unfiltered rows instead. This instruction introduces no new NULL contract.

### limit=0 means a complete read

In the urlData form body, limit arrives as a string. \"0\" or an omitted limit means all matching rows, without a
row-count limit. A positive limit means at most that many rows after filtering. Do not turn string \"0\" into an empty
page. Preserve select/filter/mapFields. Example full-read structure with selected ID before form-encoding:
{\"table\":\"orders\",\"limit\":\"0\",\"select\":[\"ID\"],\"filter\":[],\"mapFields\":{\"id\":\"ID\"}}
This illustrates a complete read of selected field ID, not a fixed body: BI can send its own
select/filter/mapFields.

This implementation saves field description through table.add and table.fields.update. A documentation claim that it
is always empty and unavailable through REST is outdated for this code.

### Fresh verification after a callback fix

After changing a callback, check both the SQL response and a new /data call in the application's safe log, then row
counts, types, known totals and dates on the same snapshot. Repeating SQL without a new /data call does not prove a
fresh read. Record the observation; do not attribute it to caching without investigation. This instruction specifies
no cache lifetime or cache-reset API: do not invent a waiting period or reset operation. Verify actual callback
activity and correct results; preview and page row counts are not substitutes.

### After registering an external table

The person takes the next steps in the BI interface: create a dataset from the external table, join it with portal
data if needed, then build a report. This skill does not create a Superset dataset, report or dashboard. Table
registration and successful SQL verification do not create those objects by themselves.

money is accepted and maps to double in BI: send a numeric value and document currency and units in description.
timezone maps to string; that field does not convert dates by itself. An SQL response with an ISO T separator does
not prove a time shift. Document the data time zone in description and compare known dates, times and period
boundaries on one snapshot. Do not promise automatic time-zone conversion.

An additional COUNT(\"ID\") check equals COUNT(*) only when ID is guaranteed non-NULL in every row and that property
has been checked in the source data. COUNT(nullable_field) skips NULLs and does not establish the row count. Do not
hide a mismatch with another formula: compare fresh callback activity and values, fix the cause or report ERR-006.
Initial SQL verification uses the same valid OAuth, required readiness and table.get. sqlLab=true does not replace
checks inside execute; this instruction provides no separate preflight call guaranteeing SQL success before execute.";
$MESS["BICONNECTOR_CONNECTOR_AGENT_SKILL_ERRORS_1"] = "## SC-009 errors

ERR-001: a known license restriction. Explain that BI is available from the Standard plan and link to
https://www.bitrix24.com/prices/. Do not guess the actual portal plan from readiness. ERR-002: no application
context or BI scope on the credential. Build nothing. Explain that an application credential with BI access is
required, created using Create key in BI Analytics or Keys and access. A personal webhook supplies no APP_ID for
writes. ERR-003: a known BI permission is missing; inferring it from externalConfig requires
tariffAvailable=true. Name the exact missing
permission from start. A portal administrator grants it. Build nothing. ERR-004: known registration, validation or
table group refusal. Explain the safe reason in application terms. Fix a correctable technical-name conflict and
retry. Readiness does not check groups that have not been selected yet. ERR-005: unknown failure or interrupted
connection. The outcome is unknown. Inspect actual BI state before retrying; claim neither success nor failure
without checking. ERR-006: table visibility, types or COUNT(*) do not match. Do not say done. Explain the mismatch,
fix it or identify the limit. ERR-007: the application is unavailable during a fresh report read. Never turn refusal
into a successful empty dataset. Verify and report source unavailable. ERR-008: application deleted. Warn that
reports lose their source and orphan marking is an external contract. Do not promise unverified automation. ERR-009:
service data only. Do not connect empty content; explain that there are no business records for reports yet.
ERR-010: another APP_ID or insufficient current BI permissions. Preserve application edits, do not modify BI.
Updates must use the owning application with valid current permissions. ERR-011: the platform explicitly confirms
application connections are disabled on this portal. Build nothing, explain the limit and ask for administrator
help. ACCESS_DENIED alone does not prove ERR-011.

With ConnectorAgentSkill enabled, ACCESS_DENIED from connector, source and table methods names the cause in
error_description after \"Access denied.\".
External data sources unavailable on the portal means ERR-001, as tariffAvailable=false. A missing \"BI Builder
access\" or \"Analytics hub access\" permission means ERR-003 with that permission. A webhook call means ERR-002. No
permission for the table group means ERR-004. Do not read a refusal without a cause as a license restriction or a
specific missing permission.

Unknown and not-applicable in required appContext/biAccess/externalConfig/tariffAvailable stop implementation
pending verification. sqlLab=false/unknown restricts SQL verification only, not registration. A pre-operation
snapshot does not prove the cause of a later ACCESS_DENIED: take it from error_description. Never disclose internal
exceptions or callback responses. Report completed and remaining operations separately after a partial result; do
not claim overall completion.

### Recognize REST failures

After every call, check HTTP status, the top-level error/error_description, and nested result.error. HTTP 200 does
not mean success: validation and business errors can return {\"result\":{\"error\":{\"error\":\"CODE\",
\"error_description\":\"Message\"}}}. Do not accept an id, item or true as success before excluding both error forms. A
network failure after a write leaves the outcome unknown: read the actual state before retrying.

biconnector.sqllab.execute has separate access checks and the SqlLabRest flag. Its ACCESS_DENIED deliberately
contains no reason; connector/source/table explanations do not apply to it. Do not infer ERR-001/003/011 from that
refusal, enable flags, or bypass it through Builder. See connect for the remaining verification.

### HTTP 429 RATE_LIMIT_EXCEEDED

sqllab.execute uses fixed 60-second windows: up to 10 requests per user, 20 per application and 30 per portal per
window. Execute SQL sequentially: one request per user may run at a time; portal concurrency is 3 and application
concurrency is 2. Other biconnector.sqllab.execute calls by the same user, application or portal can share these
quotas. A direct call returns RATE_LIMIT_EXCEEDED at the top level with HTTP 429. In batch, the outer response can
be HTTP 200 and the command error is in result.result_error[commandName]. Batch does not bypass the limiter. Honor
Retry-After if present; that header is not guaranteed. Without it, defer for 60 seconds and repeat the same
read-only SELECT. Do not busy-loop, register objects again, or change keys, roles, flags or quotas to retry.";
