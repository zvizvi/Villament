<?php

declare(strict_types=1);

use Zvizvi\Villament\Tests\Fixtures\Models\User;
use Zvizvi\Villament\Tests\Fixtures\Resources\Users\Pages\VueListUsers;

use function Pest\Laravel\actingAs;
use function Pest\Livewire\livewire;

/**
 * The island's config sits inside `wire:ignore` under a `wire:key` of its
 * schema version, so a Livewire commit that leaves the table as it was
 * discards the rendered config whole. The bootstrapper therefore names the
 * mounted islands on every Livewire request (`X-Villament-Islands`), and a
 * config for an island already mounted with this schema leaves its first
 * page out instead of querying and shipping records to be thrown away.
 * Anything else - no header, another island, a changed schema, a page load
 * - inlines exactly as before.
 */
beforeEach(function (): void {
    actingAs(User::factory()->admin()->create(['status' => 'active']));
    User::factory()->count(3)->create();

    $this->instance = livewire(VueListUsers::class)->instance();
    $this->config = $this->instance->getVillamentTableConfig();
});

function mountedPair(object $test, ?string $schemaVersion = null, ?string $livewireId = null): string
{
    return ($livewireId ?? $test->instance->getId()).':'.($schemaVersion ?? $test->config['schemaVersion']);
}

it('inlines the first page on a page load', function (): void {
    expect($this->config['initialData']['records'])->toHaveCount(4);
});

it('leaves the first page out when the island is mounted with this schema', function (): void {
    request()->headers->set('X-Livewire', 'true');
    request()->headers->set('X-Villament-Islands', mountedPair($this));

    $config = $this->instance->getVillamentTableConfig();

    expect($config['initialData'])->toBeNull()
        // The rest of the config still renders: the morph keys on the
        // version, and the native slots read their flags from it.
        ->and($config['schemaVersion'])->toBe($this->config['schemaVersion'])
        ->and($config['schema']['columns'])->not->toBeEmpty()
        ->and($config['state'])->toBe($this->config['state']);
});

it('finds its pair among several mounted islands', function (): void {
    request()->headers->set('X-Livewire', 'true');
    request()->headers->set('X-Villament-Islands', 'other-island:'.str_repeat('a', 64).','.mountedPair($this));

    expect($this->instance->getVillamentTableConfig()['initialData'])->toBeNull();
});

it('still inlines when the mounted island runs another schema', function (): void {
    request()->headers->set('X-Livewire', 'true');
    request()->headers->set('X-Villament-Islands', mountedPair($this, schemaVersion: str_repeat('b', 64)));

    // A changed schema remounts the island from this config, records and
    // all - a tab that draws another table paints without a fetch.
    expect($this->instance->getVillamentTableConfig()['initialData']['records'])->toHaveCount(4);
});

it('still inlines for another island mounted with this schema', function (): void {
    request()->headers->set('X-Livewire', 'true');
    request()->headers->set('X-Villament-Islands', mountedPair($this, livewireId: 'another-island'));

    expect($this->instance->getVillamentTableConfig()['initialData']['records'])->toHaveCount(4);
});

it('still inlines on a Livewire request without the handshake', function (): void {
    request()->headers->set('X-Livewire', 'true');

    expect($this->instance->getVillamentTableConfig()['initialData']['records'])->toHaveCount(4);
});

it('still inlines on a page load even with the handshake', function (): void {
    request()->headers->set('X-Villament-Islands', mountedPair($this));

    expect($this->instance->getVillamentTableConfig()['initialData']['records'])->toHaveCount(4);
});
