<?php

declare(strict_types=1);

namespace Zvizvi\Villament\Concerns;

use Closure;
use Filament\Facades\Filament;
use Filament\Resources\Resource;
use Filament\Support\Facades\FilamentAsset;
use Filament\Tables\Table;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Livewire\Attributes\Renderless;
use Livewire\LivewireManager;
use Zvizvi\Villament\Contracts\ColumnWidthStore;
use Zvizvi\Villament\Support\ActionPayloadCompactor;
use Zvizvi\Villament\Support\FilterIndicatorSerializer;
use Zvizvi\Villament\Support\RecordSerializer;
use Zvizvi\Villament\Support\RequestStateValidator;
use Zvizvi\Villament\Support\SchemaSerializer;
use Zvizvi\Villament\Support\SummarySerializer;
use Zvizvi\Villament\Support\ToolbarRenderHooks;
use Zvizvi\Villament\VillamentPlugin;

/**
 * What every island host shares — a List page ({@see HasVillamentTable}), a
 * relation manager or a ManageRelatedRecords page
 * ({@see HasVillamentRelationTable}): the island config, the inlined first
 * page, and the state the island echoes back. A host supplies only where its
 * data endpoint is, how its records are authorized, and whether its state
 * lives in the URL.
 */
trait InteractsWithVillamentIsland
{
    /**
     * The data endpoint URL this island fetches from.
     */
    abstract protected function getVillamentEndpoint(): string;

    /**
     * Where each record's `can` map comes from: a resource class, or a
     * closure for a component that authorizes records itself.
     *
     * @return class-string<\Filament\Resources\Resource>|Closure(Model): array<string, bool>
     */
    abstract protected function getVillamentRecordAbilities(): string|Closure;

    /**
     * Whether the island reads and writes its state in the query string, as
     * stock's `#[Url]` table properties do on a List page.
     */
    protected function shouldSyncVillamentStateWithUrl(): bool
    {
        return true;
    }

    /**
     * The key the island's query-string parameters are nested under, or null
     * for the plain names stock's `#[Url]` aliases use (`sort`, `page`, ...).
     *
     * A host that shares its URL with other tables names one, and its state
     * is then written as `{namespace}[sort]`, `{namespace}[page]`, and so on.
     */
    protected function getVillamentUrlNamespace(): ?string
    {
        return null;
    }

    /**
     * The request whose query string holds this island's state on the way in,
     * or null when there is none to apply: a full page load carrying a query
     * string.
     */
    protected function getVillamentUrlStateRequest(): ?Request
    {
        $request = request();

        if (! $request->isMethod('GET') || $request->query() === []) {
            return null;
        }

        return $request;
    }

    /**
     * The page's own public properties its table query depends on.
     *
     * Filament keeps a table's state in properties it owns (sort, search,
     * filters, tab), and the island knows those. A page may narrow its query by
     * a property of its OWN — a campaign picked in a toolbar component, say,
     * kept in `$selectedCampaign` and read in `getTableQuery()`. The data
     * endpoint never runs the page's `mount()` and never sees a Livewire
     * update, so such a property would be at its default there, and changing
     * it on the page would never refetch. Naming it here makes the island send
     * its value with every request (set on the page before the records are
     * read) and refetch whenever a Livewire commit changes it.
     *
     * A `#[Locked]` property is never set from the request.
     *
     * @return list<string>
     */
    public function getVillamentStateProperties(): array
    {
        return [];
    }

    /**
     * Opt in to a teleport slot in the header filter row, per column.
     *
     * That row — the one directly under the header, which stock fills with the
     * individual column search fields — is also where a header-filter package
     * puts its inputs. The island rebuilds it in Vue, so those inputs have
     * nowhere to land. Naming a column here renders one
     * `[data-villament-column-filter-slot="{column}"]` target for it (scoped by
     * `data-villament-owner`), which that column's cell adopts; what goes into
     * it is entirely up to the caller:
     *
     *     <template x-teleport="[data-villament-column-filter-slot='flight_date'][data-villament-owner='{{ $this->getId() }}']">
     *         {{ $form->getComponent('scheduled_departure')?->getChildSchema() }}
     *     </template>
     *
     * Teleport from Livewire-morphable markup that is already server-rendered
     * when Alpine walks the DOM — the render hook right before the island is
     * the natural place.
     *
     * The value is the extra classes for that column's `<td>`. Villament has
     * no opinion on them: the styling a header-filter package ships keys off
     * its own cell class (`fi-ta-header-filter-cell` and friends), and only the
     * caller knows which one it is. A column that is individually searchable
     * keeps its search field and is skipped, exactly as stock does.
     *
     * @return array<string, string|array<int, string>|null>
     */
    public function getVillamentColumnFilterSlots(): array
    {
        return [];
    }

    /**
     * Whether this island's columns can be resized by dragging the edge of a
     * header cell. The panel's answer (`VillamentPlugin::resizableColumns()`)
     * unless a host overrides it for itself.
     */
    public function hasVillamentResizableColumns(): bool
    {
        $panel = Filament::getCurrentOrDefaultPanel();

        if (! $panel?->hasPlugin('villament')) {
            return false;
        }

        $plugin = $panel->getPlugin('villament');

        return $plugin instanceof VillamentPlugin && $plugin->hasResizableColumns();
    }

    /**
     * Whether this island loads the next batch of records when the person
     * scrolls to its end, in place of the page links. The panel's answer
     * (`VillamentPlugin::infiniteScroll()`) unless a host overrides it.
     */
    public function hasVillamentInfiniteScroll(): bool
    {
        $panel = Filament::getCurrentOrDefaultPanel();

        if (! $panel?->hasPlugin('villament')) {
            return false;
        }

        $plugin = $panel->getPlugin('villament');

        return $plugin instanceof VillamentPlugin && $plugin->hasInfiniteScroll();
    }

    /**
     * How many records one batch of an infinite list carries: one of the
     * table's own page options, so the data endpoint accepts it as it is -
     * the default where it is at least the preferred size, else the smallest
     * option that is, else the largest there is. `all` is never a batch.
     */
    protected function getVillamentInfiniteScrollBatchSize(Table $table): int|string|null
    {
        $preferred = 25;
        $options = array_values(array_filter(
            $table->getPaginationPageOptions(),
            fn (mixed $option): bool => is_int($option) && $option > 0,
        ));

        if ($options === []) {
            return $this->getTableRecordsPerPage();
        }

        sort($options);

        $default = $table->getDefaultPaginationPageOption();

        if (is_int($default) && $default >= $preferred && in_array($default, $options, true)) {
            return $default;
        }

        foreach ($options as $option) {
            if ($option >= $preferred) {
                return $option;
            }
        }

        return $options[array_key_last($options)];
    }

    /**
     * The narrowest and the widest a column may be dragged to, in pixels.
     *
     * @return array{0: int, 1: int}
     */
    protected function getVillamentColumnWidthLimits(): array
    {
        return [40, 1200];
    }

    /**
     * What the island needs to offer the resizing, or null where it is off -
     * and then the island does nothing at all for it.
     *
     * @return array{src: string, widths: \stdClass, minWidth: int, maxWidth: int}|null
     */
    protected function getVillamentResizableColumnsConfig(): ?array
    {
        if (! $this->hasVillamentResizableColumns()) {
            return null;
        }

        [$minWidth, $maxWidth] = $this->getVillamentColumnWidthLimits();

        return [
            'src' => FilamentAsset::getScriptSrc('resizable-columns', 'zvizvi/villament'),
            // An object on the wire even when empty.
            'widths' => (object) $this->sanitizeVillamentColumnWidths(
                app(ColumnWidthStore::class)->get($this),
            ),
            'minWidth' => $minWidth,
            'maxWidth' => $maxWidth,
        ];
    }

    /**
     * Keep the widths the columns were dragged to. Called by the island when
     * a drag ends, with the FULL list: a column left out is back to its
     * natural width.
     *
     * @param  array<array-key, mixed>  $widths
     */
    #[Renderless]
    public function updateVillamentColumnWidths(array $widths): void
    {
        abort_unless($this->hasVillamentResizableColumns(), 403);

        app(ColumnWidthStore::class)->put($this, $this->sanitizeVillamentColumnWidths($widths));
    }

    /**
     * Only this table's own columns, only whole pixels inside the limits.
     *
     * @param  array<array-key, mixed>  $widths
     * @return array<string, int>
     */
    protected function sanitizeVillamentColumnWidths(array $widths): array
    {
        [$minWidth, $maxWidth] = $this->getVillamentColumnWidthLimits();
        $columns = $this->getTable()->getColumns();
        $sanitized = [];

        foreach ($widths as $name => $width) {
            if (! is_string($name) || ! array_key_exists($name, $columns) || ! is_numeric($width)) {
                continue;
            }

            $sanitized[$name] = max($minWidth, min($maxWidth, (int) round((float) $width)));
        }

        return $sanitized;
    }

    /**
     * The island reflects its full state (including perPage and per-column
     * searches) into the query string, but Filament's own `#[Url]` hydration
     * only covers sort/search/filters. Apply the remaining whitelisted URL
     * state on full-page loads so the inlined first page matches what the
     * URL promises — otherwise a reload with `?perPage=5` would paint the
     * default page size until the first AJAX interaction.
     */
    protected function applyVillamentTableUrlState(): void
    {
        $request = $this->getVillamentUrlStateRequest();

        if ($request === null) {
            return;
        }

        try {
            $state = app(RequestStateValidator::class)->validate($request, $this->getTable());
        } catch (ValidationException) {
            // A page load with an invalid/stale query string must render,
            // not 422 — invalid parameters are simply not applied.
            return;
        }

        if ($state->sort !== null) {
            $this->tableSort = $state->sort;
        }

        if ($state->search !== '') {
            $this->tableSearch = $state->search;
        }

        if ($state->columnSearches !== []) {
            $this->tableColumnSearches = $state->columnSearches;
        }

        if ($state->filters !== null) {
            $this->tableFilters = array_replace($this->tableFilters ?? [], $state->filters);
        }

        if ($state->perPage !== null) {
            $this->tableRecordsPerPage = $state->perPage;
        }

        if ($state->page > 1) {
            $this->setPage($state->page, $this->getTablePaginationPageName());
        }
    }

    /**
     * @return array<string, mixed>
     */
    public function getVillamentTableConfig(): array
    {
        $syncsWithUrl = $this->shouldSyncVillamentStateWithUrl();

        if ($syncsWithUrl) {
            $this->applyVillamentTableUrlState();
        }

        $schemaSerializer = app(SchemaSerializer::class);

        $table = $this->getTable();
        $schema = $schemaSerializer->serialize($table);
        $schemaVersion = $schemaSerializer->version($schema);
        $isReordering = $this->isTableReordering();
        $isInfinite = $table->isPaginated() && $this->hasVillamentInfiniteScroll();

        if ($isInfinite) {
            // An infinite list always starts at its top, a batch at a time:
            // a `?page=` left in a URL would start it in the middle, with no
            // way up to what came before.
            $this->tableRecordsPerPage = $this->getVillamentInfiniteScrollBatchSize($table);
            $this->setPage(1, $this->getTablePaginationPageName());
        }

        return [
            'endpoint' => $this->getVillamentEndpoint(),
            // Off where stock keeps the table's state out of the query string
            // (a relation manager has no `#[Url]` properties): there the URL
            // would also be shared with the host page and its other tables.
            'urlSync' => $syncsWithUrl,
            // Set where the URL is shared with other tables: the island then
            // nests its parameters under this key, never reads them (the
            // state inlined below is what the server made of them), and takes
            // them out of the URL when it leaves the page.
            'urlNamespace' => $syncsWithUrl ? $this->getVillamentUrlNamespace() : null,
            'livewireId' => $this->getId(),
            'schemaVersion' => $schemaVersion,
            // Not part of `schema`: this is a page-level rendering opt-in, not
            // anything the table() definition says, and it must not move the
            // schema hash for tables that never turn it on.
            'columnFilterSlots' => $this->getVillamentColumnFilterSlots(),
            // Page-level too, and for the same reason: which header/toolbar
            // render hooks have something registered for THIS page class.
            'renderHooks' => ToolbarRenderHooks::presentFor(static::class),
            // Null unless the panel (or this host) opted in to resizable
            // columns - and then the island neither loads nor draws anything
            // for it. Outside `schema`, so it never moves the schema hash.
            'resizableColumns' => $this->getVillamentResizableColumnsConfig(),
            // Page-level, outside `schema` for the same reason: whether the
            // next batch is loaded on scrolling instead of page links.
            'infiniteScroll' => $isInfinite,
            'schema' => $schema,
            // While the stock table reorders, the island is hidden and its
            // config is never read again (it sits inside `wire:ignore`, so the
            // browser keeps the one it booted from) — the records are not
            // fetched for it, which matters because stock reorders with
            // pagination off.
            'isReordering' => $isReordering,
            // `deferLoading()` / `lazyLoaded()`: the page is sent without the
            // records, and the island asks the data endpoint for the first
            // page once it is mounted - stock's `wire:init="loadTable"`. The
            // query then runs after the page is on screen, not before it.
            //
            // The same null when the browser says this very island is
            // already mounted with this very schema
            // (`isVillamentIslandMounted()`): the config sits inside
            // `wire:ignore` under a `wire:key` of the schema version, so an
            // unchanged version means the morph discards this config whole
            // and the records inlined here would be queried, serialized and
            // shipped in the commit response only to be thrown away - on
            // every action mount, filter apply and tab click. A changed
            // version (a tab that draws another table) still inlines, so
            // the remounted island paints from the config as before.
            'initialData' => ($isReordering
                || $this->isVillamentTableLazyLoaded($table)
                || $this->isVillamentIslandMounted($schemaVersion))
                ? null
                : $this->getVillamentInitialData(),
            'state' => [
                'sort' => $this->tableSort,
                // Post-`mountInteractsWithTable()`, so it already carries the
                // selectable `defaultGroup()` that stock forces here (that hook
                // sets `"{$id}:asc"` unconditionally, overriding even the
                // `#[Url]`-hydrated value). Inlining it is what preselects the
                // settings control AND what keeps the data endpoint grouped —
                // the island echoes this value back on every request, and a
                // stateless endpoint has no mount hook of its own.
                'grouping' => $this->tableGrouping,
                'search' => (string) $this->tableSearch,
                'columnSearches' => $this->tableColumnSearches,
                'filters' => $this->tableFilters ?? [],
                // Stock's own `#[Url(as: 'tab')]` state, already defaulted by
                // `mount()`. The island echoes it on every request and follows
                // it when a tab click commits a new value.
                'tab' => filled($this->activeTab) ? (string) $this->activeTab : null,
                // The page's own query-shaping properties
                // (`getVillamentStateProperties()`), echoed on every request.
                'properties' => collect($this->getVillamentStateProperties())
                    ->mapWithKeys(fn (string $name): array => [$name => $this->{$name} ?? null])
                    ->all(),
                'page' => $this->getTablePage(),
                'perPage' => $this->getTableRecordsPerPage(),
                // Column manager state (session-hydrated by Filament itself);
                // the island renders its column manager from this and applies
                // changes via $wire.applyTableColumnManager(), so persistence
                // and the data endpoint (same session) stay in sync for free.
                'columns' => $this->tableColumns,
            ],
        ];
    }

    /**
     * Whether the table's first page is left out of the page load
     * (`lazyLoaded()`, formerly `deferLoading()`).
     */
    protected function isVillamentTableLazyLoaded(Table $table): bool
    {
        return $table->isLazyLoaded();
    }

    /**
     * The header the island bootstrapper sets on every Livewire request,
     * naming each mounted island as `{livewireId}:{schemaVersion}` pairs.
     * The handshake `ClientRepeater` uses, for the same reason: only the
     * browser knows whether an island is mounted, and without the header -
     * the asset missing, failed or stale - the config is sent whole.
     */
    public const VILLAMENT_ISLANDS_HEADER = 'X-Villament-Islands';

    /**
     * Whether the browser already runs this component's island with the
     * schema this render would send. Only a Livewire update can discard
     * the config: a page load and a `wire:navigate` visit mount the island
     * from it, and a relation manager arriving in a morph is not mounted
     * yet, so its pair is absent and its first page stays inlined.
     *
     * A wrong answer can only cost a fetch, never correctness: a config
     * without `initialData` is the `lazyLoaded()` shape, and the island
     * asks the endpoint for its first page once mounted.
     */
    protected function isVillamentIslandMounted(string $schemaVersion): bool
    {
        if (! app(LivewireManager::class)->isLivewireRequest()) {
            return false;
        }

        $mounted = ','.(string) request()->header(self::VILLAMENT_ISLANDS_HEADER, '').',';

        return str_contains($mounted, ','.$this->getId().':'.$schemaVersion.',');
    }

    /**
     * The first page of records, inlined so first paint needs no request.
     *
     * @return array<string, mixed>
     */
    protected function getVillamentInitialData(): array
    {
        $recordSerializer = app(RecordSerializer::class);
        $records = $this->getTableRecords();

        return [
            // The endpoint is not the only consumer of the record payload:
            // first paint inlines it server-side. Both channels must run
            // the action compaction, or the table renders its actions from
            // deltas alone until the first refetch.
            ...(new ActionPayloadCompactor)->compact(
                $recordSerializer->serialize($this, $this->getVillamentRecordAbilities(), $records),
            ),
            'meta' => $recordSerializer->meta($records),
            'indicators' => app(FilterIndicatorSerializer::class)->serialize($this->getTable()),
            'summaries' => app(SummarySerializer::class)->serialize($this),
            'pollingInterval' => $this->getTable()->getPollingInterval(),
        ];
    }
}
