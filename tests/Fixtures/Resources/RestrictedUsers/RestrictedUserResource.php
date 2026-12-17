<?php

declare(strict_types=1);

namespace Zvizvi\Villament\Tests\Fixtures\Resources\RestrictedUsers;

use Filament\Resources\Pages\PageRegistration;
use Filament\Resources\Resource;
use Filament\Tables\Columns\TextColumn;
use Filament\Tables\Table;
use Zvizvi\Villament\Tests\Fixtures\Models\User;
use Zvizvi\Villament\Tests\Fixtures\Resources\RestrictedUsers\Pages\ListRestrictedUsers;

/**
 * An opted-in List page that restricts access beyond the resource's
 * `canViewAny()` (the fixture `UserPolicy` lets every non-blocked user view
 * any): only an admin may open {@see ListRestrictedUsers}. The data endpoint
 * must refuse everyone else too, as stock refuses the page itself.
 */
class RestrictedUserResource extends Resource
{
    protected static ?string $model = User::class;

    protected static ?string $slug = 'restricted-users';

    public static function table(Table $table): Table
    {
        return $table->columns([
            TextColumn::make('name'),
        ]);
    }

    /**
     * @return array<string, PageRegistration>
     */
    public static function getPages(): array
    {
        return [
            'index' => ListRestrictedUsers::route('/'),
        ];
    }
}
