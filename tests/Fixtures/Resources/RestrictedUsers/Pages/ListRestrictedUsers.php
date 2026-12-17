<?php

declare(strict_types=1);

namespace Zvizvi\Villament\Tests\Fixtures\Resources\RestrictedUsers\Pages;

use Zvizvi\Villament\Pages\VillamentListRecords;
use Zvizvi\Villament\Tests\Fixtures\Models\User;
use Zvizvi\Villament\Tests\Fixtures\Resources\RestrictedUsers\RestrictedUserResource;

class ListRestrictedUsers extends VillamentListRecords
{
    protected static string $resource = RestrictedUserResource::class;

    /**
     * Admins only — narrower than the resource's `canViewAny()`, which every
     * non-blocked user passes.
     *
     * @param  array<string, mixed>  $parameters
     */
    public static function canAccess(array $parameters = []): bool
    {
        $user = auth()->user();

        return $user instanceof User && (bool) $user->is_admin;
    }
}
