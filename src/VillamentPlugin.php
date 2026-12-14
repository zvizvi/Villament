<?php

declare(strict_types=1);

namespace Zvizvi\Villament;

use Closure;
use Filament\Contracts\Plugin;
use Filament\Panel;
use Illuminate\Support\Facades\Route;
use Zvizvi\Villament\Http\Controllers\RelationTableDataController;
use Zvizvi\Villament\Http\Controllers\TableDataController;

final class VillamentPlugin implements Plugin
{
    /** Null follows `config('villament.resizable_columns')`. */
    private bool|Closure|null $hasResizableColumns = null;

    /** Null follows `config('villament.infinite_scroll')`. */
    private bool|Closure|null $hasInfiniteScroll = null;

    public static function make(): static
    {
        return app(self::class);
    }

    /**
     * Let people drag the edges of an island table's column headers to
     * resize its columns, on every island of this panel. Off by default, and
     * a panel that leaves it off ships nothing for it: no script, no styles,
     * no stored state, the columns sized exactly as before.
     *
     * Without this call the panel follows `config('villament.resizable_columns')`;
     * a call wins over the config. A single page or relation manager decides
     * for itself by overriding `hasVillamentResizableColumns()`.
     */
    public function resizableColumns(bool|Closure $condition = true): static
    {
        $this->hasResizableColumns = $condition;

        return $this;
    }

    public function hasResizableColumns(): bool
    {
        return (bool) value($this->hasResizableColumns ?? config('villament.resizable_columns', false));
    }

    /**
     * Load the next batch of records as the person scrolls to the end of an
     * island table, in place of the page links, on every island of this
     * panel. Off by default. A closure is asked on every page load, so the
     * answer may depend on the tenant or the person.
     *
     * Without this call the panel follows `config('villament.infinite_scroll')`;
     * a call wins over the config. A single page or relation manager decides
     * for itself by overriding `hasVillamentInfiniteScroll()`.
     */
    public function infiniteScroll(bool|Closure $condition = true): static
    {
        $this->hasInfiniteScroll = $condition;

        return $this;
    }

    public function hasInfiniteScroll(): bool
    {
        return (bool) value($this->hasInfiniteScroll ?? config('villament.infinite_scroll', false));
    }

    public function getId(): string
    {
        return 'villament';
    }

    public function register(Panel $panel): void
    {
        $registerRoute = function (Panel $panel): void {
            Route::get('villament/{resource}/data', TableDataController::class)
                ->where('resource', '[^/]+')
                ->name('villament.data');

            // A relationship table's island (`HasVillamentRelationTable`):
            // a relation manager or a ManageRelatedRecords page, named by an
            // encrypted `?token=` (`RelationTableToken`). One segment after
            // `villament/`, so it can never match `villament/{resource}/data`.
            Route::get('villament/relation-data', RelationTableDataController::class)
                ->name('villament.relation-data');
        };

        // Tenant panels: register inside the `{tenant}`-prefixed group so the
        // `IdentifyTenant` middleware runs (it sets `Filament::setTenant()`).
        // Without it, tenant query scoping is skipped (cross-tenant data leak)
        // and tenant-scoped `getUrl()` calls in column/record-url closures
        // fail with a missing `{tenant}` parameter. Non-tenant panels use the
        // authenticated group, exactly like resource pages.
        if ($panel->hasTenancy()) {
            $panel->authenticatedTenantRoutes($registerRoute);
        } else {
            $panel->authenticatedRoutes($registerRoute);
        }
    }

    public function boot(Panel $panel): void {}
}
