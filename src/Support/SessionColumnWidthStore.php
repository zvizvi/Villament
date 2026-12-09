<?php

declare(strict_types=1);

namespace Zvizvi\Villament\Support;

use Filament\Tables\Contracts\HasTable;
use Zvizvi\Villament\Contracts\ColumnWidthStore;

/**
 * The default {@see ColumnWidthStore}: the session, under a key derived from
 * the one Filament keeps the same table's column manager state under - so the
 * two are scoped alike (per component class, per relationship).
 */
final class SessionColumnWidthStore implements ColumnWidthStore
{
    public function get(HasTable $livewire): array
    {
        $widths = session()->get($this->key($livewire), []);

        return is_array($widths) ? $widths : [];
    }

    public function put(HasTable $livewire, array $widths): void
    {
        if ($widths === []) {
            session()->forget($this->key($livewire));

            return;
        }

        session()->put($this->key($livewire), $widths);
    }

    private function key(HasTable $livewire): string
    {
        $base = method_exists($livewire, 'getTableColumnsSessionKey')
            ? $livewire->getTableColumnsSessionKey()
            : md5($livewire::class).'_columns';

        return "{$base}_villament_widths";
    }
}
