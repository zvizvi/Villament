<?php

declare(strict_types=1);

namespace Zvizvi\Villament\Contracts;

use Filament\Tables\Contracts\HasTable;
use Zvizvi\Villament\Support\SessionColumnWidthStore;

/**
 * Where the widths a person dragged a table's columns to are kept
 * (`VillamentPlugin::resizableColumns()`).
 *
 * The package keeps them in the session, beside Filament's own column
 * manager state ({@see SessionColumnWidthStore}).
 * An application that keeps its table preferences elsewhere - on the user,
 * say - binds its own implementation to this contract in a service provider.
 *
 * Never asked on a panel or a table that did not opt in.
 */
interface ColumnWidthStore
{
    /**
     * The stored widths of the component's table, in pixels by column name.
     *
     * @return array<string, int>
     */
    public function get(HasTable $livewire): array;

    /**
     * Replace the stored widths of the component's table. An empty list
     * means every column is back to its natural width.
     *
     * @param  array<string, int>  $widths  already narrowed to the table's own columns and to sane sizes
     */
    public function put(HasTable $livewire, array $widths): void;
}
