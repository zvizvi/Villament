<?php

declare(strict_types=1);

use Filament\Facades\Filament;
use Filament\Support\Facades\FilamentAsset;
use Filament\Tables\Contracts\HasTable;
use Zvizvi\Villament\Contracts\ColumnWidthStore;
use Zvizvi\Villament\Tests\Fixtures\Models\User;
use Zvizvi\Villament\Tests\Fixtures\Resources\Users\Pages\ResizableVueListUsers;
use Zvizvi\Villament\Tests\Fixtures\Resources\Users\Pages\VueListUsers;
use Zvizvi\Villament\VillamentPlugin;

use function Pest\Laravel\actingAs;
use function Pest\Livewire\livewire;

beforeEach(function (): void {
    actingAs(User::factory()->admin()->create(['name' => 'Acting User', 'status' => 'active']));
});

function turnOnResizableColumns(): void
{
    /** @var VillamentPlugin $plugin */
    $plugin = Filament::getCurrentOrDefaultPanel()->getPlugin('villament');

    $plugin->resizableColumns();
}

describe('resizable columns', function (): void {
    it('costs a panel that never opts in nothing at all', function (): void {
        app()->bind(ColumnWidthStore::class, fn () => throw new RuntimeException('The store must not be asked.'));

        $component = livewire(VueListUsers::class);

        expect($component->instance()->getVillamentTableConfig()['resizableColumns'])->toBeNull()
            ->and($component->html())->not->toContain('resizable-columns');
    });

    it('follows the config when the panel says nothing, and a call on the panel wins over it', function (): void {
        config()->set('villament.resizable_columns', true);

        expect(livewire(VueListUsers::class)->instance()->getVillamentTableConfig()['resizableColumns'])->not->toBeNull();

        /** @var VillamentPlugin $plugin */
        $plugin = Filament::getCurrentOrDefaultPanel()->getPlugin('villament');
        $plugin->resizableColumns(false);

        expect(livewire(VueListUsers::class)->instance()->getVillamentTableConfig()['resizableColumns'])->toBeNull();
    });

    it('never puts the module in the page as a script, opted in or not', function (): void {
        turnOnResizableColumns();

        $scripts = FilamentAsset::renderScripts(['zvizvi/villament']);

        expect($scripts)->toContain('villament.js')
            ->not->toContain('resizable-columns');
    });

    it('hands the island the module address, the limits and the stored widths once opted in', function (): void {
        turnOnResizableColumns();

        $config = livewire(VueListUsers::class)->instance()->getVillamentTableConfig()['resizableColumns'];

        expect($config['src'])->toContain('resizable-columns.js')
            ->and($config['minWidth'])->toBe(40)
            ->and($config['maxWidth'])->toBe(1200)
            ->and((array) $config['widths'])->toBe([]);
    });

    it('keeps the widths a drag ended on and serves them on the next load', function (): void {
        turnOnResizableColumns();

        livewire(VueListUsers::class)
            ->call('updateVillamentColumnWidths', ['name' => 260.4, 'email' => 90])
            ->assertOk();

        $config = livewire(VueListUsers::class)->instance()->getVillamentTableConfig()['resizableColumns'];

        expect((array) $config['widths'])->toBe(['name' => 260, 'email' => 90]);
    });

    it('drops what is not this table’s column and clamps what is out of range', function (): void {
        turnOnResizableColumns();

        livewire(VueListUsers::class)->call('updateVillamentColumnWidths', [
            'name' => 5,
            'email' => 99999,
            'password' => 200,
            'status' => 'wide',
            7 => 100,
        ]);

        $config = livewire(VueListUsers::class)->instance()->getVillamentTableConfig()['resizableColumns'];

        expect((array) $config['widths'])->toBe(['name' => 40, 'email' => 1200]);
    });

    it('forgets every width when the list comes back empty', function (): void {
        turnOnResizableColumns();

        livewire(VueListUsers::class)
            ->call('updateVillamentColumnWidths', ['name' => 260])
            ->call('updateVillamentColumnWidths', []);

        $config = livewire(VueListUsers::class)->instance()->getVillamentTableConfig()['resizableColumns'];

        expect((array) $config['widths'])->toBe([]);
    });

    it('refuses to store widths where the feature is off', function (): void {
        livewire(VueListUsers::class)
            ->call('updateVillamentColumnWidths', ['name' => 260])
            ->assertForbidden();
    });

    it('reads and writes through whatever store the application binds', function (): void {
        turnOnResizableColumns();

        $store = new class implements ColumnWidthStore
        {
            /** @var array<string, int> */
            public array $widths = ['name' => 111];

            public function get(HasTable $livewire): array
            {
                return $this->widths;
            }

            public function put(HasTable $livewire, array $widths): void
            {
                $this->widths = $widths;
            }
        };

        app()->instance(ColumnWidthStore::class, $store);

        $component = livewire(VueListUsers::class);

        expect((array) $component->instance()->getVillamentTableConfig()['resizableColumns']['widths'])
            ->toBe(['name' => 111]);

        $component->call('updateVillamentColumnWidths', ['email' => 222]);

        expect($store->widths)->toBe(['email' => 222]);
    });

    it('lets a single page opt in while the panel stays off', function (): void {
        expect(livewire(ResizableVueListUsers::class)->instance()->getVillamentTableConfig()['resizableColumns'])->not->toBeNull()
            ->and(livewire(VueListUsers::class)->instance()->getVillamentTableConfig()['resizableColumns'])->toBeNull();
    });

    it('does not move the schema version', function (): void {
        $before = livewire(VueListUsers::class)->instance()->getVillamentTableConfig()['schemaVersion'];

        turnOnResizableColumns();

        expect(livewire(VueListUsers::class)->instance()->getVillamentTableConfig()['schemaVersion'])->toBe($before);
    });
});
