<?php

declare(strict_types=1);

namespace Zvizvi\Villament\Tests\Fixtures\Resources\Users\Pages;

use Filament\Tables\Table;

/**
 * The users list with `deferLoading()`: the page arrives without records and
 * the island fetches the first page once it is mounted.
 */
class LazyVueListUsers extends VueListUsers
{
    public function table(Table $table): Table
    {
        return parent::table($table)->deferLoading();
    }
}
