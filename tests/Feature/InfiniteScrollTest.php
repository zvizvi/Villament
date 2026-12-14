<?php

declare(strict_types=1);

use Filament\Facades\Filament;
use Zvizvi\Villament\Tests\Fixtures\Models\User;
use Zvizvi\Villament\Tests\Fixtures\Resources\Users\Pages\VueListUsers;
use Zvizvi\Villament\VillamentPlugin;

use function Pest\Laravel\actingAs;
use function Pest\Livewire\livewire;

beforeEach(function (): void {
    actingAs(User::factory()->admin()->create(['name' => 'Acting User', 'status' => 'active']));
});

function villamentPlugin(): VillamentPlugin
{
    /** @var VillamentPlugin $plugin */
    $plugin = Filament::getCurrentOrDefaultPanel()->getPlugin('villament');

    return $plugin;
}

describe('infinite scroll', function (): void {
    it('is off unless the panel turns it on', function (): void {
        expect(livewire(VueListUsers::class)->instance()->getVillamentTableConfig()['infiniteScroll'])->toBeFalse();
    });

    it('follows the config when the panel says nothing, and a call on the panel wins over it', function (): void {
        config()->set('villament.infinite_scroll', true);

        expect(livewire(VueListUsers::class)->instance()->getVillamentTableConfig()['infiniteScroll'])->toBeTrue();

        villamentPlugin()->infiniteScroll(false);

        expect(livewire(VueListUsers::class)->instance()->getVillamentTableConfig()['infiniteScroll'])->toBeFalse();
    });

    it('asks a closure on every page load', function (): void {
        $isOn = false;
        villamentPlugin()->infiniteScroll(function () use (&$isOn): bool {
            return $isOn;
        });

        expect(livewire(VueListUsers::class)->instance()->getVillamentTableConfig()['infiniteScroll'])->toBeFalse();

        $isOn = true;

        expect(livewire(VueListUsers::class)->instance()->getVillamentTableConfig()['infiniteScroll'])->toBeTrue();
    });

    it('always starts at the top, a batch of one of the table’s own page options at a time', function (): void {
        villamentPlugin()->infiniteScroll();

        User::factory()->count(30)->create();

        $component = livewire(VueListUsers::class);
        $component->instance()->setPage(2, $component->instance()->getTablePaginationPageName());

        $config = $component->instance()->getVillamentTableConfig();
        $options = $component->instance()->getTable()->getPaginationPageOptions();

        expect($config['state']['page'])->toBe(1)
            ->and($options)->toContain($config['state']['perPage'])
            ->and($config['state']['perPage'])->toBeGreaterThanOrEqual(min(array_filter($options, 'is_int')))
            ->and($config['initialData']['meta']['currentPage'])->toBe(1);
    });
});
