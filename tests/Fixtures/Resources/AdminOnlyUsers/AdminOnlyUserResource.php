<?php

declare(strict_types=1);

namespace Zvizvi\Villament\Tests\Fixtures\Resources\AdminOnlyUsers;

use Filament\Resources\Pages\PageRegistration;
use Filament\Resources\Resource;
use Filament\Tables\Columns\TextColumn;
use Filament\Tables\Table;
use Zvizvi\Villament\Tests\Fixtures\Models\User;
use Zvizvi\Villament\Tests\Fixtures\Resources\AdminOnlyUsers\Pages\ListAdminOnlyUsers;

/**
 * A resource every non-blocked user may view (`UserPolicy::viewAny()`), whose
 * List page is closed to everyone but admins.
 */
class AdminOnlyUserResource extends Resource
{
    protected static ?string $model = User::class;

    protected static ?string $slug = 'admin-only-users';

    public static function table(Table $table): Table
    {
        return $table->columns([TextColumn::make('name')]);
    }

    /**
     * @return array<string, PageRegistration>
     */
    public static function getPages(): array
    {
        return [
            'index' => ListAdminOnlyUsers::route('/'),
        ];
    }
}
