<?php

declare(strict_types=1);

namespace Zvizvi\Villament\Tests\Fixtures\Resources\AdminOnlyUsers\Pages;

use Zvizvi\Villament\Pages\VillamentListRecords;
use Zvizvi\Villament\Tests\Fixtures\Models\User;
use Zvizvi\Villament\Tests\Fixtures\Resources\AdminOnlyUsers\AdminOnlyUserResource;

class ListAdminOnlyUsers extends VillamentListRecords
{
    protected static string $resource = AdminOnlyUserResource::class;

    /**
     * @param  array<string, mixed>  $parameters
     */
    public static function canAccess(array $parameters = []): bool
    {
        $user = auth()->user();

        return ($user instanceof User) && ((bool) $user->is_admin);
    }
}
