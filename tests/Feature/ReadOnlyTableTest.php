<?php

declare(strict_types=1);

use Zvizvi\Villament\Tests\Fixtures\Models\User;
use Zvizvi\Villament\Tests\Fixtures\Resources\Users\Pages\ListUsers;
use Zvizvi\Villament\Tests\Fixtures\Resources\Users\Pages\VueListUsers;
use Zvizvi\Villament\Tests\Fixtures\Resources\Users\UserResource;

use function Pest\Laravel\actingAs;
use function Pest\Laravel\getJson;
use function Pest\Livewire\livewire;

/*
 * `Table::readOnly()` (Filament 5.12.1+) turns every action of the table off:
 * record, bulk, toolbar, header and empty-state actions, the record action,
 * a column's own `action()`, and reordering. Stock reads most of those
 * through getters that return nothing under it; a column's action is the one
 * the cell render drops by hand, and so must the island.
 */

beforeEach(function (): void {
    actingAs(User::factory()->admin()->create(['name' => 'Acting User', 'status' => 'active']));

    // The table sorts by name and the tests read its first record. That has
    // to be the acting admin: nobody may edit an admin (`UserPolicy`), so the
    // row has no url and its cell is a plain `div` unless the column's own
    // action makes it a button. A factory name sorting before "Acting User"
    // put an editable row first now and then, and its cell is a link.
    foreach (['Bea', 'Cal', 'Dov'] as $name) {
        User::factory()->create(['name' => $name, 'status' => 'active', 'is_admin' => false]);
    }

    UserResource::$loginsCountAction = true;
});

afterEach(function (): void {
    UserResource::$readOnly = false;
    UserResource::$loginsCountAction = false;
});

/**
 * @return array<string, mixed>
 */
function readOnlyFirstRecord(): array
{
    $records = getJson('/admin/villament/users/data?perPage=10')->assertOk()->json('records');

    // (The fixture's name column prints in upper case.)
    expect($records[0]['cells']['name']['formatted'] ?? null)->toBe('ACTING USER');

    return $records[0];
}

it('makes a column with an action a button cell while the table is not read-only, as stock does', function (): void {
    $cell = readOnlyFirstRecord()['cells']['logins_count'];

    expect($cell['wrapper'])->toBe('button')
        ->and($cell['click'])->toBe(['type' => 'columnAction', 'name' => 'logins_count'])
        ->and(livewire(ListUsers::class)->html())->toContain('callTableColumnAction');
});

it('drops a column\'s action under readOnly(), as stock does', function (): void {
    UserResource::$readOnly = true;

    $cell = readOnlyFirstRecord()['cells']['logins_count'];

    expect($cell['wrapper'])->toBe('div')
        ->and($cell['click'])->toBeNull()
        ->and(livewire(ListUsers::class)->html())->not->toContain('callTableColumnAction');
});

it('ships no record, toolbar, header or bulk action, no selection and no reordering under readOnly()', function (): void {
    UserResource::$readOnly = true;

    $record = readOnlyFirstRecord();
    $schema = livewire(VueListUsers::class)->instance()->getVillamentTableConfig()['schema'];

    expect($record['actionNames'] ?? [])->toBe([])
        ->and($record['action'] ?? null)->toBeNull()
        ->and($schema['actions']['record'] ?? [])->toBe([])
        ->and($schema['actions']['bulk'] ?? [])->toBe([])
        ->and($schema['actions']['toolbar'] ?? [])->toBe([])
        ->and($schema['selection']['enabled'])->toBeFalse()
        ->and($schema['reorderable'])->toBeFalse();
});
