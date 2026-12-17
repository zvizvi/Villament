<?php

declare(strict_types=1);

use Filament\Actions\Action;
use Filament\Actions\ActionGroup;
use Filament\Actions\BulkAction;
use Filament\Actions\BulkActionGroup;
use Filament\Actions\CreateAction;
use Filament\Tables\Table;
use Zvizvi\Villament\Support\SchemaSerializer;
use Zvizvi\Villament\Tests\Fixtures\Models\User;
use Zvizvi\Villament\Tests\Fixtures\Resources\Stages\Pages\ListStages;
use Zvizvi\Villament\Tests\Fixtures\Resources\TabbedUsers\Pages\TabbedListUsers;
use Zvizvi\Villament\Tests\Fixtures\Resources\Users\Pages\VueListUsers;
use Zvizvi\Villament\Tests\Fixtures\Resources\Users\UserResource;

use function Pest\Laravel\actingAs;
use function Pest\Livewire\livewire;

/**
 * A data request ships no schema, only the drift hash — so it serializes the
 * structure alone (`SchemaSerializer::versionFor()`) and never computes the
 * icons, strings, labels and trigger classes the hash strips back out. That
 * is only safe while the hash is the SAME one the page computed from the
 * full schema, on every shape of table: a placeholder left under a key the
 * hash keeps would read as drift and reload the page on every fetch.
 */
function expectStructuralVersionMatches(Table $table): void
{
    $serializer = app(SchemaSerializer::class);

    expect($serializer->versionFor($table))
        ->toBe($serializer->version($serializer->serialize($table)));
}

beforeEach(function (): void {
    actingAs(User::factory()->admin()->create(['status' => 'active']));
});

afterEach(function (): void {
    UserResource::$headerActions = null;
});

it('hashes the grouped, column-grouped users table identically', function (): void {
    expectStructuralVersionMatches(livewire(VueListUsers::class)->instance()->getTable());
});

it('hashes the users table with header actions and groups identically', function (): void {
    UserResource::$headerActions = fn (): array => [
        CreateAction::make(),
        BulkActionGroup::make([
            BulkAction::make('bulkOne')->action(fn () => null),
        ]),
        ActionGroup::make([
            Action::make('plainOne')->action(fn () => null),
            BulkAction::make('bulkTwo')->action(fn () => null),
        ]),
    ];

    expectStructuralVersionMatches(livewire(VueListUsers::class)->instance()->getTable());
});

it('hashes a tab-dependent table identically on each tab', function (string $tab): void {
    $instance = livewire(TabbedListUsers::class)->set('activeTab', $tab)->instance();

    expectStructuralVersionMatches($instance->getTable());
})->with(['all', 'pending']);

it('hashes the reorderable stages table identically', function (): void {
    expectStructuralVersionMatches(livewire(ListStages::class)->instance()->getTable());
});

it('does not evaluate presentational action closures for the hash', function (): void {
    $evaluated = false;

    UserResource::$headerActions = function () use (&$evaluated): array {
        return [
            Action::make('decorated')
                ->label(function () use (&$evaluated): string {
                    $evaluated = true;

                    return 'Decorated';
                })
                ->badge(function () use (&$evaluated): string {
                    $evaluated = true;

                    return '3';
                })
                ->action(fn () => null),
        ];
    };

    $table = livewire(VueListUsers::class)->instance()->getTable();

    // Mounting the page rendered the full config, closures and all; the
    // question is only what the hash itself evaluates.
    $evaluated = false;

    app(SchemaSerializer::class)->versionFor($table);

    expect($evaluated)->toBeFalse();
});
