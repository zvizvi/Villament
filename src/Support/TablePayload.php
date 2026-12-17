<?php

declare(strict_types=1);

namespace Zvizvi\Villament\Support;

use Closure;
use Filament\Resources\Pages\ListRecords;
use Filament\Resources\Pages\ManageRelatedRecords;
use Filament\Resources\RelationManagers\RelationManager;
use Illuminate\Database\Eloquent\Model;

/**
 * Assembles the data payload the Vue island consumes — records, meta,
 * indicators, summaries and the drift-detection schemaVersion.
 *
 * Shared by BOTH data channels (the GET endpoint and the `#[Json]`
 * `villamentData()` Livewire method), so their responses can never drift.
 */
final class TablePayload
{
    public function __construct(
        private readonly SchemaSerializer $schemaSerializer,
        private readonly RecordSerializer $recordSerializer,
        private readonly FilterIndicatorSerializer $indicatorSerializer,
        private readonly SummarySerializer $summarySerializer,
    ) {}

    /**
     * @param  class-string<\Filament\Resources\Resource>|Closure(Model): array<string, bool>  $abilities  see {@see RecordSerializer::serialize()}
     * @return array<string, mixed>
     */
    public function for(ListRecords|RelationManager|ManageRelatedRecords $component, string|Closure $abilities): array
    {
        $table = $component->getTable();
        $records = $component->getTableRecords();

        // groupsOnly renders ONLY per-group summary rows — stock gates the
        // whole record row on `! $isGroupsOnly` and, tellingly, skips
        // `applyEagerLoading` for that reason. Serializing cells here would
        // therefore run column closures stock never runs, and (with eager
        // loading already skipped upstream) turn every relationship column
        // into an N+1. The records are still FETCHED — the group rows are
        // derived from them — just never turned into cells.
        $isGroupsOnly = $table->isGroupsOnly() && $table->getGrouping() !== null;

        // Stock's own `$isSelectionEnabled` line — groups-only mode disables
        // selection outright.
        $isSelectionEnabled = $table->isSelectionEnabled() && (! $isGroupsOnly);

        // Every action field is evaluated per record (any of them can be a
        // closure), but almost none of them actually vary — so the response
        // ships one copy of what came out identical and each record only its
        // differences. Purely a transport shape; see ActionPayloadCompactor.
        $compacted = (new ActionPayloadCompactor)->compact(
            $isGroupsOnly
                ? []
                : $this->recordSerializer->serialize($component, $abilities, $records),
        );

        return [
            'records' => $compacted['records'],
            'actionDefaults' => $compacted['actionDefaults'],
            'meta' => [
                ...$this->recordSerializer->meta($records),
                // Stock's `$allSelectableRecordsCount`: what "Select all N"
                // counts and what the inversion math subtracts from. NOT the
                // paginator's `total` — `checkIfRecordIsSelectableUsing()`
                // narrows this, and it exists under simple/cursor pagination,
                // where `total` is null. Computed only when selection is on,
                // because with a selectability check it walks the query.
                'allSelectableCount' => $isSelectionEnabled
                    ? $component->getAllSelectableTableRecordsCount()
                    : null,
            ],
            'indicators' => $this->indicatorSerializer->serialize($table),
            'summaries' => $this->summarySerializer->serialize($component),
            // Beside the records, not in the schema: `poll()` may be a
            // closure whose answer changes while the page is open, and that
            // must not read as a schema drift.
            'pollingInterval' => $table->getPollingInterval(),
            // Only the hash ships, never the schema — so only the structure
            // is serialized to compute it (`versionFor()`).
            'schemaVersion' => $this->schemaSerializer->versionFor($table),
        ];
    }
}
