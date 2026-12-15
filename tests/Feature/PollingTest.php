<?php

declare(strict_types=1);

use Filament\Tables\Table;
use Zvizvi\Villament\Tests\Fixtures\Models\User;
use Zvizvi\Villament\Tests\Fixtures\Resources\Users\Pages\VueListUsers;

use function Pest\Laravel\actingAs;
use function Pest\Laravel\getJson;
use function Pest\Livewire\livewire;

beforeEach(function (): void {
    actingAs(User::factory()->admin()->create(['status' => 'active']));
});

describe('Table::poll()', function (): void {
    it('sends no interval for a table that does not poll', function (): void {
        $config = livewire(VueListUsers::class)->instance()->getVillamentTableConfig();

        expect($config['initialData']['pollingInterval'])->toBeNull()
            ->and(getJson($config['endpoint'])->assertOk()->json('pollingInterval'))->toBeNull();
    });

    it('asks a closure for every response, without moving the schema version', function (): void {
        $interval = '10s';

        Table::configureUsing(
            function (Table $table) use (&$interval): void {
                $table->poll(function () use (&$interval): ?string {
                    return $interval;
                });
            },
            during: function () use (&$interval): void {
                $config = livewire(VueListUsers::class)->instance()->getVillamentTableConfig();
                $polling = getJson($config['endpoint'])->assertOk();

                $interval = null;
                $stopped = getJson($config['endpoint'])->assertOk();

                expect($config['initialData']['pollingInterval'])->toBe('10s')
                    ->and($polling->json('pollingInterval'))->toBe('10s')
                    ->and($stopped->json('pollingInterval'))->toBeNull()
                    ->and($stopped->json('schemaVersion'))->toBe($config['schemaVersion']);
            },
        );
    });
});
