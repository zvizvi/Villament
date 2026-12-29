<?php

declare(strict_types=1);

namespace Zvizvi\Villament\Tests\Fixtures\Resources\Users\Pages;

use Filament\Tables\Table;

/**
 * The stock twin of {@see LazyVueListUsers}: what Filament itself draws while
 * a lazily loaded table waits for its records.
 */
class LazyListUsers extends ListUsers
{
    public function table(Table $table): Table
    {
        return parent::table($table)->deferLoading();
    }
}
