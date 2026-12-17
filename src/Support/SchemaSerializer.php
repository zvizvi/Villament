<?php

declare(strict_types=1);

namespace Zvizvi\Villament\Support;

use Filament\Support\Enums\Alignment;
use Filament\Support\Enums\IconSize;
use Filament\Support\Enums\VerticalAlignment;
use Filament\Support\Icons\Heroicon;
use Filament\Support\View\ComponentAttributeBag;
use Filament\Tables\Columns\Column;
use Filament\Tables\Enums\PaginationMode;
use Filament\Tables\Enums\RecordActionsPosition;
use Filament\Tables\Table;
use Filament\Tables\View\TablesIconAlias;
use Illuminate\Contracts\Support\Htmlable;
use Illuminate\Support\Arr;

use function Filament\Support\generate_icon_html;
use function Filament\Support\generate_loading_indicator_html;

/**
 * Serializes a Filament Table definition into the JSON schema payload the Vue
 * island consumes. Runs once per page load; the hash of its output doubles as
 * the drift-detection `schemaVersion`. A data request needs only that hash,
 * so it serializes the structure alone ({@see versionFor()}).
 */
final class SchemaSerializer
{
    /**
     * @var list<ColumnSerializers\ColumnSerializer>
     */
    private readonly array $columnSerializers;

    /**
     * @param  list<ColumnSerializers\ColumnSerializer>|null  $columnSerializers
     * @param  int|null  $debounceMs  A package-level override; `null` (the
     *                                default) follows the table's own
     *                                `searchDebounce()`.
     */
    public function __construct(
        ?array $columnSerializers = null,
        private readonly ?int $debounceMs = null,
    ) {
        $this->columnSerializers = $columnSerializers ?? [
            new ColumnSerializers\IconColumnSerializer,
            new ColumnSerializers\ImageColumnSerializer,
            new ColumnSerializers\TextColumnSerializer,
            new ColumnSerializers\HtmlColumnSerializer,
        ];
    }

    /**
     * The drift-detection hash of a table, without serializing the parts of
     * the schema the hash ignores. A data request ships no schema, so the
     * icons, the translated strings, the labels and every action trigger's
     * finished class/icon/badge were computed only for {@see version()} to
     * strip them back out — evaluating presentational closures (a label, a
     * badge, a colour) on a request that renders nothing.
     *
     * The structural pass walks the SAME code as {@see serialize()} and
     * leaves a placeholder only where `version()` strips the key or the
     * whole section, so the hash is identical by construction — and a field
     * added to the schema later is hashed unless it is deliberately
     * placeholdered AND stripped. The identity is pinned by test.
     */
    public function versionFor(Table $table): string
    {
        return $this->version($this->serialize($table, structuralOnly: true));
    }

    /**
     * @param  bool  $structuralOnly  leave placeholders for everything
     *                                {@see version()} strips; the result is
     *                                only fit to be hashed, never shipped
     * @return array<string, mixed>
     */
    public function serialize(Table $table, bool $structuralOnly = false): array
    {
        $defaultSortColumn = $table->getDefaultSortColumn();

        $columns = [];

        foreach ($table->getColumns() as $column) {
            if ($column->isHidden()) {
                continue;
            }

            $columns[] = $this->serializeColumn($column, $structuralOnly);
        }

        return [
            'columns' => $columns,
            'columnGroups' => $this->columnGroups($table, $structuralOnly),
            'defaultSort' => $defaultSortColumn === null ? null : [
                'column' => $defaultSortColumn,
                'direction' => $table->getDefaultSortDirection() ?? 'asc',
            ],
            'globallySearchable' => $table->isSearchable(),
            // Stock searches on blur instead of as-you-type when asked; the
            // island then skips its debounce entirely, like Livewire does.
            'searchOnBlur' => $table->isSearchOnBlur(),
            'striped' => $table->isStriped(),
            // The column manager — trigger, dropdown/modal and panel — is
            // Filament-native too, teleported into a toolbar slot. The island
            // only needs to know WHETHER to render that slot; everything the
            // manager does (layout, reset position, grid columns, a customized
            // trigger, drag reordering) stays Filament's.
            'hasColumnManager' => $table->hasColumnManager(),
            // Reordering records is Filament-native too: the island renders the
            // stock trigger (teleported into a toolbar slot) and, once it is
            // pressed, the page swaps the island for the stock table for as
            // long as the reordering lasts (`HasVillamentTable::content()`).
            'reorderable' => $table->isReorderable(),
            // The filters UI — trigger included — is Filament-native, rendered
            // in Blade and teleported into a Vue slot. The island only needs
            // the layout to know WHERE to render that slot: the toolbar for
            // Dropdown/Modal, or a positional slot for the inline layouts.
            'hasFilters' => $table->getFilters() !== [],
            'filtersLayout' => $table->getFiltersLayout()->name,
            'grouping' => $this->grouping($table, $structuralOnly),
            'pagination' => [
                'mode' => match ($table->getPaginationMode()) {
                    PaginationMode::Simple => 'simple',
                    PaginationMode::Cursor => 'cursor',
                    default => 'offset',
                },
                'pageOptions' => $table->getPaginationPageOptions(),
                'defaultPerPage' => $table->getDefaultPaginationPageOption(),
            ],
            'actions' => (new ActionSerializer)->serializeStructure($table, $structuralOnly),
            'selection' => $this->selection($table),
            'header' => $this->header($table, $structuralOnly),
            'recordActions' => $this->recordActions($table),
            'debounceMs' => $this->debounceMs ?? $this->searchDebounceMs($table),
            // `loadingSkeleton()` is pure Filament CSS keyed on the
            // `fi-ta-content-loading` class; the island only has to toggle it
            // (plus `inert` on the records) after the same delay stock's
            // `wire:loading.delay.*` would wait.
            'loadingSkeleton' => $table->hasLoadingSkeleton(),
            // `extraAttributes()` on the table: stock merges them onto the
            // `.fi-ta` root (`$getExtraAttributeBag()->class(['fi-ta', …])`),
            // and app CSS keys off classes placed there.
            'extraAttributes' => $structuralOnly ? [] : $table->getExtraAttributes(),
            'loadingDelayMs' => $this->livewireLoadingDelayMs(),
            'strings' => $structuralOnly ? [] : $this->strings($table),
            'icons' => $structuralOnly ? [] : $this->icons($table),
        ];
    }

    /**
     * UI icons rendered server-side through `generate_icon_html()` with the
     * exact same Heroicon + alias pairs Filament's own blades use, so the
     * markup is byte-identical to stock (mini/outline variants included) and
     * app-level `FilamentIcon` alias overrides keep working.
     *
     * @return array<string, string|array<string, string>|null>
     */
    private function icons(Table $table): array
    {
        $isRtl = __('filament-panels::layout.direction') === 'rtl';

        return [
            'sort' => $this->iconHtml(Heroicon::ChevronDown, TablesIconAlias::HEADER_CELL_SORT_BUTTON),
            'sortAsc' => $this->iconHtml(Heroicon::ChevronUp, TablesIconAlias::HEADER_CELL_SORT_ASC_BUTTON),
            'sortDesc' => $this->iconHtml(Heroicon::ChevronDown, TablesIconAlias::HEADER_CELL_SORT_DESC_BUTTON),
            'search' => $this->iconHtml(Heroicon::MagnifyingGlass, TablesIconAlias::SEARCH_FIELD),
            'removeFilters' => $this->iconHtml(Heroicon::XMark, TablesIconAlias::FILTERS_REMOVE_ALL_BUTTON),
            'previous' => $this->iconHtml($isRtl ? Heroicon::ChevronRight : Heroicon::ChevronLeft),
            'next' => $this->iconHtml($isRtl ? Heroicon::ChevronLeft : Heroicon::ChevronRight),
            'group' => $this->iconHtml(Heroicon::RectangleStack, TablesIconAlias::ACTIONS_GROUP),
            'groupCollapse' => $this->iconHtml(Heroicon::ChevronUp, TablesIconAlias::GROUPING_COLLAPSE_BUTTON, IconSize::Small),
            'loadingIndicator' => $this->loadingIndicators(),
        ];
    }

    /**
     * Filament's loading indicator, through the swappable `LoadingIndicator`
     * contract, in every size a stock call site uses: `xs` on badge delete
     * buttons, `sm` on links and small buttons, `md` on the sort button and
     * most icon buttons, `lg` on large ones. Each control swaps its icon for
     * the matching size, like stock's `wire:loading.delay` pairs do.
     *
     * It carries `fi-loading`: the island only renders it while it shows.
     * From Filament 5.12 the controls' CSS hides an indicator without
     * `fi-loading` (`:not(.fi-loading) > .fi-loading-indicator:not(.fi-loading)`),
     * which stock toggles with `wire:loading.class`. Earlier versions have no
     * rule for the class.
     *
     * @return array<string, string>
     */
    private function loadingIndicators(): array
    {
        $html = [];

        foreach ([IconSize::ExtraSmall, IconSize::Small, IconSize::Medium, IconSize::Large] as $size) {
            $html[$size->value] = generate_loading_indicator_html(
                (new ComponentAttributeBag)->class(['fi-loading']),
                size: $size,
            )->toHtml();
        }

        return $html;
    }

    /**
     * The table's own header block — `heading()`, `description()` and the
     * `headerActions()` position. The actions themselves live in
     * `actions.header`; this is the chrome around them.
     *
     * `header()` — a fully custom Blade view REPLACING the whole block — is
     * arbitrary developer markup that may carry its own Livewire/Alpine
     * bindings, so it is not serialized: Filament renders it and it is
     * teleported into the island, exactly as the filters and the column
     * manager are. The island only needs to know whether to open that slot,
     * and (like stock) to render nothing else in the block when it does.
     *
     * @return array{heading: ?string, description: ?string, actionsPosition: string, hasCustomView: bool}
     */
    private function header(Table $table, bool $structuralOnly = false): array
    {
        return [
            'heading' => $structuralOnly ? null : $this->stringable($table->getHeading()),
            'description' => $structuralOnly ? null : $this->stringable($table->getDescription()),
            // Adaptive (the default) puts the actions beside the heading on
            // desktop and below it on mobile; Bottom always puts them below.
            'actionsPosition' => $table->getHeaderActionsPosition()->name,
            'hasCustomView' => $table->getHeader() !== null,
        ];
    }

    /**
     * Where and how the record-actions cell renders: `recordActions(position:)`,
     * `recordActionsAlignment()` and `recordActionsColumnLabel()`.
     *
     * `AfterContent` only exists for the content/grid layouts, which the island
     * does not implement — it is reported as `AfterCells`, the table-layout
     * equivalent (and what `getRecordActionsPosition()` itself returns for a
     * columns-layout table).
     *
     * @return array{position: string, alignmentClass: ?string, columnLabel: ?string}
     */
    private function recordActions(Table $table): array
    {
        $position = $table->getRecordActionsPosition();

        return [
            'position' => match ($position) {
                RecordActionsPosition::BeforeCells => 'BeforeCells',
                RecordActionsPosition::BeforeColumns => 'BeforeColumns',
                RecordActionsPosition::AfterColumns => 'AfterColumns',
                default => 'AfterCells',
            },
            // Stock's own match: End/Right (and anything unknown) get NO class.
            'alignmentClass' => $this->alignmentClass($table->getRecordActionsAlignment()),
            'columnLabel' => $this->stringable($table->getRecordActionsColumnLabel()),
        ];
    }

    private function alignmentClass(?string $alignment): ?string
    {
        return match ($alignment) {
            Alignment::Center->value => 'fi-align-center',
            Alignment::Start->value, Alignment::Left->value => 'fi-align-start',
            Alignment::Between->value, Alignment::Justify->value => 'fi-align-between',
            Alignment::End->value, Alignment::Right->value, null => null,
            default => $alignment,
        };
    }

    /**
     * Record-selection config. `enabled` is Filament's OWN answer
     * (`Table::isSelectionEnabled()`), not "are there bulk actions" — that is
     * only its fallback, and `selectable()` / `selectable(false)` override it
     * in both directions.
     *
     * @return array{enabled: bool, disabled: bool, maxRecords: ?int, currentPageOnly: bool, groupsOnly: bool, canTrackDeselected: bool, checksIfRecordIsSelectable: bool}
     */
    private function selection(Table $table): array
    {
        return [
            'enabled' => $table->isSelectionEnabled(),
            // `disabledSelection()`: the checkboxes render, but disabled, and
            // the indicator's action links disappear.
            'disabled' => $table->isSelectionDisabled(),
            // `1` makes the checkboxes a radio group (no page checkbox, no
            // selection indicator); anything else caps the total.
            'maxRecords' => $table->getMaxSelectableRecords(),
            'currentPageOnly' => $table->selectsCurrentPageOnly(),
            // `selectGroupsOnly()`: only the group headers select; the page
            // checkbox and the "select all" link go away.
            'groupsOnly' => $table->selectsGroupsOnly(),
            // Whether "select all" may use inversion tracking rather than
            // materializing every key.
            'canTrackDeselected' => $table->canTrackDeselectedRecords(),
            // When true, each record carries its own `selectable` flag.
            'checksIfRecordIsSelectable' => $table->checksIfRecordIsSelectable(),
        ];
    }

    /**
     * `searchDebounce()` speaks Livewire's `.debounce` syntax (`'500ms'`,
     * `'1s'`), which the island has to turn back into a number. Filament's own
     * default is 500ms, so that is what an unconfigured table gets here too.
     */
    private function searchDebounceMs(Table $table): int
    {
        $debounce = trim($table->getSearchDebounce());

        if (preg_match('/^(\d+(?:\.\d+)?)\s*(ms|s)?$/i', $debounce, $matches) !== 1) {
            return 500;
        }

        $value = (float) $matches[1];

        return (int) round(strtolower($matches[2] ?? 'ms') === 's' ? $value * 1000 : $value);
    }

    /**
     * `filament.livewire_loading_delay` names a Livewire `wire:loading.delay`
     * modifier; these are Livewire's own durations for each (`none` = no
     * delay, an unknown name falls back to Livewire's 200ms default).
     */
    private function livewireLoadingDelayMs(): int
    {
        return match (config('filament.livewire_loading_delay', 'default')) {
            'none' => 0,
            'shortest' => 50,
            'shorter' => 100,
            'short' => 150,
            'long' => 300,
            'longer' => 500,
            'longest' => 1000,
            default => 200,
        };
    }

    private function iconHtml(string|\BackedEnum $icon, ?string $alias = null, ?IconSize $size = null): ?string
    {
        return generate_icon_html($icon, $alias, size: $size)?->toHtml();
    }

    private function stringable(mixed $value): ?string
    {
        if (blank($value)) {
            return null;
        }

        return $value instanceof Htmlable ? $value->toHtml() : (string) $value;
    }

    /**
     * UI strings resolved through Filament's own translations, so the island
     * follows the panel locale (including RTL languages) with zero config.
     *
     * @return array<string, string>
     */
    private function strings(Table $table): array
    {
        return [
            // `searchPlaceholder()` overrides the translated default, exactly
            // as it does in the stock search field.
            'searchPlaceholder' => $table->getSearchPlaceholder() ?? __('filament-tables::table.fields.search.placeholder'),
            'searchLabel' => __('filament-tables::table.fields.search.label'),
            'filtersIndicator' => __('filament-tables::table.filters.indicator'),
            'filtersRemove' => __('filament-tables::table.filters.actions.remove.label'),
            'filtersRemoveAll' => __('filament-tables::table.filters.actions.remove_all.label'),
            'paginationLabel' => __('filament::components/pagination.label'),
            'paginationOverview' => __('filament::components/pagination.overview'),
            'perPageLabel' => __('filament::components/pagination.fields.records_per_page.label'),
            'perPageAll' => __('filament::components/pagination.fields.records_per_page.options.all'),
            'previousLabel' => __('filament::components/pagination.actions.previous.label'),
            'nextLabel' => __('filament::components/pagination.actions.next.label'),
            'bulkSelectPage' => __('filament-tables::table.fields.bulk_select_page.label'),
            'bulkSelectRecord' => __('filament-tables::table.fields.bulk_select_record.label'),
            'bulkSelectGroup' => __('filament-tables::table.fields.bulk_select_group.label'),
            'selectedCount' => __('filament-tables::table.selection_indicator.selected_count'),
            'selectAll' => __('filament-tables::table.selection_indicator.actions.select_all.label'),
            'deselectAll' => __('filament-tables::table.selection_indicator.actions.deselect_all.label'),
            // The record-actions header cell's accessible name, pluralized on
            // the number of actions exactly as stock's `trans_choice()` is.
            'recordActionsHeading' => trans_choice(
                'filament-tables::table.columns.actions.label',
                count($table->getFlatRecordActions()),
            ),
            'groupTrigger' => __('filament-tables::table.actions.group.label'),
            'groupBy' => __('filament-tables::table.grouping.fields.group.label'),
            'groupDirection' => __('filament-tables::table.grouping.fields.direction.label'),
            'groupDirectionAsc' => __('filament-tables::table.grouping.fields.direction.options.asc'),
            'groupDirectionDesc' => __('filament-tables::table.grouping.fields.direction.options.desc'),
        ];
    }

    /**
     * How a thing LOOKS, at any depth of the schema: wording, colours,
     * classes, icons. Each of these can be decided by the request it is
     * rendered in rather than by the table's definition, so the hash ignores
     * them.
     *
     * Two cases proved it. `zvizvi/filament-column-filters` rewrites a column
     * header on Livewire's `render` event, which the page fires and the data
     * endpoint (rendering nothing) cannot. And a person's own theme colour,
     * applied by a middleware that ran on the endpoint's route but not on the
     * Livewire update the page built its config in, gave the header buttons
     * different colour classes. Either way the two hashed differently for
     * good and the island reloaded the page on every page change and sort,
     * with nothing on screen to say why. Excluding them costs nothing real:
     * the endpoint never ships a schema, so the client keeps the one it
     * painted with and a cosmetic difference is unobservable.
     */
    private const PRESENTATIONAL_KEYS = [
        'label', 'labelHtml', 'headerTooltip', 'extraHeaderAttributes',
        'heading', 'description', 'tooltip', 'badge', 'badgeClass', 'badgeStyle',
        'iconHtml', 'class', 'style', 'colorClasses', 'extraAttributes',
    ];

    /**
     * Top-level schema entries that are presentation through and through.
     */
    private const PRESENTATIONAL_SECTIONS = ['strings', 'icons'];

    /**
     * Drift-detection hash: it moves when the table's STRUCTURE moves (a
     * column, a filter, an action, sorting, pagination — what a deploy
     * changes) and never with how it is presented ({@see PRESENTATIONAL_KEYS}).
     * Column-manager reordering changes the order of `schema.columns` PER
     * USER SESSION — canonicalize it so the hash only reacts to real
     * definition changes, never to user state; otherwise the island would
     * hard-reload after every drag-reorder.
     *
     * @param  array<string, mixed>  $schema
     */
    public function version(array $schema): string
    {
        $schema = $this->withoutPresentation(Arr::except($schema, self::PRESENTATIONAL_SECTIONS));

        if (isset($schema['columns']) && is_array($schema['columns'])) {
            usort(
                $schema['columns'],
                fn (array $a, array $b): int => strcmp((string) ($a['key'] ?? ''), (string) ($b['key'] ?? '')),
            );
        }

        return hash('sha256', json_encode($schema, JSON_THROW_ON_ERROR));
    }

    /**
     * The schema with every {@see PRESENTATIONAL_KEYS} entry removed from
     * each map in it, however deep (a column, an action inside a group).
     *
     * @param  array<array-key, mixed>  $schema
     * @return array<array-key, mixed>
     */
    private function withoutPresentation(array $schema): array
    {
        if (! array_is_list($schema)) {
            $schema = Arr::except($schema, self::PRESENTATIONAL_KEYS);
        }

        return array_map(
            fn (mixed $value): mixed => is_array($value) ? $this->withoutPresentation($value) : $value,
            $schema,
        );
    }

    /**
     * @return array<string, mixed>
     */
    private function serializeColumn(Column $column, bool $structuralOnly = false): array
    {
        $alignment = $column->getAlignment();
        $verticalAlignment = $column->getVerticalAlignment();
        $width = $column->getWidth();
        $headerTooltip = $structuralOnly ? null : $column->getHeaderTooltip();

        // Stock echoes `getLabel()` into the `<th>`, so an `Htmlable` label
        // renders as markup — the seam a plugin decorates a header through
        // (`->label(new HtmlString(...))`) without touching the table view.
        // `label` stays the accessible plain text (stock strips tags for
        // accessible names too); `labelHtml` carries what gets displayed.
        $label = $structuralOnly ? null : $column->getLabel();
        $labelHtml = $label instanceof Htmlable ? $label->toHtml() : null;

        return [
            'key' => $column->getName(),
            // The header drops its own `aria-label` for decorated columns —
            // stock has none there, and the rendered markup names itself.
            'label' => $structuralOnly ? '' : ColumnLabel::plain($column),
            'labelHtml' => $labelHtml,
            'headerTooltip' => $headerTooltip instanceof Htmlable ? $headerTooltip->toHtml() : $headerTooltip,
            // Developer-authored `extraHeaderAttributes()`. Per column, not per
            // record — the header renders once.
            'extraHeaderAttributes' => $structuralOnly ? [] : $column->getExtraHeaderAttributes(),
            'type' => $this->columnType($column),
            'sortable' => $column->isSortable(),
            'individuallySearchable' => $column->isIndividuallySearchable(),
            'toggleable' => $column->isToggleable(),
            'hiddenByDefault' => $column->isToggleable() && $column->isToggledHiddenByDefault(),
            'alignment' => $alignment instanceof Alignment ? $alignment->value : $alignment,
            // Vertical alignment is a CELL modifier only — stock never puts it
            // on the header.
            'verticalAlignment' => $verticalAlignment instanceof VerticalAlignment ? $verticalAlignment->value : $verticalAlignment,
            // The remaining flags drive the HEADER cell, mirroring the class
            // list stock builds for its `<th>` (`fi-growable` is suppressed by
            // an explicit width, and `canGrow()` defaults to false there).
            'width' => $width,
            'growable' => blank($width) && $column->canGrow(default: false),
            'grouped' => $column->getGroup() !== null,
            'wrapHeader' => $column->canHeaderWrap(),
            // Responsive visibility must land on the header AND the record
            // cells, or the two drift out of alignment at that breakpoint.
            'hiddenFrom' => $column->getHiddenFrom(),
            'visibleFrom' => $column->getVisibleFrom(),
        ];
    }

    /**
     * Display modifiers for the `ColumnGroup` header row, keyed exactly as
     * Filament's own column-manager state keys its group entries
     * (`e($group->getLabel())`) — the island already receives that state and
     * walks it for order and visibility, so this only has to supply what the
     * manager omits.
     *
     * `label` is the RAW label: the manager's copy is pre-escaped for use as a
     * key, and Vue escapes on render. An `Htmlable` label is flattened to a
     * string here (rendered as text, not markup) — the same trade the column
     * labels already make.
     *
     * @return array<string, array{label: string, wrapHeader: bool, alignment: ?string, hiddenFrom: ?string, visibleFrom: ?string}>
     */
    private function columnGroups(Table $table, bool $structuralOnly = false): array
    {
        $groups = [];

        foreach ($table->getColumnGroups() as $key => $group) {
            $alignment = $group->getAlignment();

            $groups[$key] = [
                'label' => $structuralOnly ? '' : (string) $group->getLabel(),
                'wrapHeader' => $group->canHeaderWrap(),
                'alignment' => $alignment instanceof Alignment ? $alignment->value : $alignment,
                'hiddenFrom' => $group->getHiddenFrom(),
                'visibleFrom' => $group->getVisibleFrom(),
            ];
        }

        return $groups;
    }

    private function columnType(Column $column): string
    {
        foreach ($this->columnSerializers as $serializer) {
            if ($serializer->canSerialize($column)) {
                return $serializer->type($column);
            }
        }

        return 'html';
    }

    /**
     * Selectable grouping config for the Vue settings control. `null` when the
     * table exposes no `groups()` — a forced-only `defaultGroup()` still groups
     * the records (headers render) but offers no UI to change it.
     *
     * The CURRENT selection is not here — it lives in the island's `state`
     * (inlined from `tableGrouping`, which stock's mount hook has already
     * seeded with a selectable `defaultGroup()`), because it is request state,
     * not schema, and the endpoint must be told it on every request.
     *
     * @return array{groups: list<array{id: string, label: string}>, directionSettingHidden: bool, settingsInDropdownOnDesktop: bool, collapsedByDefault: bool, settingsHidden: bool, triggerHtml: string}|null
     */
    private function grouping(Table $table, bool $structuralOnly = false): ?array
    {
        $groups = $table->getGroups();

        if ($groups === []) {
            return null;
        }

        $serializedGroups = [];

        foreach ($groups as $group) {
            $serializedGroups[] = [
                'id' => $group->getId(),
                'label' => $structuralOnly ? '' : (string) $group->getLabel(),
            ];
        }

        return [
            'groups' => $serializedGroups,
            'directionSettingHidden' => $table->isGroupingDirectionSettingHidden(),
            // Stock default (false): a mobile dropdown (`sm:fi-hidden`) PLUS
            // inline fields on desktop. True: the dropdown at every breakpoint.
            'settingsInDropdownOnDesktop' => $table->areGroupingSettingsInDropdownOnDesktop(),
            // Collapsible groups (per `Group::collapsible()`) start collapsed
            // when the table opts in; the client tracks collapse state by title.
            'collapsedByDefault' => $table->areGroupsCollapsedByDefault(),
            // Suppresses the settings selector entirely (stock: the toolbar
            // control is hidden). Grouping via `defaultGroup()` still applies —
            // records group and headers render, users just can't change it.
            'settingsHidden' => $table->areGroupingSettingsHidden(),
            // The dropdown trigger, rendered by Filament ITSELF so every
            // `groupRecordsTriggerAction()` customization survives (label,
            // icon, color, size, button-vs-iconButton, extraAttributes,
            // tooltip). Stock disables the action's own click handler
            // (`livewireClickHandlerEnabled(false)`) and toggles from the
            // wrapping `.fi-dropdown-trigger` — which is exactly where the
            // island binds its click, so the button needs no rewiring.
            'triggerHtml' => $table->getGroupRecordsTriggerAction()->toHtml(),
        ];
    }
}
