# Villament

Replace the built-in Livewire-rendered table on a Filament v5 Resource List page with a **Vue 3 island**, while keeping **100% of the data pipeline in Filament's PHP layer**.

After the initial page load, all table interactions — sorting, pagination, global & per-column search, filtering — are performed via lightweight AJAX (JSON) requests instead of Livewire roundtrips. The Vue table is fed from the Resource's existing `table()` schema: no redefining columns, filters, scoping, or authorization.

> **Status: Phase 0 (skeleton & fixtures).** Nothing usable ships yet — see the roadmap below.

## Requirements

| Dependency | Constraint |
|---|---|
| PHP | `^8.3` |
| Laravel | `^12.0` |
| Filament | `^5.12.1` (no upper bound; `InternalApiContractTest` guards the internal APIs). Older 5.x carries security advisories |
| Vue | `^3.5` (bundled, no host-app requirement) |

## Roadmap

- [x] **Phase 0 — Skeleton & fixtures**: composer/vite scaffolding, service provider, empty Filament plugin, Testbench test app with a fixture panel + `UserResource` covering every column type (formatted/linked text, badge with closure color, icon, image, view column), a global query scope, three filter types, row & bulk actions, 500 seeded users. The stock Filament table renders and is exercised by tests (render, global-scope security, search, sort, filter).
- [x] **Phase 1 — MVP data path**: `HeadlessTableHarness` drives the resource's real List page component off-screen; `SchemaSerializer`/`RecordSerializer` turn the `table()` definition and each record into pre-formatted JSON payloads (all closures run server-side); `RequestStateValidator` whitelists every sort/search/filter/pagination parameter (422 otherwise); the data endpoint is registered inside each panel's authenticated middleware stack and enforces `canViewAny()` + the resource's global scope; `VillamentListRecords` swaps only the embedded table region for a Vue island with inlined schema + first-page data (zero extra requests on first paint); the island does search (global + per-column, debounced + aborted), sorting, offset pagination and URL sync. **Parity tests** assert the endpoint returns byte-identical record keys/order to the stock Livewire table under identical state, and `InternalApiContractTest` pins every internal Filament API touched.
- [x] **Phase 2 — Filters**: serializer chain (`select` incl. multiple + enum options, `ternary`, anything else → `livewire-fallback`), Vue filter dropdown, server-computed indicator chips (`indicateUsing` closures included) with per-chip remove + remove-all, localized UI strings via Filament's own translations (the island follows the panel locale, RTL included), and the fallback mechanism: the page's original Livewire filter form stays mounted (hidden) and a JS bridge pushes its state changes into the Vue store, so one exotic filter never blocks adoption. Per-filter parity tests against the stock table.
- [x] **Phase 3 — Actions bridge + column manager**: row actions (buttons, links, ActionGroup dropdowns) evaluated per record server-side (visibility = Filament authorization; hidden actions never reach the client) and mounted through the page component's unified `mountAction()` — Filament's modals, confirmation and forms work unchanged; record selection with select-page and select-all-matching (Filament's inversion semantics) feeding bulk actions with exactly the selected keys; automatic island refresh after any action completes; the column manager applies through `applyTableColumnManager()` so visibility persists in the session and the data endpoint follows automatically; clickable rows (`recordUrl`/`recordAction`) and striped tables.
- [ ] **Phase 4 — Polish** (cursor pagination, column toggling, summaries, export, config). In progress: cursor pagination, column toggling, extension API, config, server-computed **summaries** (page + all) and **grouping** all shipped — grouping covers Vue-native group/direction settings, server-evaluated group-header rows (with per-group select-all, collapsible groups, per-group summary subheadings, and `groupsOnly()` summary rows), URL sync, and is parity-tested against the stock table. Summaries cover the page/all/header rows with their `summaries()` toggles; column headers carry Filament's full modifier set (`wrapHeader()`, `grow()`, `width()`, responsive visibility) and `ColumnGroup` header rows. The column manager is Filament-native (teleported like the filters), so `columnManagerLayout()`, reset position, grid columns, a customized trigger and drag reordering all work as they do in stock. Per-column options from the Columns overview are carried through: `$rowLoop` injection, cell click actions (`action()`, `disabledClick()`, `url()` on every column type), `tooltip()`/`emptyTooltip()`/`headerTooltip()`, `placeholder()`, `description(position:)`, the `extra*Attributes()` bags, and the table's own `searchDebounce()`/`searchOnBlur()`/`searchPlaceholder()` plus session persistence of sort and searches. From the Actions docs: every trigger variant (`button()`, `iconButton()`, `badge()`, `size()`, `tooltip()`, `hiddenLabel()`, counter badges, `extraAttributes()`, and `modifyUngroupedRecordActionsUsing()`) with its class list computed by Filament itself; `headerActions()` alongside the table's `heading()`/`description()` (and `header()`, the custom-view escape hatch, teleported in natively so its own Livewire/Alpine bindings stay live); `recordActions(position:)` with `recordActionsAlignment()`/`recordActionsColumnLabel()`; and the complete selection API — `selectable()`, `checkIfRecordIsSelectableUsing()`, `maxSelectableRecords()`, `selectCurrentPageOnly()`, `selectGroupsOnly()`, `disabledSelection()`, shift-click ranges and indeterminate checkboxes. The **empty state** is Filament-native too (icon, heading, description and `emptyStateActions()` with their full action surface, or a custom `emptyState()` view), and `recordClasses()` reaches the row.
- [x] **Relation managers**: a relation manager or a `ManageRelatedRecords` page opts in with one line, and its table becomes an island fed by its own `table()`, its relationship query and its own authorization. Parity-tested against stock twins, and covered in the browser (actions bridge, lazy tabs). See [Relation managers](#relation-managers).
- [ ] **Forms** (beyond the table): `ClientRepeater` shipped. It is a drop-in `Repeater` whose structural actions (add, add-between, delete, clone, move, drag reorder) run in the browser, and whose rows render there too: server-only fields arrive per row as native islands, and validation errors come from `$wire.$errors`. It has parity, Vitest and Playwright suites. See [Forms: `ClientRepeater`](#forms-clientrepeater).

## Usage

1. Register the plugin on your panel:

```php
use Zvizvi\Villament\VillamentPlugin;

public function panel(Panel $panel): Panel
{
    return $panel
        // …
        ->plugin(VillamentPlugin::make());
}
```

2. Swap the parent class of your resource's List page (one line — columns, filters, scoping and authorization all come from your existing `table()` and `getEloquentQuery()`):

```php
use Zvizvi\Villament\Pages\VillamentListRecords;

class ListUsers extends VillamentListRecords // ← was ListRecords
{
    protected static string $resource = UserResource::class;
}
```

Or apply the trait to a customized List page: `use Zvizvi\Villament\Concerns\HasVillamentTable;`.

After the initial paint (schema + first page inlined, no extra requests), sorting, searching and pagination hit a JSON endpoint that runs behind your panel's full middleware stack, checks `canViewAny()`, and whitelists every request parameter against the table schema.

### Reordering records

A table with `->reorderable('sort')` keeps working: the island shows Filament's own reorder trigger in its toolbar, where stock draws it (between the `TOOLBAR_REORDER_TRIGGER_*` render hooks, and customized by `reorderRecordsTriggerAction()` as usual). Pressing it hands the page to the **stock table** for as long as the reordering lasts: the island is hidden, Filament's table renders in its place with its drag handles, and each drop is saved by `reorderTable()`, with `authorizeReorder()`, `reorderable(direction:)`, the before/after callbacks and pagination while reordering all as in stock. Pressing "done" shows the island again, and it refetches the records in their new order.

Dragging rows is not rebuilt in Vue. While reordering, stock turns off sorting, grouping, record actions and pagination anyway, so there is nothing for the island to speed up there.

### Infinite scroll

Off by default. Turned on for a panel, an island table loads its next batch of records as the person scrolls to its end, in place of the page links:

```php
VillamentPlugin::make()->infiniteScroll()
```

`infiniteScroll()` also takes a bool or a closure, asked on every page load (so it may depend on the tenant or the person). Without the call the panel follows `config('villament.infinite_scroll')` (false by default); a call on the panel wins over it. A single List page, relation manager or `ManageRelatedRecords` page decides for itself by overriding `hasVillamentInfiniteScroll(): bool`.

- **The list always starts at its top.** A `?page=` in the URL is ignored; the island asks for page 1 and appends each next page as it comes into view (an `IntersectionObserver` on a sentinel at the end of the rows, 400px ahead). That holds whether the page scrolls or the records' own container does (a sticky header plugin that caps its height).
- **A batch is one of the table's own page options**, so the data endpoint validates it as it is: the default where it is at least 25, else the smallest option that is, else the largest. The per-page select is not shown. Override `getVillamentInfiniteScrollBatchSize()` for another.
- **Changing what the list is starts it again**: a filter, a sort, a search, a tab or a grouping. A quiet refetch after an action re-reads every batch already loaded, so the person keeps their place.
- **Records are kept once.** A record that slid from one batch into the next (one created or deleted above it meanwhile) is not shown twice. Each record carries its actions whole, since the batches were compacted against defaults of their own.
- **Stock tables are untouched**: a table drawn by Filament itself (while reordering, or one that is not an island) keeps its page links. So does a table with `paginated(false)`.

### Polling

A table with Filament's own `->poll()` refreshes by itself, with nothing to add:

```php
$table->poll('10s')
$table->poll(fn (): ?string => Export::query()->running()->exists() ? '10s' : null)
```

- **Quiet.** The rows are re-read through the data endpoint and replaced in place: no loading state, no Livewire request. The page, sort, search, filters, selection and an open modal stay as they are. An infinite list re-reads every batch already loaded.
- **It gives way to the person.** A turn is skipped while another fetch runs or a search is still being typed. A turn that fails leaves the rows as they are and the next one tries again.
- **A closure is asked on every response**, so returning `null` stops the polling until something else refetches the table.
- **A browser tab in the background does not poll**, and asks at once when it comes back. Livewire's modifiers work in the interval: `'10s.keep-alive'` polls in the background too, `'10s.visible'` only while the table is in the viewport.

### Resizable columns

Off by default. Turned on for a panel, people drag the border between two column headers to resize the column before it, and double-click the border to hand the column back to its natural width:

```php
VillamentPlugin::make()->resizableColumns()
```

`resizableColumns()` also takes a bool or a closure. Without the call the panel follows `config('villament.resizable_columns')` (false by default), so every panel can be switched on from the config; a call on the panel wins over it. A single List page, relation manager or `ManageRelatedRecords` page decides for itself by overriding `hasVillamentResizableColumns(): bool`, whatever the panel says.

- **A panel or a page that does not opt in is not touched.** The dragging and its styles are a file of their own (`dist/components/resizable-columns.js`, about 2 KB gzipped), registered `loadedOnRequest()` and imported by the island only where the feature is on. Off, the page carries no script, no style and no attribute for it, and the width store is never asked.
- **Opted in, a table nobody resized is laid out as before.** Only a column somebody dragged gets a width. The others keep the automatic layout, `->width()` and `->grow()` included, and the table keeps its own width.
- **No markup is added.** The widths are rules keyed by the per-column classes the cells already carry (`fi-ta-header-cell-{column}` / `fi-ta-cell-{column}`), so they survive every re-render. A column dragged narrower than its content clips it, the search field or header filter under its heading included. The handle is a zone, the few pixels either side of a border, not an element. It mirrors under RTL.
- **A press on a border never sorts**, neither the release of a drag nor a double click.
- **Limits.** 40px to 1200px by default. Override `getVillamentColumnWidthLimits()` on the host for others.
- **Where the widths are kept.** In the session, beside Filament's column manager state, written by one renderless Livewire call when a drag ends. Nothing morphs and the island does not refetch. To keep them elsewhere (on the user, say), bind your own `Zvizvi\Villament\Contracts\ColumnWidthStore`:

  ```php
  $this->app->bind(ColumnWidthStore::class, UserColumnWidthStore::class);
  ```

  The store is handed widths already narrowed to the table's own columns and clamped to the limits.

Not covered: the stock table shown while records are being reordered, keyboard resizing, and a summary row whose content is wider than the width its column was dragged to (the column then stays as wide as that content). Run `php artisan filament:assets` after updating the package, as for any Filament asset.

## Relation managers

A relation manager opts in the same way a List page does — swap its parent class:

```php
use Zvizvi\Villament\RelationManagers\VillamentRelationManager;

class PostsRelationManager extends VillamentRelationManager // ← was RelationManager
{
    protected static string $relationship = 'posts';

    public function table(Table $table): Table { /* unchanged */ }
}
```

A `ManageRelatedRecords` page swaps to `Zvizvi\Villament\Pages\VillamentManageRelatedRecords`. A customized class can use the trait instead: `use Zvizvi\Villament\Concerns\HasVillamentRelationTable;`. Opting in is per manager, so a page can mix island and stock managers.

What carries over unchanged:

- **The table and its query.** The island is fed by the manager's own `table()`, its relationship query (`getRelationship()`, so only the owner record's related records), its tabs (`getTabs()`), and a `relatedResource`'s `configureTable()`. Sorting, searching, filters, grouping, summaries, column manager, selection and pagination work as on a List page.
- **Actions.** Row, bulk, header and empty-state actions mount on the relation manager's own Livewire component, so attach/detach, associate/dissociate, create/edit modals and their forms are Filament's. On a View page, `readOnlyRelationManagersOnResourceViewPagesByDefault()` hides them, as in stock.
- **Authorization.** Each record's `can` map comes from the manager's own `canView()` / `canEdit()` / `canDelete()` (the related model's policy), not from the owner's resource.
- **Lazy managers, tabs and relation groups.** An island inside a tab or a lazy manager mounts when Livewire adds it, and tears down when the tab closes.

Two behaviours follow stock rather than the List page:

- **No URL sync for a relation manager, unless you turn it on.** Its stock table keeps no state in the query string (the URL belongs to the host page and its other managers), and by default neither does the island. A `ManageRelatedRecords` page does sync its URL, as stock does there.

  Set `'relation_manager_url_state' => true` in `config/villament.php` (or override `shouldSyncVillamentStateWithUrl()` on one manager) and a manager's sort, search, column searches, filters, page and a chosen page size are kept in the URL, so the back button and a reload return to the same rows. The parameters are nested under the relationship's name (`?products[sort]=name:desc&products[page]=3`; override `getVillamentUrlNamespace()` when two managers of one relationship are drawn together), and they are taken out of the URL when the manager's tab is left. A lazy manager reads them from the request's `Referer`, as Livewire's own `#[Url]` does, so a site sending `Referrer-Policy: no-referrer` restores nothing.
- **The endpoint is named by a token.** `GET {panel}/villament/relation-data?token=…`. The island renders with an encrypted, authenticated token (the app key, `APP_PREVIOUS_KEYS` included for rotation) naming its panel, resource, host page, manager, the properties it was mounted with (a `RelationManagerConfiguration`'s) and the owner record. The token only spares the endpoint working out again which table this is; it grants nothing. On every request the endpoint checks what the token names against the panel (its resources, their pages, the opt-in), resolves the owner record through the page's own `resolveRecord()` (the resource's route binding, under the parent record of a nested resource), and runs the page's access checks and the manager's `canViewForRecord()`. The token is bound to the tenant it was rendered under. A token that is tampered with, names something the panel does not serve, or comes from another tenant is a 404. A user who may no longer see the manager gets a 403.

The testing assertions (`assertCanSeeTableRecords()` and the rest) work on an island relation manager as they do on a List page.

## Forms: `ClientRepeater`

A drop-in `Repeater` that **renders and restructures its items in the browser**:

- **Structure.** Adding, inserting between items, deleting, cloning, moving up and down and drag reordering send no Livewire request. The new item list reaches the server with the next request the form makes anyway: the save, a `live()` field, or a searchable select looking up options.
- **Rendering.** On Livewire's requests the server renders only each item's *shell* (header, label, buttons), and the browser renders the item's fields from a template and the row's state. A field the browser cannot render (a searchable select, a file upload, a field with a `visible(fn)` closure) is rendered by the server, per row, into that row's one slot. The browser then places it into its spot in the row as an island. Validation errors on the browser-rendered fields come from `$wire.$errors`.

```php
use Zvizvi\Villament\Forms\ClientRepeater;

ClientRepeater::make('members') // ← was Repeater::make('members')
    ->schema([
        TextInput::make('name')->required(),
        Select::make('role')->options([...]),
        Repeater::make('phones')->schema([...]), // nested: stock or ClientRepeater
    ])
    ->cloneable()
    ->maxItems(10);
```

The rest of the `Repeater` API stays the same: labels, `itemLabel()`, `itemNumbers()`, `collapsible()`, `minItems()`/`maxItems()`, `relationship()`, `addActionAlignment()`, grid columns, `extraItemActions()`, and the `->addAction(fn)` / `->deleteAction(fn)` hooks. Validation and saving run on the server exactly as before, and the saved state is identical to stock's. The parity suites below assert it.

### How it works

1. **One blank item, rendered once.** While rendering, the server fills one item under a placeholder key, through the same `fill()` stock's add action runs (defaults and `afterStateHydrated()` included). It renders that item, then **removes the placeholder from the state** before Livewire takes its snapshot. The item's HTML and filled state ship inside an inert `<template>` next to the list. Nested repeaters' default items get placeholder keys too.
2. **Add = copy the template.** The Alpine component swaps every placeholder for a fresh UUID, at every nesting level, in the state and in the HTML (`statePath`, ids, `wire:key`, the md5-derived a11y ids). It writes the new item list with a deferred `$wire.set(path, items, false)`, then inserts the row. Livewire 4 initializes `wire:model` and the fields' Alpine components on the inserted row by itself, and the next morph matches the row by its `wire:key`.
3. **Delete, clone and reorder** rebuild the item object in the order stock's PHP action would produce: clone appends at the end, move up/down swaps with the neighbour, and drag uses `array_replace`. The DOM is updated the way stock's re-render would update it: separators, disabled first/last move buttons, item numbers, the add and clone buttons at `maxItems`, collapse-all visibility and the screen-reader position descriptions.

The component *is* Filament's own `repeaterFormComponent`, imported at runtime from the installed Filament version, with the structural actions taken over. Collapsing (already client-side in stock) and the reordering accessibility code are Filament's own.

### Client rendering: shells, slots and islands

The item is classified once per render:

- **Client-rendered:** state-driven fields whose markup follows the row's state on the client (`TextInput`, `Textarea`, `Toggle`, `Checkbox`, `CheckboxList`, `Radio`, `ToggleButtons`, `Hidden`, `ColorPicker`, `DatePicker`/`DateTimePicker`/`TimePicker`, `TagsInput`, `KeyValue`, `Slider`, a plain native `Select`), and the layouts that hold them (`Grid`, `Section`, `Fieldset`, `Group`, `Flex`, `Tabs`). A component only counts as client-rendered if none of its configuration is a closure written by the app, because `visible(fn (Get $get) => …)`, `label(fn)`, `options(fn)` and `disabled(fn)` may read the row. Lifecycle hooks (`afterStateHydrated()`, `dehydrateStateUsing()`, validation, option search) never reach the markup and are allowed.
- **Server units:** everything else, such as a searchable/multiple/relationship `Select`, `FileUpload`, `RichEditor`, a nested `Repeater`/`Builder`/`ClientRepeater`, a field with a markup closure, a custom component, or a subclass of a listed field (classes are matched exactly).

What each request carries:

| Request | Server renders | Browser does |
|---|---|---|
| Page load / `wire:navigate` | Every item in full: stock markup, nothing missing on first paint | Adopts the rows as they are |
| Livewire update | Each item's shell (stock header and buttons) with an empty, `wire:ignore`d content element, plus **one slot per row** with that row's server units (Filament's own `toSchemaHtml()` for each). Whitespace between tags is collapsed | Fills each empty row from the template and the row's state, then places each server unit from the row's slot into its spot. A unit is replaced only when its server markup changed |

Validation errors on client-rendered fields are read from `$wire.$errors` after every morph. The template carries each field's **invalid variant**: the server renders it once with a sentinel message, so the exact error markup Filament uses for that field type is shipped (the message element, `fi-invalid`, `aria-invalid`, `aria-describedby`). The browser morphs the field into that variant with the real, escaped message, and back into the normal variant once the field is valid. It uses Alpine's morph with Livewire's settings, so the input stays the same element: focus and caret survive, as they do when Livewire patches a server-rendered field. Server units come with their errors already rendered.

Measured on the fixture, the repeater's part of a Livewire response (server render time / bytes; `stock` is a `Repeater` with the same definition):

| rows | 3-field card, all client-rendered | stock | 3-column `table()` | stock | mixed item, `clientRendering()` opted in | mixed, automatic (server-rendered rows) | stock |
|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | 4.7 ms / 31 KB | 1.1 ms / 27 KB | 3.9 ms / 29 KB | 0.9 ms / 22 KB | 18.5 ms / 114 KB | 19.2 ms / 121 KB | 3.5 ms / 74 KB |
| 10 | 6.9 ms / 77 KB | 7.9 ms / 212 KB | 7.0 ms / 71 KB | 8.0 ms / 224 KB | 43.4 ms / 376 KB | 55.1 ms / 582 KB | 37.5 ms / 669 KB |
| 50 | 26.1 ms / 285 KB | 45.7 ms / 1,052 KB | 25.4 ms / 250 KB | 44.9 ms / 1,106 KB | 174.8 ms / 1,549 KB | 223.9 ms / 2,641 KB | 155.8 ms / 3,332 KB |

A fully client-rendered item is faster than stock from about ten rows, and its response grows a few KB per row instead of ~20. The fixed cost is the template, a few milliseconds. A **mixed** item (the fixture's: a searchable select, a file upload, a field with a `visible(fn)` closure and a nested repeater as server units) stays somewhat slower than stock in server time, while carrying half the bytes. That is why client rendering is automatic only for items without server units; `->clientRendering()` turns it on for a mixed item when the bytes matter more.

**All three layouts.** The card layout, `simple()` and `table()` all work this way. In `table()` a row has no single content element: its component cells are client-owned instead. Each cell is `wire:ignore`d and keyed by row and position (`villament-repeater-cell.{key}.{n}`), because the morph has to match them by key: the reorder column in front of them only exists while there are two rows or more. On Livewire requests the server sends one empty, keyed placeholder per cell, and the browser fills it from the template row. The browser adds and drops the reorder column (its header cell and one cell per row) as the row count crosses two, and puts the whole table back from the template for the first row, exactly as stock's re-render would. For 50 rows of the fixture's three-column table, a Livewire response carries 252 KB for the repeater against stock's 1,105 KB.

**Nested `ClientRepeater`s share one template.** A `ClientRepeater` in a row of another one ships a small reference instead of its own template: the ancestor's root, its row key there, and its own limits and actions. The ancestor's template already carries the nested repeater's full template, rendered under the ancestor's placeholder key. The browser takes that copy and swaps the placeholder for the row key. This works at any depth, and a reference can resolve through its parent's reference. A nested repeater keeps its own template when it has a closure of the app's own (it might render differently per row), or when its parent is a stock `Repeater`.

`->clientRendering(false)` keeps the structure in the browser and lets the server render every item, as in stock. `->clientRendering()` turns it on for an item with server units, which the automatic mode leaves on the server.

**The handshake.** The server sends empty shells only when the browser proves it will fill them. The Alpine component adds `X-Villament-Client-Repeater: <module version>` to every Livewire request (through `Livewire.hook('request')`, as Livewire's own Echo support adds its socket id). A request without the header, or with a stale version, gets the items rendered whole. That covers an asset that was not published (deploy with `php artisan filament:assets`), failed to load, or is cached from an older build: such a page keeps working as a server-rendered repeater instead of emptying its rows. In tests, Livewire's test requests cannot carry custom headers; `ClientRepeater::fakeClient()` assumes the handshake.

### What stays on the server

| Situation | Why | Path |
|---|---|---|
| An action whose **behaviour** you changed: `->deleteAction(fn ($a) => $a->requiresConfirmation())`, `->before()`/`->after()`, a modal or form, a replaced `->action()`, `url()`, a dispatched event, `actionJs()`. A hook that **every** action in the panel carries (another plugin's `Action::configureUsing()`) is not a change: it is matched against a freshly configured action | Has to run on the server, or opens UI the browser cannot replay | That action only, through stock `mountAction()` |
| A **presentational** change: `label()`, `icon()`, `color()`, `size()`, `tooltip()`, `visible()`, `extraAttributes()`. This includes `->addBetweenAction(fn ($a) => $a->visible())` | Same markup, nothing to run | Browser — except cloning, below, when the presentation is a closure on a header action |
| `extraItemActions()` | Custom server code | Livewire, as in stock. The deferred item list rides along, so they work on rows the browser added |
| **Clone**, when an item holds a field whose server-rendered HTML depends on its value: a non-native, searchable, multiple or relationship `Select`, `FileUpload`, `RichEditor`, a nested `Repeater`/`Builder`, or any component not on the clone-safe list. The same goes for a header that may depend on the row: an `itemLabel()` closure, or a presentation closure (`visible(fn)`, `label(fn)`, `icon(fn)`, …) or custom view on a header action (clone, delete, move, reorder, collapse, expand, an extra item action) | The browser clone uses the *blank* template's markup, header included, so it is exact only for fields that read their value from the state on the client and a header that is the same on every row. Otherwise the copy would carry the blank row's label — or a delete button stock hides for the source row, present and functional until the next request | Clone only, through stock. Static presentation and a string `itemLabel()` keep the browser clone |
| `live()` on the repeater, or `afterStateUpdated()` on it. One that every field carries (a `Field::configureUsing()` hook) does not count | Stock's actions call `callAfterStateUpdated()`, and other fields react to the new state | The whole repeater behaves as stock |
| `generateUuidUsing(false)` | Integer keys would be reordered by a JS object | The whole repeater behaves as stock |
| A `table()` repeater with a `Hidden` field | Filament renders the field inside the `<tr>` but outside any cell, which the HTML parser moves out of the row, so there is no cell for the browser to own | The structure stays in the browser; the rows render on the server |
| `live()` fields **inside** a row, searchable selects, file uploads, `itemLabel()` closures re-evaluated on change | They talk to the server anyway | Unchanged. With client rendering, the server units are re-rendered into the row's slot on every request |

A browser clone is exact only when the whole item is client-rendered (see above) and its header does not depend on the row. An item with any server unit, an `itemLabel()` closure or a header presentation closure clones through the server.

`->clientStructure(false)` turns a `ClientRepeater` back into a stock `Repeater`. It also accepts a closure. By default the structure is client-side unless the item carries an `afterStateHydrated()` closure of the app's own (a hook of the field's own package, anything under `vendor/`, is the field's): the template is filled on every render, so such a hook would run on every request rather than only when an item is added. Call `->clientStructure()` explicitly when the hook is pure.

### Behaviour notes

- **`maxItems()`** hides the add, add-between and clone buttons in the browser exactly when stock's re-render would, and brings them back after a delete. **`minItems()`** is not enforced by hiding delete, because stock does not hide it either. Both limits are validated on save, as in stock.
- **`itemNumbers()`** renumbers in the browser. An **`itemLabel()` closure** is evaluated for a new item against its default state, which is what stock shows right after an add; it updates on the next request, as in stock. Cloning such a row goes through the server, so the copy is labelled from the source row's state, not the blank template's.
- **Defaults are computed when the page renders, on every render.** The template is filled through `fill()` on each request, so a `default()` closure runs then, not only when an item is added. It must be pure: one that writes (`Model::firstOrCreate()`, a counter) would write on every request. A default that depends on the clock (`now()`) or on another field is baked into the template, where stock would compute it at the moment of the click. Use `clientStructure(false)` where that matters.
- **Structural actions you made conditional stay on the server.** A move, delete or clone action with a `disabled()` of your own goes through Livewire: the browser recomputes the first/last move buttons and would overwrite it.
- **Plain HTTP works.** A new row's key is a v4 UUID from `crypto.randomUUID()` where the page is a secure context (HTTPS, `localhost`), and from `crypto.getRandomValues()` elsewhere: on `http://app.test`, `randomUUID()` does not exist. The browser suite runs on such a host for that reason.
- **UUID-shaped keys in your data are left alone.** Only the item keys of nested repeaters and builders, found by walking the schema, are re-keyed per added row.
- **Whitespace between tags is collapsed** in what the browser inserts and, on Livewire requests, in the whole repeater. Attribute values and `<pre>`/`<textarea>`/`<script>` are never touched, but an element styled `white-space: pre` from CSS is not detected: inside a server unit it would lose its inter-tag whitespace after the first request.
- A field that calls the server when it initializes (a `FileUpload` loading its files) does so in a browser-added row too, just as it does in stock.
- `afterStateHydrated()` on fields inside the item runs during template rendering, under the placeholder key. A hook that writes *outside* its own item leaves that write in place.
- **`relationship()`** works as in stock: existing records are items keyed `record-{id}`, and a save creates, updates, deletes and re-sorts (`orderColumn()`) the related rows. A browser-added row is created on save, a browser clone becomes a new record. Parity-tested against a stock twin, in Pest and in the browser.
- **`wire:navigate`** works, including the back button. Livewire then restores the DOM as you left it but the component's state from its last server snapshot, so a row you added in the browser and never saved has no item behind it. It is removed, and the rows always follow the state, as they would after any server render.
- **While a Livewire request is in flight,** Filament's buttons carry `wire:loading.attr="aria-disabled"`, and a click on one is ignored, just as in stock. A drag that lands during a request keeps its new order: after the response's morph the rows are put back in the state's order.
- **Errors under a field that lists every message** (`showAllValidationMessages()`) need two variants, so such a field is a server unit.
- A **nested repeater** is a server unit (with a shared template when it is a `ClientRepeater`) and is re-rendered into its row's slot when its markup changes. If a request lands while you are typing inside a nested row, that row is replaced and focus is lost.

## Development

```bash
composer install && npm ci

composer test       # Pest (Testbench, in-memory SQLite)
composer analyse    # PHPStan level 6
composer format     # Pint
npm run build       # Vite → dist/ (island bundle + the ClientRepeater Alpine component + the resizable-columns module)
npm test            # Vitest
npm run test:browser # Playwright: the ClientRepeater and relation manager suites against the fixture app (needs npm run build)
```

`dist/` is committed, so Composer users need no build step. After a change under `resources/js`, run `npm ci && npm run build` and commit `dist/` with it. CI rebuilds from `package-lock.json` and fails when the committed `dist/` differs. CI also runs Pest, PHPStan and the browser suite on every Filament minor the constraint allows (`.github/workflows/tests.yml`).

Design decisions and every internal Filament API the package touches are logged in [DECISIONS.md](DECISIONS.md). Understood-but-unscheduled work lives in [BACKLOG.md](BACKLOG.md). The full spec lives in [AGENTS.md](AGENTS.md).

### Test fixtures

`tests/Fixtures/` boots a real Filament panel (`admin`) with a `UserResource` designed to exercise every serialization path the package will need. The **parity rule** governs all future phases: any behavior where the Vue path and the stock Filament path disagree on *which records, in which order* is a bug.

## License

MIT
